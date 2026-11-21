// Uji integrasi proses ulang (LV-018), sumber segmen (LV-022), dan terbit (LV-024) terhadap database dev.
// Membuat video, chapter, dan publikasi uji sendiri lalu menghapusnya di akhir (publikasi dihapus langsung
// karena video terbit tidak dapat dihapus lewat API).
// Klaim memakai WorkerService.claimJob asli, sehingga uji menolak berjalan bila ada job QUEUED lain di database.
// Jalankan: npm run test:reprocess-db
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const prisma = require("../../prismaClient");
const worker = require("../WorkerService");
const videos = require("../VideoService");
const review = require("../ReviewService");
const publication = require("../PublicationService");

const ctx = {};
const RUN = { task: "QG", mode: "mock", promptVersion: "uji" };
const CHECK = { format: true, clarity: true, answerable: true, key: true, distractors: true, unique: true };

const CHUNKS = [
    { code: "T001", startSec: 0, endSec: 25, text: "Pembukaan BDD" },
    { code: "T002", startSec: 25, endSec: 50, text: "Diagram keputusan biner" },
    { code: "T003", startSec: 50, endSec: 75, text: "Reduksi node" },
    { code: "T004", startSec: 75, endSec: 100, text: "Urutan variabel" },
];
const SEGMENTS = [
    { index: 1, startChunk: "T001", endChunk: "T002", topic: "Pengantar" },
    { index: 2, startChunk: "T003", endChunk: "T004", topic: "Reduksi" },
];

function qgBody(tag) {
    return {
        modelRun: RUN,
        rawText: `RAW-QG-${tag}`,
        parseStatus: "parsed",
        slots: [1, 2, 3].map((i) => ({
            slotIndex: i,
            status: "OK",
            reason: null,
            question: {
                qid: `Q00${i}`,
                stem: `${tag} soal ${i}?`,
                options: { A: `a${i}`, B: `b${i}`, C: `c${i}`, D: `d${i}` },
                answerKey: "A",
                evidenceIds: ["T001"],
            },
        })),
    };
}
const AE = {
    modelRun: { ...RUN, task: "AE" },
    rawText: "RAW-AE",
    parseStatus: "parsed",
    explanation: {
        status: "ok",
        principle: "Prinsip.",
        steps: [{ order: 1, statement: "Langkah." }],
        conclusion: "Jadi A.",
        distractorExplanations: ["B", "C", "D"].map((o) => ({ optionId: o, reason: `${o} keliru.` })),
        evidenceIds: ["T001"],
    },
    failureReason: null,
};

async function claimOurs(jobId) {
    const others = await prisma.processingJob.count({ where: { stage: "QUEUED", id: { not: jobId } } });
    assert.strictEqual(others, 0, "ada job QUEUED lain di database dev; uji dihentikan agar tidak mengklaimnya");
    const r = await worker.claimJob("uji-integrasi");
    assert.ok(r && r.job.id === jobId, "job uji harus terklaim");
    return r.job;
}

/** Jalankan job ALL penuh (transkrip → segmen → QG → AE) tanpa complete. */
async function runAll(jobId, tag) {
    await worker.saveTranscript(jobId, { modelRun: { ...RUN, task: "ASR" }, chunks: CHUNKS });
    const { segments } = await worker.saveSegments(jobId, { modelRun: { ...RUN, task: "SEGMENTATION" }, segments: SEGMENTS });
    for (const s of segments) {
        const { slots } = await worker.saveQg(jobId, s.id, qgBody(`${tag}-s${s.index}`));
        for (const sl of slots) await worker.saveAe(jobId, sl.id, AE);
    }
    return segments;
}

async function activeSlots() {
    const r = await review.getReview(ctx.user, ctx.videoId);
    return r.segments.flatMap((s) => s.slots.map((sl) => ({ ...sl, segmentIndex: s.index })));
}

test.before(async () => {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true, name: true, role: true } });
    const course = await prisma.course.findFirst({ select: { id: true } });
    assert.ok(admin && course, "butuh minimal satu ADMIN dan satu course di database dev");
    ctx.user = admin;
    const chapter = await prisma.chapter.create({
        data: { name: "[uji integrasi terbit] boleh dihapus", description: "uji", level: 999, courseId: course.id, type: "VIDEO" },
    });
    ctx.chapterId = chapter.id;
    const video = await prisma.videoSource.create({
        data: {
            courseId: course.id,
            title: "[uji integrasi proses ulang] boleh dihapus",
            materialGroup: "BDD",
            originalFileName: "uji.mp4",
            filePath: "",
            mimeType: "video/mp4",
            sizeBytes: BigInt(1),
            sha256: crypto.randomBytes(32).toString("hex"),
            durationSec: 100,
            permissionConfirmed: true,
            status: "UPLOADED",
            uploadedById: admin.id,
        },
    });
    ctx.videoId = video.id;
    const job = await prisma.processingJob.create({ data: { videoSourceId: video.id, stage: "QUEUED" } });
    ctx.initialJobId = job.id;
});

