// Uji integrasi end-to-end skenario Tabel 3.10 proposal (LV-026), lewat HTTP terhadap server backend asli.
//
// - Server backend dijalankan sebagai proses anak (port 7031 atau port bebas) dengan .env backend (database dev).
// - JWT ditandatangani di proses uji dengan JWT_SECRET untuk akun yang sudah ada: INSTRUCTOR 'rafael',
//   STUDENT 'benhard' (+ satu STUDENT lain yang TIDAK terdaftar pada course uji).
// - Course, chapter, dan keikutsertaan uji dibuat sendiri lalu dihapus di akhir beserta semua video, job,
//   publikasi, percobaan latihan, dan folder media yang dibuatnya.
// - Video A diproses worker Python ASLI mode tiruan (`python -m qg_worker --once`). Video lain memakai panggilan
//   HTTP worker yang disimulasikan karena butuh payload rekayasa (JSON terpotong, jumlah soal salah, segmen tidak
//   valid, heartbeat basi untuk reaper).
// - Uji menolak berjalan bila ada job QUEUED milik video lain (agar worker tidak mengambil pekerjaan orang lain).
//
// Penamaan: "No.N" = nomor baris Tabel 3.10. Jalankan: npm run test:e2e-310
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");
const jwt = require("jsonwebtoken");
const prisma = require("../../src/prismaClient");
const media = require("../../src/services/MediaStorage");
const H = require("./helpers");

const PILOT_VIDEO = path.resolve(H.LEVELEARN_DIR, "..", "finetuning-qg-ae", "data", "pilot", "segmen_0410_0627.mp4");
const WORKER_TOKEN = process.env.WORKER_TOKEN;
const TIMEOUT_SEC = parseInt(process.env.WORKER_HEARTBEAT_TIMEOUT_SEC || "600", 10) || 600;
const MAX_ATTEMPTS = parseInt(process.env.WORKER_MAX_ATTEMPTS || "3", 10) || 3;
const CHECK = { format: true, clarity: true, answerable: true, key: true, distractors: true, unique: true };
const RUN = (task) => ({ task, mode: "mock", promptVersion: "uji-lv026", device: "cpu-uji" });
const TRUNCATED = '{"schema_version": "qg-0.1", "status": "ok", "questions": [{"id": "q1", "stem": "Diketahui p → q dan';
const UNTOUCHED_VIDEOS = [4, 5];

const ctx = { videoIds: [], tmpFiles: [] };
let srv;
let api;

// ---------------------------------------------------------------- bantuan

const asInstr = () => ({ token: ctx.tInstr });
const asStudent = () => ({ token: ctx.tStudent });
const W = (method, p, body) => api(method, `/api/worker${p}`, { worker: WORKER_TOKEN, body });

function sign(user, secret = process.env.JWT_SECRET) {
    return jwt.sign({ id: user.id, name: user.name, role: user.role }, secret, { expiresIn: "2h" });
}

/** Salinan video pilot dengan byte ekor unik (sha256 berbeda; ffprobe tetap membaca 137 dtk). */
function variant(tag) {
    const f = path.join(ctx.tmpDir, `v-${tag}.mp4`);
    fs.copyFileSync(PILOT_VIDEO, f);
    fs.appendFileSync(f, `\nLV026-${tag}-${crypto.randomBytes(6).toString("hex")}`);
    return f;
}

async function upload(file, { title, fileName = "segmen_0410_0627.mp4", mime = "video/mp4", permission = "true", chapter = true } = {}) {
    const form = H.videoForm({
        file,
        fileName,
        mime,
        fields: {
            title,
            courseId: ctx.courseId,
            chapterId: chapter ? ctx.chapterId : undefined,
            materialGroup: "DEDUKSI_HILBERT",
            permissionConfirmed: permission,
        },
    });
    const r = await api("POST", "/api/videos", { ...asInstr(), form });
    if (r.status === 201) ctx.videoIds.push(r.json.video.id);
    return r;
}

async function assertNoForeignQueued(ownJobIds = []) {
    const foreign = await prisma.processingJob.findMany({
        where: { stage: "QUEUED", id: { notIn: ownJobIds } },
        select: { id: true, videoSourceId: true },
    });
    assert.deepStrictEqual(foreign, [], `ada job QUEUED milik video lain (${JSON.stringify(foreign)}); uji dihentikan agar tidak mengklaimnya`);
}

/** Klaim lewat HTTP worker; memastikan yang terklaim job milik uji. */
async function claimOwn(jobId) {
    await assertNoForeignQueued([jobId]);
    const r = await W("POST", "/jobs/claim", { workerId: "uji-e2e-simulasi" });
    assert.strictEqual(r.status, 200, `klaim gagal: ${r.status} ${JSON.stringify(r.json)}`);
    assert.strictEqual(r.json.job.id, jobId);
    return r.json.job;
}

/** Heartbeat basi: worker dianggap mati sejak (timeout + 120) detik lalu. */
async function makeStale(jobId) {
    const past = new Date(Date.now() - (TIMEOUT_SEC + 120) * 1000);
    await prisma.processingJob.update({ where: { id: jobId }, data: { heartbeatAt: past, startedAt: past } });
}

function chunksFor(duration, n, textLen = 40) {
    const step = duration / n;
    const r2 = (x) => Math.round(x * 100) / 100;
    return Array.from({ length: n }, (_, i) => ({
        code: `T${String(i + 1).padStart(3, "0")}`,
        startSec: r2(i * step),
        endSec: i === n - 1 ? duration : r2((i + 1) * step),
        text: `Potongan ${i + 1}: `.padEnd(textLen, "aturan inferensi logika proposisi "),
    }));
}

function question(tag, i, extra = {}) {
    return {
        qid: `Q${String(i).padStart(3, "0")}`,
        concept: "modus ponens",
        cognitiveTarget: "MENERAPKAN",
        stimulus: null,
        stem: `${tag} soal ${i}: dari p → q dan p, kesimpulan yang sah adalah …`,
        options: { A: `q (${i})`, B: `¬p (${i})`, C: `¬q (${i})`, D: `q → p (${i})` },
        answerKey: "A",
        evidenceIds: ["T001"],
        ...extra,
    };
}
const okSlot = (tag, i, extra) => ({ slotIndex: i, status: "OK", reason: null, question: question(tag, i, extra) });

function aeOk(over = {}) {
    return {
        modelRun: RUN("AE"),
        rawText: "RAW-AE-LV026",
        parseStatus: "parsed",
        explanation: {
            status: "ok",
            principle: "Modus ponens: dari p → q dan p dapat disimpulkan q.",
            steps: [{ order: 1, statement: "Premis memberi p → q dan p." }, { order: 2, statement: "Maka q." }],
            conclusion: "Jadi jawaban yang benar adalah A.",
            distractorExplanations: ["B", "C", "D"].map((o) => ({ optionId: o, reason: `${o} tidak mengikuti modus ponens.` })),
            evidenceIds: ["T001"],
            ...over,
        },
        failureReason: null,
    };
}

async function review(videoId) {
    const r = await api("GET", `/api/videos/${videoId}/review`, asInstr());
    assert.strictEqual(r.status, 200);
    return r.json;
}
const flatSlots = (rv) => rv.segments.flatMap((s) => s.slots.map((sl) => ({ ...sl, segmentIndex: s.index, segmentId: s.id })));

async function decide(slotId, body) {
    return api("POST", `/api/slots/${slotId}/decision`, { ...asInstr(), body });
}

