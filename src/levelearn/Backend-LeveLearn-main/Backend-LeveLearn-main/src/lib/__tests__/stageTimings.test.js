const test = require("node:test");
const assert = require("node:assert");
const st = require("../stageTimings");

const T = (s) => new Date(`2026-11-15T00:00:${String(s).padStart(2, "0")}Z`);

test("klaim mencatat antre + tahap awal; heartbeat hanya saat tahap berubah", () => {
    let t = st.onClaim([], { attempt: 1, queuedAt: T(0), claimedAt: T(10), initialStage: "TRANSCRIBING" });
    assert.deepStrictEqual(t.map((x) => [x.stage, x.endReason]), [["QUEUED", "CLAIMED"], ["TRANSCRIBING", null]]);
    assert.strictEqual(st.onHeartbeat(t, { currentStage: "TRANSCRIBING", stage: "TRANSCRIBING", attempt: 1, at: T(12) }), null);
    t = st.onHeartbeat(t, { currentStage: "TRANSCRIBING", stage: "SEGMENTING", attempt: 1, at: T(30) });
    t = st.closeOpen(t, T(45), "DONE");
    const sum = st.summarizeTimings(t, T(50));
    assert.deepStrictEqual(sum.QUEUED, { seconds: 10, entries: 1, running: false });
    assert.deepStrictEqual(sum.TRANSCRIBING, { seconds: 20, entries: 1, running: false });
    assert.deepStrictEqual(sum.SEGMENTING, { seconds: 15, entries: 1, running: false });
    assert.strictEqual(t[1].endReason, "NEXT_STAGE");
});

test("percobaan ulang: entri lama ditutup STALE, entri baru membawa attempt", () => {
    let t = st.onClaim([], { attempt: 1, queuedAt: T(0), claimedAt: T(1), initialStage: "TRANSCRIBING" });
    t = st.onClaim(t, { attempt: 2, queuedAt: T(20), claimedAt: T(25), initialStage: "TRANSCRIBING" });
    assert.strictEqual(t[1].endReason, "STALE");
    assert.deepStrictEqual(t.slice(2).map((x) => [x.stage, x.attempt]), [["QUEUED", 2], ["TRANSCRIBING", 2]]);
    const sum = st.summarizeTimings(t, T(30));
    assert.strictEqual(sum.QUEUED.seconds, 6);
    assert.strictEqual(sum.TRANSCRIBING.entries, 2);
    assert.strictEqual(sum.TRANSCRIBING.running, true);
    // Data lama/tidak valid diabaikan dengan aman.
    assert.deepStrictEqual(st.summarizeTimings(null), {});
});

test("heartbeat tanpa entri terbuka (job lama sebelum LV-027) membuka entri baru", () => {
    const t = st.onHeartbeat([], { currentStage: "GENERATING", stage: "GENERATING", attempt: 1, at: T(5) });
    assert.deepStrictEqual(t.map((x) => x.stage), ["GENERATING"]);
});