test.after(async () => {
    if (ctx.videoId) {
        await prisma.publicationVersion.deleteMany({ where: { videoSourceId: ctx.videoId } });
        await prisma.videoSource.deleteMany({ where: { id: ctx.videoId } });
    }
    if (ctx.chapterId) await prisma.chapter.deleteMany({ where: { id: ctx.chapterId } });
    await prisma.$disconnect();
});

test("job awal menulis generasi 1 dan video siap direview", async () => {
    const j = await claimOurs(ctx.initialJobId);
    assert.strictEqual(j.scope, "ALL");
    assert.strictEqual(j.segmentId, null);
    await runAll(ctx.initialJobId, "g1");
    assert.deepStrictEqual(await worker.completeJob(ctx.initialJobId), { videoStatus: "READY_FOR_REVIEW" });
    const slots = await activeSlots();
    assert.strictEqual(slots.length, 6);
    assert.ok(slots.every((s) => s.attemptNo === 1 && s.superseded === false));
    ctx.g1Slots = slots;
});

test("sumber segmen: potongan sesuai rentang segmen aktif + frame", async () => {
    const seg1 = ctx.g1Slots[0].reference.segmentId;
    await prisma.segmentFrame.create({ data: { segmentId: seg1, code: "F001", tAbsSec: 2.5, filePath: "x.jpg", width: 10, height: 10 } });
    const src = await videos.getSegmentSource(ctx.user, ctx.videoId, seg1);
    assert.deepStrictEqual(src.chunks.map((c) => c.code), ["T001", "T002"]);
    assert.strictEqual(src.segment.generation, 1);
    assert.deepStrictEqual(src.frames.map((f) => f.code), ["F001"]);
    assert.strictEqual(src.chunks[1].text, "Diagram keputusan biner");
});

test("terbit hanya APPROVED, idempoten, dan terbit ulang setelah suntingan membuat versi baru", async () => {
    const [s1, s2, s3, s4] = ctx.g1Slots;
    await assert.rejects(publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId }), (e) => e.code === "NOTHING_TO_PUBLISH");
    await review.decide(ctx.user, s1.id, { decision: "APPROVE", checklist: CHECK });
    await review.decide(ctx.user, s2.id, { decision: "APPROVE", checklist: CHECK });
    await review.decide(ctx.user, s3.id, { decision: "NEEDS_REVISION", reason: "kurang jelas" });
    await review.decide(ctx.user, s4.id, { decision: "REJECT", reason: "salah" });

    const prev = await publication.getPublishPreview(ctx.user, ctx.videoId);
    assert.deepStrictEqual(prev.items.map((i) => i.slotId), [s1.id, s2.id]);
    assert.deepStrictEqual(prev.counts, { reviewable: 6, approved: 2, needsRevision: 1, rejected: 1, draft: 2 });
    assert.deepStrictEqual(prev.warnings.map((w) => w.code), ["UNREVIEWED", "NEEDS_REVISION", "NO_CHAPTER"]);
    assert.strictEqual(prev.currentPublication, null);
    assert.strictEqual(prev.changedSinceLastPublication, true);
    assert.ok(prev.chapters.some((c) => c.id === ctx.chapterId));

    await assert.rejects(publication.publish(ctx.user, ctx.videoId, {}), (e) => e.code === "VALIDATION" && !!e.extra.fields.chapterId);
    const first = await publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId });
    assert.strictEqual(first.created, true);
    assert.deepStrictEqual(first.publication.items.map((i) => i.slotId), [s1.id, s2.id]);
    assert.ok(!JSON.stringify(first.publication).includes("RAW"));
    const v = await prisma.videoSource.findUnique({ where: { id: ctx.videoId } });
    assert.strictEqual(v.status, "PUBLISHED");
    assert.strictEqual(await prisma.assessment.count({ where: { chapterId: ctx.chapterId } }), 0);

    // Klik ganda bersamaan → satu publikasi.
    const [a, b] = await Promise.all([
        publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId }),
        publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId }),
    ]);
    assert.strictEqual(a.created || b.created, false);
    assert.strictEqual(a.publication.id, first.publication.id);
    assert.strictEqual(await prisma.publicationVersion.count({ where: { videoSourceId: ctx.videoId } }), 1);

    // Sunting soal yang disetujui → DRAFT → setujui lagi → pratinjau berubah → publikasi baru.
    await review.editQuestion(ctx.user, s1.id, {
        stimulus: null,
        stem: "Soal disunting?",
        options: { A: "a1", B: "b1", C: "c1", D: "d1" },
        answerKey: "A",
        concept: null,
        cognitiveTarget: null,
    });
    let p2 = await publication.getPublishPreview(ctx.user, ctx.videoId);
    assert.deepStrictEqual(p2.items.map((i) => i.slotId), [s2.id]);
    await review.decide(ctx.user, s1.id, { decision: "APPROVE", checklist: CHECK });
    p2 = await publication.getPublishPreview(ctx.user, ctx.videoId);
    assert.strictEqual(p2.changedSinceLastPublication, true);
    assert.strictEqual(p2.currentPublication.id, first.publication.id);
    const second = await publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId });
    assert.strictEqual(second.created, true);
    assert.notStrictEqual(second.publication.id, first.publication.id);
    const firstAgain = await prisma.publicationVersion.findUnique({ where: { id: first.publication.id } });
    assert.deepStrictEqual(firstAgain.items, first.publication.items);
    const list = await publication.listPublications(ctx.user, ctx.videoId);
    assert.deepStrictEqual(list.items.map((p) => p.id), [second.publication.id, first.publication.id]);
    ctx.publishedSlotIds = second.publication.items.map((i) => i.slotId);
});

