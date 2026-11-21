/**
 * Layanan review dosen: daftar slot, riwayat versi, sunting berversi, dan keputusan (LV-019; ADR-0017 §5).
 * Versi hanya ditambah lewat src/lib/versioning.js; versi 1 (MODEL_RAW) dan rawResponse tidak pernah diubah.
 * Daftar & ringkasan hanya memuat data aktif (ADR-0017 §7.1); riwayat boleh dibuka untuk slot mana pun.
 */
const prisma = require("../prismaClient");
const { ApiError } = require("../lib/apiError");
const { countExplanationWords } = require("../lib/wordCount");
const { findAccessibleVideo } = require("./VideoService");
const { lockSlot, appendQuestionVersion, appendExplanationVersion } = require("../lib/versioning");
const { OPEN_JOB_STAGES, ACTIVE_SLOT_WHERE, activeSegmentWhere, isActiveSlot } = require("../lib/generation");
const {
    validateQuestionPayload,
    validateExplanationPayload,
    validateDecisionPayload,
    isReviewable,
    checkApproval,
} = require("../lib/reviewValidation");

const aeWordLimit = () => {
    const n = parseInt(process.env.AE_WORD_LIMIT, 10);
    return Number.isInteger(n) && n > 0 ? n : 300;
};

/** Video yang masih diproses belum boleh disunting/diputuskan (slot dapat dibersihkan saat klaim ulang). */
const EDITABLE_VIDEO_STATUSES = ["READY_FOR_REVIEW", "FAILED", "PUBLISHED"];

function toIso(d) {
    return d ? new Date(d).toISOString() : null;
}

function userRef(u) {
    return u ? { id: u.id, name: u.name } : null;
}

function parseId(v) {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

// ---------------------------------------------------------------- DTO

const EDITOR = { select: { id: true, name: true } };
const LATEST_SLOT_INCLUDE = {
    questions: { orderBy: { versionNo: "desc" }, take: 1, include: { editedBy: EDITOR } },
    explanations: { orderBy: { versionNo: "desc" }, take: 1, include: { editedBy: EDITOR } },
    reviews: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: 1, include: { reviewer: EDITOR } },
};

function toQuestionDto(q) {
    if (!q) return null;
    return {
        id: q.id,
        versionNo: q.versionNo,
        source: q.source,
        stimulus: q.stimulus,
        stem: q.stem,
        options: q.options,
        answerKey: q.answerKey,
        concept: q.concept,
        cognitiveTarget: q.cognitiveTarget,
        evidenceIds: Array.isArray(q.evidenceIds) ? q.evidenceIds : [],
        editedBy: userRef(q.editedBy),
        createdAt: toIso(q.createdAt),
    };
}

function toExplanationDto(e, { withRaw = false } = {}) {
    if (!e) return null;
    const dto = {
        id: e.id,
        versionNo: e.versionNo,
        source: e.source,
        status: e.status,
        principle: e.principle,
        steps: Array.isArray(e.steps) ? e.steps : [],
        conclusion: e.conclusion,
        distractorExplanations: Array.isArray(e.distractorExplanations) ? e.distractorExplanations : [],
        evidenceIds: Array.isArray(e.evidenceIds) ? e.evidenceIds : [],
        wordCount: e.wordCount,
        overLimit: e.overLimit,
        failureReason: e.failureReason,
        editedBy: userRef(e.editedBy),
        createdAt: toIso(e.createdAt),
    };
    if (withRaw) dto.rawResponse = e.rawResponse === undefined ? null : e.rawResponse;
    return dto;
}

function toDecisionDto(r) {
    return { decision: r.decision, reason: r.reason, reviewer: userRef(r.reviewer), createdAt: toIso(r.createdAt) };
}

