/**
 * Layanan video untuk dosen/admin (LV-004, LV-003, LV-016, LV-018, LV-022; ADR-0017 §3, §7).
 * Semua data yang tampil ke pengguna hanya data aktif: segmen generasi aktif dan slot yang tidak superseded (§7.1).
 */
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const { execFile } = require("child_process");
const prisma = require("../prismaClient");
const media = require("./MediaStorage");
const { ApiError } = require("../lib/apiError");
const { checkProbeInfo, ALLOWED_EXT } = require("../lib/videoFormat");
const { MATERIAL_GROUPS, VIDEO_STATUSES, SLOTS_PER_SEGMENT, STATUS_STEPS } = require("../lib/videoEnums");
const {
    OPEN_JOB_STAGES,
    ACTIVE_SLOT_WHERE,
    activeSegmentWhere,
    filterActiveSegments,
    chunksInRange,
    parseReprocessBody,
    generationForNewJob,
} = require("../lib/generation");

// ---------------------------------------------------------------- utilitas

function ffprobe(absPath) {
    // FFmpeg (ffprobe) wajib terpasang dan ada di PATH mesin backend.
    const bin = process.env.FFPROBE_PATH || "ffprobe";
    return new Promise((resolve, reject) => {
        execFile(
            bin,
            ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", absPath],
            { maxBuffer: 10 * 1024 * 1024, timeout: 120000 },
            (err, stdout) => {
                if (err) return reject(err);
                try {
                    resolve(JSON.parse(stdout));
                } catch (e) {
                    reject(e);
                }
            }
        );
    });
}

async function probeVideo(absPath) {
    let info;
    try {
        info = await ffprobe(absPath);
    } catch (e) {
        if (e && e.code === "ENOENT") {
            throw new ApiError(500, "SERVER_CONFIG", "ffprobe tidak ditemukan di server; pasang FFmpeg terlebih dahulu");
        }
        throw new ApiError(400, "UNREADABLE", "Berkas video tidak dapat dibaca (rusak atau format tidak didukung)");
    }
    const r = checkProbeInfo(info);
    if (!r.ok) throw new ApiError(400, r.code, r.message);
    return { durationSec: r.durationSec };
}

function sha256File(absPath) {
    return new Promise((resolve, reject) => {
        const hash = crypto.createHash("sha256");
        fs.createReadStream(absPath)
            .on("error", reject)
            .on("data", (d) => hash.update(d))
            .on("end", () => resolve(hash.digest("hex")));
    });
}

function parsePositiveInt(v) {
    if (v === undefined || v === null || v === "") return null;
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : NaN;
}

function toIso(d) {
    return d ? new Date(d).toISOString() : null;
}

// ---------------------------------------------------------------- akses

/** Filter Prisma untuk video yang boleh dilihat pengguna. ADMIN: semua; INSTRUCTOR: unggahannya sendiri atau course tempat ia terdaftar. */
function accessWhere(user) {
    if (user.role === "ADMIN") return {};
    return {
        OR: [{ uploadedById: user.id }, { course: { enrollments: { some: { userId: user.id } } } }],
    };
}

async function findAccessibleVideo(user, id, include) {
    const videoId = parsePositiveInt(id);
    if (!videoId) throw new ApiError(404, "NOT_FOUND", "Video tidak ditemukan");
    const video = await prisma.videoSource.findUnique({ where: { id: videoId }, include });
    if (!video) throw new ApiError(404, "NOT_FOUND", "Video tidak ditemukan");
    if (user.role !== "ADMIN" && video.uploadedById !== user.id) {
        const enrolled = await prisma.userCourse.findFirst({ where: { userId: user.id, courseId: video.courseId }, select: { id: true } });
        if (!enrolled) throw new ApiError(403, "FORBIDDEN", "Anda tidak memiliki akses ke video ini");
    }
    return video;
}

// ---------------------------------------------------------------- serialisasi

const SUMMARY_INCLUDE = {
    uploadedBy: { select: { id: true, name: true } },
    // Semua generasi dimuat lalu disaring ke generasi aktif (include Prisma tidak dapat merujuk kolom induk).
    segments: { select: { id: true, status: true, generation: true, slots: { where: ACTIVE_SLOT_WHERE, select: { status: true, reviewStatus: true, superseded: true } } } },
};

