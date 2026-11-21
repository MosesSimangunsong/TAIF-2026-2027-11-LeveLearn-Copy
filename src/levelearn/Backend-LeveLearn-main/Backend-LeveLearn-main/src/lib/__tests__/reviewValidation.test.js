// Jalankan: node --test src/lib/__tests__
const test = require("node:test");
const assert = require("node:assert");
const {
    expectedDistractors,
    validateQuestionPayload,
    validateExplanationPayload,
    validateDecisionPayload,
    isReviewable,
    checkApproval,
} = require("../reviewValidation");

const validQ = () => ({
    stimulus: null,
    stem: "Diketahui p → q dan p. Kesimpulan yang sah adalah …",
    options: { A: "q", B: "¬p", C: "¬q", D: "q → p" },
    answerKey: "A",
    concept: "modus ponens",
    cognitiveTarget: "MENERAPKAN",
});

const validE = (ids = ["B", "C", "D"]) => ({
    principle: "Modus ponens: dari p → q dan p diperoleh q.",
    steps: [
        { order: 1, statement: "Premis 1: p → q" },
        { order: 2, statement: "Dengan modus ponens diperoleh q." },
    ],
    conclusion: "Jadi jawaban yang benar adalah A.",
    distractorExplanations: ids.map((id) => ({ optionId: id, reason: `Opsi ${id} tidak mengikuti aturan.` })),
});

const fullChecklist = { format: true, clarity: true, answerable: true, key: true, distractors: true, unique: true };

test("expectedDistractors = tiga opsi selain kunci", () => {
    assert.deepStrictEqual(expectedDistractors("A"), ["B", "C", "D"]);
    assert.deepStrictEqual(expectedDistractors("C"), ["A", "B", "D"]);
});

test("soal valid dinormalisasi (trim, cognitiveTarget null bawaan)", () => {
    const body = validQ();
    body.stem = "  stem  ";
    body.options.A = " q ";
    delete body.cognitiveTarget;
    const r = validateQuestionPayload(body);
    assert.ok(r.ok);
    assert.strictEqual(r.value.stem, "stem");
    assert.strictEqual(r.value.options.A, "q");
    assert.strictEqual(r.value.cognitiveTarget, null);
});

test("soal: stem kosong, opsi kurang, kunci salah, target kognitif salah", () => {
    const r = validateQuestionPayload({ stem: " ", options: { A: "x", B: "y", C: "" }, answerKey: "E", cognitiveTarget: "MENGINGAT" });
    assert.ok(!r.ok);
    for (const f of ["stem", "options.C", "options.D", "answerKey", "cognitiveTarget"]) assert.ok(r.fields[f], f);
});

test("soal: opsi tidak unik setelah trim (tanpa beda huruf besar/kecil)", () => {
    const body = validQ();
    body.options.B = " Q ";
    const r = validateQuestionPayload(body);
    assert.ok(!r.ok);
    assert.ok(r.fields.options);
});

test("soal: opsi E tidak dikenal ditolak", () => {
    const body = validQ();
    body.options.E = "lain";
    assert.ok(validateQuestionPayload(body).fields.options);
});

test("pembahasan valid cocok dengan kunci", () => {
    const r = validateExplanationPayload(validE(["D", "B", "C"]), "A");
    assert.ok(r.ok);
    assert.deepStrictEqual(r.value.distractorExplanations.map((d) => d.optionId), ["B", "C", "D"]);
    assert.deepStrictEqual(r.value.steps.map((s) => s.order), [1, 2]);
});

test("kunci diganti A→B tanpa memperbarui pengecoh → DISTRACTOR_MISMATCH", () => {
    const r = validateExplanationPayload(validE(["B", "C", "D"]), "B");
    assert.strictEqual(r.code, "DISTRACTOR_MISMATCH");
    assert.deepStrictEqual(r.expected, ["A", "C", "D"]);
});

test("pengecoh kurang/lebih/duplikat → DISTRACTOR_MISMATCH", () => {
    assert.strictEqual(validateExplanationPayload(validE(["B", "C"]), "A").code, "DISTRACTOR_MISMATCH");
    assert.strictEqual(validateExplanationPayload(validE(["A", "B", "C", "D"]), "A").code, "DISTRACTOR_MISMATCH");
    assert.strictEqual(validateExplanationPayload(validE(["B", "B", "C"]), "A").code, "DISTRACTOR_MISMATCH");
});

