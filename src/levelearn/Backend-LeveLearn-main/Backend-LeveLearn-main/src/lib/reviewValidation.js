/**
 * Validasi murni untuk API review dosen (ADR-0017 §5, LV-019).
 * Tidak menyentuh database; dipakai ReviewService dan diuji unit di __tests__/reviewValidation.test.js.
 */
const { COGNITIVE_TARGETS } = require("./videoEnums");

const OPTION_KEYS = ["A", "B", "C", "D"];
/** Checklist Tabel 3.8: format, kejelasan, keterjawaban, kunci, pengecoh, keunikan. */
const CHECKLIST_KEYS = ["format", "clarity", "answerable", "key", "distractors", "unique"];
const CHECKLIST_LABELS = {
    format: "format",
    clarity: "kejelasan",
    answerable: "keterjawaban",
    key: "kunci jawaban",
    distractors: "pengecoh",
    unique: "keunikan",
};
const DECISIONS = ["APPROVE", "NEEDS_REVISION", "REJECT"];
/** Pemetaan keputusan API → ReviewStatus. */
const DECISION_TO_STATUS = { APPROVE: "APPROVED", NEEDS_REVISION: "NEEDS_REVISION", REJECT: "REJECTED" };

function isNonEmptyString(v) {
    return typeof v === "string" && v.trim().length > 0;
}

/** Teks opsional: string kosong/null/undefined → null; selain string → galat. */
function optionalText(v) {
    if (v === undefined || v === null) return { ok: true, value: null };
    if (typeof v !== "string") return { ok: false };
    const t = v.trim();
    return { ok: true, value: t ? t : null };
}

/** Tiga opsi selain kunci, berurutan A–D. */
function expectedDistractors(answerKey) {
    return OPTION_KEYS.filter((k) => k !== answerKey);
}

// ---------------------------------------------------------------- soal

/**
 * Validasi body PUT /api/slots/:slotId/question.
 * @returns {{ ok: boolean, fields: Object<string,string>, value: object|null }}
 */
function validateQuestionPayload(body) {
    const fields = {};
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, fields: { body: "Body harus berupa objek JSON" }, value: null };
    }

    const stimulus = optionalText(body.stimulus);
    if (!stimulus.ok) fields.stimulus = "Stimulus harus berupa teks atau null";

    if (!isNonEmptyString(body.stem)) fields.stem = "Stem soal wajib diisi";

    const options = {};
    const opts = body.options;
    if (!opts || typeof opts !== "object" || Array.isArray(opts)) {
        fields.options = "Opsi harus berupa objek dengan kunci A, B, C, D";
    } else {
        const extra = Object.keys(opts).filter((k) => !OPTION_KEYS.includes(k));
        if (extra.length) fields.options = `Opsi tidak dikenal: ${extra.join(", ")}. Hanya A, B, C, D yang diizinkan`;
        for (const k of OPTION_KEYS) {
            if (!isNonEmptyString(opts[k])) fields[`options.${k}`] = `Opsi ${k} wajib diisi`;
            else options[k] = opts[k].trim();
        }
        const filled = Object.values(options).map((v) => v.toLowerCase());
        if (!fields.options && filled.length === OPTION_KEYS.length && new Set(filled).size !== filled.length) {
            fields.options = "Isi opsi A–D harus berbeda satu sama lain";
        }
    }

    if (!OPTION_KEYS.includes(body.answerKey)) fields.answerKey = "Kunci jawaban harus salah satu dari A, B, C, D";

    const concept = optionalText(body.concept);
    if (!concept.ok) fields.concept = "Konsep harus berupa teks atau null";

    const ct = body.cognitiveTarget;
    if (!(ct === undefined || ct === null || COGNITIVE_TARGETS.includes(ct))) {
        fields.cognitiveTarget = `Target kognitif harus salah satu dari ${COGNITIVE_TARGETS.join(", ")} atau null`;
    }

    if (Object.keys(fields).length) return { ok: false, fields, value: null };
    return {
        ok: true,
        fields: {},
        value: {
            stimulus: stimulus.value,
            stem: body.stem.trim(),
            options,
            answerKey: body.answerKey,
            concept: concept.value,
            cognitiveTarget: ct === undefined ? null : ct,
        },
    };
}

// ---------------------------------------------------------------- pembahasan

/**
 * Periksa kecocokan alasan pengecoh dengan kunci: tepat 3, optionId = tiga opsi selain kunci, tanpa duplikat.
 * @returns {{ ok: boolean, expected: string[] }}
 */
