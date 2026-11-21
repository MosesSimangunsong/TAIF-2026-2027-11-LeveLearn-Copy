/**
 * Layanan untuk worker pemrosesan video (LV-007, LV-010 bagian backend, LV-015, LV-018; ADR-0017 §4, §7).
 *
 * Generasi & percobaan (ADR-0017 §7.1):
 * - job ALL menulis transkrip/segmen/frame/slot pada `job.generation` (unggahan awal = generasi aktif,
 *   proses ulang = currentGeneration + 1). Generasi baru baru aktif saat `complete`.
 * - job SEGMENT memakai ulang transkrip/segmen/frame aktif; QG membuat slot `attemptNo` baru dan menandai
 *   slot aktif lama `superseded` (dicatat `supersededByJobId` agar dapat dipulihkan).
 * - Pembersihan (klaim ulang) hanya menyentuh data milik job itu sendiri.
 */
const prisma = require("../prismaClient");
const media = require("./MediaStorage");
const { ApiError } = require("../lib/apiError");
const { validateSegments } = require("../lib/segmentValidator");
const { countExplanationWords } = require("../lib/wordCount");
const {
    JOB_STAGES,
    ACTIVE_STAGES,
    SLOT_STATUSES,
    COGNITIVE_TARGETS,
    EXPLANATION_STATUSES,
    SLOTS_PER_SEGMENT,
} = require("../lib/videoEnums");
const { chunksInRange, videoStatusOnClaim, completeOutcome, failOutcome, segmentStatusFromSlots } = require("../lib/generation");
const stageTimings = require("../lib/stageTimings");

const OPTION_KEYS = ["A", "B", "C", "D"];
const NO_OK_SLOT_MESSAGE = "Tidak ada soal yang lolos validasi";

function envInt(name, def) {
    const n = parseInt(process.env[name] || "", 10);
    return Number.isFinite(n) && n > 0 ? n : def;
}
const heartbeatTimeoutSec = () => envInt("WORKER_HEARTBEAT_TIMEOUT_SEC", 600);
const maxAttempts = () => envInt("WORKER_MAX_ATTEMPTS", 3);
const aeWordLimit = () => envInt("AE_WORD_LIMIT", 300);

