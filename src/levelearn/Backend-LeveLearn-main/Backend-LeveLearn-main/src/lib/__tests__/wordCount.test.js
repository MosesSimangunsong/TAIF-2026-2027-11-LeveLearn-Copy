// Jalankan: node --test src/lib/__tests__
const test = require("node:test");
const assert = require("node:assert");
const { countWords, countExplanationWords } = require("../wordCount");

test("formula simbolik tidak dihitung", () => {
    assert.strictEqual(countWords("¬(p ∧ q)"), 0);
    assert.strictEqual(countWords("p → q"), 0);
    assert.strictEqual(countWords("Dari p → q dan p diperoleh q."), 3); // Dari, dan, diperoleh
});

test("nama aturan dihitung", () => {
    assert.strictEqual(countWords("modus ponens"), 2);
    assert.strictEqual(countWords("Dengan modus ponens diperoleh q."), 4);
});

test("label langkah tidak dihitung", () => {
    assert.strictEqual(countWords("Langkah 1: terapkan modus ponens"), 3);
    assert.strictEqual(countWords("1. terapkan aturan"), 2);
    assert.strictEqual(countWords("(1) terapkan aturan"), 2);
});

test("angka = 1 kata, tanda baca tidak terpisah", () => {
    assert.strictEqual(countWords("ada 3 premis , dan 2,5 detik"), 6);
    assert.strictEqual(countWords("Hasilnya adalah 4."), 3);
});

test("kode sumber tidak dihitung", () => {
    assert.strictEqual(countWords("lihat T012 dan [F003]"), 2);
});

test("hitung gabungan pembahasan", () => {
    const n = countExplanationWords({
        principle: "Modus ponens: dari p → q dan p dapat disimpulkan q.",
        steps: [{ order: 1, statement: "Premis 1: p → q" }, { order: 2, statement: "Dengan modus ponens diperoleh q." }],
        conclusion: "Jadi jawaban yang benar adalah A (q).",
        distractorExplanations: [{ optionId: "B", reason: "¬p bukan kesimpulan sah." }],
    });
    // principle 6 + steps (1 + 4) + conclusion 6 + reason 3
    assert.strictEqual(n, 20);
});
