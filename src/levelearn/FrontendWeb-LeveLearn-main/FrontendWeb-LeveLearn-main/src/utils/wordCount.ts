/**
 * Penghitung kata pembahasan (proposal §2.5.3, LV-015/LV-021).
 * Porting setia dari backend `src/lib/wordCount.js`; uji kasusnya sama dengan
 * `src/lib/__tests__/wordCount.test.js`. Nilai dari server tetap acuan setelah disimpan.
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
const EDGE_PUNCT =
  /^[\s.,;:!?"'`“”‘’()[\]{}<>«»…\-–—/\*_]+|[\s.,;:!?"'`“”‘’()[\]{}<>«»…\-–—/\*_]+$/g;
const LABEL_WORDS = new Set(['langkah', 'step', 'tahap', 'baris']);

const stripEdges = (token: string): string => token.replace(EDGE_PUNCT, '');

/** "1:", "2.", "3)", "(4)", "(5):" */
const isLabelNumber = (token: string): boolean =>
  /^\(?\d+[.):]$/.test(token) || /^\(\d+\)[.:]?$/.test(token);

/** "p", "q", "p,q" (huruf kecil tunggal = variabel proposisi) */
const isPropVarList = (core: string): boolean => /^[a-z](,[a-z])*$/.test(core);

const isSourceCode = (core: string): boolean => /^[TF]\d{3,}$/.test(core);

const countLine = (line: string): number => {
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
};

export const countWords = (text: string | null | undefined): number => {
  if (text === null || text === undefined) return 0;
  return String(text)
    .split(/\r?\n/)
    .reduce((sum, line) => sum + countLine(line), 0);
};

export interface CountableExplanation {
  principle?: string | null;
  steps?: Array<{ statement?: string | null } | string | null> | null;
  conclusion?: string | null;
  distractorExplanations?: Array<{ reason?: string | null } | string | null> | null;
}

/**
 * Hitung kata pembahasan: principle + pernyataan tiap langkah + conclusion
 * + alasan pengecoh.
 */
export const countExplanationWords = (
  explanation: CountableExplanation | null | undefined,
): number => {
  if (!explanation || typeof explanation !== 'object') return 0;
  let total = countWords(explanation.principle);
  if (Array.isArray(explanation.steps)) {
    for (const step of explanation.steps) {
      total += countWords(typeof step === 'string' ? step : step?.statement);
    }
  }
  total += countWords(explanation.conclusion);
  if (Array.isArray(explanation.distractorExplanations)) {
    for (const d of explanation.distractorExplanations) {
      total += countWords(typeof d === 'string' ? d : d?.reason);
    }
  }
  return total;
};
