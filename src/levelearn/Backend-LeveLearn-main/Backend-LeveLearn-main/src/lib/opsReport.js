/**
 * Ringkasan waktu & sumber daya operasional per video (LV-027, proposal §3.8.5). Fungsi murni (diuji unit).
 * Format field: docs/log-eksperimen/format-ops-report.md.
 *
 * Sumber data:
 * - ProcessingJob.stageTimings → waktu antre (QUEUED) dan komputasi per tahap, untuk semua job & percobaan video.
 * - ModelRun (durationMs, config.device, config.extra.{inputTokens, outputTokens, peakMemoryGiB}) → pemanggilan model.
 * - ReviewRecord.reviewDurationSec → perkiraan waktu pemeriksaan dosen.
 */
const { summarizeTimings, round2 } = require("./stageTimings");

const STAGE_ORDER = ["QUEUED", "TRANSCRIBING", "SEGMENTING", "EXTRACTING_FRAMES", "GENERATING", "VALIDATING"];
const TASK_ORDER = ["ASR", "SEGMENTATION", "QG", "AE"];

function num(v) {
    return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function div(a, b) {
    return b > 0 && a !== null ? round2(a / b) : null;
}

function iso(d) {
    return d ? new Date(d).toISOString() : null;
}

/** Ringkas satu job dari stageTimings-nya. */
function summarizeJob(job, now) {
    const per = summarizeTimings(job.stageTimings, now);
    let queueSec = 0;
    let computeSec = 0;
    const stages = [];
    for (const stage of STAGE_ORDER) {
        const s = per[stage];
        if (!s) continue;
        if (stage === "QUEUED") queueSec += s.seconds;
        else computeSec += s.seconds;
        stages.push({ stage, kind: stage === "QUEUED" ? "queue" : "compute", seconds: s.seconds, entries: s.entries, running: s.running });
    }
    return {
        id: job.id,
        scope: job.scope,
        segmentId: job.segmentId ?? null,
        generation: job.generation,
        attempts: job.attempt,
        retries: Math.max(0, (job.attempt || 1) - 1),
        stage: job.stage,
        failedStage: job.failedStage ?? null,
        workerId: job.workerId ?? null,
        queuedAt: iso(job.queuedAt),
        finishedAt: iso(job.finishedAt),
        queueSec: round2(queueSec),
        computeSec: round2(computeSec),
        timingsRecorded: Array.isArray(job.stageTimings) && job.stageTimings.length > 0,
        stages,
    };
}

/** Pemanggilan model per tugas (semua job & percobaan video). */
function summarizeModelRuns(runs, jobAttemptById) {
    const byTask = {};
    const devices = new Set();
    let peak = null;
    for (const r of runs || []) {
        const cfg = r.config && typeof r.config === "object" ? r.config : {};
        const extra = cfg.extra && typeof cfg.extra === "object" ? cfg.extra : {};
        const t = (byTask[r.task] ||= {
            task: r.task,
            calls: 0,
            retriedCalls: 0,
            modelSec: 0,
            inputTokens: 0,
            outputTokens: 0,
            peakMemoryGiB: null,
            modes: [],
        });
        t.calls += 1;
        // Panggilan dari percobaan job yang kemudian diulang (reaper) = biaya percobaan ulang.
        const finalAttempt = jobAttemptById.get(r.jobId);
        if (finalAttempt && r.attempt < finalAttempt) t.retriedCalls += 1;
        const ms = num(r.durationMs) ?? num(cfg.durationMs);
        if (ms !== null) t.modelSec += ms / 1000;
        if (num(extra.inputTokens) !== null) t.inputTokens += extra.inputTokens;
        if (num(extra.outputTokens) !== null) t.outputTokens += extra.outputTokens;
        const pk = num(extra.peakMemoryGiB);
        if (pk !== null) {
            t.peakMemoryGiB = t.peakMemoryGiB === null ? pk : Math.max(t.peakMemoryGiB, pk);
            peak = peak === null ? pk : Math.max(peak, pk);
        }
        const mode = r.mode || cfg.mode;
        if (mode && !t.modes.includes(mode)) t.modes.push(mode);
        if (typeof cfg.device === "string" && cfg.device) devices.add(cfg.device);
    }
    const tasks = [];
    for (const k of [...TASK_ORDER, ...Object.keys(byTask).filter((x) => !TASK_ORDER.includes(x))]) {
        if (!byTask[k]) continue;
        tasks.push({ ...byTask[k], modelSec: round2(byTask[k].modelSec) });
    }
    return { tasks, devices: [...devices], peakMemoryGiB: peak };
}

/**
 * @param {object} p
 * @param {object} p.video     { id, title, durationSec, status, currentGeneration }
 * @param {object[]} p.jobs    ProcessingJob (dengan stageTimings)
 * @param {object[]} p.modelRuns ModelRun semua job video
 * @param {object} p.counts    { activeSegments, activeSlots, okSlots, approvedSlots }
 * @param {object[]} p.reviews ReviewRecord { reviewDurationSec } untuk slot video
 * @param {Date} [p.now]
 */
function buildOpsReport({ video, jobs, modelRuns, counts, reviews, now = new Date() }) {
    const jobSummaries = (jobs || []).slice().sort((a, b) => a.id - b.id).map((j) => summarizeJob(j, now));
    const stageTotals = {};
    for (const j of jobSummaries) {
        for (const s of j.stages) {
            const t = (stageTotals[s.stage] ||= { stage: s.stage, kind: s.kind, seconds: 0, entries: 0 });
            t.seconds += s.seconds;
            t.entries += s.entries;
        }
    }
    const stages = STAGE_ORDER.filter((k) => stageTotals[k]).map((k) => ({ ...stageTotals[k], seconds: round2(stageTotals[k].seconds) }));
    const queueSec = round2(jobSummaries.reduce((a, j) => a + j.queueSec, 0));
    const computeSec = round2(jobSummaries.reduce((a, j) => a + j.computeSec, 0));

    const model = summarizeModelRuns(modelRuns, new Map((jobs || []).map((j) => [j.id, j.attempt])));
    const modelSec = round2(model.tasks.reduce((a, t) => a + t.modelSec, 0));

    const timed = (reviews || []).filter((r) => num(r.reviewDurationSec) !== null);
    const reviewSec = round2(timed.reduce((a, r) => a + r.reviewDurationSec, 0));

    const sourceMin = num(video.durationSec) !== null ? video.durationSec / 60 : 0;
    const c = {
        activeSegments: counts.activeSegments || 0,
        activeSlots: counts.activeSlots || 0,
        okSlots: counts.okSlots || 0,
        approvedSlots: counts.approvedSlots || 0,
    };
    const totals = { queueSec, computeSec, modelSec, reviewSec, processingSec: round2(queueSec + computeSec), totalSec: round2(queueSec + computeSec + reviewSec) };
    const per = (d) => ({
        queueSec: div(queueSec, d),
        computeSec: div(computeSec, d),
        modelSec: div(modelSec, d),
        reviewSec: div(reviewSec, d),
        totalSec: div(totals.totalSec, d),
    });

    return {
        video: {
            id: video.id,
            title: video.title,
            durationSec: video.durationSec,
            sourceMinutes: round2(sourceMin),
            status: video.status,
            currentGeneration: video.currentGeneration,
        },
        generatedAt: iso(now),
        counts: c,
        jobs: jobSummaries,
        stages,
        modelCalls: model.tasks,
        retries: {
            jobs: jobSummaries.length,
            jobRetries: jobSummaries.reduce((a, j) => a + j.retries, 0),
            failedJobs: jobSummaries.filter((j) => j.stage === "FAILED").length,
            retriedModelCalls: model.tasks.reduce((a, t) => a + t.retriedCalls, 0),
        },
        resources: { devices: model.devices, peakMemoryGiB: model.peakMemoryGiB },
        review: { decisions: (reviews || []).length, timedDecisions: timed.length, reviewSec },
        totals,
        perSourceMinute: per(sourceMin),
        perSegment: per(c.activeSegments),
        perEligiblePackage: per(c.approvedSlots),
    };
}

function csvCell(v) {
    if (v === null || v === undefined) return "";
    const s = String(v);
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * CSV panjang (satu baris per metrik): section,key,metric,value. Mudah digabung antarvideo (kolom videoId).
 */
function opsReportToCsv(r) {
    const rows = [["videoId", "section", "key", "metric", "value"]];
    const vid = r.video.id;
    const add = (section, key, metric, value) => rows.push([vid, section, key, metric, value]);
    add("video", "", "title", r.video.title);
    add("video", "", "durationSec", r.video.durationSec);
    add("video", "", "sourceMinutes", r.video.sourceMinutes);
    add("video", "", "status", r.video.status);
    for (const [k, v] of Object.entries(r.counts)) add("counts", "", k, v);
    for (const s of r.stages) {
        add("stage", s.stage, s.kind === "queue" ? "queueSec" : "computeSec", s.seconds);
        add("stage", s.stage, "entries", s.entries);
    }
    for (const j of r.jobs) {
        const key = `job${j.id}`;
        add("job", key, "scope", j.scope);
        add("job", key, "stage", j.stage);
        add("job", key, "attempts", j.attempts);
        add("job", key, "queueSec", j.queueSec);
        add("job", key, "computeSec", j.computeSec);
        for (const s of j.stages) add("job", `${key}:${s.stage}`, s.kind === "queue" ? "queueSec" : "computeSec", s.seconds);
    }
    for (const t of r.modelCalls) {
        add("model", t.task, "calls", t.calls);
        add("model", t.task, "retriedCalls", t.retriedCalls);
        add("model", t.task, "modelSec", t.modelSec);
        add("model", t.task, "inputTokens", t.inputTokens);
        add("model", t.task, "outputTokens", t.outputTokens);
        add("model", t.task, "peakMemoryGiB", t.peakMemoryGiB);
        add("model", t.task, "modes", t.modes.join("|"));
    }
    for (const [k, v] of Object.entries(r.retries)) add("retries", "", k, v);
    add("resources", "", "devices", r.resources.devices.join("|"));
    add("resources", "", "peakMemoryGiB", r.resources.peakMemoryGiB);
    for (const [k, v] of Object.entries(r.review)) add("review", "", k, v);
    for (const [k, v] of Object.entries(r.totals)) add("total", "", k, v);
    for (const [k, v] of Object.entries(r.perSourceMinute)) add("perSourceMinute", "", k, v);
    for (const [k, v] of Object.entries(r.perSegment)) add("perSegment", "", k, v);
    for (const [k, v] of Object.entries(r.perEligiblePackage)) add("perEligiblePackage", "", k, v);
    return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}

module.exports = { STAGE_ORDER, buildOpsReport, opsReportToCsv, summarizeJob, summarizeModelRuns, csvCell };