function toSummary(video) {
    const segments = filterActiveSegments(video.segments || [], video.currentGeneration);
    let slotCount = 0;
    let okSlotCount = 0;
    let reviewedCount = 0;
    for (const s of segments) {
        for (const sl of s.slots || []) {
            slotCount++;
            if (sl.status === "OK") okSlotCount++;
            if (sl.reviewStatus !== "DRAFT") reviewedCount++;
        }
    }
    return {
        id: video.id,
        title: video.title,
        originalFileName: video.originalFileName,
        materialGroup: video.materialGroup,
        courseId: video.courseId,
        chapterId: video.chapterId,
        durationSec: video.durationSec,
        sizeBytes: Number(video.sizeBytes),
        status: video.status,
        segmentCount: segments.length,
        slotCount,
        okSlotCount,
        reviewedCount,
        uploadedBy: video.uploadedBy ? { id: video.uploadedBy.id, name: video.uploadedBy.name } : null,
        createdAt: toIso(video.createdAt),
        updatedAt: toIso(video.updatedAt),
    };
}

function toJobInfo(job) {
    if (!job) return null;
    return {
        id: job.id,
        stage: job.stage,
        progress: job.progress,
        attempt: job.attempt,
        scope: job.scope,
        segmentId: job.segmentId,
        failedStage: job.failedStage,
        errorMessage: job.errorMessage,
        queuedAt: toIso(job.queuedAt),
        startedAt: toIso(job.startedAt),
        finishedAt: toIso(job.finishedAt),
        heartbeatAt: toIso(job.heartbeatAt),
    };
}

function toSegmentInfo(seg) {
    const slots = seg.slots || [];
    return {
        id: seg.id,
        index: seg.index,
        startSec: seg.startSec,
        endSec: seg.endSec,
        status: seg.status,
        okSlots: slots.filter((s) => s.status === "OK").length,
        failedSlots: slots.filter((s) => s.status !== "OK").length,
    };
}

function buildSteps(job) {
    const order = STATUS_STEPS.map((s) => s.key);
    const states = {};
    order.forEach((k) => (states[k] = "waiting"));
    states.RECEIVED = "done";
    if (!job) return STATUS_STEPS.map((s) => ({ ...s, state: states[s.key] }));

    const markBefore = (key, state) => {
        const idx = order.indexOf(key);
        for (let i = 1; i < idx; i++) states[order[i]] = "done";
        states[key] = state;
    };
    if (job.stage === "DONE") {
        order.forEach((k) => (states[k] = "done"));
    } else if (job.stage === "FAILED") {
        const fs = order.includes(job.failedStage) && job.failedStage !== "RECEIVED" ? job.failedStage : "TRANSCRIBING";
        markBefore(fs, "failed");
    } else if (job.stage !== "QUEUED") {
        markBefore(job.stage, "running");
    }
    return STATUS_STEPS.map((s) => ({ key: s.key, label: s.label, state: states[s.key] }));
}

async function latestJob(videoId) {
    return prisma.processingJob.findFirst({ where: { videoSourceId: videoId }, orderBy: { id: "desc" } });
}

// ---------------------------------------------------------------- unggah