function checkDistractorMatch(distractors, answerKey) {
    const expected = expectedDistractors(answerKey);
    if (!Array.isArray(distractors) || distractors.length !== expected.length) return { ok: false, expected };
    const ids = distractors.map((d) => (d && typeof d === "object" ? d.optionId : undefined));
    const sorted = [...ids].sort();
    const ok = sorted.every((id, i) => id === expected[i]);
    return { ok, expected };
}

/**
 * Galat isian wajib pembahasan (tanpa pemeriksaan kecocokan pengecoh).
 * Dipakai untuk body PUT dan untuk memeriksa pembahasan tersimpan sebelum APPROVE.
 */
function explanationFieldErrors(e) {
    const fields = {};
    if (!isNonEmptyString(e.principle)) fields.principle = "Prinsip wajib diisi";
    if (!isNonEmptyString(e.conclusion)) fields.conclusion = "Kesimpulan wajib diisi";
    if (!Array.isArray(e.steps) || e.steps.length === 0) {
        fields.steps = "Minimal satu langkah wajib diisi";
    } else {
        e.steps.forEach((s, i) => {
            if (!s || typeof s !== "object" || !isNonEmptyString(s.statement)) fields[`steps[${i}].statement`] = `Pernyataan langkah ${i + 1} wajib diisi`;
        });
    }
    if (!Array.isArray(e.distractorExplanations)) {
        fields.distractorExplanations = "Alasan pengecoh harus berupa larik";
    } else {
        e.distractorExplanations.forEach((d, i) => {
            if (!d || typeof d !== "object" || !isNonEmptyString(d.reason)) {
                fields[`distractorExplanations[${i}].reason`] = `Alasan pengecoh ${d && d.optionId ? d.optionId : i + 1} wajib diisi`;
            }
        });
    }
    return fields;
}

/**
 * Validasi body PUT /api/slots/:slotId/explanation terhadap kunci soal terbaru.
 * Urutan: galat isian (VALIDATION) didahulukan; bila isian lengkap tetapi pengecoh tidak cocok → DISTRACTOR_MISMATCH.
 * @returns {{ ok: boolean, code: null|"VALIDATION"|"DISTRACTOR_MISMATCH", fields: object, expected: string[], value: object|null }}
 */
function validateExplanationPayload(body, answerKey) {
    const expected = expectedDistractors(answerKey);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, code: "VALIDATION", fields: { body: "Body harus berupa objek JSON" }, expected, value: null };
    }
    const fields = explanationFieldErrors(body);
    if (Object.keys(fields).length) return { ok: false, code: "VALIDATION", fields, expected, value: null };

    const match = checkDistractorMatch(body.distractorExplanations, answerKey);
    if (!match.ok) return { ok: false, code: "DISTRACTOR_MISMATCH", fields: {}, expected, value: null };

    // Normalisasi: langkah dinomori ulang 1..n sesuai urutan larik; pengecoh diurutkan A–D.
    const value = {
        principle: body.principle.trim(),
        steps: body.steps.map((s, i) => ({ order: i + 1, statement: s.statement.trim() })),
        conclusion: body.conclusion.trim(),
        distractorExplanations: [...body.distractorExplanations]
            .sort((a, b) => a.optionId.localeCompare(b.optionId))
            .map((d) => ({ optionId: d.optionId, reason: d.reason.trim() })),
    };
    return { ok: true, code: null, fields: {}, expected, value };
}

// ---------------------------------------------------------------- keputusan

/** Batas atas wajar lama pemeriksaan satu slot (detik); nilai di atasnya dianggap salah ukur klien. */
const MAX_REVIEW_DURATION_SEC = 24 * 60 * 60;

/**
 * `reviewDurationSec` opsional (LV-027): perkiraan detik dari slot dibuka sampai keputusan, dikirim klien.
 * @returns {{ ok: true, value: number|null } | { ok: false, message: string }}
 */
function parseReviewDuration(v) {
    if (v === undefined || v === null || v === "") return { ok: true, value: null };
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
    if (!Number.isFinite(n) || n < 0 || n > MAX_REVIEW_DURATION_SEC) {
        return { ok: false, message: `reviewDurationSec harus angka 0–${MAX_REVIEW_DURATION_SEC} (detik)` };
    }
    return { ok: true, value: Math.round(n * 100) / 100 };
}

/**
 * Validasi body POST /api/slots/:slotId/decision (bentuk saja; syarat APPROVE dicek checkApproval).
 * @returns {{ ok: boolean, fields: object, value: { decision, reviewStatus, reason, checklist }|null }}
 */