test("pembahasan: isian kosong → VALIDATION dengan fields", () => {
    const e = validE();
    e.principle = "";
    e.steps = [{ order: 1, statement: " " }];
    e.distractorExplanations[0].reason = "";
    const r = validateExplanationPayload(e, "A");
    assert.strictEqual(r.code, "VALIDATION");
    assert.ok(r.fields.principle);
    assert.ok(r.fields["steps[0].statement"]);
    assert.ok(r.fields["distractorExplanations[0].reason"]);
    assert.ok(validateExplanationPayload({ ...validE(), steps: [] }, "A").fields.steps);
});

test("keputusan: REJECT/NEEDS_REVISION wajib alasan", () => {
    assert.ok(validateDecisionPayload({ decision: "REJECT" }).fields.reason);
    assert.ok(validateDecisionPayload({ decision: "NEEDS_REVISION", reason: "  " }).fields.reason);
    const ok = validateDecisionPayload({ decision: "REJECT", reason: "Kunci salah" });
    assert.ok(ok.ok);
    assert.strictEqual(ok.value.reviewStatus, "REJECTED");
});

test("keputusan: nilai tidak dikenal dan checklist bukan boolean → VALIDATION", () => {
    assert.ok(validateDecisionPayload({ decision: "OK" }).fields.decision);
    assert.ok(validateDecisionPayload({ decision: "APPROVE", checklist: { format: "ya" } }).fields["checklist.format"]);
    const a = validateDecisionPayload({ decision: "APPROVE", checklist: { format: true } });
    assert.ok(a.ok);
    assert.strictEqual(a.value.checklist.clarity, false);
    assert.strictEqual(a.value.reviewStatus, "APPROVED");
});

test("keputusan: reviewDurationSec opsional (LV-027), kompatibel mundur", () => {
    const tanpa = validateDecisionPayload({ decision: "REJECT", reason: "x" });
    assert.ok(tanpa.ok);
    assert.strictEqual(tanpa.value.reviewDurationSec, null);
    assert.strictEqual(validateDecisionPayload({ decision: "REJECT", reason: "x", reviewDurationSec: 93.456 }).value.reviewDurationSec, 93.46);
    assert.strictEqual(validateDecisionPayload({ decision: "REJECT", reason: "x", reviewDurationSec: "40" }).value.reviewDurationSec, 40);
    assert.ok(validateDecisionPayload({ decision: "REJECT", reason: "x", reviewDurationSec: -1 }).fields.reviewDurationSec);
    assert.ok(validateDecisionPayload({ decision: "REJECT", reason: "x", reviewDurationSec: "lama" }).fields.reviewDurationSec);
    assert.ok(validateDecisionPayload({ decision: "REJECT", reason: "x", reviewDurationSec: 90000 }).fields.reviewDurationSec);
});

test("reviewable = ada soal dan (OK atau diisi manual)", () => {
    assert.strictEqual(isReviewable({ status: "OK", filledManually: false, question: {} }), true);
    assert.strictEqual(isReviewable({ status: "OK", filledManually: false, question: null }), false);
    assert.strictEqual(isReviewable({ status: "GENERATION_FAILED", filledManually: false, question: {} }), false);
    assert.strictEqual(isReviewable({ status: "GENERATION_FAILED", filledManually: true, question: {} }), true);
});

test("checkApproval: lolos bila semua syarat terpenuhi", () => {
    const reasons = checkApproval({
        slot: { status: "OK", filledManually: false },
        question: { answerKey: "A" },
        explanation: { status: "ok", ...validE() },
        checklist: fullChecklist,
    });
    assert.deepStrictEqual(reasons, []);
});

test("checkApproval: checklist tidak wajib; pembahasan tidak ada tetap ditolak", () => {
    const reasons = checkApproval({ slot: { status: "OK", filledManually: false }, question: { answerKey: "A" }, explanation: null, checklist: { format: true } });
    assert.ok(!reasons.some((r) => r.includes("Checklist")), "checklist tidak lengkap bukan alasan penolakan");
    assert.ok(reasons.some((r) => r.includes("Pembahasan belum ada")));
});

test("checkApproval: struktur lolos saja tidak cukup (status AE bukan ok, pengecoh tak cocok)", () => {
    const reasons = checkApproval({
        slot: { status: "OK", filledManually: false },
        question: { answerKey: "B" },
        explanation: { status: "insufficient_context", ...validE() },
        checklist: fullChecklist,
    });
    assert.ok(reasons.some((r) => r.includes("Status pembahasan")));
    assert.ok(reasons.some((r) => r.includes("A, C, D")));
});

test("checkApproval: slot gagal tanpa isian manual tidak dapat disetujui", () => {
    const reasons = checkApproval({ slot: { status: "INVALID_STRUCTURE", filledManually: false }, question: null, explanation: null, checklist: fullChecklist });
    assert.ok(reasons.some((r) => r.includes("belum memiliki soal")));
});
