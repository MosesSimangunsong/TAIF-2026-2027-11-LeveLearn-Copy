/**
 * Aturan latihan mahasiswa (LV-029, ADR-0017 §8). Fungsi murni (diuji unit).
 *
 * - Konten selalu dari item PublicationVersion (id versi soal & pembahasan yang tercatat), tidak dari draf.
 * - Urutan item: segmen (segmentIndex), lalu slot (slotIndex). `number` mulai 1.
 * - Penilaian memakai `answerKey` versi soal di publikasi yang dikirim; item tanpa jawaban = salah.
 * - `score` = round(correct / total × 100).
 */
const CHOICES = ["A", "B", "C", "D"];

/** Item publikasi (PublicationVersion.items) yang sudah diurutkan, dengan nomor 1..n. */
function orderPublicationItems(items) {
    return [...(Array.isArray(items) ? items : [])]
        .filter((it) => it && Number.isInteger(it.slotId))
        .sort((a, b) => a.segmentIndex - b.segmentIndex || a.slotIndex - b.slotIndex || a.slotId - b.slotId)
        .map((it, i) => ({ ...it, number: i + 1 }));
}

function scorePercent(correct, total) {
    if (!total) return 0;
    return Math.round((correct / total) * 100);
}

function normalizeOptions(options) {
    const o = options && typeof options === "object" ? options : {};
    const out = {};
    for (const k of CHOICES) out[k] = typeof o[k] === "string" ? o[k] : o[k] == null ? "" : String(o[k]);
    return out;
}

function segmentRefOf(item, segmentsById) {
    const seg = segmentsById.get(item.segmentId);
    return {
        segmentIndex: seg ? seg.index : item.segmentIndex,
        startSec: seg ? seg.startSec : null,
        endSec: seg ? seg.endSec : null,
    };
}

/**
 * Item latihan TANPA kunci dan pembahasan.
 * @param {object[]} items          PublicationVersion.items
 * @param {Map<number,object>} questionsById  QuestionVersion per id
 * @param {Map<number,object>} segmentsById   VideoSegment per id
 */
function buildPracticeItems(items, questionsById, segmentsById) {
    return orderPublicationItems(items).map((it) => {
        const q = questionsById.get(it.questionVersionId) || {};
        const ref = segmentRefOf(it, segmentsById);
        // Daftar field eksplisit: answerKey/pembahasan tidak pernah ikut.
        return {
            slotId: it.slotId,
            number: it.number,
            segmentIndex: ref.segmentIndex,
            startSec: ref.startSec,
            endSec: ref.endSec,
            stimulus: q.stimulus ?? null,
            stem: q.stem ?? "",
            options: normalizeOptions(q.options),
        };
    });
}

/**
 * Validasi body POST …/practice/attempts (bentuk saja).
 * @returns {{ ok: true, publicationId: number, answers: {slotId:number, choice:string|null}[] } | { ok: false, fields: object }}
 */
function validateAttemptBody(body) {
    const fields = {};
    if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, fields: { body: "Body harus berupa objek JSON" } };
    const publicationId = Number(body.publicationId);
    if (body.publicationId === undefined || body.publicationId === null || !Number.isInteger(publicationId) || publicationId <= 0) {
        fields.publicationId = "publicationId wajib berupa id publikasi";
    }
    const answers = [];
    if (!Array.isArray(body.answers)) {
        fields.answers = "answers wajib berupa daftar";
    } else {
        const seen = new Set();
        body.answers.forEach((a, i) => {
            if (!a || typeof a !== "object") {
                fields[`answers[${i}]`] = "Jawaban harus berupa objek";
                return;
            }
            const slotId = Number(a.slotId);
            if (!Number.isInteger(slotId) || slotId <= 0) {
                fields[`answers[${i}].slotId`] = "slotId tidak valid";
                return;
            }
            if (seen.has(slotId)) {
                fields[`answers[${i}].slotId`] = `slotId ${slotId} dikirim lebih dari sekali`;
                return;
            }
            seen.add(slotId);
            const choice = a.choice === undefined || a.choice === null || a.choice === "" ? null : a.choice;
            if (choice !== null && !CHOICES.includes(choice)) {
                fields[`answers[${i}].choice`] = "choice harus A, B, C, D, atau null";
                return;
            }
            answers.push({ slotId, choice });
        });
    }
    if (Object.keys(fields).length) return { ok: false, fields };
    return { ok: true, publicationId, answers };
}

/**
 * Nilai jawaban terhadap item publikasi.
 * @param {object[]} items          PublicationVersion.items
 * @param {{slotId:number, choice:string|null}[]} answers  sudah lolos validateAttemptBody
 * @param {Map<number,object>} questionsById  QuestionVersion per id (memuat answerKey)
 * @returns {{ ok: true, correct, total, score, rows: object[] } | { ok: false, fields: object }}
 *   rows = [{ slotId, number, questionVersionId, explanationVersionId, choice, correct }] urut nomor.
 */
