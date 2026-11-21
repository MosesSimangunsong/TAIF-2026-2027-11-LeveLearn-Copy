/**
 * Ekspor keluaran mentah untuk penilaian dua ahli (LV-028; proposal §3.7.1, §3.8.1). Fungsi murni (diuji unit).
 *
 * - Satu baris per slot (1–3) per segmen generasi aktif, percobaan pertama (attemptNo = 1): jumlah baris = 3 × segmen.
 * - Isi = versi 1 MODEL_RAW soal & pembahasan. Suntingan dosen (INSTRUCTOR_EDIT) tidak pernah ikut.
 *   Slot gagal tetap ikut beserta statusnya (isi soal kosong).
 * - Kondisi eksperimen (mode/checkpoint/revision/adapter/inputMode/promptVersion ModelRun) disamarkan menjadi K1, K2, ….
 *   Penomoran kode diacak ber-seed sehingga urutan kode tidak membocorkan kondisi. Tabel kunci disimpan terpisah.
 * - Urutan baris diacak ber-seed; id item (E001…) diberikan setelah pengacakan.
 */
const SLOT_INDEXES = [1, 2, 3];
const CONDITION_FIELDS = ["mode", "checkpoint", "revision", "adapter", "inputMode", "promptVersion"];

/** PRNG mulberry32 (deterministik per seed). */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function next() {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Fisher–Yates ber-seed; tidak mengubah array masukan. */
function seededShuffle(arr, seed) {
    const out = [...arr];
    const rnd = mulberry32(Number(seed) || 0);
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

function pickCondition(config) {
    const c = config && typeof config === "object" ? config : {};
    const out = {};
    for (const k of CONDITION_FIELDS) out[k] = c[k] === undefined ? null : c[k];
    return out;
}

/**
 * Tanda tangan kondisi = konfigurasi ModelRun QG (mode/checkpoint/revision/adapter/inputMode/promptVersion).
 * Konfigurasi AE tidak ikut menentukan kode, supaya slot gagal tanpa AE tidak mendapat kode tersendiri
 * (yang akan membocorkan kegagalan); konfigurasi AE yang teramati dicatat di tabel kunci.
 */
function conditionOf(qgConfig) {
    const qg = pickCondition(qgConfig);
    return { key: JSON.stringify(qg), condition: { qg } };
}

/**
 * Beri kode samaran K1..Kn. Tanda tangan diurutkan dulu (stabil), lalu diacak ber-seed sebelum dinomori.
 * @returns {Map<string,string>} key → kode
 */
function assignConditionCodes(keys, seed) {
    const uniq = [...new Set(keys)].sort();
    const shuffled = seededShuffle(uniq, (Number(seed) || 0) ^ 0x5bd1e995);
    return new Map(shuffled.map((k, i) => [k, `K${i + 1}`]));
}

function fmtTime(sec) {
    if (typeof sec !== "number" || !Number.isFinite(sec)) return "";
    const s = Math.max(0, Math.round(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const mm = String(m).padStart(2, "0");
    const ss = String(r).padStart(2, "0");
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

function rawQuestion(slot) {
    const q = (slot.questions || []).find((v) => v.versionNo === 1 && v.source === "MODEL_RAW");
    if (!q) return null;
    return {
        stimulus: q.stimulus ?? null,
        stem: q.stem,
        options: q.options,
        answerKey: q.answerKey,
        concept: q.concept ?? null,
        cognitiveTarget: q.cognitiveTarget ?? null,
        evidenceIds: q.evidenceIds ?? [],
    };
}

function rawExplanation(slot) {
    const e = (slot.explanations || []).find((v) => v.versionNo === 1 && v.source === "MODEL_RAW");
    if (!e) return { version: null, run: null };
    return {
        version: {
            status: e.status ?? null,
            parseStatus: e.parseStatus ?? null,
            principle: e.principle ?? null,
            steps: Array.isArray(e.steps) ? e.steps : [],
            conclusion: e.conclusion ?? null,
            distractorExplanations: Array.isArray(e.distractorExplanations) ? e.distractorExplanations : [],
            evidenceIds: e.evidenceIds ?? [],
            failureReason: e.failureReason ?? null,
            wordCount: e.wordCount,
        },
        run: e.modelRun || null,
    };
}

/**
 * Bangun baris ekspor.
 * @param {object[]} videos  [{ id, title, durationSec, segments: [{ id, index, startSec, endSec, topic,
 *                             slots: [{ id, slotIndex, attemptNo, status, reason, parseStatus, modelRun:{id,config},
 *                                       questions:[QuestionVersion], explanations:[ExplanationVersion & {modelRun}] }] }] }]
 *                           segmen = generasi aktif; slot = attemptNo 1 (boleh superseded).
 * @param {number} seed
 * @returns {{ raterRows: object[], keyItems: object[], conditions: object[], segmentCount: number }}
 */
function buildEvalExport(videos, seed) {
    const draft = [];
    let segmentCount = 0;
    for (const v of videos || []) {
        const segs = [...(v.segments || [])].sort((a, b) => a.index - b.index);
        for (const seg of segs) {
            segmentCount += 1;
            // Slot yang hilang memakai kondisi slot lain pada segmen yang sama (satu pemanggilan QG per segmen).
            const siblingRun = ((seg.slots || []).find((s) => s.attemptNo === 1 && s.modelRun) || {}).modelRun || null;
            for (const slotIndex of SLOT_INDEXES) {
                const slot = (seg.slots || []).find((s) => s.slotIndex === slotIndex && s.attemptNo === 1) || null;
                const question = slot ? rawQuestion(slot) : null;
                const { version: explanation, run: aeRun } = slot ? rawExplanation(slot) : { version: null, run: null };
                const qgRun = slot && slot.modelRun ? slot.modelRun : null;
                const condRun = qgRun || siblingRun;
                const { key, condition } = conditionOf(condRun ? condRun.config : null);
                draft.push({
                    condKey: key,
                    condition,
                    aeCondition: aeRun ? pickCondition(aeRun.config) : null,
                    reference: {
                        videoId: v.id,
                        videoTitle: v.title,
                        segmentIndex: seg.index,
                        startSec: seg.startSec,
                        endSec: seg.endSec,
                        sourceTimeRange: `${fmtTime(seg.startSec)}–${fmtTime(seg.endSec)}`,
                        streamPath: `/api/videos/${v.id}/stream#t=${seg.startSec},${seg.endSec}`,
                    },
                    slotIndex,
                    // Status asli hasil model; slot yang tidak pernah tersimpan ditandai MISSING.
                    slotStatus: slot ? slot.status : "MISSING",
                    failureReason: slot ? slot.reason ?? null : "Slot tidak tersimpan",
                    question: question,
                    explanation,
                    audit: {
                        slotId: slot ? slot.id : null,
                        segmentId: seg.id,
                        videoId: v.id,
                        qgModelRunId: qgRun ? qgRun.id : null,
                        aeModelRunId: aeRun ? aeRun.id : null,
                        // Slot gagal yang kemudian diisi dosen: isi dosen sengaja tidak diekspor.
                        filledManually: slot ? !!slot.filledManually : false,
                    },
                });
            }
        }
    }
    const codes = assignConditionCodes(draft.map((d) => d.condKey), seed);
    const shuffled = seededShuffle(draft, seed);
    const width = Math.max(3, String(shuffled.length).length);
    const raterRows = [];
    const keyItems = [];
    shuffled.forEach((d, i) => {
        const itemId = `E${String(i + 1).padStart(width, "0")}`;
        const conditionCode = codes.get(d.condKey);
        raterRows.push({
            itemId,
            conditionCode,
            reference: d.reference,
            slotIndex: d.slotIndex,
            slotStatus: d.slotStatus,
            failureReason: d.failureReason,
            question: d.question,
            explanation: d.explanation,
        });
        keyItems.push({ itemId, conditionCode, ...d.audit, segmentIndex: d.reference.segmentIndex, slotIndex: d.slotIndex });
    });
    const aeByKey = new Map();
    for (const d of draft) {
        if (!d.aeCondition) continue;
        const list = aeByKey.get(d.condKey) || new Map();
        list.set(JSON.stringify(d.aeCondition), d.aeCondition);
        aeByKey.set(d.condKey, list);
    }
    const conditions = [...codes.entries()]
        .map(([k, code]) => ({ code, qg: JSON.parse(k), aeObserved: [...(aeByKey.get(k) || new Map()).values()] }))
        .sort((a, b) => Number(a.code.slice(1)) - Number(b.code.slice(1)));
    return { raterRows, keyItems, conditions, segmentCount };
}

const RATER_CSV_COLUMNS = [
    "itemId", "conditionCode", "videoId", "videoTitle", "segmentIndex", "startSec", "endSec", "sourceTimeRange", "streamPath",
    "slotIndex", "slotStatus", "failureReason", "stimulus", "stem", "optionA", "optionB", "optionC", "optionD", "answerKey",
    "concept", "cognitiveTarget", "evidenceIds", "explanationStatus", "principle", "steps", "conclusion",
    "distractorExplanations", "explanationFailureReason",
];

function csvCell(v) {
    if (v === null || v === undefined) return "";
    const s = typeof v === "string" ? v : typeof v === "object" ? JSON.stringify(v) : String(v);
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function raterRowToCsv(r) {
    const q = r.question || {};
    const o = q.options || {};
    const e = r.explanation || {};
    const vals = {
        itemId: r.itemId,
        conditionCode: r.conditionCode,
        ...r.reference,
        slotIndex: r.slotIndex,
        slotStatus: r.slotStatus,
        failureReason: r.failureReason,
        stimulus: q.stimulus,
        stem: q.stem,
        optionA: o.A,
        optionB: o.B,
        optionC: o.C,
        optionD: o.D,
        answerKey: q.answerKey,
        concept: q.concept,
        cognitiveTarget: q.cognitiveTarget,
        evidenceIds: Array.isArray(q.evidenceIds) ? q.evidenceIds.join(" ") : q.evidenceIds,
        explanationStatus: e.status,
        principle: e.principle,
        steps: Array.isArray(e.steps) ? e.steps.map((s) => `${s.order}. ${s.statement}`).join("\n") : null,
        conclusion: e.conclusion,
        distractorExplanations: Array.isArray(e.distractorExplanations)
            ? e.distractorExplanations.map((d) => `${d.optionId}: ${d.reason}`).join("\n")
            : null,
        explanationFailureReason: e.failureReason,
    };
    return RATER_CSV_COLUMNS.map((c) => csvCell(vals[c])).join(",");
}

function raterRowsToCsv(rows) {
    return [RATER_CSV_COLUMNS.join(","), ...rows.map(raterRowToCsv)].join("\n") + "\n";
}

module.exports = {
    SLOT_INDEXES,
    mulberry32,
    seededShuffle,
    conditionOf,
    assignConditionCodes,
    fmtTime,
    buildEvalExport,
    raterRowsToCsv,
    RATER_CSV_COLUMNS,
};
