const test = require("node:test");
const assert = require("node:assert");
const g = require("../generation");

test("filterActiveSegments: hanya generasi aktif dan slot tidak superseded", () => {
    const segs = [
        { id: 1, generation: 1, slots: [{ id: 10, superseded: false }] },
        { id: 2, generation: 2, slots: [{ id: 20, superseded: true }, { id: 21, superseded: false }] },
    ];
    const out = g.filterActiveSegments(segs, 2);
    assert.deepStrictEqual(out.map((s) => s.id), [2]);
    assert.deepStrictEqual(out[0].slots.map((s) => s.id), [21]);
    assert.deepStrictEqual(g.filterActiveSegments(segs, 1)[0].slots.map((s) => s.id), [10]);
});

test("isActiveSlot memeriksa video, generasi, dan superseded", () => {
    const video = { id: 7, currentGeneration: 2 };
    const seg = { videoSourceId: 7, generation: 2 };
    assert.strictEqual(g.isActiveSlot({ superseded: false }, seg, video), true);
    assert.strictEqual(g.isActiveSlot({ superseded: true }, seg, video), false);
    assert.strictEqual(g.isActiveSlot({ superseded: false }, { ...seg, generation: 1 }, video), false);
    assert.strictEqual(g.isActiveSlot({ superseded: false }, { ...seg, videoSourceId: 8 }, video), false);
});

test("chunksInRange: inklusif, urut numerik, kode salah diabaikan", () => {
    const chunks = ["T010", "T002", "T001", "T003", "X1", "T1000"].map((code) => ({ code }));
    assert.deepStrictEqual(g.chunksInRange(chunks, "T002", "T010").map((c) => c.code), ["T002", "T003", "T010"]);
    assert.deepStrictEqual(g.chunksInRange(chunks, "T001", "T001").map((c) => c.code), ["T001"]);
    assert.deepStrictEqual(g.chunksInRange(chunks, "bad", "T010"), []);
    assert.strictEqual(g.chunkNumber("T045"), 45);
});

test("parseReprocessBody", () => {
    assert.deepStrictEqual(g.parseReprocessBody({ scope: "ALL" }), { ok: true, scope: "ALL", segmentId: null });
    assert.deepStrictEqual(g.parseReprocessBody({ scope: "segment", segmentId: "17" }), { ok: true, scope: "SEGMENT", segmentId: 17 });
    assert.strictEqual(g.parseReprocessBody({ scope: "SEGMENT" }).ok, false);
    assert.strictEqual(g.parseReprocessBody({ scope: "from_stage" }).ok, false);
    assert.strictEqual(g.parseReprocessBody(null).ok, false);
});

test("generasi job baru & status saat klaim", () => {
    assert.strictEqual(g.generationForNewJob("ALL", 3), 4);
    assert.strictEqual(g.generationForNewJob("SEGMENT", 3), 3);
    assert.strictEqual(g.videoStatusOnClaim({ scope: "ALL" }, "READY_FOR_REVIEW"), "PROCESSING");
    assert.strictEqual(g.videoStatusOnClaim({ scope: "ALL" }, "PUBLISHED"), "PUBLISHED");
    assert.strictEqual(g.videoStatusOnClaim({ scope: "SEGMENT" }, "FAILED"), "FAILED");
    assert.ok(g.isOpenJobStage("QUEUED") && g.isOpenJobStage("GENERATING"));
    assert.ok(!g.isOpenJobStage("DONE") && !g.isOpenJobStage("FAILED"));
});

test("completeOutcome: job awal, proses ulang ALL, terbit, dan SEGMENT", () => {
    const initial = { scope: "ALL", generation: 1, previousVideoStatus: null };
    assert.deepStrictEqual(g.completeOutcome({ job: initial, video: { status: "PROCESSING", currentGeneration: 1 }, okSlots: 2 }), {
        jobOk: true,
        videoStatus: "READY_FOR_REVIEW",
        currentGeneration: 1,
    });
    assert.deepStrictEqual(g.completeOutcome({ job: initial, video: { status: "PROCESSING", currentGeneration: 1 }, okSlots: 0 }), {
        jobOk: false,
        videoStatus: "FAILED",
        currentGeneration: 1,
    });

    const re = { scope: "ALL", generation: 2, previousVideoStatus: "READY_FOR_REVIEW" };
    assert.deepStrictEqual(g.completeOutcome({ job: re, video: { status: "PROCESSING", currentGeneration: 1 }, okSlots: 3 }), {
        jobOk: true,
        videoStatus: "READY_FOR_REVIEW",
        currentGeneration: 2,
    });
    // Tanpa slot OK: generasi lama tetap aktif, status kembali.
    assert.deepStrictEqual(g.completeOutcome({ job: re, video: { status: "PROCESSING", currentGeneration: 1 }, okSlots: 0 }), {
        jobOk: false,
        videoStatus: "READY_FOR_REVIEW",
        currentGeneration: 1,
    });
    const pub = { scope: "ALL", generation: 2, previousVideoStatus: "PUBLISHED" };
    assert.strictEqual(g.completeOutcome({ job: pub, video: { status: "PUBLISHED", currentGeneration: 1 }, okSlots: 1 }).videoStatus, "PUBLISHED");

    const seg = { scope: "SEGMENT", generation: 1 };
    assert.strictEqual(g.completeOutcome({ job: seg, video: { status: "FAILED", currentGeneration: 1 }, okSlots: 1 }).videoStatus, "READY_FOR_REVIEW");
    assert.strictEqual(g.completeOutcome({ job: seg, video: { status: "FAILED", currentGeneration: 1 }, okSlots: 0 }).videoStatus, "FAILED");
    assert.strictEqual(g.completeOutcome({ job: seg, video: { status: "PUBLISHED", currentGeneration: 1 }, okSlots: 4 }).videoStatus, "PUBLISHED");
});

test("failOutcome: ALL proses ulang memulihkan status sebelumnya; job awal → FAILED", () => {
    const v = { status: "PROCESSING", currentGeneration: 1 };
    assert.strictEqual(g.failOutcome({ job: { scope: "ALL", generation: 2, previousVideoStatus: "READY_FOR_REVIEW" }, video: v }).videoStatus, "READY_FOR_REVIEW");
    assert.strictEqual(g.failOutcome({ job: { scope: "ALL", generation: 1, previousVideoStatus: null }, video: v }).videoStatus, "FAILED");
    assert.strictEqual(g.failOutcome({ job: { scope: "SEGMENT", generation: 1 }, video: { status: "READY_FOR_REVIEW", currentGeneration: 1 } }).videoStatus, "READY_FOR_REVIEW");
});

test("segmentStatusFromSlots", () => {
    assert.strictEqual(g.segmentStatusFromSlots([]).status, "PENDING");
    assert.strictEqual(g.segmentStatusFromSlots([{ status: "GENERATION_FAILED" }, { status: "OK" }]).status, "GENERATED");
    assert.strictEqual(g.segmentStatusFromSlots([{ status: "INVALID_STRUCTURE" }]).status, "FAILED");
});
