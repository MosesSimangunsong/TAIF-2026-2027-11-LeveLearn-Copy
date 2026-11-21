// Uji integrasi API mahasiswa (LV-029) + pencatatan waktu (LV-027) terhadap database dev.
// Membuat course, chapter, video, publikasi, dan keikutsertaan uji sendiri lalu menghapus semuanya di akhir.
// Mahasiswa memakai akun STUDENT yang sudah ada (tidak membuat pengguna baru); keikutsertaannya pada course uji
// dibuat lalu dihapus. Klaim memakai WorkerService.claimJob asli, sehingga uji menolak berjalan bila ada job QUEUED lain.
// Jalankan: npm run test:student-db
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const prisma = require("../../prismaClient");
const worker = require("../WorkerService");
const review = require("../ReviewService");
const publication = require("../PublicationService");
const student = require("../StudentService");
const ops = require("../OpsReportService");

const ctx = {};
const RUN = { task: "QG", mode: "mock", promptVersion: "uji", device: "cpu-uji" };
const CHECK = { format: true, clarity: true, answerable: true, key: true, distractors: true, unique: true };
const CHUNKS = [
    { code: "T001", startSec: 0, endSec: 25, text: "Pembukaan" },
    { code: "T002", startSec: 25, endSec: 50, text: "Modus ponens" },
    { code: "T003", startSec: 50, endSec: 75, text: "Modus tollens" },
    { code: "T004", startSec: 75, endSec: 100, text: "Penutup" },
];
const SEGMENTS = [
    { index: 1, startChunk: "T001", endChunk: "T002", topic: "MP" },
    { index: 2, startChunk: "T003", endChunk: "T004", topic: "MT" },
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
            question: { qid: `Q00${i}`, stem: `${tag} soal ${i}?`, options: { A: `a${i}`, B: `b${i}`, C: `c${i}`, D: `d${i}` }, answerKey: "A", evidenceIds: ["T001"] },
        })),
    };
}
const AE = {
    modelRun: { ...RUN, task: "AE", extra: { inputTokens: 100, outputTokens: 50, peakMemoryGiB: 1.5 } },
    rawText: "RAW-AE-RAHASIA",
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

const asStudent = () => ({ id: ctx.student.id, role: "STUDENT", name: ctx.student.name });
const asOther = () => ({ id: ctx.other.id, role: "STUDENT", name: ctx.other.name });

test.before(async () => {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true, name: true, role: true } });
    const studs = await prisma.user.findMany({ where: { role: "STUDENT" }, orderBy: { id: "asc" }, take: 2, select: { id: true, name: true } });
    assert.ok(admin && studs.length === 2, "butuh satu ADMIN dan dua STUDENT di database dev");
    ctx.user = admin;
    [ctx.student, ctx.other] = studs;
    // Poin akun dev dipulihkan di akhir (ADR-0019: latihan menambah poin).
    ctx.pointsBefore = (await prisma.user.findUnique({ where: { id: ctx.student.id }, select: { points: true } })).points;
    const course = await prisma.course.create({ data: { code: "UJI-LV029", name: "[uji integrasi mahasiswa] boleh dihapus", description: "uji" } });
    ctx.courseId = course.id;
    const chapter = await prisma.chapter.create({ data: { name: "[uji] Bab 1", description: "uji", level: 1, courseId: course.id, type: "VIDEO" } });
    ctx.chapterId = chapter.id;
    const video = await prisma.videoSource.create({
        data: {
            courseId: course.id,
            title: "[uji integrasi mahasiswa] boleh dihapus",
            materialGroup: "DEDUKSI_HILBERT",
            originalFileName: "uji.mp4",
            filePath: "videos/uji/source.mp4",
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
    ctx.jobId = job.id;
});

test.after(async () => {
    if (ctx.student) await prisma.user.update({ where: { id: ctx.student.id }, data: { points: ctx.pointsBefore } });
    if (ctx.videoId) {
        await prisma.practiceAttempt.deleteMany({ where: { videoSourceId: ctx.videoId } });
        await prisma.publicationVersion.deleteMany({ where: { videoSourceId: ctx.videoId } });
        await prisma.videoSource.deleteMany({ where: { id: ctx.videoId } });
    }
    // Course uji dihapus: chapter & UserCourse ikut terhapus (cascade).
    if (ctx.courseId) await prisma.course.deleteMany({ where: { id: ctx.courseId } });
    await prisma.$disconnect();
});

test("pipeline tiruan mencatat waktu antre & per tahap (LV-027)", async () => {
    const others = await prisma.processingJob.count({ where: { stage: "QUEUED", id: { not: ctx.jobId } } });
    assert.strictEqual(others, 0, "ada job QUEUED lain di database dev; uji dihentikan agar tidak mengklaimnya");
    const r = await worker.claimJob("uji-mahasiswa");
    assert.strictEqual(r.job.id, ctx.jobId);
    await worker.heartbeat(ctx.jobId, { stage: "TRANSCRIBING", progress: 5 });
    await worker.saveTranscript(ctx.jobId, { modelRun: { ...RUN, task: "ASR" }, chunks: CHUNKS });
    await worker.heartbeat(ctx.jobId, { stage: "SEGMENTING", progress: 20 });
    const { segments } = await worker.saveSegments(ctx.jobId, { modelRun: { ...RUN, task: "SEGMENTATION" }, segments: SEGMENTS });
    await worker.heartbeat(ctx.jobId, { stage: "GENERATING", progress: 50 });
    for (const s of segments) {
        const { slots } = await worker.saveQg(ctx.jobId, s.id, qgBody(`s${s.index}`));
        for (const sl of slots) await worker.saveAe(ctx.jobId, sl.id, AE);
    }
    await worker.heartbeat(ctx.jobId, { stage: "VALIDATING", progress: 95 });
    assert.deepStrictEqual(await worker.completeJob(ctx.jobId), { videoStatus: "READY_FOR_REVIEW" });

    const job = await prisma.processingJob.findUnique({ where: { id: ctx.jobId } });
    assert.deepStrictEqual(job.stageTimings.map((t) => t.stage), ["QUEUED", "TRANSCRIBING", "SEGMENTING", "GENERATING", "VALIDATING"]);
    assert.ok(job.stageTimings.every((t) => t.startedAt && t.endedAt && t.attempt === 1));
    assert.strictEqual(job.stageTimings.at(-1).endReason, "DONE");

    const rv = await review.getReview(ctx.user, ctx.videoId);
    ctx.slots = rv.segments.flatMap((s) => s.slots.map((sl) => ({ ...sl, segmentIndex: s.index, segmentId: s.id })));
    assert.strictEqual(ctx.slots.length, 6);
});

test("belum terbit: 404 NOT_PUBLISHED; tidak terdaftar: 403", async () => {
    await assert.rejects(student.getUnit(asStudent(), ctx.videoId), (e) => e.status === 403);
    await prisma.userCourse.create({ data: { userId: ctx.student.id, courseId: ctx.courseId } });
    await assert.rejects(student.getUnit(asStudent(), ctx.videoId), (e) => e.status === 404 && e.code === "NOT_PUBLISHED");
    await assert.rejects(student.getPractice(asStudent(), ctx.videoId), (e) => e.code === "NOT_PUBLISHED");
    await assert.rejects(student.getStudentStreamTarget(asStudent(), ctx.videoId), (e) => e.code === "NOT_PUBLISHED");
    assert.deepStrictEqual(await student.listUnits(asStudent(), ctx.courseId), { items: [] });
});

test("terbit: daftar unit, detail, segmen tanpa soal tetap tampil", async () => {
    const seg1 = ctx.slots.filter((s) => s.segmentIndex === 1);
    // Keputusan dengan lama pemeriksaan (LV-027) dan tanpa (kompatibel mundur).
    await review.decide(ctx.user, seg1[0].id, { decision: "APPROVE", checklist: CHECK, reviewDurationSec: 42.5 });
    await review.decide(ctx.user, seg1[2].id, { decision: "APPROVE", checklist: CHECK });
    await review.decide(ctx.user, seg1[1].id, { decision: "REJECT", reason: "kabur", reviewDurationSec: 10 });
    const rec = await prisma.reviewRecord.findFirst({ where: { slotId: seg1[0].id }, orderBy: { id: "desc" } });
    assert.strictEqual(rec.reviewDurationSec, 42.5);
    const { publication: pub } = await publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId });
    ctx.pub1 = pub.id;

    const list = await student.listUnits(asStudent(), ctx.courseId);
    assert.strictEqual(list.items.length, 1);
    const u = list.items[0];
    assert.deepStrictEqual(
        { videoId: u.videoId, segmentCount: u.segmentCount, questionCount: u.questionCount, publicationId: u.publicationId, lastAttempt: u.lastAttempt },
        { videoId: ctx.videoId, segmentCount: 2, questionCount: 2, publicationId: ctx.pub1, lastAttempt: null }
    );
    assert.deepStrictEqual(u.chapter, { id: ctx.chapterId, name: "[uji] Bab 1" });

    const unit = await student.getUnit(asStudent(), ctx.videoId);
    assert.strictEqual(unit.streamPath, `/api/videos/${ctx.videoId}/stream`);
    assert.strictEqual(unit.unit.courseId, ctx.courseId);
    assert.deepStrictEqual(unit.segments.map((s) => [s.index, s.questionCount, s.startSec, s.endSec]), [[1, 2, 0, 50], [2, 0, 50, 100]]);
    assert.ok(await student.getStudentStreamTarget(asStudent(), ctx.videoId));

    // Mahasiswa lain (tidak terdaftar) ditolak di semua endpoint.
    await assert.rejects(student.listUnits(asOther(), ctx.courseId), (e) => e.status === 403);
    await assert.rejects(student.getPractice(asOther(), ctx.videoId), (e) => e.status === 403);
    await assert.rejects(student.getStudentStreamTarget(asOther(), ctx.videoId), (e) => e.status === 403);
});

