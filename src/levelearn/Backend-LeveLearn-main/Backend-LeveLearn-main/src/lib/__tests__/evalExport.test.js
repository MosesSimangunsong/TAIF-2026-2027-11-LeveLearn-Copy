const test = require("node:test");
const assert = require("node:assert");
const x = require("../evalExport");

const QG_A = { id: 1, config: { mode: "model", checkpoint: "Qwen/Qwen3.5-9B", revision: null, adapter: "lora-v1", inputMode: "V", promptVersion: "qg-0.1", device: "Tesla T4" } };
const QG_B = { id: 2, config: { mode: "model", checkpoint: "Qwen/Qwen3.5-9B", revision: null, adapter: null, inputMode: "T", promptVersion: "qg-0.1" } };
const AE = { id: 3, config: { mode: "model", checkpoint: "Qwen/Qwen3.5-9B", adapter: "lora-v1", inputMode: "V", promptVersion: "ae-0.1" } };

function slot(id, slotIndex, run, { ok = true, edited = false } = {}) {
    let questions = [];
    if (ok) {
        questions = [
            { versionNo: 1, source: "MODEL_RAW", stem: `mentah ${id}`, options: { A: "a", B: "b", C: "c", D: "d" }, answerKey: "A" },
            { versionNo: 2, source: "INSTRUCTOR_EDIT", stem: `SUNTINGAN ${id}`, options: {}, answerKey: "B" },
        ];
    } else if (edited) {
        questions = [{ versionNo: 1, source: "INSTRUCTOR_EDIT", stem: "DIISI DOSEN", options: {}, answerKey: "A" }];
    }
    return {
        id,
        slotIndex,
        attemptNo: 1,
        status: ok ? "OK" : "GENERATION_FAILED",
        reason: ok ? null : "JSON terpotong",
        modelRun: run,
        filledManually: edited,
        questions,
        explanations: ok
            ? [{ versionNo: 1, source: "MODEL_RAW", status: "ok", principle: "p", steps: [{ order: 1, statement: "s" }], conclusion: "c", distractorExplanations: [], modelRun: AE }]
            : [],
    };
}

const VIDEOS = [
    {
        id: 7,
        title: "V7",
        segments: [
            { id: 11, index: 1, startSec: 0, endSec: 65.4, slots: [slot(101, 1, QG_A), slot(102, 2, QG_A, { ok: false, edited: true }), slot(103, 3, QG_A)] },
            // Slot 3 tidak tersimpan → baris MISSING.
            { id: 12, index: 2, startSec: 65.4, endSec: 130, slots: [slot(104, 1, QG_A), slot(105, 2, QG_A, { ok: false })] },
        ],
    },
    {
        id: 9,
        title: "V9",
        segments: [{ id: 21, index: 1, startSec: 0, endSec: 3700, slots: [slot(201, 1, QG_B), slot(202, 2, QG_B), slot(203, 3, QG_B)] }],
    },
];

test("baris = 3 × segmen, slot gagal & hilang ikut, tanpa suntingan dosen", () => {
    const r = x.buildEvalExport(VIDEOS, 42);
    assert.strictEqual(r.segmentCount, 3);
    assert.strictEqual(r.raterRows.length, 3 * r.segmentCount);
    const json = JSON.stringify(r.raterRows);
    assert.ok(!json.includes("SUNTINGAN") && !json.includes("DIISI DOSEN"));
    const failed = r.raterRows.filter((row) => row.slotStatus !== "OK").map((row) => row.slotStatus).sort();
    assert.deepStrictEqual(failed, ["GENERATION_FAILED", "GENERATION_FAILED", "MISSING"]);
    assert.ok(r.raterRows.filter((row) => row.slotStatus !== "OK").every((row) => row.question === null));
});

test("berkas penilai tanpa identitas model; tabel kunci memetakan kode ke konfigurasi", () => {
    const r = x.buildEvalExport(VIDEOS, 42);
    const text = JSON.stringify(r.raterRows) + x.raterRowsToCsv(r.raterRows);
    for (const leak of ["Qwen", "lora-v1", "checkpoint", "adapter", "Tesla", "qg-0.1", "modelRun", "slotId"]) {
        assert.ok(!text.includes(leak), `bocor: ${leak}`);
    }
    assert.deepStrictEqual(r.conditions.map((c) => c.code), ["K1", "K2"]);
    const byCode = new Map(r.conditions.map((c) => [c.code, c]));
    for (const row of r.raterRows) {
        const key = r.keyItems.find((k) => k.itemId === row.itemId);
        assert.strictEqual(byCode.get(row.conditionCode).qg.adapter, key.videoId === 7 ? "lora-v1" : null);
    }
    // Slot hilang mewarisi kondisi segmennya.
    const missing = r.raterRows.find((row) => row.slotStatus === "MISSING");
    assert.strictEqual(byCode.get(missing.conditionCode).qg.adapter, "lora-v1");
});

test("pengacakan & kode samaran deterministik per seed", () => {
    const a = x.buildEvalExport(VIDEOS, 42);
    const b = x.buildEvalExport(VIDEOS, 42);
    const c = x.buildEvalExport(VIDEOS, 7);
    assert.deepStrictEqual(a, b);
    const order = (r) => r.keyItems.map((k) => `${k.segmentId}:${k.slotIndex}`).join(",");
    assert.notStrictEqual(order(a), order(c));
    assert.deepStrictEqual(a.raterRows.map((r) => r.itemId), ["E001", "E002", "E003", "E004", "E005", "E006", "E007", "E008", "E009"]);
    assert.deepStrictEqual(x.seededShuffle([1, 2, 3, 4, 5], 42), x.seededShuffle([1, 2, 3, 4, 5], 42));
    assert.deepStrictEqual([...x.seededShuffle([1, 2, 3, 4, 5], 42)].sort(), [1, 2, 3, 4, 5]);
});

test("CSV: satu baris per item + header; rentang waktu sumber", () => {
    const r = x.buildEvalExport(VIDEOS, 1);
    const csv = x.raterRowsToCsv(r.raterRows);
    assert.strictEqual(csv.split("\n")[0], x.RATER_CSV_COLUMNS.join(","));
    assert.ok(r.raterRows.some((row) => row.reference.sourceTimeRange === "00:00–1:01:40"));
    assert.strictEqual(x.fmtTime(65.4), "01:05");
    // Jumlah item CSV = jumlah baris (sel multi-baris dikutip).
    assert.strictEqual((csv.match(/^E\d{3},/gm) || []).length, r.raterRows.length);
});
