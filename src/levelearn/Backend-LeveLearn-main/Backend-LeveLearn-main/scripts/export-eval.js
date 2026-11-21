#!/usr/bin/env node
/**
 * Ekspor keluaran mentah (versi 1 MODEL_RAW) untuk lembar penilaian dua ahli (LV-028; proposal §3.7.1).
 *
 * Pakai:  npm run export:eval -- --videos 7,9 --seed 42 --out ../ekspor/penilaian-ahli
 *
 * Berkas keluaran di --out:
 *   rater_items.json / rater_items.csv   untuk penilai: kode kondisi samaran, urutan acak, tanpa identitas model
 *                                        dan tanpa suntingan dosen.
 *   blinding_key.json                    tabel kunci samaran (kode → konfigurasi model), pemetaan item → slot/ModelRun,
 *                                        seed, dan argumen. Simpan TERPISAH dari berkas penilai (audit).
 *
 * Hanya membaca database (tidak menulis apa pun).
 */
require("dotenv").config();
const fs = require("fs");
const path = require("path");
const prisma = require("../src/prismaClient");
const { buildEvalExport, raterRowsToCsv } = require("../src/lib/evalExport");

function parseArgs(argv) {
    const out = {};
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (!a.startsWith("--")) continue;
        const [k, inline] = a.slice(2).split("=", 2);
        out[k] = inline !== undefined ? inline : argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
    }
    return out;
}

function usage(msg) {
    if (msg) console.error(`Galat: ${msg}`);
    console.error("Pakai: npm run export:eval -- --videos 7,9 --seed 42 --out <folder>");
    process.exit(2);
}

const MODEL_RUN = { select: { id: true, task: true, mode: true, config: true } };

async function loadVideo(id) {
    const video = await prisma.videoSource.findUnique({
        where: { id },
        select: { id: true, title: true, durationSec: true, currentGeneration: true },
    });
    if (!video) throw new Error(`Video ${id} tidak ditemukan`);
    const segments = await prisma.videoSegment.findMany({
        where: { videoSourceId: id, generation: video.currentGeneration },
        orderBy: { index: "asc" },
        select: {
            id: true,
            index: true,
            startSec: true,
            endSec: true,
            topic: true,
            // Percobaan pertama saja (keluaran mentah awal), termasuk yang sudah superseded.
            slots: {
                where: { attemptNo: 1 },
                orderBy: { slotIndex: "asc" },
                select: {
                    id: true,
                    slotIndex: true,
                    attemptNo: true,
                    status: true,
                    reason: true,
                    parseStatus: true,
                    filledManually: true,
                    modelRun: MODEL_RUN,
                    questions: { where: { versionNo: 1, source: "MODEL_RAW" } },
                    explanations: { where: { versionNo: 1, source: "MODEL_RAW" }, include: { modelRun: MODEL_RUN } },
                },
            },
        },
    });
    return { ...video, segments };
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    if (!args.videos || args.videos === true) usage("--videos wajib (mis. 7,9)");
    if (!args.out || args.out === true) usage("--out wajib");
    const ids = String(args.videos)
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
    if (!ids.length) usage("--videos tidak berisi id yang valid");
    const seed = args.seed === undefined || args.seed === true ? 42 : Number(args.seed);
    if (!Number.isInteger(seed)) usage("--seed harus bilangan bulat");

    const videos = [];
    for (const id of [...new Set(ids)]) videos.push(await loadVideo(id));
    const { raterRows, keyItems, conditions, segmentCount } = buildEvalExport(videos, seed);
    if (raterRows.length !== 3 * segmentCount) {
        throw new Error(`Jumlah baris ${raterRows.length} ≠ 3 × ${segmentCount} segmen`);
    }

    const outDir = path.resolve(String(args.out));
    fs.mkdirSync(outDir, { recursive: true });
    const generatedAt = new Date().toISOString();
    fs.writeFileSync(
        path.join(outDir, "rater_items.json"),
        JSON.stringify({ generatedAt, itemCount: raterRows.length, items: raterRows }, null, 2),
        "utf8"
    );
    // BOM agar Excel membaca UTF-8 (simbol logika ¬ → ∧ ∨).
    fs.writeFileSync(path.join(outDir, "rater_items.csv"), "﻿" + raterRowsToCsv(raterRows), "utf8");
    fs.writeFileSync(
        path.join(outDir, "blinding_key.json"),
        JSON.stringify(
            {
                generatedAt,
                seed,
                args: { videos: ids, seed, out: String(args.out) },
                rule: "Baris = 3 × segmen generasi aktif, percobaan pertama (attemptNo 1), versi 1 MODEL_RAW; slot gagal ikut. Urutan diacak mulberry32(seed); kode kondisi diacak ber-seed.",
                videos: videos.map((v) => ({ id: v.id, title: v.title, currentGeneration: v.currentGeneration, segmentCount: v.segments.length })),
                segmentCount,
                itemCount: raterRows.length,
                conditions,
                items: keyItems,
            },
            null,
            2
        ),
        "utf8"
    );
    console.log(`Ekspor selesai: ${raterRows.length} baris (${segmentCount} segmen × 3), ${conditions.length} kondisi, seed ${seed}`);
    console.log(`Berkas penilai : ${path.join(outDir, "rater_items.json")} | rater_items.csv`);
    console.log(`Tabel kunci    : ${path.join(outDir, "blinding_key.json")} (simpan terpisah dari berkas penilai)`);
}

main()
    .catch((e) => {
        console.error(`Galat: ${e.message}`);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
