const test = require("node:test");
const assert = require("node:assert");
const { buildOpsReport, opsReportToCsv } = require("../opsReport");

const at = (s) => `2026-11-15T00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.000Z`;
const entry = (stage, attempt, a, b, endReason = "NEXT_STAGE") => ({ stage, attempt, startedAt: at(a), endedAt: at(b), endReason });

const JOBS = [
    {
        id: 1,
        scope: "ALL",
        segmentId: null,
        generation: 1,
        attempt: 2,
        stage: "DONE",
        queuedAt: at(0),
        finishedAt: at(200),
        stageTimings: [
            entry("QUEUED", 1, 0, 5, "CLAIMED"),
            entry("TRANSCRIBING", 1, 5, 20, "STALE"),
            entry("QUEUED", 2, 20, 30, "CLAIMED"),
            entry("TRANSCRIBING", 2, 30, 60),
            entry("SEGMENTING", 2, 60, 80),
            entry("EXTRACTING_FRAMES", 2, 80, 90),
            entry("GENERATING", 2, 90, 190),
            entry("VALIDATING", 2, 190, 200, "DONE"),
        ],
    },
];
const RUNS = [
    { jobId: 1, attempt: 1, task: "ASR", mode: "model", durationMs: 9000, config: { device: "Tesla T4", extra: {} } },
    { jobId: 1, attempt: 2, task: "ASR", mode: "model", durationMs: 25000, config: { device: "Tesla T4", extra: {} } },
    {
        jobId: 1, attempt: 2, task: "QG", mode: "model", durationMs: 40000,
        config: { device: "Tesla T4", extra: { inputTokens: 1000, outputTokens: 300, peakMemoryGiB: 9.5 } },
    },
    {
        jobId: 1, attempt: 2, task: "AE", mode: "model", durationMs: 20000,
        config: { device: "Tesla T4", extra: { inputTokens: 800, outputTokens: 200, peakMemoryGiB: 10.25 } },
    },
];

test("laporan: antre vs komputasi per tahap, pemanggilan model, ulang, per satuan", () => {
    const r = buildOpsReport({
        video: { id: 7, title: "V", durationSec: 120, status: "PUBLISHED", currentGeneration: 1 },
        jobs: JOBS,
        modelRuns: RUNS,
        counts: { activeSegments: 2, activeSlots: 6, okSlots: 5, approvedSlots: 4 },
        reviews: [{ reviewDurationSec: 60 }, { reviewDurationSec: null }, { reviewDurationSec: 20 }],
        now: new Date(at(300)),
    });
    assert.strictEqual(r.totals.queueSec, 15);
    assert.strictEqual(r.totals.computeSec, 185);
    assert.deepStrictEqual(r.stages.find((s) => s.stage === "TRANSCRIBING"), { stage: "TRANSCRIBING", kind: "compute", seconds: 45, entries: 2 });
    assert.strictEqual(r.retries.jobRetries, 1);
    assert.strictEqual(r.retries.retriedModelCalls, 1);
    const asr = r.modelCalls.find((t) => t.task === "ASR");
    assert.deepStrictEqual([asr.calls, asr.retriedCalls, asr.modelSec], [2, 1, 34]);
    assert.strictEqual(r.modelCalls.find((t) => t.task === "QG").inputTokens, 1000);
    assert.deepStrictEqual(r.resources, { devices: ["Tesla T4"], peakMemoryGiB: 10.25 });
    assert.deepStrictEqual(r.review, { decisions: 3, timedDecisions: 2, reviewSec: 80 });
    assert.strictEqual(r.totals.totalSec, 280);
    assert.strictEqual(r.perSourceMinute.totalSec, 140);
    assert.strictEqual(r.perSegment.computeSec, 92.5);
    assert.strictEqual(r.perEligiblePackage.totalSec, 70);
    const csv = opsReportToCsv(r);
    assert.ok(csv.startsWith("videoId,section,key,metric,value\n"));
    assert.ok(csv.includes("7,stage,QUEUED,queueSec,15"));
    assert.ok(csv.includes("7,total,,totalSec,280"));
});

test("laporan: tanpa paket layak → per paket null; job tanpa catatan waktu tetap muncul", () => {
    const r = buildOpsReport({
        video: { id: 1, title: "x", durationSec: 0, status: "FAILED", currentGeneration: 1 },
        jobs: [{ id: 5, scope: "ALL", generation: 1, attempt: 1, stage: "FAILED", stageTimings: [] }],
        modelRuns: [],
        counts: {},
        reviews: [],
    });
    assert.strictEqual(r.perEligiblePackage.totalSec, null);
    assert.strictEqual(r.jobs[0].timingsRecorded, false);
    assert.strictEqual(r.retries.failedJobs, 1);
});
