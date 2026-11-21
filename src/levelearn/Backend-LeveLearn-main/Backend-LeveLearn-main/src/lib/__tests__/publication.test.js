const test = require("node:test");
const assert = require("node:assert");
const p = require("../publication");

function slot(id, slotIndex, reviewStatus, { q = id * 10, e = id * 100, wordCount = 50, noExpl = false } = {}) {
    return {
        id,
        slotIndex,
        reviewStatus,
        rawResponse: "RAW-TIDAK-BOLEH-IKUT",
        questions: [{ id: q, stem: `Soal ${id}` }],
        explanations: noExpl ? [] : [{ id: e, wordCount }],
    };
}

const SEGMENTS = [
    { id: 2, index: 2, slots: [slot(4, 1, "APPROVED", { wordCount: 400 })] },
    {
        id: 1,
        index: 1,
        slots: [slot(3, 3, "APPROVED"), slot(1, 1, "APPROVED"), slot(2, 2, "DRAFT"), slot(5, 2, "REJECTED"), slot(6, 2, "NEEDS_REVISION"), slot(7, 3, "APPROVED", { noExpl: true })],
    },
];

test("buildPublicationItems: hanya APPROVED, urut segmen & slot, tanpa respons mentah", () => {
    const items = p.buildPublicationItems(SEGMENTS, 300);
    assert.deepStrictEqual(items.map((i) => i.slotId), [1, 3, 4]);
    assert.deepStrictEqual(items[0], {
        slotId: 1,
        segmentId: 1,
        segmentIndex: 1,
        slotIndex: 1,
        questionVersionId: 10,
        explanationVersionId: 100,
        stem: "Soal 1",
        overLimit: false,
    });
    assert.strictEqual(items[2].overLimit, true);
    for (const it of items) assert.ok(!JSON.stringify(p.toStoredItem(it)).includes("RAW"));
    assert.deepStrictEqual(Object.keys(p.toStoredItem(items[0])).sort(), [
        "explanationVersionId",
        "questionVersionId",
        "segmentId",
        "segmentIndex",
        "slotId",
        "slotIndex",
    ]);
    assert.deepStrictEqual(Object.keys(p.toPreviewItem(items[0])).sort(), [
        "explanationVersionId",
        "questionVersionId",
        "segmentIndex",
        "slotId",
        "slotIndex",
        "stem",
    ]);
});

test("sameItemSet tidak peka urutan tetapi peka versi", () => {
    const a = [
        { slotId: 1, questionVersionId: 10, explanationVersionId: 100 },
        { slotId: 2, questionVersionId: 20, explanationVersionId: 200 },
    ];
    assert.strictEqual(p.sameItemSet(a, [...a].reverse()), true);
    assert.strictEqual(p.sameItemSet(a, [a[0], { ...a[1], questionVersionId: 21 }]), false);
    assert.strictEqual(p.sameItemSet(a, [a[0]]), false);
    assert.strictEqual(p.sameItemSet([], []), true);
});

test("isSamePublication: idempoten bila chapter & item sama", () => {
    const items = [{ slotId: 1, questionVersionId: 10, explanationVersionId: 100 }];
    const latest = { chapterId: 4, items };
    assert.strictEqual(p.isSamePublication(null, 4, items), false);
    assert.strictEqual(p.isSamePublication(latest, 4, items), true);
    assert.strictEqual(p.isSamePublication(latest, 5, items), false);
    assert.strictEqual(p.isSamePublication(latest, 4, [{ ...items[0], explanationVersionId: 101 }]), false);
});

test("changedSince", () => {
    const items = [{ slotId: 1, questionVersionId: 10, explanationVersionId: 100 }];
    assert.strictEqual(p.changedSince(null, items), true);
    assert.strictEqual(p.changedSince(null, []), false);
    assert.strictEqual(p.changedSince({ items }, items), false);
    assert.strictEqual(p.changedSince({ items }, []), true);
});

test("buildWarnings: kode sesuai kondisi", () => {
    const base = { summary: { draft: 0, needsRevision: 0 }, items: [], aeWordLimit: 300, jobActive: false, defaultChapterId: 4, chapterCount: 2 };
    assert.deepStrictEqual(p.buildWarnings(base), []);
    const w = p.buildWarnings({
        ...base,
        summary: { draft: 1, needsRevision: 2 },
        items: [{ overLimit: true }, { overLimit: false }],
        jobActive: true,
        defaultChapterId: null,
    });
    assert.deepStrictEqual(w.map((x) => x.code), ["UNREVIEWED", "NEEDS_REVISION", "OVER_WORD_LIMIT", "JOB_ACTIVE", "NO_CHAPTER"]);
    assert.strictEqual(w[0].message, "1 soal belum diperiksa dan tidak akan terbit");
    assert.deepStrictEqual(p.buildWarnings({ ...base, chapterCount: 0 }).map((x) => x.code), ["NO_CHAPTER"]);
});

test("toPublicationDto", () => {
    const dto = p.toPublicationDto({
        id: 3,
        videoSourceId: 7,
        chapterId: 4,
        items: [{ slotId: 1, segmentId: 2, segmentIndex: 1, slotIndex: 1, questionVersionId: 10, explanationVersionId: 100 }],
        publishedBy: { id: 9, name: "Dosen", password: "x" },
        publishedAt: new Date("2026-11-15T00:00:00Z"),
    });
    assert.deepStrictEqual(dto, {
        id: 3,
        videoId: 7,
        chapterId: 4,
        itemCount: 1,
        items: [{ slotId: 1, segmentId: 2, segmentIndex: 1, slotIndex: 1, questionVersionId: 10, explanationVersionId: 100 }],
        publishedBy: { id: 9, name: "Dosen" },
        publishedAt: "2026-11-15T00:00:00.000Z",
    });
});
