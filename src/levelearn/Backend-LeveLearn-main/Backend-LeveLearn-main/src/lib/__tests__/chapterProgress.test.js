// Jalankan: node --test src/lib/__tests__/chapterProgress.test.js
const test = require("node:test");
const assert = require("node:assert");
const { courseProgress, nextCurrentChapter, isVideoChapterComplete, practicePoints } = require("../chapterProgress");

test("progres = chapter selesai / jumlah chapter (bukan level / 10)", () => {
    assert.strictEqual(courseProgress(6, 6), 100);
    assert.strictEqual(courseProgress(3, 6), 50);
    assert.strictEqual(courseProgress(1, 3), 33);
    assert.strictEqual(courseProgress(0, 6), 0);
    assert.strictEqual(courseProgress(2, 0), 0);
    assert.strictEqual(courseProgress(9, 6), 100);
});

test("currentChapter naik lalu melompati chapter yang sudah selesai", () => {
    assert.strictEqual(nextCurrentChapter(1, [1]), 2);
    assert.strictEqual(nextCurrentChapter(1, [1, 2, 4]), 3);
    assert.strictEqual(nextCurrentChapter(1, [3]), 1);            // chapter 1 belum selesai: tidak naik
    assert.strictEqual(nextCurrentChapter(2, new Set([1, 2, 3])), 4);
    assert.strictEqual(nextCurrentChapter(5, [1]), 5);            // tidak pernah turun
    assert.strictEqual(nextCurrentChapter(0, []), 1);
});

test("chapter video selesai bila semua video terbit sudah dikerjakan", () => {
    assert.strictEqual(isVideoChapterComplete([10, 11], [10, 11]), true);
    assert.strictEqual(isVideoChapterComplete([10, 11], [10, 10]), false);
    assert.strictEqual(isVideoChapterComplete([10], [10, 99]), true);
    assert.strictEqual(isVideoChapterComplete([], [10]), false);  // belum ada video terbit
});

test("poin = skor percobaan pertama saja", () => {
    assert.strictEqual(practicePoints(67, true), 67);
    assert.strictEqual(practicePoints(100, false), 0);
    assert.strictEqual(practicePoints(120, true), 100);
    assert.strictEqual(practicePoints(-5, true), 0);
});