async function createVideo({ user, file, body, fileValidationError }) {
    const tmpPath = file ? file.path : null;
    try {
        if (fileValidationError) throw new ApiError(400, fileValidationError.code, fileValidationError.message);
        if (!file) throw new ApiError(400, "VALIDATION", "Berkas video wajib diunggah (field 'video')");

        const title = typeof body.title === "string" ? body.title.trim() : "";
        const courseId = parsePositiveInt(body.courseId);
        const chapterId = parsePositiveInt(body.chapterId);
        const materialGroup = body.materialGroup;
        const fieldErrors = [];
        if (!title) fieldErrors.push("title wajib diisi");
        if (title.length > 255) fieldErrors.push("title maksimal 255 karakter");
        if (!courseId) fieldErrors.push("courseId wajib berupa id course yang valid");
        if (Number.isNaN(chapterId)) fieldErrors.push("chapterId tidak valid");
        if (!MATERIAL_GROUPS.includes(materialGroup)) fieldErrors.push(`materialGroup harus salah satu dari ${MATERIAL_GROUPS.join(", ")}`);
        if (fieldErrors.length) throw new ApiError(400, "VALIDATION", `Isian tidak valid: ${fieldErrors.join("; ")}`);

        if (String(body.permissionConfirmed) !== "true") {
            throw new ApiError(400, "PERMISSION_REQUIRED", "Anda wajib menyatakan memiliki izin untuk menggunakan rekaman ini");
        }

        const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } });
        if (!course) throw new ApiError(400, "VALIDATION", "Course tidak ditemukan");
        if (chapterId) {
            const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { courseId: true, type: true } });
            if (!chapter || chapter.courseId !== courseId) throw new ApiError(400, "VALIDATION", "Chapter tidak ditemukan pada course ini");
            // ADR-0019: video hanya untuk chapter Materi Video.
            if (chapter.type !== "VIDEO") throw new ApiError(400, "CHAPTER_NOT_VIDEO", "Chapter tujuan harus berjenis Materi Video");
        }

        const { durationSec } = await probeVideo(tmpPath);
        const sha256 = await sha256File(tmpPath);

        const existing = await prisma.videoSource.findUnique({ where: { courseId_sha256: { courseId, sha256 } }, select: { id: true } });
        if (existing) {
            throw new ApiError(409, "DUPLICATE", "Video yang sama sudah pernah diunggah pada course ini", { existingVideoId: existing.id });
        }

        const ext = ALLOWED_EXT;
        let movedVideoId = null;
        let result;
        try {
            result = await prisma.$transaction(
                async (tx) => {
                    const video = await tx.videoSource.create({
                        data: {
                            courseId,
                            chapterId: chapterId || null,
                            title,
                            materialGroup,
                            originalFileName: file.originalname,
                            filePath: "",
                            mimeType: file.mimetype,
                            sizeBytes: BigInt(file.size),
                            sha256,
                            durationSec,
                            permissionConfirmed: true,
                            status: "UPLOADED",
                            uploadedById: user.id,
                        },
                    });
                    const job = await tx.processingJob.create({ data: { videoSourceId: video.id, stage: "QUEUED" } });
                    const rel = media.videoSourceRel(video.id, ext);
                    movedVideoId = video.id;
                    await media.moveFile(tmpPath, rel);
                    const updated = await tx.videoSource.update({ where: { id: video.id }, data: { filePath: rel }, include: SUMMARY_INCLUDE });
                    return { video: updated, job };
                },
                { timeout: 120000 }
            );
        } catch (e) {
            // Rollback DB sudah otomatis; bersihkan berkas yang mungkin sudah dipindah.
            if (movedVideoId) await media.removeVideoDir(movedVideoId).catch(() => {});
            if (e && e.code === "P2002") {
                const dup = await prisma.videoSource.findUnique({ where: { courseId_sha256: { courseId, sha256 } }, select: { id: true } });
                throw new ApiError(409, "DUPLICATE", "Video yang sama sudah pernah diunggah pada course ini", { existingVideoId: dup ? dup.id : null });
            }
            throw e;
        }
        return { video: toSummary(result.video), job: { id: result.job.id, stage: result.job.stage } };
    } finally {
        // Tidak ada berkas yatim: hapus berkas sementara bila belum dipindah.
        if (tmpPath) await media.removeFile(tmpPath).catch(() => {});
    }
}

// ---------------------------------------------------------------- daftar & detail

async function listVideos(user, query) {
    const base = { AND: [accessWhere(user)] };
    if (query.courseId !== undefined && query.courseId !== "") {
        const courseId = parsePositiveInt(query.courseId);
        if (!courseId) throw new ApiError(400, "VALIDATION", "courseId tidak valid");
        base.AND.push({ courseId });
    }
    if (query.materialGroup) {
        if (!MATERIAL_GROUPS.includes(query.materialGroup)) throw new ApiError(400, "VALIDATION", "materialGroup tidak valid");
        base.AND.push({ materialGroup: query.materialGroup });
    }
    if (typeof query.q === "string" && query.q.trim()) {
        const q = query.q.trim();
        base.AND.push({ OR: [{ title: { contains: q, mode: "insensitive" } }, { originalFileName: { contains: q, mode: "insensitive" } }] });
    }
    const where = { AND: [...base.AND] };
    if (query.status) {
        if (!VIDEO_STATUSES.includes(query.status)) throw new ApiError(400, "VALIDATION", "status tidak valid");
        where.AND.push({ status: query.status });
    }

    const [videos, grouped] = await Promise.all([
        prisma.videoSource.findMany({ where, include: SUMMARY_INCLUDE, orderBy: { createdAt: "desc" } }),
        // Statistik dihitung tanpa filter status agar angka tab tetap utuh.
        prisma.videoSource.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    ]);
    const c = Object.fromEntries(grouped.map((g) => [g.status, g._count._all]));
    const stats = {
        total: grouped.reduce((a, g) => a + g._count._all, 0),
        published: c.PUBLISHED || 0,
        readyForReview: c.READY_FOR_REVIEW || 0,
        processing: (c.PROCESSING || 0) + (c.UPLOADED || 0),
        failed: c.FAILED || 0,
    };
    return { items: videos.map(toSummary), stats };
}

