// Uji integrasi ReviewService terhadap database dev (DATABASE_URL di .env).
// Membuat video uji sendiri (tanpa berkas) lalu menghapusnya kembali (cascade) di akhir.
// Jalankan: npm run test:review-db
require("dotenv").config();
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const prisma = require("../../prismaClient");
const review = require("../ReviewService");

const ctx = {};

const Q = {
    stimulus: null,
    stem: "Diketahui p → q dan p. Kesimpulan yang sah adalah …",
    options: { A: "q", B: "¬p", C: "¬q", D: "q → p" },
    answerKey: "A",
    concept: "modus ponens",
    cognitiveTarget: "MENERAPKAN",
};
const E = (ids) => ({
    principle: "Modus ponens: dari p → q dan p diperoleh q.",
    steps: [{ order: 1, statement: "Dengan modus ponens diperoleh q." }],
    conclusion: "Jadi jawabannya q.",
    distractorExplanations: ids.map((id) => ({ optionId: id, reason: `Opsi ${id} keliru.` })),
});
const CHECK = { format: true, clarity: true, answerable: true, key: true, distractors: true, unique: true };

test.before(async () => {
    const admin = await prisma.user.findFirst({ where: { role: "ADMIN" }, select: { id: true, name: true, role: true } });
    const course = await prisma.course.findFirst({ select: { id: true } });
    assert.ok(admin && course, "butuh minimal satu ADMIN dan satu course di database dev");
    ctx.user = admin;
    const video = await prisma.videoSource.create({
        data: {
            courseId: course.id,
            title: "[uji integrasi review] boleh dihapus",
            materialGroup: "BDD",
            originalFileName: "uji.mp4",
            filePath: "",
            mimeType: "video/mp4",
            sizeBytes: BigInt(1),
            sha256: crypto.randomBytes(32).toString("hex"),
            durationSec: 100,
            permissionConfirmed: true,
            status: "READY_FOR_REVIEW",
            uploadedById: admin.id,
        },
    });
    ctx.videoId = video.id;
    const seg = await prisma.videoSegment.create({
        data: { videoSourceId: video.id, index: 1, startSec: 0, endSec: 100, chunkStart: "T001", chunkEnd: "T002", status: "GENERATED" },
    });
    const okSlot = await prisma.questionSlot.create({
        data: { segmentId: seg.id, slotIndex: 1, status: "OK", parseStatus: "parsed", rawResponse: "RAW-QG" },
    });
    await prisma.questionVersion.create({
        data: { slotId: okSlot.id, versionNo: 1, source: "MODEL_RAW", ...Q, evidenceIds: ["T001"] },
    });
    await prisma.explanationVersion.create({
        data: { slotId: okSlot.id, versionNo: 1, source: "MODEL_RAW", rawResponse: "RAW-AE", parseStatus: "parsed", status: "ok", ...E(["B", "C", "D"]), wordCount: 10 },
    });
    const failSlot = await prisma.questionSlot.create({
        data: { segmentId: seg.id, slotIndex: 2, status: "GENERATION_FAILED", reason: "uji", parseStatus: "failed", rawResponse: "RAW-QG" },
    });
    ctx.okSlotId = okSlot.id;
    ctx.failSlotId = failSlot.id;
});

test.after(async () => {
    if (ctx.videoId) await prisma.videoSource.delete({ where: { id: ctx.videoId } });
    await prisma.$disconnect();
});

test("sunting soal membuat v2, v1 & rawResponse tetap, APPROVED → DRAFT", async () => {
    const v1Before = await prisma.questionVersion.findUnique({ where: { slotId_versionNo: { slotId: ctx.okSlotId, versionNo: 1 } } });
    let slot = await review.decide(ctx.user, ctx.okSlotId, { decision: "APPROVE", checklist: CHECK });
    assert.strictEqual(slot.reviewStatus, "APPROVED");

    slot = await review.editQuestion(ctx.user, ctx.okSlotId, { ...Q, stem: "Stem disunting" });
    assert.strictEqual(slot.question.versionNo, 2);
    assert.strictEqual(slot.question.source, "INSTRUCTOR_EDIT");
    assert.strictEqual(slot.question.editedBy.id, ctx.user.id);
    assert.strictEqual(slot.reviewStatus, "DRAFT");

    const v1After = await prisma.questionVersion.findUnique({ where: { slotId_versionNo: { slotId: ctx.okSlotId, versionNo: 1 } } });
    assert.deepStrictEqual(v1After, v1Before);
    const raw = await prisma.questionSlot.findUnique({ where: { id: ctx.okSlotId }, select: { rawResponse: true } });
    assert.strictEqual(raw.rawResponse, "RAW-QG");
});