test("DELETE video terbit → 409 ALREADY_PUBLISHED", async () => {
    await assert.rejects(videos.deleteVideo(ctx.user, ctx.videoId), (e) => e.status === 409 && e.code === "ALREADY_PUBLISHED");
});

test("proses ulang SEGMENT: slot lama superseded tetapi tetap tersimpan", async () => {
    const seg1 = ctx.g1Slots[0].reference.segmentId;
    const oldIds = ctx.g1Slots.filter((s) => s.reference.segmentId === seg1).map((s) => s.id);
    await assert.rejects(videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "SEGMENT", segmentId: 999999999 }), (e) => e.status === 404);
    const { job } = await videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "SEGMENT", segmentId: seg1 });
    assert.deepStrictEqual({ stage: job.stage, scope: job.scope, segmentId: job.segmentId }, { stage: "QUEUED", scope: "SEGMENT", segmentId: seg1 });
    await assert.rejects(videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "ALL" }), (e) => e.code === "JOB_ACTIVE");
    await assert.rejects(publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId }), (e) => e.code === "JOB_ACTIVE");
    const prev = await publication.getPublishPreview(ctx.user, ctx.videoId);
    assert.ok(prev.warnings.some((w) => w.code === "JOB_ACTIVE"));
    // Slot segmen yang sedang diproses ulang tidak dapat disunting; segmen lain boleh.
    await assert.rejects(review.decide(ctx.user, oldIds[2], { decision: "REJECT", reason: "x" }), (e) => e.code === "VIDEO_NOT_READY");

    const claimed = await claimOurs(job.id);
    assert.deepStrictEqual({ scope: claimed.scope, segmentId: claimed.segmentId }, { scope: "SEGMENT", segmentId: seg1 });
    assert.strictEqual((await prisma.processingJob.findUnique({ where: { id: job.id } })).stage, "GENERATING");
    assert.strictEqual((await prisma.videoSource.findUnique({ where: { id: ctx.videoId } })).status, "PUBLISHED");

    const c = await worker.getSegmentContext(job.id, seg1);
    assert.deepStrictEqual(c.chunks.map((x) => x.code), ["T001", "T002"]);
    assert.strictEqual(c.frames[0].path.startsWith(`/api/worker/jobs/${job.id}/frames/`), true);
    await assert.rejects(worker.saveTranscript(job.id, { modelRun: RUN, chunks: CHUNKS }), (e) => e.code === "JOB_SCOPE");
    const otherSeg = ctx.g1Slots.find((s) => s.reference.segmentId !== seg1).reference.segmentId;
    await assert.rejects(worker.saveQg(job.id, otherSeg, qgBody("x")), (e) => e.code === "SEGMENT_NOT_FOUND");

    const r1 = await worker.saveQg(job.id, seg1, qgBody("ulang"));
    const r2 = await worker.saveQg(job.id, seg1, qgBody("ulang-lagi"));
    assert.deepStrictEqual(r2.slots.map((s) => s.id), r1.slots.map((s) => s.id), "QG idempoten per job");
    for (const sl of r1.slots) await worker.saveAe(job.id, sl.id, AE);
    // AE pada slot lama ditolak (bukan milik job ini).
    await assert.rejects(worker.saveAe(job.id, oldIds[0], AE), (e) => e.code === "SLOT_NOT_FOUND");
    assert.deepStrictEqual(await worker.completeJob(job.id), { videoStatus: "PUBLISHED" });

    const old = await prisma.questionSlot.findMany({ where: { id: { in: oldIds } } });
    assert.strictEqual(old.length, 3);
    assert.ok(old.every((s) => s.superseded && s.attemptNo === 1));
    const act = await activeSlots();
    const seg1Active = act.filter((s) => s.reference.segmentId === seg1);
    assert.deepStrictEqual(seg1Active.map((s) => s.attemptNo), [2, 2, 2]);
    assert.strictEqual(seg1Active[0].question.stem, "ulang soal 1?");
    assert.strictEqual(act.length, 6);
    const h = await review.getHistory(ctx.user, seg1Active[0].id);
    assert.deepStrictEqual(h.attempts.map((a) => [a.attemptNo, a.superseded]), [[1, true], [2, false]]);
    // Riwayat slot lama tetap bisa dibuka, tetapi tidak dapat disunting.
    const oldHistory = await review.getHistory(ctx.user, oldIds[0]);
    assert.strictEqual(oldHistory.slot.superseded, true);
    await assert.rejects(review.decide(ctx.user, oldIds[0], { decision: "REJECT", reason: "x" }), (e) => e.code === "SLOT_NOT_ACTIVE");
    // Publikasi lama tidak berubah; pratinjau tidak lagi memuat slot lama.
    const pubs = await publication.listPublications(ctx.user, ctx.videoId);
    assert.deepStrictEqual(pubs.items[0].items.map((i) => i.slotId), ctx.publishedSlotIds);
    const prev2 = await publication.getPublishPreview(ctx.user, ctx.videoId);
    assert.ok(prev2.items.every((i) => !oldIds.includes(i.slotId)));
    const jobs = await videos.listJobs(ctx.user, ctx.videoId);
    assert.deepStrictEqual(jobs.items.map((j) => j.scope), ["SEGMENT", "ALL"]);
    ctx.seg1 = seg1;
});