test("latihan tanpa kunci; kirim jawaban dinilai; terakhir", async () => {
    const pr = await student.getPractice(asStudent(), ctx.videoId);
    assert.strictEqual(pr.publicationId, ctx.pub1);
    assert.deepStrictEqual(pr.items.map((i) => i.number), [1, 2]);
    const text = JSON.stringify(pr);
    for (const leak of ["answerKey", "principle", "explanation", "RAW-"]) assert.ok(!text.includes(leak), `bocor: ${leak}`);
    ctx.items = pr.items;

    await assert.rejects(
        student.submitAttempt(asStudent(), ctx.videoId, { publicationId: ctx.pub1, answers: [{ slotId: ctx.slots[3].id, choice: "A" }] }),
        (e) => e.status === 422 && e.code === "VALIDATION"
    );
    await assert.rejects(
        student.submitAttempt(asStudent(), ctx.videoId, { publicationId: 999999999, answers: [] }),
        (e) => e.status === 422 && !!e.extra.fields.publicationId
    );

    // Soal 1 benar, soal 2 tidak dijawab → 1/2 = 50.
    const { attempt, reward } = await student.submitAttempt(asStudent(), ctx.videoId, {
        publicationId: ctx.pub1,
        answers: [{ slotId: pr.items[0].slotId, choice: "A" }],
    });
    assert.deepStrictEqual([attempt.correct, attempt.total, attempt.score], [1, 2, 50]);
    // ADR-0019: percobaan pertama = +50 poin; satu-satunya video di satu-satunya chapter -> chapter & course selesai.
    assert.deepStrictEqual(reward, { pointsAwarded: 50, firstAttempt: true, chapterCompleted: true, courseProgress: 100 });
    const pts = (await prisma.user.findUnique({ where: { id: ctx.student.id }, select: { points: true } })).points;
    assert.strictEqual(pts, (ctx.pointsBefore || 0) + 50);
    const uc = await prisma.userChapter.findFirst({ where: { userId: ctx.student.id, chapterId: ctx.chapterId } });
    assert.strictEqual(uc.isCompleted, true);
    const course = await prisma.userCourse.findFirst({ where: { userId: ctx.student.id, courseId: ctx.courseId } });
    assert.deepStrictEqual([course.progress, course.currentChapter, course.isCompleted], [100, 2, true]);
    assert.strictEqual(attempt.items[0].answerKey, "A");
    assert.strictEqual(attempt.items[1].choice, null);
    assert.strictEqual(attempt.items[1].correct, false);
    assert.strictEqual(attempt.items[0].explanation.principle, "Prinsip.");
    assert.deepStrictEqual(attempt.items[0].segmentRef, { segmentIndex: 1, startSec: 0, endSec: 50 });
    assert.ok(!JSON.stringify(attempt).includes("RAW-"));
    ctx.attempt1 = attempt.id;

    const latest = await student.getLatestAttempt(asStudent(), ctx.videoId);
    assert.strictEqual(latest.attempt.id, attempt.id);
    const list = await student.listUnits(asStudent(), ctx.courseId);
    assert.strictEqual(list.items[0].lastAttempt.score, 50);
    await assert.rejects(student.getLatestAttempt({ id: ctx.user.id, role: "ADMIN" }, ctx.videoId), (e) => e.code === "NO_ATTEMPT");
});