function gradeAttempt(items, answers, questionsById) {
    const ordered = orderPublicationItems(items);
    const bySlot = new Map(ordered.map((it) => [it.slotId, it]));
    const fields = {};
    for (const a of answers) {
        if (!bySlot.has(a.slotId)) fields[`answers.slotId.${a.slotId}`] = `Soal ${a.slotId} bukan bagian dari publikasi ini`;
    }
    if (Object.keys(fields).length) return { ok: false, fields };
    const choiceBySlot = new Map(answers.map((a) => [a.slotId, a.choice]));
    let correct = 0;
    const rows = ordered.map((it) => {
        const q = questionsById.get(it.questionVersionId);
        const choice = choiceBySlot.has(it.slotId) ? choiceBySlot.get(it.slotId) : null;
        const isCorrect = !!q && choice !== null && choice === q.answerKey;
        if (isCorrect) correct += 1;
        return {
            slotId: it.slotId,
            number: it.number,
            questionVersionId: it.questionVersionId,
            explanationVersionId: it.explanationVersionId,
            choice,
            correct: isCorrect,
        };
    });
    const total = ordered.length;
    return { ok: true, correct, total, score: scorePercent(correct, total), rows };
}

function toIso(d) {
    return d ? new Date(d).toISOString() : null;
}

function toExplanationOut(e) {
    if (!e) return null;
    return {
        principle: e.principle ?? null,
        steps: Array.isArray(e.steps) ? e.steps : [],
        conclusion: e.conclusion ?? null,
        distractorExplanations: Array.isArray(e.distractorExplanations) ? e.distractorExplanations : [],
    };
}

/**
 * AttemptDto (ADR-0017 §8). Item mengikuti urutan publikasi percobaan itu.
 * @param {object} attempt  PracticeAttempt + answers
 * @param {object[]} items  PublicationVersion.items milik attempt.publicationVersionId
 */
function toAttemptDto(attempt, items, questionsById, explanationsById, segmentsById) {
    const answerBySlot = new Map((attempt.answers || []).map((a) => [a.slotId, a]));
    const out = [];
    for (const it of orderPublicationItems(items)) {
        const ans = answerBySlot.get(it.slotId);
        // Versi yang dinilai = yang dicatat jawaban (sama dengan item publikasi).
        const qvId = ans ? ans.questionVersionId : it.questionVersionId;
        const evId = ans ? ans.explanationVersionId : it.explanationVersionId;
        const q = questionsById.get(qvId) || {};
        out.push({
            slotId: it.slotId,
            number: it.number,
            choice: ans ? ans.choice ?? null : null,
            answerKey: q.answerKey ?? null,
            correct: ans ? !!ans.correct : false,
            stimulus: q.stimulus ?? null,
            stem: q.stem ?? "",
            options: normalizeOptions(q.options),
            explanation: toExplanationOut(explanationsById.get(evId)),
            segmentRef: segmentRefOf(it, segmentsById),
        });
    }
    return {
        id: attempt.id,
        publicationId: attempt.publicationVersionId,
        score: attempt.score,
        correct: attempt.correct,
        total: attempt.total,
        submittedAt: toIso(attempt.submittedAt),
        items: out,
    };
}

function toLastAttempt(a) {
    if (!a) return null;
    return { id: a.id, score: a.score, correct: a.correct, total: a.total, submittedAt: toIso(a.submittedAt) };
}

/**
 * Segmen unit: segmen yang dirujuk item + segmen lain satu generasi (questionCount 0), urut index.
 * @param {object[]} items       PublicationVersion.items
 * @param {object[]} segments    semua segmen video dengan generasi yang dirujuk item ({id, index, startSec, endSec, generation})
 */
function buildUnitSegments(items, segments) {
    const counts = new Map();
    for (const it of Array.isArray(items) ? items : []) counts.set(it.segmentId, (counts.get(it.segmentId) || 0) + 1);
    const segs = segments || [];
    const generations = new Set(segs.filter((s) => counts.has(s.id)).map((s) => s.generation));
    return segs
        .filter((s) => counts.has(s.id) || generations.has(s.generation))
        .sort((a, b) => a.index - b.index || a.id - b.id)
        .map((s) => ({ segmentId: s.id, index: s.index, startSec: s.startSec, endSec: s.endSec, questionCount: counts.get(s.id) || 0 }));
}

module.exports = {
    CHOICES,
    orderPublicationItems,
    scorePercent,
    buildPracticeItems,
    validateAttemptBody,
    gradeAttempt,
    toAttemptDto,
    toLastAttempt,
    buildUnitSegments,
};
