/**
 * Poin dan progres yang dihitung backend (ADR-0019).
 * Semua fungsi menerima `tx` (klien transaksi Prisma) agar dipakai di dalam transaksi pemanggil.
 */
const { courseProgress, nextCurrentChapter, isVideoChapterComplete, practicePoints } = require("../lib/chapterProgress");

/**
 * Hitung ulang progres course seorang mahasiswa: progress %, currentChapter, isCompleted.
 * @returns {Promise<{progress:number,currentChapter:number,isCompleted:boolean}|null>} null bila tidak terdaftar
 */
async function recomputeCourseProgress(tx, userId, courseId) {
    const userCourse = await tx.userCourse.findUnique({ where: { userId_courseId: { userId, courseId } } });
    if (!userCourse) return null;
    const chapters = await tx.chapter.findMany({ where: { courseId }, select: { id: true, level: true } });
    const done = await tx.userChapter.findMany({
        where: { userId, isCompleted: true, chapterId: { in: chapters.map((c) => c.id) } },
        select: { chapterId: true },
    });
    const doneIds = new Set(done.map((d) => d.chapterId));
    const completedLevels = new Set(chapters.filter((c) => doneIds.has(c.id)).map((c) => c.level));
    const progress = courseProgress(doneIds.size, chapters.length);
    const currentChapter = nextCurrentChapter(userCourse.currentChapter, completedLevels);
    const isCompleted = chapters.length > 0 && doneIds.size === chapters.length;
    await tx.userCourse.update({
        where: { id: userCourse.id },
        data: {
            progress,
            currentChapter,
            isCompleted,
            ...(isCompleted && !userCourse.isCompleted ? { timeFinished: new Date() } : {}),
        },
    });
    return { progress, currentChapter, isCompleted };
}

async function findOrCreateUserChapter(tx, userId, chapterId) {
    const existing = await tx.userChapter.findFirst({ where: { userId, chapterId }, orderBy: { id: "asc" } });
    if (existing) return existing;
    return tx.userChapter.create({ data: { userId, chapterId, isStarted: true } });
}

/**
 * Hadiah latihan video (STUDENT saja; pemanggil memastikan peran).
 * Dipanggil SETELAH percobaan baru dibuat di transaksi yang sama.
 * @param {object} p
 * @param {number} p.userId
 * @param {{id:number,courseId:number,chapterId:number|null}} p.video
 * @param {number} p.score skor percobaan ini (0–100)
 * @param {boolean} p.firstAttempt percobaan pertama mahasiswa untuk video ini
 */
async function applyPracticeReward(tx, { userId, video, score, firstAttempt }) {
    const pointsAwarded = practicePoints(score, firstAttempt);
    if (pointsAwarded > 0) {
        await tx.user.update({ where: { id: userId }, data: { points: { increment: pointsAwarded } } });
    }
    const reward = { pointsAwarded, firstAttempt, chapterCompleted: false, courseProgress: null };

    const chapter = video.chapterId
        ? await tx.chapter.findUnique({ where: { id: video.chapterId }, select: { id: true, type: true, courseId: true } })
        : null;
    if (!chapter || chapter.type !== "VIDEO") return reward;

    const userChapter = await findOrCreateUserChapter(tx, userId, chapter.id);
    if (!userChapter.isCompleted) {
        const published = await tx.videoSource.findMany({
            where: { chapterId: chapter.id, publications: { some: {} } },
            select: { id: true },
        });
        const ids = published.map((v) => v.id);
        const attempted = ids.length
            ? await tx.practiceAttempt.findMany({
                  where: { userId, videoSourceId: { in: ids } },
                  distinct: ["videoSourceId"],
                  select: { videoSourceId: true },
              })
            : [];
        const complete = isVideoChapterComplete(ids, attempted.map((a) => a.videoSourceId));
        await tx.userChapter.update({
            where: { id: userChapter.id },
            data: complete
                ? { isStarted: true, isCompleted: true, materialDone: true, assessmentDone: true, timeFinished: new Date() }
                : { isStarted: true },
        });
        reward.chapterCompleted = complete;
    }
    const course = await recomputeCourseProgress(tx, userId, chapter.courseId);
    reward.courseProgress = course ? course.progress : null;
    return reward;
}

module.exports = { recomputeCourseProgress, applyPracticeReward };