/** Slot DTO; `slot` memuat questions/explanations/reviews terbaru (LATEST_SLOT_INCLUDE) dan `segment`. */
function toSlotDto(slot, segment) {
    const question = slot.questions && slot.questions[0] ? slot.questions[0] : null;
    const explanation = slot.explanations && slot.explanations[0] ? slot.explanations[0] : null;
    const last = slot.reviews && slot.reviews[0] ? slot.reviews[0] : null;
    return {
        id: slot.id,
        slotIndex: slot.slotIndex,
        status: slot.status,
        failureReason: slot.reason,
        reviewStatus: slot.reviewStatus,
        filledManually: slot.filledManually,
        attemptNo: slot.attemptNo,
        superseded: slot.superseded,
        reviewable: isReviewable({ status: slot.status, filledManually: slot.filledManually, question }),
        question: toQuestionDto(question),
        explanation: toExplanationDto(explanation),
        // Rujukan selalu dari metadata segmen (bukan isi respons model).
        reference: {
            videoId: segment.videoSourceId,
            segmentId: segment.id,
            segmentIndex: segment.index,
            startSec: segment.startSec,
            endSec: segment.endSec,
        },
        lastDecision: last ? toDecisionDto(last) : null,
    };
}

function emptySummary() {
    return { slotsTotal: 0, reviewable: 0, reviewed: 0, approved: 0, needsRevision: 0, rejected: 0, draft: 0, failedValidation: 0 };
}

/** Ringkasan dari daftar Slot DTO (ADR-0017 §5). `draft` = slot reviewable yang masih DRAFT. */
function summarize(slots) {
    const s = emptySummary();
    for (const sl of slots) {
        s.slotsTotal++;
        if (sl.reviewable) s.reviewable++;
        if (sl.reviewStatus !== "DRAFT") s.reviewed++;
        if (sl.reviewStatus === "APPROVED") s.approved++;
        if (sl.reviewStatus === "NEEDS_REVISION") s.needsRevision++;
        if (sl.reviewStatus === "REJECTED") s.rejected++;
        if (sl.reviewStatus === "DRAFT" && sl.reviewable) s.draft++;
        if (sl.status !== "OK" && !sl.filledManually) s.failedValidation++;
    }
    return s;
}

// ---------------------------------------------------------------- akses slot

/** Ambil slot + segmen + video dengan aturan akses video yang sama (ADMIN semua; INSTRUCTOR unggahan sendiri/course terdaftar). */
async function findAccessibleSlot(user, slotId) {
    const id = parseId(slotId);
    const slot = id
        ? await prisma.questionSlot.findUnique({
              where: { id },
              select: { id: true, superseded: true, segment: { select: { id: true, videoSourceId: true, generation: true } } },
          })
        : null;
    if (!slot) throw new ApiError(404, "NOT_FOUND", "Slot tidak ditemukan");
    const video = await findAccessibleVideo(user, slot.segment.videoSourceId);
    return { slotId: slot.id, video, slot };
}

/**
 * Sunting/keputusan hanya untuk slot aktif pada video yang tidak sedang diproses, dan tidak pada segmen
 * yang sedang diproses ulang (job SEGMENT terbuka) → 409 VIDEO_NOT_READY.
 */
async function assertEditable(video, slot) {
    if (!EDITABLE_VIDEO_STATUSES.includes(video.status)) {
        throw new ApiError(409, "VIDEO_NOT_READY", "Video masih diproses; soal belum dapat diperiksa atau disunting");
    }
    if (slot) {
        if (!isActiveSlot(slot, slot.segment, video)) {
            throw new ApiError(409, "SLOT_NOT_ACTIVE", "Slot ini sudah digantikan hasil proses ulang; hanya dapat dilihat di riwayat");
        }
        const segJob = await prisma.processingJob.findFirst({
            where: { videoSourceId: video.id, scope: "SEGMENT", segmentId: slot.segment.id, stage: { in: OPEN_JOB_STAGES } },
            select: { id: true },
        });
        if (segJob) throw new ApiError(409, "VIDEO_NOT_READY", "Segmen ini sedang diproses ulang; soal belum dapat disunting atau diputuskan");
    }
}

async function loadSlotDto(slotId, client = prisma) {
    const slot = await client.questionSlot.findUnique({ where: { id: slotId }, include: { ...LATEST_SLOT_INCLUDE, segment: true } });
    return toSlotDto(slot, slot.segment);
}

/** Ambil slot terkunci + versi terbaru di dalam transaksi. */
async function loadLockedSlot(tx, slotId) {
    await lockSlot(tx, slotId);
    return tx.questionSlot.findUnique({ where: { id: slotId }, include: LATEST_SLOT_INCLUDE });
}

/** Suntingan setelah APPROVED mengembalikan status ke DRAFT. */
function statusAfterEdit(reviewStatus) {
    return reviewStatus === "APPROVED" ? "DRAFT" : reviewStatus;
}

