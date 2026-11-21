const test = require("node:test");
const assert = require("node:assert");
const p = require("../practice");

// Item publikasi sengaja tidak urut.
const ITEMS = [
    { slotId: 33, segmentId: 12, segmentIndex: 2, slotIndex: 1, questionVersionId: 303, explanationVersionId: 403 },
    { slotId: 32, segmentId: 11, segmentIndex: 1, slotIndex: 3, questionVersionId: 302, explanationVersionId: 402 },
    { slotId: 31, segmentId: 11, segmentIndex: 1, slotIndex: 1, questionVersionId: 301, explanationVersionId: 401 },
];
const OPTS = { A: "q", B: "¬p", C: "¬q", D: "q → p" };
const Q = new Map([
    [301, { id: 301, stimulus: null, stem: "S1", options: OPTS, answerKey: "A" }],
    [302, { id: 302, stimulus: "stim", stem: "S2", options: OPTS, answerKey: "C" }],
    [303, { id: 303, stimulus: null, stem: "S3", options: OPTS, answerKey: "D" }],
]);
const E = new Map([
    [401, { id: 401, principle: "P1", steps: [{ order: 1, statement: "L" }], conclusion: "K1", distractorExplanations: [{ optionId: "B", reason: "r" }] }],
    [402, { id: 402, principle: "P2", steps: [], conclusion: "K2", distractorExplanations: [] }],
    [403, { id: 403, principle: "P3", steps: [], conclusion: "K3", distractorExplanations: [] }],
]);
const SEG = new Map([
    [11, { id: 11, index: 1, startSec: 0, endSec: 39 }],
    [12, { id: 12, index: 2, startSec: 39, endSec: 80.5 }],
]);

test("urutan item: segmen lalu slot, number mulai 1", () => {
    const o = p.orderPublicationItems(ITEMS);
    assert.deepStrictEqual(o.map((i) => [i.slotId, i.number]), [[31, 1], [32, 2], [33, 3]]);
});

test("item latihan tidak membocorkan kunci/pembahasan", () => {
    const items = p.buildPracticeItems(ITEMS, Q, SEG);
    assert.strictEqual(items.length, 3);
    for (const it of items) {
        assert.deepStrictEqual(Object.keys(it).sort(), ["endSec", "number", "options", "segmentIndex", "slotId", "startSec", "stem", "stimulus"]);
        assert.ok(!JSON.stringify(it).includes("answerKey"));
    }
    assert.deepStrictEqual(items[1], { slotId: 32, number: 2, segmentIndex: 1, startSec: 0, endSec: 39, stimulus: "stim", stem: "S2", options: OPTS });
    assert.strictEqual(items[2].startSec, 39);
});

test("skor = round(correct/total*100)", () => {
    assert.strictEqual(p.scorePercent(9, 11), 82);
    assert.strictEqual(p.scorePercent(1, 3), 33);
    assert.strictEqual(p.scorePercent(2, 3), 67);
    assert.strictEqual(p.scorePercent(0, 0), 0);
    assert.strictEqual(p.scorePercent(1, 8), 13); // 12,5 → 13
});

test("validasi body percobaan", () => {
    assert.ok(p.validateAttemptBody(null).fields.body);
    const r = p.validateAttemptBody({ publicationId: "x", answers: {} });
    assert.ok(r.fields.publicationId && r.fields.answers);
    assert.ok(p.validateAttemptBody({ publicationId: 3, answers: [{ slotId: 31, choice: "E" }] }).fields["answers[0].choice"]);
    assert.ok(p.validateAttemptBody({ publicationId: 3, answers: [{ slotId: 31 }, { slotId: 31, choice: "A" }] }).fields["answers[1].slotId"]);
    const ok = p.validateAttemptBody({ publicationId: 3, answers: [{ slotId: 31, choice: "A" }, { slotId: "32", choice: null }] });
    assert.deepStrictEqual(ok, { ok: true, publicationId: 3, answers: [{ slotId: 31, choice: "A" }, { slotId: 32, choice: null }] });
});

test("penilaian: kunci versi terbit, tidak dijawab = salah, slot asing → galat", () => {
    const g = p.gradeAttempt(ITEMS, [{ slotId: 31, choice: "A" }, { slotId: 32, choice: "B" }], Q);
    assert.strictEqual(g.ok, true);
    assert.strictEqual(g.total, 3);
    assert.strictEqual(g.correct, 1);
    assert.strictEqual(g.score, 33);
    assert.deepStrictEqual(g.rows.map((r) => [r.slotId, r.choice, r.correct]), [[31, "A", true], [32, "B", false], [33, null, false]]);
    assert.strictEqual(g.rows[0].questionVersionId, 301);
    const bad = p.gradeAttempt(ITEMS, [{ slotId: 99, choice: "A" }], Q);
    assert.strictEqual(bad.ok, false);
    assert.ok(bad.fields["answers.slotId.99"]);
    assert.strictEqual(p.gradeAttempt(ITEMS, [], Q).correct, 0);
});

test("AttemptDto: kunci + pembahasan + rujukan segmen setelah kirim", () => {
    const g = p.gradeAttempt(ITEMS, [{ slotId: 31, choice: "A" }], Q);
    const attempt = {
        id: 9,
        publicationVersionId: 3,
        score: g.score,
        correct: g.correct,
        total: g.total,
        submittedAt: new Date("2026-11-15T00:00:00Z"),
        answers: g.rows.map((r) => ({ ...r })),
    };
    const dto = p.toAttemptDto(attempt, ITEMS, Q, E, SEG);
    assert.strictEqual(dto.publicationId, 3);
    assert.strictEqual(dto.submittedAt, "2026-11-15T00:00:00.000Z");
    assert.deepStrictEqual(dto.items[0].explanation, {
        principle: "P1",
        steps: [{ order: 1, statement: "L" }],
        conclusion: "K1",
        distractorExplanations: [{ optionId: "B", reason: "r" }],
    });
    assert.deepStrictEqual(dto.items[0].segmentRef, { segmentIndex: 1, startSec: 0, endSec: 39 });
    assert.strictEqual(dto.items[0].answerKey, "A");
    assert.strictEqual(dto.items[2].choice, null);
    assert.strictEqual(dto.items[2].correct, false);
    assert.strictEqual(dto.items[2].answerKey, "D");
});

test("segmen unit: dirujuk + satu generasi (questionCount 0), urut index", () => {
    const segs = [
        { id: 12, index: 2, startSec: 39, endSec: 80, generation: 1 },
        { id: 13, index: 3, startSec: 80, endSec: 100, generation: 1 },
        { id: 11, index: 1, startSec: 0, endSec: 39, generation: 1 },
        { id: 21, index: 1, startSec: 0, endSec: 50, generation: 2 },
    ];
    assert.deepStrictEqual(p.buildUnitSegments(ITEMS, segs), [
        { segmentId: 11, index: 1, startSec: 0, endSec: 39, questionCount: 2 },
        { segmentId: 12, index: 2, startSec: 39, endSec: 80, questionCount: 1 },
        { segmentId: 13, index: 3, startSec: 80, endSec: 100, questionCount: 0 },
    ]);
});