test("proses ulang SEGMENT gagal: slot sebelumnya aktif kembali", async () => {
    const before = (await activeSlots()).filter((s) => s.reference.segmentId === ctx.seg1).map((s) => s.id);
    const { job } = await videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "SEGMENT", segmentId: ctx.seg1 });
    await claimOurs(job.id);
    await worker.saveQg(job.id, ctx.seg1, qgBody("gagal"));
    assert.deepStrictEqual((await worker.failJob(job.id, { stage: "GENERATING", message: "uji gagal" })).videoStatus, "PUBLISHED");
    const after = (await activeSlots()).filter((s) => s.reference.segmentId === ctx.seg1).map((s) => s.id);
    assert.deepStrictEqual(after, before);
    const failedSlots = await prisma.questionSlot.findMany({ where: { jobId: job.id } });
    assert.strictEqual(failedSlots.length, 3);
    assert.ok(failedSlots.every((s) => s.superseded && s.attemptNo === 3));
});

test("proses ulang ALL: generasi lama aktif sampai selesai; klaim ulang hanya membersihkan generasi baru", async () => {
    const g1Segments = await prisma.videoSegment.findMany({ where: { videoSourceId: ctx.videoId, generation: 1 }, select: { id: true } });
    const g1SlotCount = await prisma.questionSlot.count({ where: { segment: { videoSourceId: ctx.videoId, generation: 1 } } });
    const { job } = await videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "ALL" });
    await claimOurs(job.id);
    // Video sudah terbit → status tetap PUBLISHED selama job berjalan.
    assert.strictEqual((await prisma.videoSource.findUnique({ where: { id: ctx.videoId } })).status, "PUBLISHED");
    const segs = await runAll(job.id, "g2");
    assert.ok(segs.every((s) => !g1Segments.some((g) => g.id === s.id)));
    // Belum complete: review & status masih generasi 1.
    let r = await review.getReview(ctx.user, ctx.videoId);
    assert.ok(r.segments.every((s) => g1Segments.some((g) => g.id === s.id)));
    const st = await videos.getStatus(ctx.user, ctx.videoId);
    assert.strictEqual(st.counts.segments, 2);
    assert.strictEqual(st.job.scope, "ALL");

    // Simulasi reaper: job dikembalikan ke antrean (attempt 2) lalu diklaim ulang.
    await prisma.processingJob.update({ where: { id: job.id }, data: { stage: "QUEUED", attempt: 2, heartbeatAt: null, startedAt: null } });
    await claimOurs(job.id);
    assert.strictEqual(await prisma.videoSegment.count({ where: { videoSourceId: ctx.videoId, generation: 2 } }), 0);
    assert.strictEqual(await prisma.transcriptChunk.count({ where: { videoSourceId: ctx.videoId, generation: 2 } }), 0);
    assert.strictEqual(await prisma.videoSegment.count({ where: { videoSourceId: ctx.videoId, generation: 1 } }), g1Segments.length);
    assert.strictEqual(await prisma.questionSlot.count({ where: { segment: { videoSourceId: ctx.videoId, generation: 1 } } }), g1SlotCount);
    assert.strictEqual(await prisma.questionSlot.count({ where: { id: { in: ctx.publishedSlotIds } } }), ctx.publishedSlotIds.length);

    await runAll(job.id, "g2b");
    assert.deepStrictEqual(await worker.completeJob(job.id), { videoStatus: "PUBLISHED" });
    const v = await prisma.videoSource.findUnique({ where: { id: ctx.videoId } });
    assert.strictEqual(v.currentGeneration, 2);
    r = await review.getReview(ctx.user, ctx.videoId);
    assert.ok(r.segments.every((s) => !g1Segments.some((g) => g.id === s.id)));
    assert.strictEqual(r.summary.slotsTotal, 6);
    assert.strictEqual(r.summary.approved, 0);
    assert.strictEqual(r.segments[0].slots[0].question.stem, "g2b-s1 soal 1?");
    // Data generasi 1 tetap tersimpan; segmen lama tidak lagi aktif.
    assert.strictEqual(await prisma.questionSlot.count({ where: { segment: { videoSourceId: ctx.videoId, generation: 1 } } }), g1SlotCount);
    await assert.rejects(videos.getSegmentSource(ctx.user, ctx.videoId, g1Segments[0].id), (e) => e.status === 404);
    const src = await videos.getSegmentSource(ctx.user, ctx.videoId, r.segments[1].id);
    assert.strictEqual(src.segment.generation, 2);
    assert.deepStrictEqual(src.chunks.map((c) => c.code), ["T003", "T004"]);
    const summary = (await videos.listVideos(ctx.user, { courseId: String(v.courseId), q: "[uji integrasi proses ulang]" })).items.find((x) => x.id === ctx.videoId);
    assert.deepStrictEqual({ seg: summary.segmentCount, slots: summary.slotCount, reviewed: summary.reviewedCount }, { seg: 2, slots: 6, reviewed: 0 });
    // Terbit ulang tanpa slot APPROVED pada generasi aktif.
    await assert.rejects(publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId }), (e) => e.code === "NOTHING_TO_PUBLISH");
});

test("proses ulang ALL gagal: generasi lama tetap aktif dan status dipulihkan", async () => {
    const { job } = await videos.reprocessVideo(ctx.user, ctx.videoId, { scope: "ALL" });
    const row = await prisma.processingJob.findUnique({ where: { id: job.id } });
    assert.strictEqual(row.generation, 3);
    assert.strictEqual(row.previousVideoStatus, "PUBLISHED");
    await claimOurs(job.id);
    await worker.saveTranscript(job.id, { modelRun: { ...RUN, task: "ASR" }, chunks: CHUNKS });
    assert.deepStrictEqual(await worker.failJob(job.id, { stage: "SEGMENTING", message: "uji gagal" }), { videoStatus: "PUBLISHED" });
    const v = await prisma.videoSource.findUnique({ where: { id: ctx.videoId } });
    assert.strictEqual(v.currentGeneration, 2);
    assert.strictEqual((await review.getReview(ctx.user, ctx.videoId)).summary.slotsTotal, 6);
    // Transkrip generasi gagal tetap tersimpan sebagai bukti (tidak aktif).
    assert.strictEqual(await prisma.transcriptChunk.count({ where: { videoSourceId: ctx.videoId, generation: 3 } }), CHUNKS.length);
});