function round2(n) {
    return Math.round(Number(n) * 100) / 100;
}
function isNum(v) {
    return typeof v === "number" && Number.isFinite(v);
}
function parseId(v) {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

// ---------------------------------------------------------------- data milik job

/** Id slot yang dirujuk PublicationVersion video ini (tidak boleh dihapus pembersihan apa pun). */
async function publishedSlotIds(tx, videoId) {
    const pubs = await tx.publicationVersion.findMany({ where: { videoSourceId: videoId }, select: { items: true } });
    const ids = new Set();
    for (const p of pubs) for (const it of Array.isArray(p.items) ? p.items : []) if (it && Number.isInteger(it.slotId)) ids.add(it.slotId);
    return ids;
}

/** Hitung ulang status segmen dari slot aktifnya. */
async function refreshSegmentStatus(tx, segmentId) {
    const slots = await tx.questionSlot.findMany({ where: { segmentId, superseded: false }, select: { status: true } });
    await tx.videoSegment.update({ where: { id: segmentId }, data: segmentStatusFromSlots(slots) });
}

/** Pulihkan slot yang ditandai superseded oleh job SEGMENT ini. */
async function restoreSupersededBy(tx, job) {
    await tx.questionSlot.updateMany({ where: { supersededByJobId: job.id }, data: { superseded: false, supersededByJobId: null } });
}

/**
 * Hapus data turunan percobaan sebelumnya dari job ini (dipanggil saat klaim ulang, attempt > 1).
 * - ALL: transkrip & segmen (cascade frame, slot, versi) pada `job.generation` saja. Segmen yang slotnya sudah
 *   direview atau dirujuk publikasi dipertahankan.
 * - SEGMENT: slot yang dibuat job ini dihapus, lalu slot yang ia tandai superseded dipulihkan.
 * Generasi/percobaan lain tidak tersentuh. Mengembalikan id segmen yang folder frame-nya perlu dihapus.
 */
async function clearJobData(tx, job) {
    const published = await publishedSlotIds(tx, job.videoSourceId);
    const keepSlot = (sl) => published.has(sl.id) || sl.reviewStatus !== "DRAFT";

    if (job.scope === "SEGMENT") {
        const own = await tx.questionSlot.findMany({ where: { jobId: job.id }, select: { id: true, reviewStatus: true } });
        const del = own.filter((sl) => !keepSlot(sl)).map((sl) => sl.id);
        if (del.length) await tx.questionSlot.deleteMany({ where: { id: { in: del } } });
        await restoreSupersededBy(tx, job);
        if (job.segmentId) await refreshSegmentStatus(tx, job.segmentId);
        return { removedSegmentIds: [], keptReviewed: del.length !== own.length };
    }

    const segs = await tx.videoSegment.findMany({
        where: { videoSourceId: job.videoSourceId, generation: job.generation },
        select: { id: true, slots: { select: { id: true, reviewStatus: true } } },
    });
    const removable = segs.filter((s) => !s.slots.some(keepSlot)).map((s) => s.id);
    const keptReviewed = removable.length !== segs.length;
    if (removable.length) await tx.videoSegment.deleteMany({ where: { id: { in: removable } } }); // cascade: frame, slot, versi
    if (!keptReviewed) {
        await tx.transcriptChunk.deleteMany({ where: { videoSourceId: job.videoSourceId, generation: job.generation } });
    }
    return { removedSegmentIds: removable, keptReviewed };
}

/**
 * Efek kegagalan job pada video & slot (fail, reaper, atau complete tanpa slot OK). Dipanggil di dalam transaksi.
 * - ALL proses ulang: generasi lama tetap aktif; status video kembali ke status sebelum job.
 * - SEGMENT: slot baru job ini ditandai superseded (tetap tersimpan sebagai bukti), slot lama dipulihkan.
 */
async function applyFailureEffects(tx, job, video) {
    if (job.scope === "SEGMENT") {
        await restoreSupersededBy(tx, job);
        await tx.questionSlot.updateMany({ where: { jobId: job.id, superseded: false }, data: { superseded: true } });
        if (job.segmentId) await refreshSegmentStatus(tx, job.segmentId);
    }
    const out = failOutcome({ job, video });
    if (out.videoStatus !== video.status) await tx.videoSource.update({ where: { id: video.id }, data: { status: out.videoStatus } });
    return out;
}

// ---------------------------------------------------------------- reaper

/**
 * Pekerjaan aktif dengan heartbeat kedaluwarsa dikembalikan ke QUEUED (attempt + 1)
 * sampai WORKER_MAX_ATTEMPTS, lalu FAILED.
 */
async function reapStaleJobs() {
    const cutoff = new Date(Date.now() - heartbeatTimeoutSec() * 1000);
    const stale = await prisma.processingJob.findMany({
        where: { stage: { in: ACTIVE_STAGES }, OR: [{ heartbeatAt: { lt: cutoff } }, { heartbeatAt: null, startedAt: { lt: cutoff } }] },
        select: { id: true, attempt: true, stage: true, videoSourceId: true, heartbeatAt: true, stageTimings: true },
    });
    let requeued = 0;
    let failed = 0;
    for (const job of stale) {
        // Update bersyarat: hanya bila masih di tahap & heartbeat yang sama (hindari balapan dengan heartbeat baru).
        const guard = { id: job.id, stage: job.stage, heartbeatAt: job.heartbeatAt };
        if (job.attempt < maxAttempts()) {
            const r = await prisma.processingJob.updateMany({
                where: guard,
                data: {
                    stage: "QUEUED",
                    attempt: job.attempt + 1,
                    progress: 0,
                    workerId: null,
                    statusMessage: `Worker tidak merespons di tahap ${job.stage}; dijadwalkan ulang (percobaan ${job.attempt + 1})`,
                    // Tahap yang terputus ditutup pada heartbeat terakhir (LV-027).
                    stageTimings: stageTimings.closeOpen(job.stageTimings, job.heartbeatAt || new Date(), "STALE"),
                    queuedAt: new Date(),
                    startedAt: null,
                    heartbeatAt: null,
                },
            });
            requeued += r.count;
        } else {
            const msg = `Worker tidak merespons di tahap ${job.stage} setelah ${job.attempt} percobaan`;
            const r = await prisma.$transaction(async (tx) => {
                const res = await tx.processingJob.updateMany({
                    where: guard,
                    data: {
                        stage: "FAILED",
                        failedStage: job.stage,
                        errorMessage: msg,
                        finishedAt: new Date(),
                        stageTimings: stageTimings.closeOpen(job.stageTimings, job.heartbeatAt || new Date(), "STALE"),
                    },
                });
                if (res.count) {
                    const full = await tx.processingJob.findUnique({ where: { id: job.id }, include: { videoSource: true } });
                    await applyFailureEffects(tx, full, full.videoSource);
                }
                return res;
            });
            failed += r.count;
        }
    }
    if (requeued || failed) console.log(`[reaper] dikembalikan ke antrean: ${requeued}, gagal: ${failed}`);
    return { requeued, failed };
}

let reaperTimer = null;
function startReaper() {
    if (reaperTimer) return;
    const intervalMs = Math.max(30, Math.min(heartbeatTimeoutSec(), 300)) * 1000;
    reaperTimer = setInterval(() => reapStaleJobs().catch((e) => console.error("[reaper]", e.message)), intervalMs);
    reaperTimer.unref();
}

// ---------------------------------------------------------------- klaim

async function claimJob(workerId) {
    if (typeof workerId !== "string" || !workerId.trim() || workerId.length > 100) {
        throw new ApiError(400, "VALIDATION", "workerId wajib diisi (teks, maks. 100 karakter)");
    }
    await reapStaleJobs();

    const claimed = await prisma.$transaction(
        async (tx) => {
            // Atomik: baris dikunci dan dilewati oleh klaim lain yang bersamaan.
            // Kolom DateTime Prisma = timestamp tanpa zona (UTC), jadi pakai NOW() dalam UTC.
            // Job SEGMENT tidak menjalankan ASR/segmentasi/frame, jadi langsung di tahap GENERATING.
            const rows = await tx.$queryRaw`
                UPDATE "processing_jobs" AS j
                SET "stage" = (CASE WHEN j."scope" = 'SEGMENT'::"JobScope" THEN 'GENERATING' ELSE 'TRANSCRIBING' END)::"JobStage",
                    "workerId" = ${workerId.trim()}, "progress" = 0,
                    "startedAt" = (NOW() AT TIME ZONE 'UTC'), "heartbeatAt" = (NOW() AT TIME ZONE 'UTC'),
                    "updatedAt" = (NOW() AT TIME ZONE 'UTC'),
                    "statusMessage" = NULL, "errorMessage" = NULL, "failedStage" = NULL, "finishedAt" = NULL
                FROM (
                    SELECT "id" FROM "processing_jobs"
                    WHERE "stage" = 'QUEUED'::"JobStage"
                    ORDER BY "queuedAt" ASC, "id" ASC
                    LIMIT 1
                    FOR UPDATE SKIP LOCKED
                ) AS c
                WHERE j."id" = c."id"
                RETURNING j."id"`;
            if (!rows.length) return null;
            const job = await tx.processingJob.findUnique({ where: { id: rows[0].id }, include: { videoSource: true } });
            // Waktu antre (queuedAt → klaim) + awal tahap pertama (LV-027).
            await tx.processingJob.update({
                where: { id: job.id },
                data: {
                    stageTimings: stageTimings.onClaim(job.stageTimings, {
                        attempt: job.attempt,
                        queuedAt: job.queuedAt,
                        claimedAt: job.startedAt || new Date(),
                        initialStage: job.stage,
                    }),
                },
            });
            let removedSegmentIds = [];
            if (job.attempt > 1) ({ removedSegmentIds } = await clearJobData(tx, job));
            const status = videoStatusOnClaim(job, job.videoSource.status);
            const video =
                status !== job.videoSource.status
                    ? await tx.videoSource.update({ where: { id: job.videoSourceId }, data: { status } })
                    : job.videoSource;
            return { job, video, removedSegmentIds };
        },
        { timeout: 30000 }
    );
    if (!claimed) return null;
    const { job, video, removedSegmentIds } = claimed;
    for (const segId of removedSegmentIds) {
        await media.removeDir(`${media.videoDirRel(video.id)}/frames/${segId}`).catch(() => {});
    }
    return {
        job: {
            id: job.id,
            videoId: video.id,
            attempt: job.attempt,
            scope: job.scope,
            segmentId: job.scope === "SEGMENT" ? job.segmentId : null,
            durationSec: video.durationSec,
            title: video.title,
            materialGroup: video.materialGroup,
            videoPath: `/api/worker/jobs/${job.id}/video`,
        },
    };
}

// ---------------------------------------------------------------- bantuan pekerjaan

async function getActiveJob(jobId) {
    const id = parseId(jobId);
    const job = id ? await prisma.processingJob.findUnique({ where: { id }, include: { videoSource: true } }) : null;
    if (!job) throw new ApiError(404, "JOB_NOT_FOUND", "Pekerjaan tidak ditemukan");
    if (!ACTIVE_STAGES.includes(job.stage)) {
        throw new ApiError(409, "JOB_NOT_ACTIVE", `Pekerjaan tidak sedang diproses (tahap ${job.stage})`);
    }
    return job;
}

/** Tahap ASR/segmentasi/frame hanya untuk job ALL (ADR-0017 §7.3). */
function assertScopeAll(job, what) {
    if (job.scope !== "ALL") {
        throw new ApiError(409, "JOB_SCOPE", `Job proses ulang segmen tidak menerima ${what}; gunakan data segmen yang ada (endpoint context)`);
    }
}

async function touch(jobId, data = {}) {
    await prisma.processingJob.update({ where: { id: jobId }, data: { heartbeatAt: new Date(), ...data } });
}

function validateModelRun(modelRun) {
    if (!modelRun || typeof modelRun !== "object" || Array.isArray(modelRun)) {
        throw new ApiError(400, "VALIDATION", "modelRun wajib berupa objek");
    }
    if (modelRun.mode !== undefined && !["mock", "model"].includes(modelRun.mode)) {
        throw new ApiError(400, "VALIDATION", "modelRun.mode harus 'mock' atau 'model'");
    }
    if (modelRun.inputMode !== undefined && modelRun.inputMode !== null && !["T", "V"].includes(modelRun.inputMode)) {
        throw new ApiError(400, "VALIDATION", "modelRun.inputMode harus 'T' atau 'V'");
    }
}

function modelRunData(job, task, modelRun) {
    return {
        jobId: job.id,
        attempt: job.attempt,
        task,
        mode: typeof modelRun.mode === "string" ? modelRun.mode : null,
        config: modelRun,
        durationMs: isNum(modelRun.durationMs) ? Math.round(modelRun.durationMs) : null,
    };
}

// ---------------------------------------------------------------- video & heartbeat

async function getJobVideo(jobId) {
    const job = await getActiveJob(jobId);
    return { relPath: job.videoSource.filePath, mimeType: job.videoSource.mimeType };
}

async function heartbeat(jobId, body) {
    const job = await getActiveJob(jobId);
    const { stage, progress, message } = body || {};
    if (!ACTIVE_STAGES.includes(stage)) {
        throw new ApiError(400, "VALIDATION", `stage harus salah satu dari ${ACTIVE_STAGES.join(", ")}`);
    }
    if (!isNum(progress) || progress < 0 || progress > 100) {
        throw new ApiError(400, "VALIDATION", "progress harus angka 0-100");
    }
    const data = {
        stage,
        progress: Math.round(progress),
        statusMessage: typeof message === "string" ? message.slice(0, 2000) : null,
    };
    const now = new Date();
    const timings = stageTimings.onHeartbeat(job.stageTimings, { currentStage: job.stage, stage, attempt: job.attempt, at: now });
    if (timings) {
        // Pergantian tahap dicatat (LV-027). Bersyarat pada tahap lama agar heartbeat bersamaan tidak mencatat ganda.
        const r = await prisma.processingJob.updateMany({
            where: { id: job.id, stage: job.stage, attempt: job.attempt },
            data: { ...data, heartbeatAt: now, stageTimings: timings },
        });
        if (r.count) return { ok: true };
    }
    await touch(job.id, data);
    return { ok: true };
}

// ---------------------------------------------------------------- transkrip

async function saveTranscript(jobId, body) {
    const job = await getActiveJob(jobId);
    assertScopeAll(job, "transkrip");
    const { modelRun, chunks } = body || {};
    validateModelRun(modelRun);
    if (!Array.isArray(chunks) || chunks.length === 0) throw new ApiError(400, "VALIDATION", "chunks wajib berupa larik tidak kosong");

    const duration = job.videoSource.durationSec;
    const seen = new Set();
    const errors = [];
    chunks.forEach((c, i) => {
        if (!c || typeof c !== "object") return errors.push(`chunks[${i}] tidak valid`);
        if (typeof c.code !== "string" || !/^T\d{3,}$/.test(c.code)) errors.push(`chunks[${i}].code harus berformat T001`);
        else if (seen.has(c.code)) errors.push(`kode ${c.code} ganda`);
        else seen.add(c.code);
        if (!isNum(c.startSec) || !isNum(c.endSec) || c.startSec < 0 || c.endSec < c.startSec) {
            errors.push(`chunks[${i}] (${c.code}): startSec/endSec tidak valid`);
        } else if (c.startSec > duration + 1) {
            errors.push(`chunks[${i}] (${c.code}): startSec melebihi durasi video`);
        }
        if (typeof c.text !== "string") errors.push(`chunks[${i}] (${c.code}): text wajib berupa teks`);
    });
    if (errors.length) throw new ApiError(400, "VALIDATION", "Transkrip tidak valid", { detail: errors.slice(0, 50) });

    // Idempoten: bila transkrip generasi job ini sudah ada, kembalikan jumlah yang ada.
    const genWhere = { videoSourceId: job.videoSourceId, generation: job.generation };
    const existing = await prisma.transcriptChunk.count({ where: genWhere });
    if (existing > 0) {
        await touch(job.id);
        return { count: existing };
    }
    await prisma.$transaction([
        prisma.modelRun.create({ data: modelRunData(job, "ASR", modelRun) }),
        prisma.transcriptChunk.createMany({
            data: chunks.map((c) => ({
                videoSourceId: job.videoSourceId,
                generation: job.generation,
                code: c.code,
                startSec: round2(c.startSec),
                endSec: round2(Math.min(c.endSec, duration + 1)),
                text: c.text,
            })),
            skipDuplicates: true,
        }),
    ]);
    await touch(job.id);
    return { count: await prisma.transcriptChunk.count({ where: genWhere }) };
}

// ---------------------------------------------------------------- segmen

function segmentOut(s) {
    return { id: s.id, index: s.index, startSec: s.startSec, endSec: s.endSec };
}

async function saveSegments(jobId, body) {
    const job = await getActiveJob(jobId);
    assertScopeAll(job, "segmen");
    const { modelRun, segments } = body || {};
    validateModelRun(modelRun);
    const genWhere = { videoSourceId: job.videoSourceId, generation: job.generation };

    const chunks = await prisma.transcriptChunk.findMany({
        where: genWhere,
        select: { code: true, startSec: true, endSec: true },
    });
    const result = validateSegments(chunks, segments, job.videoSource.durationSec);
    if (!result.ok) {
        throw new ApiError(422, "INVALID_SEGMENTS", "Batas segmen tidak valid", { detail: result.errors });
    }

    // Idempoten: segmen yang sudah tersimpan dikembalikan apa adanya.
    const existing = await prisma.videoSegment.findMany({ where: genWhere, orderBy: { index: "asc" } });
    if (existing.length) {
        await touch(job.id);
        return { segments: existing.map(segmentOut) };
    }

    try {
        await prisma.$transaction([
            prisma.modelRun.create({ data: modelRunData(job, "SEGMENTATION", modelRun) }),
            prisma.videoSegment.createMany({
                data: result.segments.map((s) => ({
                    videoSourceId: job.videoSourceId,
                    generation: job.generation,
                    index: s.index,
                    startSec: s.startSec,
                    endSec: s.endSec,
                    topic: s.topic ? String(s.topic).slice(0, 500) : null,
                    chunkStart: s.startChunk,
                    chunkEnd: s.endChunk,
                    status: "PENDING",
                })),
            }),
        ]);
    } catch (e) {
        if (e.code !== "P2002") throw e; // balapan dengan kiriman ulang: pakai yang sudah ada
    }
    await touch(job.id);
    const saved = await prisma.videoSegment.findMany({ where: genWhere, orderBy: { index: "asc" } });
    return { segments: saved.map(segmentOut) };
}

async function getJobSegment(job, segmentId) {
    const id = parseId(segmentId);
    const seg = id ? await prisma.videoSegment.findUnique({ where: { id } }) : null;
    // ALL: hanya segmen generasi job ini; SEGMENT: hanya segmen sasaran job.
    const owned =
        seg &&
        seg.videoSourceId === job.videoSourceId &&
        (job.scope === "SEGMENT" ? seg.id === job.segmentId : seg.generation === job.generation);
    if (!owned) throw new ApiError(404, "SEGMENT_NOT_FOUND", "Segmen tidak ditemukan pada pekerjaan ini");
    // Rujukan segmen selalu dari metadata VideoSegment; pastikan masih sah.
    const d = job.videoSource.durationSec;
    if (!(seg.startSec >= 0 && seg.startSec < seg.endSec && seg.endSec <= d + 0.01)) {
        throw new ApiError(409, "INVALID_SEGMENT_REF", `Rujukan waktu segmen tidak sah (0 ≤ ${seg.startSec} < ${seg.endSec} ≤ ${d})`);
    }
    return seg;
}

// ---------------------------------------------------------------- frame

async function saveFrames(jobId, segmentId, files, rawMeta, fileValidationError) {
    const uploaded = files || [];
    try {
        if (fileValidationError) throw new ApiError(400, fileValidationError.code, fileValidationError.message);
        const job = await getActiveJob(jobId);
        assertScopeAll(job, "frame baru");
        const seg = await getJobSegment(job, segmentId);

        let meta;
        try {
            meta = typeof rawMeta === "string" ? JSON.parse(rawMeta) : rawMeta;
        } catch (e) {
            throw new ApiError(400, "VALIDATION", "meta harus JSON yang valid");
        }
        if (!Array.isArray(meta) || meta.length === 0) throw new ApiError(400, "VALIDATION", "meta wajib berupa larik tidak kosong");

        const byName = new Map(uploaded.map((f) => [f.originalname, f]));
        const errors = [];
        const codes = new Set();
        meta.forEach((m, i) => {
            if (!m || typeof m !== "object") return errors.push(`meta[${i}] tidak valid`);
            if (typeof m.code !== "string" || !/^F\d{3,}$/.test(m.code)) errors.push(`meta[${i}].code harus berformat F001`);
            else if (codes.has(m.code)) errors.push(`kode ${m.code} ganda`);
            else codes.add(m.code);
            if (!isNum(m.tAbsSec) || m.tAbsSec < seg.startSec - 0.01 || m.tAbsSec > seg.endSec + 0.01) {
                errors.push(`meta[${i}] (${m.code}): tAbsSec harus di dalam rentang segmen ${seg.startSec}-${seg.endSec}`);
            }
            if (!Number.isInteger(m.width) || m.width <= 0 || !Number.isInteger(m.height) || m.height <= 0) {
                errors.push(`meta[${i}] (${m.code}): width/height tidak valid`);
            }
            if (typeof m.fileName !== "string" || !byName.has(m.fileName)) errors.push(`meta[${i}] (${m.code}): berkas "${m.fileName}" tidak ikut diunggah`);
        });
        if (errors.length) throw new ApiError(400, "VALIDATION", "Metadata frame tidak valid", { detail: errors.slice(0, 50) });

        // Idempoten per (segmentId, code): berkas ditimpa, baris di-upsert.
        for (const m of meta) {
            const rel = media.frameRel(job.videoSourceId, seg.id, m.code);
            await media.moveFile(byName.get(m.fileName).path, rel);
            await prisma.segmentFrame.upsert({
                where: { segmentId_code: { segmentId: seg.id, code: m.code } },
                create: { segmentId: seg.id, code: m.code, tAbsSec: round2(m.tAbsSec), filePath: rel, width: m.width, height: m.height },
                update: { tAbsSec: round2(m.tAbsSec), filePath: rel, width: m.width, height: m.height },
            });
        }
        await touch(job.id);
        return { count: await prisma.segmentFrame.count({ where: { segmentId: seg.id } }) };
    } finally {
        for (const f of uploaded) await media.removeFile(f.path).catch(() => {});
    }
}

// ---------------------------------------------------------------- QG

/** Validasi ulang struktur soal (pertahanan berlapis). Mengembalikan daftar masalah. */
function validateQuestion(q) {
    const problems = [];
    if (!q || typeof q !== "object") return ["question kosong"];
    if (typeof q.stem !== "string" || !q.stem.trim()) problems.push("stem kosong");
    const opts = q.options;
    if (!opts || typeof opts !== "object" || Array.isArray(opts)) {
        problems.push("options tidak berbentuk objek A-D");
    } else {
        const values = [];
        for (const k of OPTION_KEYS) {
            if (typeof opts[k] !== "string" || !opts[k].trim()) problems.push(`opsi ${k} kosong/tidak ada`);
            else values.push(opts[k].trim().toLowerCase());
        }
        const extra = Object.keys(opts).filter((k) => !OPTION_KEYS.includes(k));
        if (extra.length) problems.push(`opsi tidak dikenal: ${extra.join(", ")}`);
        if (new Set(values).size !== values.length) problems.push("opsi tidak unik");
    }
    if (!OPTION_KEYS.includes(q.answerKey)) problems.push("answerKey harus A-D");
    return problems;
}

function slotOut(s) {
    return { id: s.id, slotIndex: s.slotIndex, status: s.status };
}

async function saveQg(jobId, segmentId, body) {
    const job = await getActiveJob(jobId);
    const seg = await getJobSegment(job, segmentId);
    const { modelRun, rawText, parseStatus, slots } = body || {};
    validateModelRun(modelRun);
    if (typeof rawText !== "string") throw new ApiError(400, "VALIDATION", "rawText wajib berupa teks");
    if (!["parsed", "failed"].includes(parseStatus)) throw new ApiError(400, "VALIDATION", "parseStatus harus 'parsed' atau 'failed'");
    if (slots !== undefined && slots !== null && !Array.isArray(slots)) throw new ApiError(400, "VALIDATION", "slots harus berupa larik");
    for (const s of slots || []) {
        if (!s || typeof s !== "object" || !Number.isInteger(s.slotIndex)) throw new ApiError(400, "VALIDATION", "setiap slot wajib memiliki slotIndex bilangan bulat");
        if (!SLOT_STATUSES.includes(s.status)) throw new ApiError(400, "VALIDATION", `status slot ${s.slotIndex} harus salah satu dari ${SLOT_STATUSES.join(", ")}`);
    }

    // Idempoten: slot milik job ini untuk segmen ini sudah ada → kembalikan tanpa menulis ulang.
    // ALL: segmen generasi job hanya diisi job ini. SEGMENT: per job (slot percobaan baru).
    const ownWhere = job.scope === "SEGMENT" ? { segmentId: seg.id, jobId: job.id } : { segmentId: seg.id };
    const existing = await prisma.questionSlot.findMany({ where: ownWhere, orderBy: { slotIndex: "asc" } });
    if (existing.length) {
        await touch(job.id);
        return { slots: existing.map(slotOut) };
    }

    const plans = [];
    for (let idx = 1; idx <= SLOTS_PER_SEGMENT; idx++) {
        const sent = (slots || []).find((s) => s.slotIndex === idx);
        let status;
        let reason = null;
        let question = null;
        if (!sent) {
            status = "GENERATION_FAILED";
            reason = "Slot tidak dikirim worker";
        } else if (sent.status === "OK" && parseStatus === "failed") {
            status = "GENERATION_FAILED";
            reason = "parseStatus failed";
        } else if (sent.status === "OK") {
            const problems = validateQuestion(sent.question);
            if (problems.length) {
                status = "INVALID_STRUCTURE";
                reason = `Validasi backend: ${problems.join("; ")}`;
            } else {
                status = "OK";
                question = sent.question;
            }
        } else {
            status = sent.status;
            reason = typeof sent.reason === "string" ? sent.reason : null;
        }
        plans.push({ idx, status, reason, question });
    }

    try {
        await prisma.$transaction(async (tx) => {
            let attemptNo = 1;
            if (job.scope === "SEGMENT") {
                // Kunci segmen agar penandaan superseded + attemptNo baru tidak balapan dengan kiriman ganda.
                await tx.$queryRaw`SELECT id FROM video_segments WHERE id = ${seg.id} FOR UPDATE`;
                if (await tx.questionSlot.count({ where: ownWhere })) return;
                const agg = await tx.questionSlot.aggregate({ where: { segmentId: seg.id }, _max: { attemptNo: true } });
                attemptNo = (agg._max.attemptNo || 0) + 1;
                // Slot aktif lama tetap tersimpan, hanya ditandai superseded (ADR-0017 §7.2).
                await tx.questionSlot.updateMany({
                    where: { segmentId: seg.id, superseded: false },
                    data: { superseded: true, supersededByJobId: job.id },
                });
            }
            const run = await tx.modelRun.create({ data: modelRunData(job, "QG", modelRun) });
            for (const p of plans) {
                const slot = await tx.questionSlot.create({
                    data: {
                        segmentId: seg.id,
                        slotIndex: p.idx,
                        attemptNo,
                        jobId: job.id,
                        modelRunId: run.id,
                        status: p.status,
                        reason: p.reason,
                        parseStatus,
                        rawResponse: rawText,
                    },
                });
                if (p.question) {
                    const q = p.question;
                    await tx.questionVersion.create({
                        data: {
                            slotId: slot.id,
                            versionNo: 1,
                            source: "MODEL_RAW",
                            qid: typeof q.qid === "string" ? q.qid : null,
                            stimulus: typeof q.stimulus === "string" ? q.stimulus : null,
                            stem: q.stem,
                            options: { A: q.options.A, B: q.options.B, C: q.options.C, D: q.options.D },
                            answerKey: q.answerKey,
                            concept: typeof q.concept === "string" ? q.concept : null,
                            cognitiveTarget: COGNITIVE_TARGETS.includes(q.cognitiveTarget) ? q.cognitiveTarget : null,
                            evidenceIds: Array.isArray(q.evidenceIds) ? q.evidenceIds.filter((e) => typeof e === "string") : [],
                        },
                    });
                }
            }
            const okCount = plans.filter((p) => p.status === "OK").length;
            await tx.videoSegment.update({
                where: { id: seg.id },
                data: okCount
                    ? { status: "GENERATED", failureReason: null }
                    : { status: "FAILED", failureReason: "Tidak ada soal yang lolos validasi pada segmen ini" },
            });
        });
    } catch (e) {
        if (e.code !== "P2002") throw e; // kiriman ganda bersamaan
    }
    await touch(job.id);
    const saved = await prisma.questionSlot.findMany({ where: ownWhere, orderBy: [{ attemptNo: "desc" }, { slotIndex: "asc" }], take: SLOTS_PER_SEGMENT });
    saved.sort((a, b) => a.slotIndex - b.slotIndex);
    return { slots: saved.map(slotOut) };
}

// ---------------------------------------------------------------- AE

function aeOut(ev) {
    return { explanationVersionId: ev.id, wordCount: ev.wordCount, overLimit: ev.overLimit };
}

async function saveAe(jobId, slotId, body) {
    const job = await getActiveJob(jobId);
    const id = parseId(slotId);
    const slot = id ? await prisma.questionSlot.findUnique({ where: { id }, include: { segment: true } }) : null;
    // ALL: slot pada segmen generasi job; SEGMENT: slot yang dibuat job ini.
    const owned =
        slot &&
        slot.segment.videoSourceId === job.videoSourceId &&
        (job.scope === "SEGMENT" ? slot.jobId === job.id : slot.segment.generation === job.generation);
    if (!owned) throw new ApiError(404, "SLOT_NOT_FOUND", "Slot tidak ditemukan pada pekerjaan ini");
    if (slot.status !== "OK") throw new ApiError(409, "SLOT_NOT_OK", `Pembahasan hanya diterima untuk slot berstatus OK (status: ${slot.status})`);

    const existing = await prisma.explanationVersion.findUnique({ where: { slotId_versionNo: { slotId: slot.id, versionNo: 1 } } });
    if (existing) {
        await touch(job.id);
        return aeOut(existing);
    }

    const { modelRun, rawText, parseStatus, explanation, failureReason } = body || {};
    validateModelRun(modelRun);
    if (typeof rawText !== "string") throw new ApiError(400, "VALIDATION", "rawText wajib berupa teks");
    if (!["parsed", "failed"].includes(parseStatus)) throw new ApiError(400, "VALIDATION", "parseStatus harus 'parsed' atau 'failed'");

    let data;
    if (parseStatus === "failed" || explanation === null || explanation === undefined) {
        data = {
            status: null,
            failureReason: typeof failureReason === "string" && failureReason ? failureReason : "Respons AE tidak dapat di-parse",
            wordCount: 0,
            overLimit: false,
        };
    } else {
        if (typeof explanation !== "object" || Array.isArray(explanation)) throw new ApiError(400, "VALIDATION", "explanation harus berupa objek");
        if (!EXPLANATION_STATUSES.includes(explanation.status)) {
            throw new ApiError(400, "VALIDATION", `explanation.status harus salah satu dari ${EXPLANATION_STATUSES.join(", ")}`);
        }
        const wordCount = countExplanationWords(explanation);
        data = {
            status: explanation.status,
            principle: typeof explanation.principle === "string" ? explanation.principle : null,
            steps: Array.isArray(explanation.steps) ? explanation.steps : [],
            conclusion: typeof explanation.conclusion === "string" ? explanation.conclusion : null,
            distractorExplanations: Array.isArray(explanation.distractorExplanations) ? explanation.distractorExplanations : [],
            evidenceIds: Array.isArray(explanation.evidenceIds) ? explanation.evidenceIds.filter((e) => typeof e === "string") : [],
            failureReason: typeof failureReason === "string" ? failureReason : null,
            wordCount,
            overLimit: wordCount > aeWordLimit(),
        };
    }

    let ev;
    try {
        ev = await prisma.$transaction(async (tx) => {
            const run = await tx.modelRun.create({ data: modelRunData(job, "AE", modelRun) });
            return tx.explanationVersion.create({
                data: { slotId: slot.id, versionNo: 1, source: "MODEL_RAW", modelRunId: run.id, rawResponse: rawText, parseStatus, ...data },
            });
        });
    } catch (e) {
        if (e.code !== "P2002") throw e;
        ev = await prisma.explanationVersion.findUnique({ where: { slotId_versionNo: { slotId: slot.id, versionNo: 1 } } });
    }
    await touch(job.id);
    return aeOut(ev);
}

// ---------------------------------------------------------------- konteks segmen (job SEGMENT, ADR-0017 §7.3)

async function getSegmentContext(jobId, segmentId) {
    const job = await getActiveJob(jobId);
    const seg = await getJobSegment(job, segmentId);
    const [chunks, frames] = await Promise.all([
        prisma.transcriptChunk.findMany({
            where: { videoSourceId: job.videoSourceId, generation: seg.generation },
            select: { code: true, startSec: true, endSec: true, text: true },
        }),
        prisma.segmentFrame.findMany({ where: { segmentId: seg.id }, orderBy: [{ tAbsSec: "asc" }, { code: "asc" }] }),
    ]);
    await touch(job.id);
    return {
        segment: segmentOut(seg),
        chunks: chunksInRange(chunks, seg.chunkStart, seg.chunkEnd),
        frames: frames.map((f) => ({
            code: f.code,
            tAbsSec: f.tAbsSec,
            width: f.width,
            height: f.height,
            path: `/api/worker/jobs/${job.id}/frames/${f.id}`,
        })),
    };
}

async function getJobFrame(jobId, frameId) {
    const job = await getActiveJob(jobId);
    const id = parseId(frameId);
    const frame = id ? await prisma.segmentFrame.findUnique({ where: { id }, include: { segment: true } }) : null;
    const owned =
        frame &&
        frame.segment.videoSourceId === job.videoSourceId &&
        (job.scope === "SEGMENT" ? frame.segmentId === job.segmentId : frame.segment.generation === job.generation);
    if (!owned) throw new ApiError(404, "FRAME_NOT_FOUND", "Frame tidak ditemukan pada pekerjaan ini");
    return { relPath: frame.filePath, mimeType: "image/jpeg" };
}

// ---------------------------------------------------------------- selesai / gagal

async function completeJob(jobId) {
    const job = await getActiveJob(jobId);
    const now = new Date();
    return prisma.$transaction(async (tx) => {
        // Kunci baris video agar pergantian generasi tidak balapan dengan terbit/proses ulang.
        await tx.$queryRaw`SELECT id FROM video_sources WHERE id = ${job.videoSourceId} FOR UPDATE`;
        const video = await tx.videoSource.findUnique({ where: { id: job.videoSourceId } });
        let okSlots;
        if (job.scope === "SEGMENT") {
            okSlots = await tx.questionSlot.count({
                where: { status: "OK", superseded: false, segment: { videoSourceId: video.id, generation: video.currentGeneration } },
            });
        } else {
            // Segmen generasi job yang tidak pernah menerima hasil QG dianggap gagal (kegagalan sebagian tetap terlihat).
            await tx.videoSegment.updateMany({
                where: { videoSourceId: video.id, generation: job.generation, status: "PENDING" },
                data: { status: "FAILED", failureReason: "Hasil QG tidak diterima untuk segmen ini" },
            });
            okSlots = await tx.questionSlot.count({
                where: { status: "OK", superseded: false, segment: { videoSourceId: video.id, generation: job.generation } },
            });
        }
        const out = completeOutcome({ job, video, okSlots });
        if (out.jobOk) {
            await tx.processingJob.update({
                where: { id: job.id },
                data: {
                    stage: "DONE",
                    progress: 100,
                    heartbeatAt: now,
                    finishedAt: now,
                    statusMessage: null,
                    stageTimings: stageTimings.closeOpen(job.stageTimings, now, "DONE"),
                },
            });
            if (out.videoStatus !== video.status || out.currentGeneration !== video.currentGeneration) {
                await tx.videoSource.update({
                    where: { id: video.id },
                    data: { status: out.videoStatus, currentGeneration: out.currentGeneration },
                });
            }
            return { videoStatus: out.videoStatus };
        }
        await tx.processingJob.update({
            where: { id: job.id },
            data: {
                stage: "FAILED",
                failedStage: "VALIDATING",
                errorMessage: NO_OK_SLOT_MESSAGE,
                heartbeatAt: now,
                finishedAt: now,
                stageTimings: stageTimings.closeOpen(job.stageTimings, now, "FAILED"),
            },
        });
        const failed = await applyFailureEffects(tx, job, video);
        return { videoStatus: failed.videoStatus };
    });
}

async function failJob(jobId, body) {
    const job = await getActiveJob(jobId);
    const { stage, message } = body || {};
    if (!JOB_STAGES.includes(stage)) throw new ApiError(400, "VALIDATION", `stage harus salah satu dari ${JOB_STAGES.join(", ")}`);
    if (typeof message !== "string" || !message.trim()) throw new ApiError(400, "VALIDATION", "message wajib diisi");
    const now = new Date();
    return prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM video_sources WHERE id = ${job.videoSourceId} FOR UPDATE`;
        const video = await tx.videoSource.findUnique({ where: { id: job.videoSourceId } });
        await tx.processingJob.update({
            where: { id: job.id },
            data: {
                stage: "FAILED",
                failedStage: stage,
                errorMessage: message.slice(0, 5000),
                heartbeatAt: now,
                finishedAt: now,
                stageTimings: stageTimings.closeOpen(job.stageTimings, now, "FAILED"),
            },
        });
        const out = await applyFailureEffects(tx, job, video);
        return { videoStatus: out.videoStatus };
    });
}

module.exports = {
    reapStaleJobs,
    startReaper,
    claimJob,
    getJobVideo,
    heartbeat,
    saveTranscript,
    saveSegments,
    saveFrames,
    getSegmentContext,
    getJobFrame,
    saveQg,
    saveAe,
    completeJob,
    failJob,
    validateQuestion,
    clearJobData,
};