test("mengubah versi 1 lewat client service menghasilkan galat IMMUTABLE_VERSION", async () => {
    await assert.rejects(
        prisma.questionVersion.update({ where: { slotId_versionNo: { slotId: ctx.okSlotId, versionNo: 1 } }, data: { stem: "x" } }),
        (e) => e.code === "IMMUTABLE_VERSION"
    );
    await assert.rejects(
        prisma.explanationVersion.delete({ where: { slotId_versionNo: { slotId: ctx.okSlotId, versionNo: 1 } } }),
        (e) => e.code === "IMMUTABLE_VERSION"
    );
    await assert.rejects(prisma.questionSlot.update({ where: { id: ctx.okSlotId }, data: { rawResponse: "x" } }), (e) => e.code === "IMMUTABLE_VERSION");
});

test("ganti kunci A→B tanpa sesuaikan pengecoh → DISTRACTOR_MISMATCH & CANNOT_APPROVE", async () => {
    await review.editQuestion(ctx.user, ctx.okSlotId, { ...Q, answerKey: "B" });
    await assert.rejects(review.editExplanation(ctx.user, ctx.okSlotId, E(["B", "C", "D"])), (e) => e.code === "DISTRACTOR_MISMATCH" && e.extra.expected.join() === "A,C,D");
    await assert.rejects(review.decide(ctx.user, ctx.okSlotId, { decision: "APPROVE", checklist: CHECK }), (e) => e.code === "CANNOT_APPROVE");
    const slot = await review.editExplanation(ctx.user, ctx.okSlotId, E(["A", "C", "D"]));
    assert.strictEqual(slot.explanation.versionNo, 2);
    assert.ok(slot.explanation.wordCount > 0);
});

test("slot gagal diisi manual → filledManually, reviewable, dapat disetujui", async () => {
    await assert.rejects(review.editExplanation(ctx.user, ctx.failSlotId, E(["B", "C", "D"])), (e) => e.code === "NO_QUESTION");
    let slot = await review.editQuestion(ctx.user, ctx.failSlotId, Q);
    assert.strictEqual(slot.filledManually, true);
    assert.strictEqual(slot.status, "GENERATION_FAILED");
    assert.strictEqual(slot.question.versionNo, 1);
    assert.strictEqual(slot.question.source, "INSTRUCTOR_EDIT");
    assert.strictEqual(slot.reviewable, true);
    await review.editExplanation(ctx.user, ctx.failSlotId, E(["B", "C", "D"]));
    slot = await review.decide(ctx.user, ctx.failSlotId, { decision: "APPROVE", checklist: CHECK });
    assert.strictEqual(slot.reviewStatus, "APPROVED");
});

test("riwayat urut dari lama ke baru dan ringkasan konsisten", async () => {
    const h = await review.getHistory(ctx.user, ctx.okSlotId);
    assert.deepStrictEqual(h.questionVersions.map((v) => v.versionNo), [1, 2, 3]);
    assert.strictEqual(h.questionVersions[0].source, "MODEL_RAW");
    assert.strictEqual(h.explanationVersions[0].rawResponse, "RAW-AE");
    assert.strictEqual(h.qgRawResponse, "RAW-QG");
    const r = await review.getReview(ctx.user, ctx.videoId);
    assert.deepStrictEqual(
        { total: r.summary.slotsTotal, reviewable: r.summary.reviewable, approved: r.summary.approved, failed: r.summary.failedValidation },
        { total: 2, reviewable: 2, approved: 1, failed: 0 }
    );
});