// ---------------------------------------------------------------- GET review

/** Segmen aktif (urut indeks) beserta slot aktif dan versi terbarunya. */
function loadActiveSegments(video, client = prisma) {
    return client.videoSegment.findMany({
        where: activeSegmentWhere(video),
        orderBy: { index: "asc" },
        include: { slots: { where: ACTIVE_SLOT_WHERE, orderBy: { slotIndex: "asc" }, include: LATEST_SLOT_INCLUDE } },
    });
}

async function getReview(user, videoId) {
    const video = await findAccessibleVideo(user, videoId);
    const segments = await loadActiveSegments(video);
    const allSlots = [];
    const segOut = segments.map((seg) => {
        const slots = seg.slots.map((sl) => toSlotDto(sl, seg));
        allSlots.push(...slots);
        return { id: seg.id, index: seg.index, startSec: seg.startSec, endSec: seg.endSec, topic: seg.topic, status: seg.status, slots };
    });
    return {
        video: {
            id: video.id,
            title: video.title,
            durationSec: video.durationSec,
            status: video.status,
            materialGroup: video.materialGroup,
            courseId: video.courseId,
            chapterId: video.chapterId,
        },
        aeWordLimit: aeWordLimit(),
        summary: summarize(allSlots),
        segments: segOut,
    };
}

// ---------------------------------------------------------------- GET history

async function getHistory(user, slotIdParam) {
    const { slotId } = await findAccessibleSlot(user, slotIdParam);
    const slot = await prisma.questionSlot.findUnique({
        where: { id: slotId },
        include: {
            ...LATEST_SLOT_INCLUDE,
            segment: true,
        },
    });
    const [questionVersions, explanationVersions, decisions, attempts] = await Promise.all([
        prisma.questionVersion.findMany({ where: { slotId }, orderBy: { versionNo: "asc" }, include: { editedBy: EDITOR } }),
        prisma.explanationVersion.findMany({ where: { slotId }, orderBy: { versionNo: "asc" }, include: { editedBy: EDITOR } }),
        prisma.reviewRecord.findMany({ where: { slotId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], include: { reviewer: EDITOR } }),
        // Semua percobaan untuk posisi slot yang sama (LV-018: slot lama tetap dapat ditelusuri).
        prisma.questionSlot.findMany({
            where: { segmentId: slot.segmentId, slotIndex: slot.slotIndex },
            orderBy: { attemptNo: "asc" },
            select: { id: true, attemptNo: true, superseded: true, status: true, reviewStatus: true, createdAt: true },
        }),
    ]);
    return {
        slot: toSlotDto(slot, slot.segment),
        qgRawResponse: slot.rawResponse,
        questionVersions: questionVersions.map(toQuestionDto),
        explanationVersions: explanationVersions.map((e) => toExplanationDto(e, { withRaw: true })),
        decisions: decisions.map((r) => ({
            id: r.id,
            decision: r.decision,
            reason: r.reason,
            reviewer: userRef(r.reviewer),
            questionVersionId: r.questionVersionId,
            explanationVersionId: r.explanationVersionId,
            checklist: r.checklist,
            createdAt: toIso(r.createdAt),
        })),
        attempts: attempts.map((a) => ({
            slotId: a.id,
            attemptNo: a.attemptNo,
            superseded: a.superseded,
            status: a.status,
            reviewStatus: a.reviewStatus,
            createdAt: toIso(a.createdAt),
        })),
    };
}

// ---------------------------------------------------------------- PUT question

async function editQuestion(user, slotIdParam, body) {
    const { slotId, video, slot: slotRef } = await findAccessibleSlot(user, slotIdParam);
    await assertEditable(video, slotRef);
    const v = validateQuestionPayload(body);
    if (!v.ok) throw new ApiError(422, "VALIDATION", "Isian soal tidak valid", { fields: v.fields });

    await prisma.$transaction(async (tx) => {
        const slot = await loadLockedSlot(tx, slotId);
        const latest = slot.questions[0] || null;
        // Slot gagal tanpa soal → diisi manual; status slot asli tetap tersimpan untuk evaluasi.
        const fillManually = !latest && slot.status !== "OK";
        await appendQuestionVersion(tx, slotId, {
            source: "INSTRUCTOR_EDIT",
            qid: latest ? latest.qid : null,
            stimulus: v.value.stimulus,
            stem: v.value.stem,
            options: v.value.options,
            answerKey: v.value.answerKey,
            concept: v.value.concept,
            cognitiveTarget: v.value.cognitiveTarget,
            evidenceIds: latest && Array.isArray(latest.evidenceIds) ? latest.evidenceIds : [],
            editedById: user.id,
        });
        const data = {};
        if (fillManually) data.filledManually = true;
        const next = statusAfterEdit(slot.reviewStatus);
        if (next !== slot.reviewStatus) data.reviewStatus = next;
        if (Object.keys(data).length) await tx.questionSlot.update({ where: { id: slotId }, data });
    });
    return loadSlotDto(slotId);
}

