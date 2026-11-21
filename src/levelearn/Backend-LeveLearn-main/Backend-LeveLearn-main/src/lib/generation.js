/**
 * Aturan generasi & percobaan (ADR-0017 §7.1, LV-018). Fungsi murni (diuji unit).
 *
 * - Segmen aktif: `generation = VideoSource.currentGeneration`.
 * - Slot aktif: `superseded = false` (di dalam segmen aktif).
 * - Satu video hanya boleh punya satu job terbuka (QUEUED atau sedang berjalan).
 */
const { ACTIVE_STAGES } = require("./videoEnums");

const JOB_SCOPES = ["ALL", "SEGMENT"];
/** Tahap job yang dianggap "aktif" untuk aturan satu job per video (QUEUED + sedang dipegang worker). */
const OPEN_JOB_STAGES = ["QUEUED", ...ACTIVE_STAGES];

function isOpenJobStage(stage) {
    return OPEN_JOB_STAGES.includes(stage);
}

/** Filter Prisma segmen aktif sebuah video. */
function activeSegmentWhere(video) {
    return { videoSourceId: video.id, generation: video.currentGeneration };
}

/** Filter Prisma slot aktif. */
const ACTIVE_SLOT_WHERE = Object.freeze({ superseded: false });

function isActiveSegment(segment, video) {
    return !!segment && segment.videoSourceId === video.id && segment.generation === video.currentGeneration;
}

function isActiveSlot(slot, segment, video) {
    return !!slot && slot.superseded === false && isActiveSegment(segment, video);
}

/** Saring segmen (dengan slot) yang sudah dimuat menjadi data aktif saja. */
function filterActiveSegments(segments, currentGeneration) {
    return (segments || [])
        .filter((s) => s.generation === currentGeneration)
        .map((s) => (Array.isArray(s.slots) ? { ...s, slots: s.slots.filter((sl) => sl.superseded === false) } : s));
}

/** Nomor urut kode potongan transkrip (T001 → 1). NaN bila format salah. */
function chunkNumber(code) {
    const m = /^T(\d+)$/.exec(String(code || ""));
    return m ? parseInt(m[1], 10) : NaN;
}

/** Potongan transkrip di dalam rentang kode [startCode, endCode] (inklusif), urut menurut nomor. */
function chunksInRange(chunks, startCode, endCode) {
    const lo = chunkNumber(startCode);
    const hi = chunkNumber(endCode);
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
    return (chunks || [])
        .map((c) => ({ c, n: chunkNumber(c.code) }))
        .filter(({ n }) => Number.isFinite(n) && n >= lo && n <= hi)
        .sort((a, b) => a.n - b.n)
        .map(({ c }) => c);
}

/**
 * Validasi body POST /api/videos/:id/reprocess. `scope` juga diterima huruf kecil.
 * @returns {{ ok: true, scope: "ALL"|"SEGMENT", segmentId: number|null } | { ok: false, fields: object }}
 */
function parseReprocessBody(body) {
    const b = body && typeof body === "object" ? body : {};
    const scope = typeof b.scope === "string" ? b.scope.trim().toUpperCase() : "";
    if (!JOB_SCOPES.includes(scope)) return { ok: false, fields: { scope: "scope harus ALL atau SEGMENT" } };
    if (scope === "ALL") return { ok: true, scope, segmentId: null };
    const segmentId = Number(b.segmentId);
    if (!Number.isInteger(segmentId) || segmentId <= 0) return { ok: false, fields: { segmentId: "segmentId wajib diisi untuk scope SEGMENT" } };
    return { ok: true, scope, segmentId };
}

/** Generasi yang ditulis job baru. Proses ulang ALL = currentGeneration + 1; SEGMENT = generasi segmen aktif. */
function generationForNewJob(scope, currentGeneration) {
    return scope === "ALL" ? currentGeneration + 1 : currentGeneration;
}

/** Job ALL yang menulis generasi baru (bukan job unggahan awal yang menulis generasi aktif). */
function isReprocessAll(job, video) {
    return job.scope === "ALL" && job.generation > video.currentGeneration;
}

/** Status video saat job diklaim worker. SEGMENT tidak mengubah status; ALL → PROCESSING kecuali sudah PUBLISHED. */
function videoStatusOnClaim(job, currentStatus) {
    if (job.scope === "SEGMENT") return currentStatus;
    return currentStatus === "PUBLISHED" ? "PUBLISHED" : "PROCESSING";
}

/**
 * Hasil `complete`.
 * @param {object} p
 * @param {object} p.job        { scope, generation, previousVideoStatus }
 * @param {object} p.video      { status, currentGeneration }
 * @param {number} p.okSlots    ALL: slot OK aktif pada generasi job; SEGMENT: slot OK aktif video
 * @returns {{ jobOk: boolean, videoStatus: string, currentGeneration: number }}
 */
function completeOutcome({ job, video, okSlots }) {
    if (job.scope === "SEGMENT") {
        const videoStatus = video.status === "FAILED" && okSlots > 0 ? "READY_FOR_REVIEW" : video.status;
        return { jobOk: true, videoStatus, currentGeneration: video.currentGeneration };
    }
    const wasPublished = video.status === "PUBLISHED" || job.previousVideoStatus === "PUBLISHED";
    if (okSlots > 0) {
        return {
            jobOk: true,
            videoStatus: wasPublished ? "PUBLISHED" : "READY_FOR_REVIEW",
            currentGeneration: Math.max(job.generation, video.currentGeneration),
        };
    }
    // Tidak ada slot OK: generasi baru tidak diaktifkan; generasi lama (bila ada) tetap aktif.
    return { jobOk: false, ...failOutcome({ job, video }) };
}

/** Status video setelah job gagal (fail, reaper, atau complete tanpa slot OK). */
function failOutcome({ job, video }) {
    if (job.scope === "SEGMENT") return { videoStatus: video.status, currentGeneration: video.currentGeneration };
    if (isReprocessAll(job, video)) {
        return { videoStatus: job.previousVideoStatus || video.status, currentGeneration: video.currentGeneration };
    }
    return { videoStatus: video.status === "PUBLISHED" ? "PUBLISHED" : "FAILED", currentGeneration: video.currentGeneration };
}

/** Status segmen dari slot aktifnya. */
function segmentStatusFromSlots(slots) {
    if (!slots || slots.length === 0) return { status: "PENDING", failureReason: null };
    if (slots.some((s) => s.status === "OK")) return { status: "GENERATED", failureReason: null };
    return { status: "FAILED", failureReason: "Tidak ada soal yang lolos validasi pada segmen ini" };
}

module.exports = {
    JOB_SCOPES,
    OPEN_JOB_STAGES,
    ACTIVE_SLOT_WHERE,
    isOpenJobStage,
    activeSegmentWhere,
    isActiveSegment,
    isActiveSlot,
    filterActiveSegments,
    chunkNumber,
    chunksInRange,
    parseReprocessBody,
    generationForNewJob,
    isReprocessAll,
    videoStatusOnClaim,
    completeOutcome,
    failOutcome,
    segmentStatusFromSlots,
};
