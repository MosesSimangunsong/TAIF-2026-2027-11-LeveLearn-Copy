/**
 * API mahasiswa (LV-029, ADR-0017 §8; ADR-0018 opsi 2).
 *
 * - STUDENT hanya untuk course yang ia ikuti (UserCourse). INSTRUCTOR/ADMIN boleh memanggil untuk pratinjau
 *   dengan aturan akses video §3 (findAccessibleVideo).
 * - Konten selalu dari PublicationVersion terbaru (atau publikasi yang dicatat percobaan), memakai id versi soal
 *   & pembahasan yang tercatat di sana. Tidak pernah dari draf, versi lain, atau rawResponse.
 * - Endpoint latihan tidak pernah mengirim answerKey/pembahasan; keduanya hanya ada di AttemptDto (setelah kirim).
 */
const prisma = require("../prismaClient");
const { ApiError } = require("../lib/apiError");
const { findAccessibleVideo } = require("./VideoService");
const { applyPracticeReward } = require("./ProgressService");
const {
    buildPracticeItems,
    validateAttemptBody,
    gradeAttempt,
    toAttemptDto,
    toLastAttempt,
    buildUnitSegments,
} = require("../lib/practice");

const STAFF_ROLES = ["INSTRUCTOR", "ADMIN"];