// ---------------------------------------------------------------- PUT explanation

async function editExplanation(user, slotIdParam, body) {
    const { slotId, video, slot: slotRef } = await findAccessibleSlot(user, slotIdParam);
    await assertEditable(video, slotRef);

    await prisma.$transaction(async (tx) => {
        const slot = await loadLockedSlot(tx, slotId);
        const question = slot.questions[0] || null;
        if (!question) throw new ApiError(409, "NO_QUESTION", "Slot belum memiliki soal; isi soal terlebih dahulu sebelum pembahasan");

        const v = validateExplanationPayload(body, question.answerKey);
        if (v.code === "VALIDATION") throw new ApiError(422, "VALIDATION", "Isian pembahasan tidak valid", { fields: v.fields });
        if (v.code === "DISTRACTOR_MISMATCH") {
            throw new ApiError(
                422,
                "DISTRACTOR_MISMATCH",
                `Alasan pengecoh harus tepat 3, untuk opsi ${v.expected.join(", ")} (opsi selain kunci terbaru ${question.answerKey})`,
                { expected: v.expected }
            );
        }

        const prev = slot.explanations[0] || null;
        const content = { ...v.value, evidenceIds: prev && Array.isArray(prev.evidenceIds) ? prev.evidenceIds : [] };
        const wordCount = countExplanationWords(content);
        await appendExplanationVersion(tx, slotId, {
            source: "INSTRUCTOR_EDIT",
            status: "ok",
            principle: content.principle,
            steps: content.steps,
            conclusion: content.conclusion,
            distractorExplanations: content.distractorExplanations,
            evidenceIds: content.evidenceIds,
            wordCount,
            overLimit: wordCount > aeWordLimit(),
            editedById: user.id,
        });
        const next = statusAfterEdit(slot.reviewStatus);
        if (next !== slot.reviewStatus) await tx.questionSlot.update({ where: { id: slotId }, data: { reviewStatus: next } });
    });
    return loadSlotDto(slotId);
}

// ---------------------------------------------------------------- POST decision

async function decide(user, slotIdParam, body) {
    const { slotId, video, slot: slotRef } = await findAccessibleSlot(user, slotIdParam);
    await assertEditable(video, slotRef);
    const v = validateDecisionPayload(body);
    if (!v.ok) throw new ApiError(422, "VALIDATION", "Isian keputusan tidak valid", { fields: v.fields });
    const { decision, reviewStatus, reason, checklist, reviewDurationSec } = v.value;

    await prisma.$transaction(async (tx) => {
        const slot = await loadLockedSlot(tx, slotId);
        const question = slot.questions[0] || null;
        const explanation = slot.explanations[0] || null;
        if (decision === "APPROVE") {
            const reasons = checkApproval({ slot, question, explanation, checklist });
            if (reasons.length) throw new ApiError(422, "CANNOT_APPROVE", "Soal belum dapat disetujui", { reasons });
        }
        await tx.reviewRecord.create({
            data: {
                slotId,
                reviewerId: user.id,
                decision: reviewStatus,
                reason,
                questionVersionId: question ? question.id : null,
                explanationVersionId: explanation ? explanation.id : null,
                checklist: checklist === null ? undefined : checklist,
                reviewDurationSec,
            },
        });
        await tx.questionSlot.update({ where: { id: slotId }, data: { reviewStatus } });
    });
    return loadSlotDto(slotId);
}

module.exports = { getReview, getHistory, editQuestion, editExplanation, decide, summarize, toSlotDto, loadActiveSegments, aeWordLimit };
