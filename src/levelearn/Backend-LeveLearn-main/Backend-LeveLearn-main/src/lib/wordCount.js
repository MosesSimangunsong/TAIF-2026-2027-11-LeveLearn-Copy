/**
 * Penghitung kata pembahasan (proposal §2.5.3, LV-015).
 * Dipakai saat menerima hasil AE dan nanti saat dosen menyunting pembahasan.
 *
 * Aturan:
 * - kata = deretan karakter yang dipisah spasi; angka = 1 kata;
 *   tanda baca tidak dihitung sebagai kata terpisah;
 * - formula/ekspresi simbolik tidak dihitung: token yang memuat simbol logika
 *   (¬ ∧ ∨ → ↔ ⊢ ⊨ ⊤ ⊥ dan sejenisnya) atau variabel proposisi satu huruf kecil
 *   (boleh diapit kurung/tanda baca, mis. "p", "(q)", "r,");
 * - nomor langkah dan label struktural tidak dihitung: "Langkah 1:", "1." / "1)"
 *   di awal baris, "(1)", "1:"; metadata sumber seperti "T012"/"[F003]" juga tidak;
 * - nama aturan dihitung (mis. "modus ponens" = 2 kata).
 */

const LOGIC_SYMBOLS = /[¬∧∨→↔⊢⊨⊤⊥≡⇒⇔⊃⊕⊭⊬]/;
const EDGE_PUNCT = /^[\s.,;:!?"'`“”‘’()[\]{}<>«»…\-–—/\\*_]+|[\s.,;:!?"'`“”‘’()[\]{}<>«»…\-–—/\\*_]+$/g;
const LABEL_WORDS = new Set(["langkah", "step", "tahap", "baris"]);

function stripEdges(token) {
    return token.replace(EDGE_PUNCT, "");
}

function isLabelNumber(token) {
    // "1:", "2.", "3)", "(4)", "(5):"
    return /^\(?\d+[.):]$/.test(token) || /^\(\d+\)[.:]?$/.test(token);
}

function isPropVarList(core) {
    // "p", "q", "p,q" (huruf kecil tunggal = variabel proposisi)
    return /^[a-z](,[a-z])*$/.test(core);
}

function isSourceCode(core) {
    return /^[TF]\d{3,}$/.test(core);
}

function countLine(line) {
    const tokens = line.split(/\s+/).filter(Boolean);
    let count = 0;
    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        const next = tokens[i + 1];

        // "Langkah 1:" / "Step 2." → label struktural, lewati keduanya.
        if (LABEL_WORDS.has(stripEdges(tok).toLowerCase()) && next && /^\d+[.):]$/.test(next)) {
            i++;
            continue;
        }
        // "(1)" di mana saja, "1:" di mana saja, "1." / "1)" hanya di awal baris.
        if (/^\(\d+\)[.:]?$/.test(tok) || /^\d+:$/.test(tok)) continue;
        if (i === 0 && isLabelNumber(tok)) continue;

        if (LOGIC_SYMBOLS.test(tok)) continue;

        const core = stripEdges(tok);
        if (!core) continue; // tanda baca saja
        if (isPropVarList(core)) continue;
        if (isSourceCode(core)) continue;

        count++;
    }
    return count;
}

function countWords(text) {
    if (text === null || text === undefined) return 0;
    return String(text)
        .split(/\r?\n/)
        .reduce((sum, line) => sum + countLine(line), 0);
}

/**
 * Hitung kata pembahasan: principle + pernyataan tiap langkah + conclusion
 * + alasan pengecoh.
 */
function countExplanationWords(explanation) {
    if (!explanation || typeof explanation !== "object") return 0;
    let total = countWords(explanation.principle);
    if (Array.isArray(explanation.steps)) {
        for (const step of explanation.steps) {
            total += countWords(step && typeof step === "object" ? step.statement : step);
        }
    }
    total += countWords(explanation.conclusion);
    if (Array.isArray(explanation.distractorExplanations)) {
        for (const d of explanation.distractorExplanations) {
            total += countWords(d && typeof d === "object" ? d.reason : d);
        }
    }
    return total;
}

module.exports = { countWords, countExplanationWords };