function parseId(v) {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

function toIso(d) {
    return d ? new Date(d).toISOString() : null;
}

function pubItems(pub) {
    return Array.isArray(pub && pub.items) ? pub.items : [];
}

// ---------------------------------------------------------------- akses

function assertKnownRole(user) {
    if (!user || (user.role !== "STUDENT" && !STAFF_ROLES.includes(user.role))) {
        throw new ApiError(403, "FORBIDDEN", "Peran Anda tidak dapat mengakses fitur ini");
    }
}

async function isEnrolled(userId, courseId) {
    const row = await prisma.userCourse.findFirst({ where: { userId, courseId }, select: { id: true } });
    return !!row;
}

/** Video yang boleh dibuka pengguna lewat API mahasiswa (belum memeriksa publikasi). */
async function findUnitVideo(user, videoIdParam) {
    assertKnownRole(user);
    if (STAFF_ROLES.includes(user.role)) return findAccessibleVideo(user, videoIdParam);
    const videoId = parseId(videoIdParam);
    const video = videoId ? await prisma.videoSource.findUnique({ where: { id: videoId } }) : null;
    if (!video) throw new ApiError(404, "NOT_FOUND", "Unit tidak ditemukan");
    if (!(await isEnrolled(user.id, video.courseId))) {
        throw new ApiError(403, "FORBIDDEN", "Anda tidak terdaftar pada course unit ini");
    }
    return video;
}

const PUB_INCLUDE = { chapter: { select: { id: true, name: true } } };

function latestPublication(videoId) {
    return prisma.publicationVersion.findFirst({ where: { videoSourceId: videoId }, orderBy: { id: "desc" }, include: PUB_INCLUDE });
}

async function requireLatestPublication(video) {
    const pub = await latestPublication(video.id);
    if (!pub) throw new ApiError(404, "NOT_PUBLISHED", "Unit ini belum diterbitkan");
    return pub;
}

// ---------------------------------------------------------------- pemuatan konten versi

async function loadSegmentsById(items) {
    const ids = [...new Set(items.map((it) => it.segmentId).filter(Number.isInteger))];
    const segs = ids.length
        ? await prisma.videoSegment.findMany({ where: { id: { in: ids } }, select: { id: true, index: true, startSec: true, endSec: true, generation: true } })
        : [];
    return new Map(segs.map((s) => [s.id, s]));
}

async function loadQuestions(ids) {
    const uniq = [...new Set(ids.filter(Number.isInteger))];
    const rows = uniq.length
        ? await prisma.questionVersion.findMany({
              where: { id: { in: uniq } },
              select: { id: true, slotId: true, stimulus: true, stem: true, options: true, answerKey: true },
          })
        : [];
    return new Map(rows.map((q) => [q.id, q]));
}

async function loadExplanations(ids) {
    const uniq = [...new Set(ids.filter(Number.isInteger))];
    const rows = uniq.length
        ? await prisma.explanationVersion.findMany({
              where: { id: { in: uniq } },
              select: { id: true, slotId: true, principle: true, steps: true, conclusion: true, distractorExplanations: true },
          })
        : [];
    return new Map(rows.map((e) => [e.id, e]));
}

/** Segmen unit = segmen yang dirujuk item + segmen lain dengan generasi yang sama (ADR-0017 §8). */
async function unitSegments(video, items) {
    const referenced = await loadSegmentsById(items);
    const generations = [...new Set([...referenced.values()].map((s) => s.generation))];
    const segs = generations.length
        ? await prisma.videoSegment.findMany({
              where: { videoSourceId: video.id, generation: { in: generations } },
              select: { id: true, index: true, startSec: true, endSec: true, generation: true },
          })
        : [];
    return buildUnitSegments(items, segs);
}

function chapterRef(pub) {
    return pub.chapter ? { id: pub.chapter.id, name: pub.chapter.name } : null;
}

async function latestAttemptRow(userId, videoId) {
    return prisma.practiceAttempt.findFirst({
        where: { userId, videoSourceId: videoId },
        orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        include: { answers: true },
    });
}

// ---------------------------------------------------------------- endpoint

/** GET /api/student/courses/:courseId/units[?chapterId=] */
async function listUnits(user, courseIdParam, chapterIdParam) {
    assertKnownRole(user);
    const courseId = parseId(courseIdParam);
    const course = courseId ? await prisma.course.findUnique({ where: { id: courseId }, select: { id: true } }) : null;
    if (!course) throw new ApiError(404, "NOT_FOUND", "Course tidak ditemukan");

    const where = { courseId, publications: { some: {} } };
    // ADR-0019: daftar unit per chapter video. Chapter video = chapter publikasi terakhir (disalin ke videoSource.chapterId).
    if (chapterIdParam !== undefined && chapterIdParam !== null && chapterIdParam !== "") {
        const chapterId = parseId(chapterIdParam);
        if (!chapterId) throw new ApiError(400, "VALIDATION", "chapterId tidak valid");
        where.chapterId = chapterId;
    }
    if (user.role === "STUDENT") {
        if (!(await isEnrolled(user.id, courseId))) throw new ApiError(403, "FORBIDDEN", "Anda tidak terdaftar pada course ini");
    } else if (user.role === "INSTRUCTOR") {
        // Aturan akses video §3: unggahan sendiri atau course tempat dosen terdaftar.
        where.OR = [{ uploadedById: user.id }, { course: { enrollments: { some: { userId: user.id } } } }];
    }
    const videos = await prisma.videoSource.findMany({
        where,
        orderBy: { id: "asc" },
        select: {
            id: true,
            title: true,
            materialGroup: true,
            durationSec: true,
            publications: { orderBy: { id: "desc" }, take: 1, include: PUB_INCLUDE },
        },
    });

    const items = [];
    for (const v of videos) {
        const pub = v.publications[0];
        if (!pub) continue;
        const pItems = pubItems(pub);
        const segments = await unitSegments(v, pItems);
        const last = await prisma.practiceAttempt.findFirst({
            where: { userId: user.id, videoSourceId: v.id },
            orderBy: [{ submittedAt: "desc" }, { id: "desc" }],
        });
        items.push({
            videoId: v.id,
            title: v.title,
            materialGroup: v.materialGroup,
            durationSec: v.durationSec,
            segmentCount: segments.length,
            questionCount: pItems.length,
            chapter: chapterRef(pub),
            publicationId: pub.id,
            publishedAt: toIso(pub.publishedAt),
            lastAttempt: toLastAttempt(last),
        });
    }
    return { items };
}

/** GET /api/student/units/:videoId */
async function getUnit(user, videoIdParam) {
    const video = await findUnitVideo(user, videoIdParam);
    const pub = await requireLatestPublication(video);
    const segments = await unitSegments(video, pubItems(pub));
    return {
        unit: {
            videoId: video.id,
            title: video.title,
            materialGroup: video.materialGroup,
            durationSec: video.durationSec,
            courseId: video.courseId,
            chapter: chapterRef(pub),
            publicationId: pub.id,
            publishedAt: toIso(pub.publishedAt),
        },
        segments,
        streamPath: `/api/videos/${video.id}/stream`,
    };
}

/** GET /api/student/units/:videoId/practice — tanpa kunci & pembahasan. */
async function getPractice(user, videoIdParam) {
    const video = await findUnitVideo(user, videoIdParam);
    const pub = await requireLatestPublication(video);
    const items = pubItems(pub);
    const [questions, segments] = await Promise.all([loadQuestions(items.map((it) => it.questionVersionId)), loadSegmentsById(items)]);
    return { publicationId: pub.id, items: buildPracticeItems(items, questions, segments) };
}

async function attemptDto(attempt, pub) {
    const items = pubItems(pub);
    const qIds = [...items.map((it) => it.questionVersionId), ...(attempt.answers || []).map((a) => a.questionVersionId)];
    const eIds = [...items.map((it) => it.explanationVersionId), ...(attempt.answers || []).map((a) => a.explanationVersionId)];
    const [questions, explanations, segments] = await Promise.all([loadQuestions(qIds), loadExplanations(eIds), loadSegmentsById(items)]);
    return toAttemptDto(attempt, items, questions, explanations, segments);
}

/** POST /api/student/units/:videoId/practice/attempts */
async function submitAttempt(user, videoIdParam, body) {
    const video = await findUnitVideo(user, videoIdParam);
    await requireLatestPublication(video);
    const v = validateAttemptBody(body);
    if (!v.ok) throw new ApiError(422, "VALIDATION", "Isian jawaban tidak valid", { fields: v.fields });

    // Publikasi yang dikerjakan boleh bukan yang terbaru (mahasiswa mulai sebelum terbit ulang), asal milik video ini.
    const pub = await prisma.publicationVersion.findFirst({ where: { id: v.publicationId, videoSourceId: video.id } });
    if (!pub) {
        throw new ApiError(422, "VALIDATION", "Publikasi tidak ditemukan pada unit ini", {
            fields: { publicationId: "publicationId harus publikasi milik video ini" },
        });
    }
    const items = pubItems(pub);
    const questions = await loadQuestions(items.map((it) => it.questionVersionId));
    const g = gradeAttempt(items, v.answers, questions);
    if (!g.ok) throw new ApiError(422, "VALIDATION", "Ada jawaban untuk soal yang bukan bagian publikasi ini", { fields: g.fields });

    const isStudent = user.role === "STUDENT";
    const { attempt, reward } = await prisma.$transaction(async (tx) => {
        // Kunci baris pengguna: dua kiriman bersamaan tidak boleh sama-sama dihitung "percobaan pertama".
        if (isStudent) await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
        const prior = await tx.practiceAttempt.count({ where: { userId: user.id, videoSourceId: video.id } });
        const created = await tx.practiceAttempt.create({
            data: {
                userId: user.id,
                videoSourceId: video.id,
                publicationVersionId: pub.id,
                score: g.score,
                correct: g.correct,
                total: g.total,
                answers: {
                    create: g.rows.map((r) => ({
                        slotId: r.slotId,
                        questionVersionId: r.questionVersionId,
                        explanationVersionId: r.explanationVersionId,
                        choice: r.choice,
                        correct: r.correct,
                    })),
                },
            },
            include: { answers: true },
        });
        // ADR-0019: poin & progres hanya untuk mahasiswa; pratinjau dosen/admin tidak mengubah apa pun.
        const r = isStudent
            ? await applyPracticeReward(tx, { userId: user.id, video, score: g.score, firstAttempt: prior === 0 })
            : { pointsAwarded: 0, firstAttempt: prior === 0, chapterCompleted: false, courseProgress: null };
        return { attempt: created, reward: r };
    });
    return { attempt: await attemptDto(attempt, pub), reward };
}

/** GET /api/student/units/:videoId/practice/attempts/latest */
async function getLatestAttempt(user, videoIdParam) {
    const video = await findUnitVideo(user, videoIdParam);
    await requireLatestPublication(video);
    const attempt = await latestAttemptRow(user.id, video.id);
    if (!attempt) throw new ApiError(404, "NO_ATTEMPT", "Belum ada percobaan latihan untuk unit ini");
    const pub = await prisma.publicationVersion.findUnique({ where: { id: attempt.publicationVersionId } });
    return { attempt: await attemptDto(attempt, pub) };
}

/**
 * Stream untuk mahasiswa (ADR-0017 §8): hanya video yang punya publikasi dan course-nya diikuti.
 * Dosen/admin memakai aturan §3 (VideoService.getStreamTarget).
 */
async function getStudentStreamTarget(user, videoIdParam) {
    const video = await findUnitVideo(user, videoIdParam);
    const count = await prisma.publicationVersion.count({ where: { videoSourceId: video.id } });
    if (!count) throw new ApiError(404, "NOT_PUBLISHED", "Unit ini belum diterbitkan");
    return { relPath: video.filePath, mimeType: video.mimeType };
}

module.exports = { listUnits, getUnit, getPractice, submitAttempt, getLatestAttempt, getStudentStreamTarget };
