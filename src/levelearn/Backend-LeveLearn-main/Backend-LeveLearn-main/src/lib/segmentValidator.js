/**
 * Validator batas segmen di backend (ADR-0017 §4, LV-010).
 *
 * @param {Array<{code:string,startSec:number,endSec:number}>} chunks  potongan transkrip video
 * @param {Array<{index:number,startChunk:string,endChunk:string,topic?:string}>} segments usulan worker
 * @param {number} durationSec durasi video
 * @returns {{ ok: boolean, errors: string[], segments: Array }} segments berisi waktu turunan bila ok
 */
const DURATION_TOLERANCE_SEC = 1.0;

function chunkOrderKey(code) {
    const m = /^T(\d+)$/.exec(code);
    return m ? parseInt(m[1], 10) : Number.MAX_SAFE_INTEGER;
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

function validateSegments(chunks, segments, durationSec) {
    const errors = [];

    if (!Array.isArray(chunks) || chunks.length === 0) {
        return { ok: false, errors: ["Transkrip belum diterima; segmen tidak dapat divalidasi."], segments: [] };
    }
    if (!Array.isArray(segments) || segments.length === 0) {
        return { ok: false, errors: ["Daftar segmen kosong."], segments: [] };
    }

    const ordered = [...chunks].sort((a, b) => chunkOrderKey(a.code) - chunkOrderKey(b.code) || a.code.localeCompare(b.code));
    const pos = new Map(ordered.map((c, i) => [c.code, i]));

    // Bentuk dasar dan kode dikenal
    for (const [i, s] of segments.entries()) {
        const label = `Segmen #${i + 1}`;
        if (!s || typeof s !== "object") {
            errors.push(`${label}: format tidak valid.`);
            continue;
        }
        if (!Number.isInteger(s.index)) errors.push(`${label}: index harus bilangan bulat.`);
        if (typeof s.startChunk !== "string" || !pos.has(s.startChunk)) {
            errors.push(`${label}: startChunk "${s.startChunk}" tidak dikenal.`);
        }
        if (typeof s.endChunk !== "string" || !pos.has(s.endChunk)) {
            errors.push(`${label}: endChunk "${s.endChunk}" tidak dikenal.`);
        }
        if (s.topic !== undefined && s.topic !== null && typeof s.topic !== "string") {
            errors.push(`${label}: topic harus teks.`);
        }
    }
    if (errors.length) return { ok: false, errors, segments: [] };

    // Indeks 1..N berurutan
    const sorted = [...segments].sort((a, b) => a.index - b.index);
    sorted.forEach((s, i) => {
        if (s.index !== i + 1) errors.push(`Indeks segmen harus berurutan 1..${sorted.length}; ditemukan ${s.index} pada posisi ${i + 1}.`);
    });

    // start <= end
    for (const s of sorted) {
        if (pos.get(s.startChunk) > pos.get(s.endChunk)) {
            errors.push(`Segmen ${s.index}: startChunk ${s.startChunk} berada setelah endChunk ${s.endChunk}.`);
        }
    }

    // Cakupan: mulai T pertama, bersambung tanpa celah/tumpang tindih, berakhir di potongan terakhir
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    if (pos.get(first.startChunk) !== 0) {
        errors.push(`Segmen pertama harus dimulai dari ${ordered[0].code}, bukan ${first.startChunk}.`);
    }
    for (let i = 0; i + 1 < sorted.length; i++) {
        const expected = pos.get(sorted[i].endChunk) + 1;
        const actual = pos.get(sorted[i + 1].startChunk);
        if (actual !== expected) {
            const kind = actual < expected ? "tumpang tindih dengan" : "melompati potongan setelah";
            errors.push(`Segmen ${sorted[i + 1].index} ${kind} segmen ${sorted[i].index} (diharapkan mulai di ${ordered[expected] ? ordered[expected].code : "-"}, ditemukan ${sorted[i + 1].startChunk}).`);
        }
    }
    if (pos.get(last.endChunk) !== ordered.length - 1) {
        errors.push(`Segmen terakhir harus berakhir di ${ordered[ordered.length - 1].code}, bukan ${last.endChunk}.`);
    }
    if (errors.length) return { ok: false, errors, segments: [] };

    // Waktu turunan: startSec dari potongan awal (segmen 1 = 0), endSec dari potongan akhir (segmen terakhir = durasi)
    const byCode = new Map(ordered.map((c) => [c.code, c]));
    const result = sorted.map((s, i) => {
        const startSec = i === 0 ? 0 : round2(byCode.get(s.startChunk).startSec);
        const endSec = i === sorted.length - 1 ? round2(durationSec) : round2(byCode.get(s.endChunk).endSec);
        return { index: s.index, startChunk: s.startChunk, endChunk: s.endChunk, topic: s.topic || null, startSec, endSec };
    });

    for (const s of result) {
        if (!(s.startSec >= 0)) errors.push(`Segmen ${s.index}: startSec ${s.startSec} negatif.`);
        if (s.endSec > durationSec + DURATION_TOLERANCE_SEC) {
            errors.push(`Segmen ${s.index}: endSec ${s.endSec} melebihi durasi video ${durationSec}.`);
        }
        if (!(s.startSec < s.endSec)) errors.push(`Segmen ${s.index}: startSec (${s.startSec}) harus lebih kecil dari endSec (${s.endSec}).`);
        s.endSec = Math.min(s.endSec, round2(durationSec));
    }
    if (errors.length) return { ok: false, errors, segments: [] };

    return { ok: true, errors: [], segments: result };
}

module.exports = { validateSegments, chunkOrderKey };