/** Sidik jari video yang tidak boleh tersentuh uji. */
async function fingerprint(videoId) {
    const v = await prisma.videoSource.findUnique({ where: { id: videoId } });
    if (!v) return null;
    const slotWhere = { segment: { videoSourceId: videoId } };
    return {
        status: v.status,
        updatedAt: v.updatedAt.toISOString(),
        currentGeneration: v.currentGeneration,
        jobs: (await prisma.processingJob.findMany({ where: { videoSourceId: videoId }, orderBy: { id: "asc" } })).map((j) => [
            j.id,
            j.stage,
            j.attempt,
            j.updatedAt.toISOString(),
        ]),
        segments: await prisma.videoSegment.count({ where: { videoSourceId: videoId } }),
        slots: await prisma.questionSlot.count({ where: slotWhere }),
        reviewed: await prisma.questionSlot.count({ where: { ...slotWhere, reviewStatus: { not: "DRAFT" } } }),
        questionVersions: await prisma.questionVersion.count({ where: { slot: slotWhere } }),
        explanationVersions: await prisma.explanationVersion.count({ where: { slot: slotWhere } }),
        reviewRecords: await prisma.reviewRecord.count({ where: { slot: slotWhere } }),
        publications: await prisma.publicationVersion.count({ where: { videoSourceId: videoId } }),
    };
}

async function cleanup() {
    const ids = ctx.courseId
        ? (await prisma.videoSource.findMany({ where: { courseId: ctx.courseId }, select: { id: true } })).map((v) => v.id)
        : [];
    const all = [...new Set([...ids, ...ctx.videoIds])];
    if (all.length) {
        // Urutan: percobaan latihan → publikasi → video (cascade job, transkrip, segmen, frame, slot, versi, review).
        await prisma.practiceAttempt.deleteMany({ where: { videoSourceId: { in: all } } });
        await prisma.publicationVersion.deleteMany({ where: { videoSourceId: { in: all } } });
        await prisma.videoSource.deleteMany({ where: { id: { in: all } } });
        for (const id of all) await media.removeVideoDir(id).catch(() => {});
    }
    // Course uji: chapter & UserCourse ikut terhapus (cascade).
    if (ctx.courseId) await prisma.course.deleteMany({ where: { id: ctx.courseId } });
    if (ctx.tmpDir) fs.rmSync(ctx.tmpDir, { recursive: true, force: true });
    return all;
}

// ---------------------------------------------------------------- siapkan & bersihkan

test.before(async () => {
    assert.ok(process.env.JWT_SECRET && WORKER_TOKEN, ".env backend wajib berisi JWT_SECRET dan WORKER_TOKEN");
    assert.ok(fs.existsSync(PILOT_VIDEO), `video pilot tidak ditemukan: ${PILOT_VIDEO}`);
    await assertNoForeignQueued();

    const users = await prisma.user.findMany({ where: { username: { in: ["rafael", "benhard"] } }, select: { id: true, name: true, role: true, username: true } });
    ctx.instr = users.find((u) => u.username === "rafael");
    ctx.student = users.find((u) => u.username === "benhard");
    assert.ok(ctx.instr && ctx.instr.role === "INSTRUCTOR", "akun INSTRUCTOR 'rafael' wajib ada");
    assert.ok(ctx.student && ctx.student.role === "STUDENT", "akun STUDENT 'benhard' wajib ada");
    ctx.other = await prisma.user.findFirst({ where: { role: "STUDENT", id: { not: ctx.student.id } }, select: { id: true, name: true, role: true } });
    assert.ok(ctx.other, "butuh satu STUDENT lain");

    ctx.before45 = {};
    for (const id of UNTOUCHED_VIDEOS) ctx.before45[id] = await fingerprint(id);

    ctx.tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "levelearn-e2e-310-"));
    const course = await prisma.course.create({ data: { code: "UJI-LV026", name: "[uji integrasi Tabel 3.10] boleh dihapus", description: "uji LV-026" } });
    ctx.courseId = course.id;
    const chapter = await prisma.chapter.create({ data: { name: "[uji LV-026] Bab 1", description: "uji", level: 1, courseId: course.id, type: "VIDEO" } });
    ctx.chapterId = chapter.id;
    await prisma.userCourse.create({ data: { userId: ctx.student.id, courseId: course.id } });

    ctx.tInstr = sign(ctx.instr);
    ctx.tStudent = sign(ctx.student);
    ctx.tOther = sign(ctx.other);

    srv = await H.startServer({ port: 7031 });
    api = H.makeClient(srv.baseUrl);
});

test.after(async () => {
    if (srv) await srv.stop();
    await cleanup().catch((e) => console.error("pembersihan gagal:", e.message));
    await prisma.$disconnect();
});

// ---------------------------------------------------------------- persiapan: video A lewat worker tiruan asli

test("Persiapan: unggah video A lalu proses dengan worker Python tiruan (python -m qg_worker --once)", async () => {
    const r = await upload(PILOT_VIDEO, { title: "[uji LV-026] A — worker tiruan asli" });
    assert.strictEqual(r.status, 201, JSON.stringify(r.json));
    assert.strictEqual(r.json.job.stage, "QUEUED");
    ctx.A = r.json.video.id;
    ctx.aJob = r.json.job.id;
    ctx.aSize = r.json.video.sizeBytes;
    ctx.aDuration = r.json.video.durationSec;
    assert.ok(Math.abs(ctx.aDuration - 137) < 1, `durasi pilot ±137 dtk, didapat ${ctx.aDuration}`);

    await assertNoForeignQueued([ctx.aJob]);
    const w = await H.runMockWorkerOnce({ baseUrl: srv.baseUrl, workerToken: WORKER_TOKEN });
    assert.strictEqual(w.code, 0, `worker keluar dengan kode ${w.code}:\n${w.logTail(40)}`);

    const job = await prisma.processingJob.findUnique({ where: { id: ctx.aJob } });
    assert.strictEqual(job.stage, "DONE");
    assert.strictEqual(job.workerId, "uji-e2e-tabel-3-10");
    const st = await api("GET", `/api/videos/${ctx.A}/status`, asInstr());
    assert.strictEqual(st.status, 200);
    ctx.aStatus = st.json;
    const det = await api("GET", `/api/videos/${ctx.A}`, asInstr());
    ctx.aDetail = det.json;
    ctx.aReview = await review(ctx.A);
});

// ---------------------------------------------------------------- No.1

test("No.1a Berkas tidak valid: ditolak dengan alasan (code+message), tidak ada video/berkas yatim tersimpan", async () => {
    const before = await prisma.videoSource.count({ where: { courseId: ctx.courseId } });
    const tmpBefore = fs.existsSync(media.tmpDir()) ? fs.readdirSync(media.tmpDir()).length : 0;

    const textFile = path.join(ctx.tmpDir, "bukan-video.mp4");
    fs.writeFileSync(textFile, "ini bukan video, hanya teks biasa");
    const noAudio = path.join(ctx.tmpDir, "tanpa-audio.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", PILOT_VIDEO, "-an", "-t", "3", "-c:v", "copy", noAudio]);
    // MP4 sah tetapi codec video bukan H.264 (proposal §3.5.1 hanya H.264 + AAC).
    const wrongCodec = path.join(ctx.tmpDir, "codec-mpeg4.mp4");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", PILOT_VIDEO, "-t", "3", "-c:v", "mpeg4", "-c:a", "aac", wrongCodec]);
    ctx.tmpFiles.push(textFile, noAudio, wrongCodec);

    const cases = [
        [await upload(textFile, { title: "rusak" }), 400, "UNREADABLE"],
        [await upload(textFile, { title: "tipe salah", fileName: "catatan.txt", mime: "text/plain" }), 400, "INVALID_TYPE"],
        [await upload(noAudio, { title: "tanpa audio" }), 400, "NO_AUDIO"],
        [await upload(variant("webm"), { title: "webm", fileName: "kuliah.webm", mime: "video/webm" }), 400, "INVALID_TYPE"],
        [await upload(wrongCodec, { title: "codec salah" }), 400, "INVALID_CODEC"],
        [await upload(variant("izin"), { title: "tanpa izin", permission: "false" }), 400, "PERMISSION_REQUIRED"],
        [await upload(null, { title: "tanpa berkas" }), 400, "VALIDATION"],
    ];
    for (const [r, status, code] of cases) {
        assert.strictEqual(r.status, status, `${code}: ${JSON.stringify(r.json)}`);
        assert.strictEqual(r.json.code, code);
        assert.ok(typeof r.json.message === "string" && r.json.message.length > 5, "alasan (message) wajib ada");
    }
    assert.strictEqual(await prisma.videoSource.count({ where: { courseId: ctx.courseId } }), before, "tidak ada video tersimpan");
    const tmpAfter = fs.existsSync(media.tmpDir()) ? fs.readdirSync(media.tmpDir()).length : 0;
    assert.strictEqual(tmpAfter, tmpBefore, "tidak ada berkas sementara yatim di MEDIA_ROOT/tmp");
});

