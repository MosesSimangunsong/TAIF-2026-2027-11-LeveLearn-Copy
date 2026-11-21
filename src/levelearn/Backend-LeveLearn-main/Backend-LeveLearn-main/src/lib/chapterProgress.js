/**
 * Aturan progres course dan chapter video (ADR-0019 §5–7). Fungsi murni, diuji unit.
 */

/** Progres course 0–100 = chapter selesai / jumlah chapter (pengganti rumus lama level / 10). */
function courseProgress(completedCount, totalCount) {
    if (!totalCount || totalCount <= 0) return 0;
    const pct = Math.round((Math.max(0, completedCount) / totalCount) * 100);
    return Math.min(100, Math.max(0, pct));
}

/**
 * currentChapter berikutnya: bila chapter saat ini selesai, naik satu, lalu terus melompati chapter yang
 * sudah selesai (chapter video bisa diselesaikan tidak berurutan). Tidak pernah turun.
 * @param {number} current currentChapter saat ini (level, mulai 1)
 * @param {Set<number>|number[]} completedLevels level chapter yang sudah selesai
 */
function nextCurrentChapter(current, completedLevels) {
    const done = completedLevels instanceof Set ? completedLevels : new Set(completedLevels || []);
    let cur = Number.isInteger(current) && current > 0 ? current : 1;
    while (done.has(cur)) cur += 1;
    return cur;
}

/** Chapter video selesai bila ada video terbit dan semuanya sudah dikerjakan latihannya minimal sekali. */
function isVideoChapterComplete(publishedVideoIds, attemptedVideoIds) {
    const published = [...new Set(publishedVideoIds || [])];
    if (published.length === 0) return false;
    const attempted = new Set(attemptedVideoIds || []);
    return published.every((id) => attempted.has(id));
}

/** Poin dari satu kiriman latihan: skor percobaan pertama saja (ADR-0019 §5). */
function practicePoints(score, isFirstAttempt) {
    if (!isFirstAttempt) return 0;
    const s = Math.round(Number(score) || 0);
    return Math.min(100, Math.max(0, s));
}

module.exports = { courseProgress, nextCurrentChapter, isVideoChapterComplete, practicePoints };