function validateDecisionPayload(body) {
    const fields = {};
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return { ok: false, fields: { body: "Body harus berupa objek JSON" }, value: null };
    }
    const { decision, reason, checklist } = body;
    const reviewDuration = parseReviewDuration(body.reviewDurationSec);
    if (!reviewDuration.ok) fields.reviewDurationSec = reviewDuration.message;
    if (!DECISIONS.includes(decision)) fields.decision = `Keputusan harus salah satu dari ${DECISIONS.join(", ")}`;

    const r = optionalText(reason);
    if (!r.ok) fields.reason = "Alasan harus berupa teks";
    else if ((decision === "REJECT" || decision === "NEEDS_REVISION") && !r.value) {
        fields.reason = decision === "REJECT" ? "Alasan penolakan wajib diisi" : "Alasan permintaan revisi wajib diisi";
    }

    let normChecklist = null;
    if (checklist !== undefined && checklist !== null) {
        if (typeof checklist !== "object" || Array.isArray(checklist)) {
            fields.checklist = "Checklist harus berupa objek";
        } else {
            normChecklist = {};
            for (const k of CHECKLIST_KEYS) {
                const v = checklist[k];
                if (v !== undefined && v !== null && typeof v !== "boolean") fields[`checklist.${k}`] = `Checklist ${k} harus bernilai true/false`;
                else normChecklist[k] = v === true;
            }
        }
    }

    if (Object.keys(fields).length) return { ok: false, fields, value: null };
    return {
        ok: true,
        fields: {},
        value: {
            decision,
            reviewStatus: DECISION_TO_STATUS[decision],
            reason: r.value,
            checklist: normChecklist,
            reviewDurationSec: reviewDuration.value,
        },
    };
}

/** reviewable = ada soal dan (status OK atau diisi manual). */
function isReviewable({ status, filledManually, question }) {
    return Boolean(question) && (status === "OK" || filledManually === true);
}

/**
 * Syarat APPROVE (ADR-0017 §5). Status validasi struktur yang lolos saja tidak cukup.
 * Checklist kelayakan TIDAK lagi wajib (keputusan 2026-11-21): dosen cukup memilih Tolak / Perlu revisi / Setujui.
 * Checklist Tabel 3.8 adalah instrumen penilaian dua ahli (§3.7.2), bukan syarat di aplikasi.
 * @param {{ slot: {status, filledManually}, question: object|null, explanation: object|null, checklist: object|null }} p
 * @returns {string[]} alasan penolakan persetujuan; kosong = boleh disetujui
 */
function checkApproval({ slot, question, explanation }) {
    const reasons = [];
    if (!isReviewable({ status: slot.status, filledManually: slot.filledManually, question })) {
        reasons.push(
            question
                ? `Slot berstatus ${slot.status} dan tidak diisi manual, sehingga tidak dapat disetujui`
                : "Slot belum memiliki soal"
        );
    }

    if (!explanation) {
        reasons.push("Pembahasan belum ada");
    } else {
        if (explanation.status !== "ok") {
            reasons.push(`Status pembahasan harus 'ok' (saat ini: ${explanation.status === null || explanation.status === undefined ? "gagal di-parse" : explanation.status})`);
        }
        const fieldErr = explanationFieldErrors({
            principle: explanation.principle,
            conclusion: explanation.conclusion,
            steps: explanation.steps,
            distractorExplanations: Array.isArray(explanation.distractorExplanations) ? explanation.distractorExplanations : [],
        });
        if (Object.keys(fieldErr).length) reasons.push("Isian wajib pembahasan belum lengkap (prinsip, langkah, kesimpulan, atau alasan pengecoh)");
        if (question) {
            const m = checkDistractorMatch(explanation.distractorExplanations, question.answerKey);
            if (!m.ok) reasons.push(`Alasan pengecoh harus tepat untuk opsi ${m.expected.join(", ")} sesuai kunci terbaru (${question.answerKey})`);
        }
    }
    return reasons;
}

module.exports = {
    OPTION_KEYS,
    CHECKLIST_KEYS,
    DECISIONS,
    MAX_REVIEW_DURATION_SEC,
    parseReviewDuration,
    DECISION_TO_STATUS,
    expectedDistractors,
    validateQuestionPayload,
    checkDistractorMatch,
    explanationFieldErrors,
    validateExplanationPayload,
    validateDecisionPayload,
    isReviewable,
    checkApproval,
};