const SEGMENT_DETAIL_INCLUDE = { slots: { where: ACTIVE_SLOT_WHERE, select: { status: true } } };

async function getVideoDetail(user, id) {
    const video = await findAccessibleVideo(user, id, SUMMARY_INCLUDE);
    const [job, segments] = await Promise.all([
        latestJob(video.id),
        prisma.videoSegment.findMany({ where: activeSegmentWhere(video), include: SEGMENT_DETAIL_INCLUDE, orderBy: { index: "asc" } }),
    ]);
    return {
        ...toSummary(video),
        job: toJobInfo(job),
        segments: segments.map((s) => ({
            ...toSegmentInfo(s),
            topic: s.topic,
            startChunk: s.chunkStart,
            endChunk: s.chunkEnd,
            failureReason: s.failureReason,
        })),
    };
}

async function getStatus(user, id) {
    const video = await findAccessibleVideo(user, id);
    const [job, segments] = await Promise.all([
        latestJob(video.id),
        prisma.videoSegment.findMany({ where: activeSegmentWhere(video), include: SEGMENT_DETAIL_INCLUDE, orderBy: { index: "asc" } }),
    ]);
    const segInfos = segments.map(toSegmentInfo);
    const counts = {
        segments: segInfos.length,
        segmentsDone: segInfos.filter((s) => s.status !== "PENDING").length,
        slotsTotal: segInfos.length * SLOTS_PER_SEGMENT,
        slotsOk: segInfos.reduce((a, s) => a + s.okSlots, 0),
        slotsFailed: segInfos.reduce((a, s) => a + s.failedSlots, 0),
    };
    return {
        videoId: video.id,
        videoStatus: video.status,
        job: toJobInfo(job),
        steps: buildSteps(job),
        counts,
        segments: segInfos,
    };
}

// ---------------------------------------------------------------- sumber segmen (LV-022)

/** Segmen aktif video; selain itu 404. */
async function findActiveSegment(video, segmentId) {
    const sid = parsePositiveInt(segmentId);
    const seg = sid ? await prisma.videoSegment.findUnique({ where: { id: sid } }) : null;
    if (!seg || seg.videoSourceId !== video.id || seg.generation !== video.currentGeneration) {
        throw new ApiError(404, "SEGMENT_NOT_FOUND", "Segmen tidak ditemukan atau bukan segmen aktif video ini");
    }
    return seg;
}

/** Transkrip ASR mentah dan frame satu segmen aktif (hanya-baca). */
async function getSegmentSource(user, id, segmentId) {
    const video = await findAccessibleVideo(user, id);
    const seg = await findActiveSegment(video, segmentId);
    const [chunks, frames] = await Promise.all([
        prisma.transcriptChunk.findMany({
            where: { videoSourceId: video.id, generation: seg.generation },
            select: { code: true, startSec: true, endSec: true, text: true },
        }),
        prisma.segmentFrame.findMany({ where: { segmentId: seg.id }, orderBy: [{ tAbsSec: "asc" }, { code: "asc" }] }),
    ]);
    return {
        segment: { id: seg.id, index: seg.index, startSec: seg.startSec, endSec: seg.endSec, generation: seg.generation },
        chunks: chunksInRange(chunks, seg.chunkStart, seg.chunkEnd),
        frames: frames.map((f) => ({ id: f.id, code: f.code, tAbsSec: f.tAbsSec, width: f.width, height: f.height })),
    };
}