test("terbit ulang setelah suntingan: percobaan lama tetap dinilai dengan publikasi lamanya", async () => {
    const slotId = ctx.items[0].slotId;
    await review.editQuestion(ctx.user, slotId, {
        stimulus: null,
        stem: "Soal disunting?",
        options: { A: "a1", B: "b1", C: "c1", D: "d1" },
        answerKey: "B",
        concept: null,
        cognitiveTarget: null,
    });
    await review.editExplanation(ctx.user, slotId, {
        principle: "Prinsip baru.",
        steps: [{ order: 1, statement: "Langkah baru." }],
        conclusion: "Jadi B.",
        distractorExplanations: ["A", "C", "D"].map((o) => ({ optionId: o, reason: `${o} keliru.` })),
    });
    await review.decide(ctx.user, slotId, { decision: "APPROVE", checklist: CHECK, reviewDurationSec: 30 });
    const { publication: pub2 } = await publication.publish(ctx.user, ctx.videoId, { chapterId: ctx.chapterId });
    assert.notStrictEqual(pub2.id, ctx.pub1);

    const pr = await student.getPractice(asStudent(), ctx.videoId);
    assert.strictEqual(pr.publicationId, pub2.id);
    assert.strictEqual(pr.items[0].stem, "Soal disunting?");

    // Percobaan lama tetap tampil dengan versi publikasi pertama.
    const old = await prisma.practiceAttempt.findUnique({ where: { id: ctx.attempt1 } });
    assert.strictEqual(old.publicationVersionId, ctx.pub1);
    const latestOld = await student.getLatestAttempt(asStudent(), ctx.videoId);
    assert.strictEqual(latestOld.attempt.publicationId, ctx.pub1);
    assert.strictEqual(latestOld.attempt.items[0].answerKey, "A");
    assert.notStrictEqual(latestOld.attempt.items[0].stem, "Soal disunting?");

    // Mulai sebelum terbit ulang: publikasi lama masih boleh dikirim dan dinilai dengan kunci lama.
    const viaOld = await student.submitAttempt(asStudent(), ctx.videoId, { publicationId: ctx.pub1, answers: [{ slotId, choice: "A" }] });
    assert.strictEqual(viaOld.attempt.items[0].correct, true);
    assert.strictEqual(viaOld.reward.pointsAwarded, 0, "latihan ulang tidak menambah poin");
    const viaNew = await student.submitAttempt(asStudent(), ctx.videoId, { publicationId: pub2.id, answers: [{ slotId, choice: "A" }] });
    assert.strictEqual(viaNew.attempt.items[0].correct, false);
    assert.strictEqual(viaNew.attempt.items[0].answerKey, "B");
    assert.strictEqual(viaNew.attempt.items[0].explanation.principle, "Prinsip baru.");

    // Pratinjau dosen/admin memakai aturan akses video.
    const preview = await student.getUnit(ctx.user, ctx.videoId);
    assert.strictEqual(preview.unit.publicationId, pub2.id);
});

test("laporan operasional: tahap, pemanggilan model, waktu review (LV-027)", async () => {
    const r = await ops.getOpsReport(ctx.user, ctx.videoId);
    assert.deepStrictEqual(r.stages.map((s) => s.stage), ["QUEUED", "TRANSCRIBING", "SEGMENTING", "GENERATING", "VALIDATING"]);
    assert.deepStrictEqual(
        r.modelCalls.map((t) => [t.task, t.calls]),
        [["ASR", 1], ["SEGMENTATION", 1], ["QG", 2], ["AE", 6]]
    );
    assert.strictEqual(r.modelCalls.find((t) => t.task === "AE").outputTokens, 300);
    assert.deepStrictEqual(r.resources, { devices: ["cpu-uji"], peakMemoryGiB: 1.5 });
    assert.deepStrictEqual(r.counts, { activeSegments: 2, activeSlots: 6, okSlots: 6, approvedSlots: 2 });
    assert.strictEqual(r.review.reviewSec, 82.5);
    const { csv } = await ops.getOpsReportCsv(ctx.user, ctx.videoId);
    assert.ok(csv.includes(`${ctx.videoId},review,,reviewSec,82.5`));
});