test("No.1b Akses gagal (token salah / worker gagal mengambil video): alasan tersimpan, tidak ada konten terbit", async () => {
    const r = await upload(variant("B"), { title: "[uji LV-026] B — akses gagal" });
    assert.strictEqual(r.status, 201);
    ctx.B = r.json.video.id;
    const jobId = r.json.job.id;

    // Akses tanpa hak ditolak.
    assert.strictEqual((await api("POST", "/api/worker/jobs/claim", { worker: "token-salah", body: { workerId: "x" } })).status, 401);
    assert.strictEqual((await api("POST", "/api/worker/jobs/claim", { token: ctx.tInstr, body: { workerId: "x" } })).status, 401, "JWT pengguna tidak berlaku di API worker");
    assert.strictEqual((await api("GET", `/api/videos/${ctx.B}`, { token: "bukan.jwt.sah" })).status, 401);

    await claimOwn(jobId);
    assert.strictEqual((await api("GET", `/api/worker/jobs/${jobId}/video`, { worker: "token-salah" })).status, 401);
    assert.strictEqual((await W("GET", "/jobs/999999999/video")).status, 404);
    const failMsg = "Gagal mengunduh video dari backend: koneksi terputus (simulasi uji LV-026)";
    const f = await W("POST", `/jobs/${jobId}/fail`, { stage: "TRANSCRIBING", message: failMsg });
    assert.strictEqual(f.status, 200);
    assert.deepStrictEqual(f.json, { videoStatus: "FAILED" });

    const st = (await api("GET", `/api/videos/${ctx.B}/status`, asInstr())).json;
    assert.strictEqual(st.videoStatus, "FAILED");
    assert.strictEqual(st.job.stage, "FAILED");
    assert.strictEqual(st.job.failedStage, "TRANSCRIBING");
    assert.strictEqual(st.job.errorMessage, failMsg, "alasan kegagalan tersimpan apa adanya");
    assert.strictEqual(st.steps.find((s) => s.key === "TRANSCRIBING").state, "failed");

    const pv = (await api("GET", `/api/videos/${ctx.B}/publish-preview`, asInstr())).json;
    assert.deepStrictEqual(pv.items, []);
    const pub = await api("POST", `/api/videos/${ctx.B}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(pub.status, 422);
    assert.strictEqual(pub.json.code, "NOTHING_TO_PUBLISH");
    assert.strictEqual(await prisma.publicationVersion.count({ where: { videoSourceId: ctx.B } }), 0);
    const su = await api("GET", `/api/student/units/${ctx.B}`, asStudent());
    assert.strictEqual(su.status, 404);
    assert.strictEqual(su.json.code, "NOT_PUBLISHED");
});

// ---------------------------------------------------------------- No.2

test("No.2a Worker terhenti: reaper mengembalikan job ke antrean, data percobaan lama dibersihkan, kiriman ulang idempoten", async () => {
    const r = await upload(variant("C"), { title: "[uji LV-026] C — worker terhenti" });
    assert.strictEqual(r.status, 201);
    ctx.C = r.json.video.id;
    const jobId = r.json.job.id;
    ctx.cJob = jobId;
    const dur = r.json.video.durationSec;
    const chunks = chunksFor(dur, 6);
    const segDefs = [
        { index: 1, startChunk: "T001", endChunk: "T003", topic: "MP" },
        { index: 2, startChunk: "T004", endChunk: "T006", topic: "MT" },
    ];

    // Percobaan 1: berhenti di tengah GENERATING.
    const j1 = await claimOwn(jobId);
    assert.strictEqual(j1.attempt, 1);
    assert.strictEqual((await W("POST", `/jobs/${jobId}/transcript`, { modelRun: RUN("ASR"), chunks })).status, 200);
    const s1 = (await W("POST", `/jobs/${jobId}/segments`, { modelRun: RUN("SEGMENTATION"), segments: segDefs })).json.segments;
    await W("POST", `/jobs/${jobId}/heartbeat`, { stage: "GENERATING", progress: 50 });
    assert.strictEqual((await W("POST", `/jobs/${jobId}/segments/${s1[0].id}/qg`, { modelRun: RUN("QG"), rawText: "RAW-1", parseStatus: "parsed", slots: [1, 2, 3].map((i) => okSlot("C1", i)) })).status, 200);
    await makeStale(jobId);

    // Klaim berikutnya: reaper → QUEUED (attempt 2) lalu terklaim lagi; turunan percobaan 1 dibersihkan.
    const j2 = await claimOwn(jobId);
    assert.strictEqual(j2.attempt, 2, "attempt naik setelah reaper");
    assert.strictEqual(await prisma.processingJob.count({ where: { videoSourceId: ctx.C } }), 1, "tidak ada job ganda");
    assert.strictEqual(await prisma.videoSegment.count({ where: { videoSourceId: ctx.C } }), 0, "segmen percobaan 1 dibersihkan");
    assert.strictEqual(await prisma.transcriptChunk.count({ where: { videoSourceId: ctx.C } }), 0, "transkrip percobaan 1 dibersihkan");
    assert.ok((await prisma.modelRun.count({ where: { jobId, attempt: 1 } })) >= 3, "ModelRun percobaan 1 tetap tercatat");
    assert.strictEqual((await api("GET", `/api/videos/${ctx.C}/status`, asInstr())).json.videoStatus, "PROCESSING");

    // Percobaan 2: setiap kiriman dikirim DUA kali (permintaan berulang).
    for (let k = 0; k < 2; k++) assert.strictEqual((await W("POST", `/jobs/${jobId}/transcript`, { modelRun: RUN("ASR"), chunks })).json.count, 6);
    const sA = (await W("POST", `/jobs/${jobId}/segments`, { modelRun: RUN("SEGMENTATION"), segments: segDefs })).json.segments;
    const sB = (await W("POST", `/jobs/${jobId}/segments`, { modelRun: RUN("SEGMENTATION"), segments: segDefs })).json.segments;
    assert.deepStrictEqual(sB, sA, "segmen tidak terduplikasi");
    for (const s of sA) {
        const body = { modelRun: RUN("QG"), rawText: `RAW-C-${s.index}`, parseStatus: "parsed", slots: [1, 2, 3].map((i) => okSlot(`C-s${s.index}`, i)) };
        const q1 = (await W("POST", `/jobs/${jobId}/segments/${s.id}/qg`, body)).json.slots;
        const q2 = (await W("POST", `/jobs/${jobId}/segments/${s.id}/qg`, body)).json.slots;
        assert.deepStrictEqual(q2, q1, "slot tidak terduplikasi");
        for (const sl of q1) {
            const a1 = (await W("POST", `/jobs/${jobId}/slots/${sl.id}/ae`, aeOk())).json;
            const a2 = (await W("POST", `/jobs/${jobId}/slots/${sl.id}/ae`, aeOk())).json;
            assert.strictEqual(a2.explanationVersionId, a1.explanationVersionId, "pembahasan tidak terduplikasi");
        }
    }
    await W("POST", `/jobs/${jobId}/heartbeat`, { stage: "VALIDATING", progress: 95 });
    assert.deepStrictEqual((await W("POST", `/jobs/${jobId}/complete`, {})).json, { videoStatus: "READY_FOR_REVIEW" });
    const again = await W("POST", `/jobs/${jobId}/complete`, {});
    assert.strictEqual(again.status, 409);
    assert.strictEqual(again.json.code, "JOB_NOT_ACTIVE");
    await assertNoForeignQueued();
    assert.strictEqual((await W("POST", "/jobs/claim", { workerId: "uji" })).status, 204, "job selesai tidak diklaim ulang");

    const slotWhere = { segment: { videoSourceId: ctx.C } };
    assert.strictEqual(await prisma.questionSlot.count({ where: slotWhere }), 6);
    assert.strictEqual(await prisma.questionVersion.count({ where: { slot: slotWhere } }), 6);
    assert.strictEqual(await prisma.explanationVersion.count({ where: { slot: slotWhere } }), 6);
    const runs2 = await prisma.modelRun.groupBy({ by: ["task"], where: { jobId, attempt: 2 }, _count: { _all: true } });
    assert.deepStrictEqual(
        Object.fromEntries(runs2.map((g) => [g.task, g._count._all])),
        { ASR: 1, SEGMENTATION: 1, QG: 2, AE: 6 },
        "ModelRun tidak terduplikasi oleh kiriman ulang"
    );
    const job = await prisma.processingJob.findUnique({ where: { id: jobId } });
    assert.deepStrictEqual([job.stage, job.attempt], ["DONE", 2]);
});

test("No.2b Permintaan berulang dosen: unggah ganda, terbit ganda, proses ulang ganda → tanpa duplikasi", async () => {
    const dup = await upload(PILOT_VIDEO, { title: "duplikat A" });
    assert.strictEqual(dup.status, 409);
    assert.strictEqual(dup.json.code, "DUPLICATE");
    assert.strictEqual(dup.json.existingVideoId, ctx.A);

    const slot = flatSlots(await review(ctx.C))[0];
    assert.strictEqual((await decide(slot.id, { decision: "APPROVE", checklist: CHECK })).status, 200);
    const p1 = await api("POST", `/api/videos/${ctx.C}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    const p2 = await api("POST", `/api/videos/${ctx.C}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(p1.status, 201);
    assert.strictEqual(p2.status, 200, "terbit ulang tanpa perubahan = idempoten");
    assert.strictEqual(p2.json.publication.id, p1.json.publication.id);
    assert.strictEqual(await prisma.publicationVersion.count({ where: { videoSourceId: ctx.C } }), 1);

    const rp1 = await api("POST", `/api/videos/${ctx.C}/reprocess`, { ...asInstr(), body: { scope: "ALL" } });
    const rp2 = await api("POST", `/api/videos/${ctx.C}/reprocess`, { ...asInstr(), body: { scope: "ALL" } });
    assert.strictEqual(rp1.status, 202);
    assert.strictEqual(rp2.status, 409);
    assert.strictEqual(rp2.json.code, "JOB_ACTIVE");
    const pubBlocked = await api("POST", `/api/videos/${ctx.C}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(pubBlocked.status, 409);
    assert.strictEqual(pubBlocked.json.code, "JOB_ACTIVE");

    // Job proses ulang gagal: generasi & publikasi lama tetap.
    const jid = rp1.json.job.id;
    await claimOwn(jid);
    assert.strictEqual((await W("POST", `/jobs/${jid}/fail`, { stage: "TRANSCRIBING", message: "simulasi gagal" })).json.videoStatus, "PUBLISHED");
    const v = await prisma.videoSource.findUnique({ where: { id: ctx.C } });
    assert.deepStrictEqual([v.status, v.currentGeneration], ["PUBLISHED", 1]);
    assert.strictEqual(await prisma.publicationVersion.count({ where: { videoSourceId: ctx.C } }), 1);
    const jobs = (await api("GET", `/api/videos/${ctx.C}/jobs`, asInstr())).json.items;
    assert.deepStrictEqual(jobs.map((j) => j.stage), ["FAILED", "DONE"]);
    const su = await api("GET", `/api/student/units/${ctx.C}/practice`, asStudent());
    assert.strictEqual(su.status, 200);
    assert.strictEqual(su.json.publicationId, p1.json.publication.id);
});

test("No.2c Worker tidak pernah pulih: setelah WORKER_MAX_ATTEMPTS job FAILED dengan alasan, tidak menggantung", async () => {
    const r = await upload(variant("D"), { title: "[uji LV-026] D — worker mati terus" });
    assert.strictEqual(r.status, 201);
    ctx.D = r.json.video.id;
    const jobId = r.json.job.id;
    for (let a = 1; a <= MAX_ATTEMPTS; a++) {
        const j = await claimOwn(jobId);
        assert.strictEqual(j.attempt, a);
        await makeStale(jobId);
    }
    await assertNoForeignQueued();
    assert.strictEqual((await W("POST", "/jobs/claim", { workerId: "uji" })).status, 204);
    const st = (await api("GET", `/api/videos/${ctx.D}/status`, asInstr())).json;
    assert.strictEqual(st.videoStatus, "FAILED");
    assert.strictEqual(st.job.stage, "FAILED");
    assert.strictEqual(st.job.attempt, MAX_ATTEMPTS);
    assert.match(st.job.errorMessage, /tidak merespons/);
    assert.strictEqual(await prisma.processingJob.count({ where: { videoSourceId: ctx.D } }), 1);
});

// ---------------------------------------------------------------- No.3 & No.4 (video E, worker disimulasikan)

test("No.3 JSON terpotong, opsi kurang, jumlah soal salah: gagal tercatat, respons asli tersimpan, 3 slot pertama lanjut ke AE", async () => {
    const r = await upload(variant("E"), { title: "[uji LV-026] E — payload rekayasa" });
    assert.strictEqual(r.status, 201);
    ctx.E = r.json.video.id;
    ctx.eJob = r.json.job.id;
    ctx.eDuration = r.json.video.durationSec;
    const jobId = ctx.eJob;
    await claimOwn(jobId);
    ctx.eChunks = chunksFor(ctx.eDuration, 8);
    assert.strictEqual((await W("POST", `/jobs/${jobId}/transcript`, { modelRun: RUN("ASR"), chunks: ctx.eChunks })).status, 200);
    const segs = (
        await W("POST", `/jobs/${jobId}/segments`, {
            modelRun: RUN("SEGMENTATION"),
            segments: [1, 2, 3, 4].map((i) => ({ index: i, startChunk: `T00${2 * i - 1}`, endChunk: `T00${2 * i}` })),
        })
    ).json.segments;
    ctx.eSegs = segs;
    await W("POST", `/jobs/${jobId}/heartbeat`, { stage: "GENERATING", progress: 40 });

    // Segmen 1: JSON terpotong → parseStatus failed.
    const q1 = (await W("POST", `/jobs/${jobId}/segments/${segs[0].id}/qg`, { modelRun: RUN("QG"), rawText: TRUNCATED, parseStatus: "failed", slots: [] })).json.slots;
    assert.deepStrictEqual(q1.map((s) => s.status), ["GENERATION_FAILED", "GENERATION_FAILED", "GENERATION_FAILED"]);
    // Segmen 2: terlalu banyak soal (5) → hanya slot 1–3 disimpan.
    const five = [1, 2, 3, 4, 5].map((i) => okSlot("E-s2", i));
    const q2 = (await W("POST", `/jobs/${jobId}/segments/${segs[1].id}/qg`, { modelRun: RUN("QG"), rawText: "RAW-LIMA-SOAL", parseStatus: "parsed", slots: five })).json.slots;
    assert.deepStrictEqual(q2.map((s) => [s.slotIndex, s.status]), [[1, "OK"], [2, "OK"], [3, "OK"]]);
    // Segmen 3: terlalu sedikit (slot 3 tidak dikirim) + opsi kurang (slot 2 tanpa D).
    const noD = okSlot("E-s3", 2);
    delete noD.question.options.D;
    const q3 = (
        await W("POST", `/jobs/${jobId}/segments/${segs[2].id}/qg`, { modelRun: RUN("QG"), rawText: "RAW-KURANG", parseStatus: "parsed", slots: [okSlot("E-s3", 1), noD] })
    ).json.slots;
    assert.deepStrictEqual(q3.map((s) => [s.slotIndex, s.status]), [[1, "OK"], [2, "INVALID_STRUCTURE"], [3, "GENERATION_FAILED"]]);

    // Respons asli tersimpan pada setiap slot & alasan kegagalan tercatat.
    const dbSlots = await prisma.questionSlot.findMany({ where: { segmentId: { in: segs.slice(0, 3).map((s) => s.id) } }, orderBy: [{ segmentId: "asc" }, { slotIndex: "asc" }] });
    assert.strictEqual(dbSlots.length, 9, "selalu tepat 3 slot per segmen");
    for (const sl of dbSlots.filter((s) => s.segmentId === segs[0].id)) {
        assert.strictEqual(sl.rawResponse, TRUNCATED);
        assert.strictEqual(sl.parseStatus, "failed");
        assert.ok(sl.reason);
    }
    const s3 = dbSlots.filter((s) => s.segmentId === segs[2].id);
    assert.match(s3[1].reason, /opsi D/);
    assert.match(s3[2].reason, /tidak dikirim/);
    const hist = (await api("GET", `/api/slots/${q1[0].id}/history`, asInstr())).json;
    assert.strictEqual(hist.qgRawResponse, TRUNCATED, "respons mentah dapat dilihat dosen");
    const s2Stems = (await prisma.questionVersion.findMany({ where: { slotId: { in: q2.map((s) => s.id) } }, orderBy: { slotId: "asc" } })).map((q) => q.stem);
    assert.deepStrictEqual(s2Stems, [1, 2, 3].map((i) => question("E-s2", i).stem), "yang disimpan = 3 soal pertama");

    // AE: slot OK dari 3 slot pertama diterima; slot gagal ditolak.
    ctx.eAe = {
        parseFailed: q2[0].id,
        insufficient: q2[1].id,
        twoDistractors: q2[2].id,
        good: q3[0].id,
        invalidStructure: q3[1].id,
    };
    const aeFailed = { modelRun: RUN("AE"), rawText: '{"schema_version": "ae-0.1", "status": "ok", "principle": "Modus', parseStatus: "failed", explanation: null, failureReason: "JSON AE terpotong" };
    const aeInsuf = { ...aeOk(), explanation: { status: "insufficient_context", principle: null, steps: [], conclusion: null, distractorExplanations: [], evidenceIds: [] } };
    const aeTwo = aeOk({ distractorExplanations: ["B", "C"].map((o) => ({ optionId: o, reason: `${o} keliru.` })) });
    for (const [slotId, body] of [[ctx.eAe.parseFailed, aeFailed], [ctx.eAe.insufficient, aeInsuf], [ctx.eAe.twoDistractors, aeTwo], [ctx.eAe.good, aeOk()]]) {
        const a = await W("POST", `/jobs/${jobId}/slots/${slotId}/ae`, body);
        assert.strictEqual(a.status, 200, JSON.stringify(a.json));
    }
    for (const sid of [q1[0].id, q3[1].id, q3[2].id]) {
        const a = await W("POST", `/jobs/${jobId}/slots/${sid}/ae`, aeOk());
        assert.strictEqual(a.status, 409);
        assert.strictEqual(a.json.code, "SLOT_NOT_OK");
    }
    const evFailed = await prisma.explanationVersion.findFirst({ where: { slotId: ctx.eAe.parseFailed } });
    assert.deepStrictEqual([evFailed.parseStatus, evFailed.status, evFailed.failureReason], ["failed", null, "JSON AE terpotong"]);
    assert.ok(evFailed.rawResponse.startsWith('{"schema_version": "ae-0.1"'), "respons mentah AE tersimpan");
});

test("No.4 AE tidak lengkap / rujukan melewati durasi: paket diblokir dari publikasi", async () => {
    const jobId = ctx.eJob;
    const dur = ctx.eDuration;
    // Rujukan waktu melewati durasi ditolak di transkrip.
    const bad = [...ctx.eChunks, { code: "T009", startSec: dur + 50, endSec: dur + 60, text: "di luar video" }];
    const t = await W("POST", `/jobs/${jobId}/transcript`, { modelRun: RUN("ASR"), chunks: bad });
    assert.strictEqual(t.status, 400);
    assert.ok(t.json.detail.some((d) => /melebihi durasi/.test(d)), JSON.stringify(t.json.detail));
    // Metadata segmen rusak (endSec > durasi) → QG segmen itu ditolak, tidak ada slot.
    const seg4 = ctx.eSegs[3];
    await prisma.videoSegment.update({ where: { id: seg4.id }, data: { endSec: dur + 100 } });
    const q = await W("POST", `/jobs/${jobId}/segments/${seg4.id}/qg`, { modelRun: RUN("QG"), rawText: "RAW", parseStatus: "parsed", slots: [1, 2, 3].map((i) => okSlot("E-s4", i)) });
    assert.strictEqual(q.status, 409);
    assert.strictEqual(q.json.code, "INVALID_SEGMENT_REF");
    assert.strictEqual(await prisma.questionSlot.count({ where: { segmentId: seg4.id } }), 0);
    await prisma.videoSegment.update({ where: { id: seg4.id }, data: { endSec: seg4.endSec } }); // pulihkan metadata asli
    await W("POST", `/jobs/${jobId}/heartbeat`, { stage: "VALIDATING", progress: 95 });
    assert.deepStrictEqual((await W("POST", `/jobs/${jobId}/complete`, {})).json, { videoStatus: "READY_FOR_REVIEW" });

    // Semua slot berpembahasan tidak lengkap / struktur gagal → tidak dapat disetujui walau checklist lengkap.
    for (const [name, sid] of Object.entries({ ...ctx.eAe, good: undefined })) {
        if (!sid) continue;
        const d = await decide(sid, { decision: "APPROVE", checklist: CHECK });
        assert.strictEqual(d.status, 422, `${name}: ${JSON.stringify(d.json)}`);
        assert.strictEqual(d.json.code, "CANNOT_APPROVE");
        assert.ok(d.json.reasons.length > 0);
    }
    const pv = (await api("GET", `/api/videos/${ctx.E}/publish-preview`, asInstr())).json;
    assert.deepStrictEqual(pv.items, []);
    const blocked = await api("POST", `/api/videos/${ctx.E}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(blocked.status, 422);
    assert.strictEqual(blocked.json.code, "NOTHING_TO_PUBLISH");

    // Hanya slot berpembahasan lengkap yang dapat terbit.
    assert.strictEqual((await decide(ctx.eAe.good, { decision: "APPROVE", checklist: CHECK })).status, 200);
    const pub = await api("POST", `/api/videos/${ctx.E}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(pub.status, 201);
    assert.deepStrictEqual(pub.json.publication.items.map((i) => i.slotId), [ctx.eAe.good]);
    const pr = (await api("GET", `/api/student/units/${ctx.E}/practice`, asStudent())).json;
    assert.deepStrictEqual(pr.items.map((i) => i.slotId), [ctx.eAe.good]);
    for (const it of pr.items) assert.ok(it.startSec >= 0 && it.endSec <= dur && it.startSec < it.endSec);
});

// ---------------------------------------------------------------- No.5 (video A hasil worker asli)

test("No.5 Dosen revisi / tolak / setujui: versi & keputusan tersimpan, versi mentah tidak tertimpa", async () => {
    const slots = flatSlots(ctx.aReview);
    const ok = slots.filter((s) => s.status === "OK");
    assert.ok(ok.length >= 4, "video A minimal punya 4 slot OK");
    const [a1, a2, a3, a4] = ok;
    ctx.a = { a1, a2, a3, a4 };
    const h0 = (await api("GET", `/api/slots/${a1.id}/history`, asInstr())).json;
    const v1 = h0.questionVersions[0];
    assert.strictEqual(v1.source, "MODEL_RAW");

    // Revisi soal → versi 2 INSTRUCTOR_EDIT.
    const q = a1.question;
    const edited = await api("PUT", `/api/slots/${a1.id}/question`, {
        ...asInstr(),
        body: { stimulus: q.stimulus, stem: `${q.stem} (direvisi dosen)`, options: q.options, answerKey: q.answerKey, concept: q.concept, cognitiveTarget: q.cognitiveTarget },
    });
    assert.strictEqual(edited.status, 200, JSON.stringify(edited.json));
    assert.deepStrictEqual([edited.json.question.versionNo, edited.json.question.source, edited.json.question.editedBy.id], [2, "INSTRUCTOR_EDIT", ctx.instr.id]);
    const others = ["A", "B", "C", "D"].filter((o) => o !== q.answerKey);
    const mismatch = await api("PUT", `/api/slots/${a1.id}/explanation`, {
        ...asInstr(),
        body: { principle: "P.", steps: [{ order: 1, statement: "L." }], conclusion: "K.", distractorExplanations: [{ optionId: q.answerKey, reason: "x" }, { optionId: others[0], reason: "y" }, { optionId: others[1], reason: "z" }] },
    });
    assert.strictEqual(mismatch.status, 422);
    assert.strictEqual(mismatch.json.code, "DISTRACTOR_MISMATCH");
    const ex = await api("PUT", `/api/slots/${a1.id}/explanation`, {
        ...asInstr(),
        body: { principle: "Prinsip direvisi.", steps: [{ order: 1, statement: "Langkah direvisi." }], conclusion: `Jadi ${q.answerKey}.`, distractorExplanations: others.map((o) => ({ optionId: o, reason: `${o} keliru.` })) },
    });
    assert.strictEqual(ex.status, 200);
    assert.strictEqual(ex.json.explanation.versionNo, 2);

    // Keputusan.
    const noReason = await decide(a2.id, { decision: "NEEDS_REVISION" });
    assert.strictEqual(noReason.status, 422);
    assert.strictEqual(noReason.json.code, "VALIDATION");
    assert.strictEqual((await decide(a2.id, { decision: "NEEDS_REVISION", reason: "Stem ambigu" })).json.reviewStatus, "NEEDS_REVISION");
    assert.strictEqual((await decide(a3.id, { decision: "REJECT", reason: "Tidak sesuai materi" })).json.reviewStatus, "REJECTED");
    const partial = await decide(a1.id, { decision: "APPROVE", checklist: { ...CHECK, key: false } });
    assert.strictEqual(partial.status, 422);
    assert.strictEqual(partial.json.code, "CANNOT_APPROVE");
    const ap1 = await decide(a1.id, { decision: "APPROVE", checklist: CHECK, reviewDurationSec: 30 });
    assert.strictEqual(ap1.json.reviewStatus, "APPROVED");
    const ap4 = await decide(a4.id, { decision: "APPROVE", checklist: CHECK });
    assert.strictEqual(ap4.status, 200, `slot hasil worker tiruan harus dapat disetujui: ${JSON.stringify(ap4.json)}`);

    // Riwayat: versi 1 & respons mentah tetap; keputusan mencatat id versi terbaru.
    const h1 = (await api("GET", `/api/slots/${a1.id}/history`, asInstr())).json;
    assert.deepStrictEqual(h1.questionVersions.map((v) => [v.versionNo, v.source]), [[1, "MODEL_RAW"], [2, "INSTRUCTOR_EDIT"]]);
    assert.deepStrictEqual(h1.questionVersions[0], v1, "versi 1 tidak berubah");
    assert.strictEqual(h1.qgRawResponse, h0.qgRawResponse);
    assert.strictEqual(h1.explanationVersions[0].rawResponse, h0.explanationVersions[0].rawResponse);
    assert.strictEqual(h1.explanationVersions[0].source, "MODEL_RAW");
    const lastDec = h1.decisions.at(-1);
    assert.deepStrictEqual([lastDec.decision, lastDec.questionVersionId, lastDec.explanationVersionId], ["APPROVED", h1.questionVersions[1].id, h1.explanationVersions[1].id]);
    assert.strictEqual(h1.decisions.length, 1, "keputusan gagal (422) tidak disimpan");

    // Penjaga basis data: versi mentah tidak dapat diubah walau lewat Prisma langsung.
    await assert.rejects(prisma.questionVersion.update({ where: { id: v1.id }, data: { stem: "diubah" } }), (e) => e.code === "IMMUTABLE_VERSION");
    await assert.rejects(prisma.questionSlot.update({ where: { id: a1.id }, data: { rawResponse: "x" } }), (e) => e.code === "IMMUTABLE_VERSION");

    const rv = await review(ctx.A);
    assert.deepStrictEqual([rv.summary.approved, rv.summary.needsRevision, rv.summary.rejected], [2, 1, 1]);
    ctx.aReview = rv;
});

// ---------------------------------------------------------------- No.6

test("No.6 Mahasiswa mengakses draf / kunci: ditolak di backend", async () => {
    const A = ctx.A;
    const { a1, a3 } = ctx.a;
    // Belum terbit: tidak ada konten.
    for (const p of [`/api/student/units/${A}`, `/api/student/units/${A}/practice`, `/api/videos/${A}/stream?token=${ctx.tStudent}`]) {
        const r = await api("GET", p, p.includes("?token=") ? {} : asStudent());
        assert.strictEqual(r.status, 404, p);
        assert.strictEqual(r.json.code, "NOT_PUBLISHED", p);
    }
    // Endpoint draf/review dosen: 403 untuk mahasiswa.
    const forbidden = [
        ["GET", `/api/videos/${A}`],
        ["GET", `/api/videos/${A}/review`],
        ["GET", `/api/slots/${a1.id}/history`],
        ["GET", `/api/videos/${A}/publish-preview`],
        ["GET", `/api/videos/${A}/segments/${a1.segmentId}/source`],
        ["PUT", `/api/slots/${a1.id}/question`, { stem: "x", options: { A: "1", B: "2", C: "3", D: "4" }, answerKey: "A" }],
        ["POST", `/api/slots/${a1.id}/decision`, { decision: "APPROVE", checklist: CHECK }],
        ["POST", `/api/videos/${A}/publish`, { chapterId: ctx.chapterId }],
    ];
    for (const [m, p, body] of forbidden) {
        const r = await api(m, p, { ...asStudent(), body });
        assert.strictEqual(r.status, 403, `${m} ${p}`);
        assert.strictEqual(r.json.code, "FORBIDDEN");
    }
    const frame = await prisma.segmentFrame.findFirst({ where: { segment: { videoSourceId: A } } });
    assert.ok(frame, "worker tiruan mengunggah frame");
    assert.strictEqual((await api("GET", `/api/videos/${A}/frames/${frame.id}?token=${ctx.tStudent}`)).status, 403);
    assert.strictEqual((await api("POST", "/api/worker/jobs/claim", { worker: ctx.tStudent, body: { workerId: "x" } })).status, 401);
    assert.strictEqual((await api("GET", `/api/student/units/${A}`, { token: sign(ctx.student, "rahasia-palsu") })).status, 401);

    // Terbit (a1, a4 APPROVED); a2 NEEDS_REVISION, a3 REJECTED, sisanya DRAFT tidak ikut.
    const pub = await api("POST", `/api/videos/${A}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(pub.status, 201);
    ctx.aPub1 = pub.json.publication;
    const pubSlots = ctx.aPub1.items.map((i) => i.slotId).sort((x, y) => x - y);
    assert.deepStrictEqual(pubSlots, [ctx.a.a1.id, ctx.a.a4.id].sort((x, y) => x - y));

    const pr = await api("GET", `/api/student/units/${A}/practice`, asStudent());
    assert.strictEqual(pr.status, 200);
    assert.deepStrictEqual(pr.json.items.map((i) => i.slotId).sort((x, y) => x - y), pubSlots, "hanya soal terbit");
    const text = pr.buf.toString("utf8");
    for (const leak of ["answerKey", "explanation", "principle", "distractor", "rawResponse", "rawText", "schema_version"]) {
        assert.ok(!text.includes(leak), `kunci/pembahasan/mentah bocor: ${leak}`);
    }
    for (const it of pr.json.items) assert.deepStrictEqual(Object.keys(it.options).sort(), ["A", "B", "C", "D"]);
    const viaDraft = await api("POST", `/api/student/units/${A}/practice/attempts`, { ...asStudent(), body: { publicationId: ctx.aPub1.id, answers: [{ slotId: a3.id, choice: "A" }] } });
    assert.strictEqual(viaDraft.status, 422, "jawaban untuk slot draf/ditolak tidak diterima");
    assert.strictEqual(viaDraft.json.code, "VALIDATION");
    // Mahasiswa lain (tidak terdaftar) ditolak.
    for (const p of [`/api/student/units/${A}`, `/api/student/units/${A}/practice`, `/api/student/courses/${ctx.courseId}/units`]) {
        assert.strictEqual((await api("GET", p, { token: ctx.tOther })).status, 403, p);
    }
    assert.strictEqual((await api("GET", `/api/videos/${A}/stream?token=${ctx.tOther}`)).status, 403);
});

// ---------------------------------------------------------------- No.7

test("No.7 Rujukan membuka video: ID video & waktu absolut segmen sesuai metadata", async () => {
    const A = ctx.A;
    const meta = new Map(ctx.aDetail.segments.map((s) => [s.id, s]));
    const slotSeg = new Map(flatSlots(ctx.aReview).map((s) => [s.id, s]));
    for (const sl of flatSlots(ctx.aReview)) {
        const m = meta.get(sl.segmentId);
        assert.deepStrictEqual(sl.reference, { videoId: A, segmentId: m.id, segmentIndex: m.index, startSec: m.startSec, endSec: m.endSec });
    }

    const unit = (await api("GET", `/api/student/units/${A}`, asStudent())).json;
    assert.strictEqual(unit.unit.videoId, A);
    assert.strictEqual(unit.streamPath, `/api/videos/${A}/stream`);
    assert.strictEqual(unit.unit.durationSec, ctx.aDuration);
    for (const s of unit.segments) {
        const m = meta.get(s.segmentId);
        assert.ok(m, `segmen ${s.segmentId} harus segmen video ${A}`);
        assert.deepStrictEqual([s.index, s.startSec, s.endSec], [m.index, m.startSec, m.endSec]);
        assert.ok(s.startSec >= 0 && s.startSec < s.endSec && s.endSec <= ctx.aDuration);
    }
    const pr = (await api("GET", `/api/student/units/${A}/practice`, asStudent())).json;
    for (const it of pr.items) {
        const m = meta.get(slotSeg.get(it.slotId).segmentId);
        assert.deepStrictEqual([it.segmentIndex, it.startSec, it.endSec], [m.index, m.startSec, m.endSec]);
    }
    const at = await api("POST", `/api/student/units/${A}/practice/attempts`, {
        ...asStudent(),
        body: { publicationId: pr.publicationId, answers: pr.items.map((i) => ({ slotId: i.slotId, choice: "A" })) },
    });
    assert.strictEqual(at.status, 201);
    ctx.aAttempt1 = at.json.attempt;
    for (const it of at.json.attempt.items) {
        const m = meta.get(slotSeg.get(it.slotId).segmentId);
        assert.deepStrictEqual(it.segmentRef, { segmentIndex: m.index, startSec: m.startSec, endSec: m.endSec });
    }

    // Stream yang dirujuk = berkas video A yang sama (byte awal identik, ukuran sama), mendukung Range.
    const r = await api("GET", `${unit.streamPath}?token=${ctx.tStudent}`, { headers: { Range: "bytes=0-1023" }, raw: true });
    assert.strictEqual(r.status, 206);
    assert.strictEqual(r.headers.get("content-range"), `bytes 0-1023/${ctx.aSize}`);
    const head = Buffer.alloc(1024);
    const fd = fs.openSync(PILOT_VIDEO, "r");
    fs.readSync(fd, head, 0, 1024, 0);
    fs.closeSync(fd);
    assert.ok(r.buf.equals(head), "byte stream sama dengan berkas sumber");
});

// ---------------------------------------------------------------- No.8

test("No.8 Paket berubah setelah disetujui: kembali ke pemeriksaan; mahasiswa tetap melihat versi terbit sampai terbit ulang", async () => {
    const A = ctx.A;
    const { a1, a4 } = ctx.a;
    const oldStem = (await api("GET", `/api/student/units/${A}/practice`, asStudent())).json.items.find((i) => i.slotId === a4.id).stem;
    const q = a4.question;
    const e = await api("PUT", `/api/slots/${a4.id}/question`, {
        ...asInstr(),
        body: { stimulus: q.stimulus, stem: `${q.stem} (diubah setelah disetujui)`, options: q.options, answerKey: q.answerKey, concept: q.concept, cognitiveTarget: q.cognitiveTarget },
    });
    assert.strictEqual(e.json.reviewStatus, "DRAFT", "suntingan soal APPROVED → DRAFT");
    const others = ["A", "B", "C", "D"].filter((o) => o !== a1.question.answerKey);
    const e2 = await api("PUT", `/api/slots/${a1.id}/explanation`, {
        ...asInstr(),
        body: { principle: "Prinsip v3.", steps: [{ order: 1, statement: "Langkah v3." }], conclusion: "Kesimpulan v3.", distractorExplanations: others.map((o) => ({ optionId: o, reason: `${o} keliru (v3).` })) },
    });
    assert.strictEqual(e2.json.reviewStatus, "DRAFT", "suntingan pembahasan APPROVED → DRAFT");

    const pv = (await api("GET", `/api/videos/${A}/publish-preview`, asInstr())).json;
    assert.strictEqual(pv.changedSinceLastPublication, true);
    assert.deepStrictEqual(pv.items, []);
    assert.ok(pv.warnings.some((w) => w.code === "UNREVIEWED"));
    assert.strictEqual(pv.currentPublication.id, ctx.aPub1.id);
    const stillOld = (await api("GET", `/api/student/units/${A}/practice`, asStudent())).json;
    assert.strictEqual(stillOld.publicationId, ctx.aPub1.id);
    assert.strictEqual(stillOld.items.find((i) => i.slotId === a4.id).stem, oldStem, "mahasiswa tetap melihat versi yang terbit");

    for (const sid of [a1.id, a4.id]) assert.strictEqual((await decide(sid, { decision: "APPROVE", checklist: CHECK })).json.reviewStatus, "APPROVED");
    const pub2 = await api("POST", `/api/videos/${A}/publish`, { ...asInstr(), body: { chapterId: ctx.chapterId } });
    assert.strictEqual(pub2.status, 201);
    assert.notStrictEqual(pub2.json.publication.id, ctx.aPub1.id);
    const pr = (await api("GET", `/api/student/units/${A}/practice`, asStudent())).json;
    assert.strictEqual(pr.publicationId, pub2.json.publication.id);
    assert.strictEqual(pr.items.find((i) => i.slotId === a4.id).stem, `${q.stem} (diubah setelah disetujui)`);
    const latest = (await api("GET", `/api/student/units/${A}/practice/attempts/latest`, asStudent())).json.attempt;
    assert.strictEqual(latest.publicationId, ctx.aPub1.id, "percobaan lama tetap terikat publikasi lamanya");
    assert.strictEqual((await api("GET", `/api/videos/${A}/publications`, asInstr())).json.items.length, 2);
});

// ---------------------------------------------------------------- No.9

test("No.9 Model/adapter dimuat ulang: identitas konfigurasi benar (pytest worker -k loader) + ModelRun tercatat", async () => {
    const r = await H.runWorkerPytest(["qg_worker/tests", "-k", "loader"]);
    console.log(`  pytest worker -k loader: ${r.summary}`);
    assert.strictEqual(r.code, 0, r.output);
    assert.match(r.summary, /\d+ passed/);
    assert.doesNotMatch(r.summary, /failed|error/);
    ctx.pytestLoader = r.summary;

    // Identitas konfigurasi tiap tugas pada video A (worker tiruan asli) tercatat per pemanggilan.
    const runs = await prisma.modelRun.findMany({ where: { jobId: ctx.aJob } });
    const byTask = (t) => runs.filter((x) => x.task === t);
    assert.strictEqual(byTask("ASR").length, 1);
    assert.strictEqual(byTask("SEGMENTATION").length, 1);
    assert.strictEqual(byTask("QG").length, ctx.aStatus.counts.segments);
    assert.strictEqual(byTask("AE").length, ctx.aStatus.counts.slotsOk);
    for (const x of runs) {
        assert.strictEqual(x.mode, "mock");
        assert.strictEqual(x.config.task, x.task);
        assert.strictEqual(x.attempt, 1);
        for (const k of ["checkpoint", "revision", "adapter", "promptVersion", "seed", "precision", "quantization"]) assert.ok(k in x.config, `ModelRun.${k} wajib ada`);
    }
    for (const x of byTask("QG")) assert.strictEqual(x.config.promptVersion, "qg-0.1");
    for (const x of byTask("AE")) assert.strictEqual(x.config.promptVersion, "ae-0.1");
});

// ---------------------------------------------------------------- No.10

test("No.10 Batas segmen tidak valid / transkrip panjang: diperiksa backend (422), kegagalan tersimpan", async () => {
    const r = await upload(variant("G"), { title: "[uji LV-026] G — segmen tidak valid" });
    assert.strictEqual(r.status, 201);
    ctx.G = r.json.video.id;
    const jobId = r.json.job.id;
    await claimOwn(jobId);
    // Transkrip panjang: 1200 potongan (>100 KB) diterima utuh.
    const chunks = chunksFor(r.json.video.durationSec, 1200, 160);
    assert.ok(JSON.stringify(chunks).length > 150 * 1024);
    const t = await W("POST", `/jobs/${jobId}/transcript`, { modelRun: RUN("ASR"), chunks });
    assert.strictEqual(t.status, 200, JSON.stringify(t.json));
    assert.strictEqual(t.json.count, 1200);
    await W("POST", `/jobs/${jobId}/heartbeat`, { stage: "SEGMENTING", progress: 20 });

    const S = (index, startChunk, endChunk) => ({ index, startChunk, endChunk });
    const invalid = {
        "tidak dikenal": [S(1, "T001", "T600"), S(2, "T601", "T9999")],
        "dimulai dari T001": [S(1, "T002", "T600"), S(2, "T601", "T1200")],
        "berakhir di T1200": [S(1, "T001", "T600"), S(2, "T601", "T1100")],
        "melompati": [S(1, "T001", "T500"), S(2, "T601", "T1200")],
        "tumpang tindih": [S(1, "T001", "T700"), S(2, "T601", "T1200")],
        "berurutan": [S(1, "T001", "T600"), S(3, "T601", "T1200")],
        "setelah endChunk": [S(1, "T001", "T600"), S(2, "T1200", "T601")],
    };
    const details = [];
    for (const [kata, segments] of Object.entries(invalid)) {
        const res = await W("POST", `/jobs/${jobId}/segments`, { modelRun: RUN("SEGMENTATION"), segments });
        assert.strictEqual(res.status, 422, kata);
        assert.strictEqual(res.json.code, "INVALID_SEGMENTS");
        assert.ok(res.json.detail.some((d) => d.includes(kata)), `${kata}: ${JSON.stringify(res.json.detail)}`);
        details.push(...res.json.detail);
    }
    assert.strictEqual(await prisma.videoSegment.count({ where: { videoSourceId: ctx.G } }), 0, "tidak ada segmen tidak valid tersimpan");

    // Worker melaporkan kegagalan segmentasi → tersimpan.
    const msg = `Usulan segmen tidak valid setelah 3 percobaan: ${details[0]}`;
    assert.strictEqual((await W("POST", `/jobs/${jobId}/fail`, { stage: "SEGMENTING", message: msg })).json.videoStatus, "FAILED");
    const st = (await api("GET", `/api/videos/${ctx.G}/status`, asInstr())).json;
    assert.deepStrictEqual([st.videoStatus, st.job.failedStage, st.job.errorMessage], ["FAILED", "SEGMENTING", msg]);
    assert.strictEqual(st.steps.find((s) => s.key === "SEGMENTING").state, "failed");
    assert.strictEqual(st.steps.find((s) => s.key === "TRANSCRIBING").state, "done");

    // Sisi worker: segmentasi berjendela untuk transkrip panjang & usulan tidak valid (uji pytest worker).
    const py = await H.runWorkerPytest(["qg_worker/tests/test_qwen_segmenter.py"]);
    console.log(`  pytest worker test_qwen_segmenter.py: ${py.summary}`);
    assert.strictEqual(py.code, 0, py.output);
    ctx.pytestSegmenter = py.summary;
});

// ---------------------------------------------------------------- No.11

test("No.11 Seluruh segmen diproses: status tiap segmen tercatat, kegagalan sebagian tidak ditandai sukses penuh", async () => {
    // Video A (worker tiruan asli; segmen 3 sengaja memakai respons QG terpotong nyata pilot_02).
    const st = ctx.aStatus;
    assert.strictEqual(st.job.stage, "DONE");
    assert.strictEqual(st.videoStatus, "READY_FOR_REVIEW");
    assert.strictEqual(st.counts.segments, 4);
    assert.strictEqual(st.counts.segmentsDone, 4, "semua segmen punya status akhir (tidak ada PENDING)");
    assert.deepStrictEqual(st.segments.map((s) => s.status), ["GENERATED", "GENERATED", "FAILED", "GENERATED"]);
    assert.deepStrictEqual(st.segments.map((s) => [s.okSlots, s.failedSlots]), [[3, 0], [3, 0], [0, 3], [3, 0]]);
    assert.deepStrictEqual([st.counts.slotsTotal, st.counts.slotsOk, st.counts.slotsFailed], [12, 9, 3]);
    assert.ok(st.segments.every((s, i) => s.index === i + 1));
    const seg3 = ctx.aDetail.segments.find((s) => s.index === 3);
    assert.ok(seg3.failureReason, "alasan kegagalan segmen tersimpan");
    assert.ok(ctx.aDetail.okSlotCount < ctx.aDetail.slotCount, "VideoSummary tidak menandai sukses penuh");
    const failedSlots = await prisma.questionSlot.findMany({ where: { segmentId: seg3.id } });
    assert.strictEqual(failedSlots.length, 3);
    assert.ok(failedSlots.every((s) => s.status === "GENERATION_FAILED" && s.parseStatus === "failed" && s.rawResponse.length > 0));
    const firstReview = flatSlots(ctx.aReview);
    assert.ok(firstReview.filter((s) => s.segmentIndex === 3).every((s) => !s.reviewable));

    // Video E: segmen tanpa hasil QG ditandai FAILED saat complete, bukan dianggap berhasil.
    const e = (await api("GET", `/api/videos/${ctx.E}`, asInstr())).json;
    assert.deepStrictEqual(e.segments.map((s) => s.status), ["FAILED", "GENERATED", "GENERATED", "FAILED"]);
    assert.match(e.segments[3].failureReason, /Hasil QG tidak diterima/);
    const er = await review(ctx.E);
    assert.strictEqual(er.summary.failedValidation, 5);
});

// ---------------------------------------------------------------- pembersihan

test("Pembersihan: semua data uji terhapus; video 4 & 5 tidak tersentuh", async () => {
    await srv.stop();
    const ids = await cleanup();
    assert.ok(ids.length >= 6);
    assert.strictEqual(await prisma.videoSource.count({ where: { id: { in: ids } } }), 0);
    assert.strictEqual(await prisma.processingJob.count({ where: { videoSourceId: { in: ids } } }), 0);
    assert.strictEqual(await prisma.publicationVersion.count({ where: { videoSourceId: { in: ids } } }), 0);
    assert.strictEqual(await prisma.practiceAttempt.count({ where: { videoSourceId: { in: ids } } }), 0);
    assert.strictEqual(await prisma.course.count({ where: { id: ctx.courseId } }), 0);
    assert.strictEqual(await prisma.userCourse.count({ where: { courseId: ctx.courseId } }), 0);
    assert.strictEqual(await prisma.processingJob.count({ where: { stage: "QUEUED" } }), 0);
    for (const id of ids) assert.ok(!fs.existsSync(path.join(media.mediaRoot(), "videos", String(id))), `folder media video ${id} terhapus`);
    for (const id of UNTOUCHED_VIDEOS) assert.deepStrictEqual(await fingerprint(id), ctx.before45[id], `video ${id} tidak boleh berubah`);
    ctx.courseId = null;
    ctx.videoIds = [];
});