// ---------------------------------------------------------------- proses ulang (LV-018)

/** Job terbuka (QUEUED/berjalan) video ini, bila ada. */
function findOpenJob(client, videoId) {
    return client.processingJob.findFirst({ where: { videoSourceId: videoId, stage: { in: OPEN_JOB_STAGES } }, orderBy: { id: "desc" } });
}

/**
 * Buat job proses ulang. Satu video hanya boleh punya satu job terbuka; dijaga dengan kunci baris video.
 * Status video tidak diubah di sini (ALL → PROCESSING saat diklaim, kecuali PUBLISHED).
 */
async function reprocessVideo(user, id, body) {
    const video = await findAccessibleVideo(user, id);
    const v = parseReprocessBody(body);
    if (!v.ok) throw new ApiError(422, "VALIDATION", "Isian proses ulang tidak valid", { fields: v.fields });

    const job = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM video_sources WHERE id = ${video.id} FOR UPDATE`;
        const fresh = await tx.videoSource.findUnique({ where: { id: video.id } });
        if (await findOpenJob(tx, fresh.id)) {
            throw new ApiError(409, "JOB_ACTIVE", "Masih ada pemrosesan yang berjalan untuk video ini");
        }
        if (v.scope === "SEGMENT") {
            const seg = await tx.videoSegment.findUnique({ where: { id: v.segmentId } });
            if (!seg || seg.videoSourceId !== fresh.id || seg.generation !== fresh.currentGeneration) {
                throw new ApiError(404, "SEGMENT_NOT_FOUND", "Segmen tidak ditemukan atau bukan segmen aktif video ini");
            }
        }
        return tx.processingJob.create({
            data: {
                videoSourceId: fresh.id,
                stage: "QUEUED",
                scope: v.scope,
                segmentId: v.segmentId,
                generation: generationForNewJob(v.scope, fresh.currentGeneration),
                previousVideoStatus: fresh.status,
            },
        });
    });
    return { job: { id: job.id, stage: job.stage, scope: job.scope, segmentId: job.segmentId } };
}

async function listJobs(user, id) {
    const video = await findAccessibleVideo(user, id);
    const jobs = await prisma.processingJob.findMany({ where: { videoSourceId: video.id }, orderBy: { id: "desc" } });
    return {
        items: jobs.map((j) => ({
            id: j.id,
            scope: j.scope,
            segmentId: j.segmentId,
            stage: j.stage,
            attempt: j.attempt,
            failedStage: j.failedStage,
            errorMessage: j.errorMessage,
            queuedAt: toIso(j.queuedAt),
            finishedAt: toIso(j.finishedAt),
        })),
    };
}

// ---------------------------------------------------------------- hapus

async function deleteVideo(user, id) {
    const video = await findAccessibleVideo(user, id, { _count: { select: { publications: true } } });
    if (video.status === "PUBLISHED" || video._count.publications > 0) {
        throw new ApiError(409, "ALREADY_PUBLISHED", "Video yang sudah terbit tidak dapat dihapus");
    }
    await prisma.videoSource.delete({ where: { id: video.id } });
    await media.removeVideoDir(video.id).catch((e) => console.error("Gagal menghapus folder video", video.id, e.message));
}

// ---------------------------------------------------------------- stream & frame

async function getStreamTarget(user, id) {
    const video = await findAccessibleVideo(user, id);
    return { relPath: video.filePath, mimeType: video.mimeType };
}

async function getFrameTarget(user, id, frameId) {
    const video = await findAccessibleVideo(user, id);
    const fid = parsePositiveInt(frameId);
    const frame = fid ? await prisma.segmentFrame.findUnique({ where: { id: fid }, include: { segment: { select: { videoSourceId: true } } } }) : null;
    if (!frame || frame.segment.videoSourceId !== video.id) throw new ApiError(404, "NOT_FOUND", "Frame tidak ditemukan");
    return { relPath: frame.filePath, mimeType: "image/jpeg" };
}

module.exports = {
    probeVideo,
    createVideo,
    listVideos,
    getVideoDetail,
    getStatus,
    deleteVideo,
    getStreamTarget,
    getFrameTarget,
    getSegmentSource,
    reprocessVideo,
    listJobs,
    findOpenJob,
    toJobInfo,
    findAccessibleVideo,
};
