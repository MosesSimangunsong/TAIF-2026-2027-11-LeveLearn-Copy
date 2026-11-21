/**
 * Riwayat waktu per tahap job (LV-027, proposal §3.8.5). Fungsi murni (diuji unit).
 *
 * `ProcessingJob.stageTimings` = daftar entri `{ stage, attempt, startedAt, endedAt, endReason }` (ISO string).
 * - Entri `QUEUED` = waktu antre (queuedAt → saat diklaim worker) per percobaan.
 * - Entri tahap lain = waktu komputasi tahap itu, dimulai saat tahap dimasuki (klaim/heartbeat dengan stage baru)
 *   dan diakhiri saat tahap berikutnya dimasuki, job selesai/gagal, atau job diambil alih reaper.
 * - `endReason` ∈ NEXT_STAGE | DONE | FAILED | STALE | CLAIMED (khusus QUEUED).
 * Daftar tidak pernah dihapus saat percobaan ulang; setiap entri membawa `attempt`.
 */

function iso(d) {
    return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

function asList(timings) {
    return Array.isArray(timings) ? timings.filter((t) => t && typeof t === "object") : [];
}

/** Tutup semua entri terbuka (endedAt null). */
function closeOpen(timings, at, endReason) {
    const when = iso(at);
    return asList(timings).map((t) => (t.endedAt ? t : { ...t, endedAt: when, endReason }));
}

/** Masuk tahap baru: tutup entri terbuka (NEXT_STAGE), lalu buka entri tahap baru. */
function enterStage(timings, { stage, attempt, at }) {
    const closed = closeOpen(timings, at, "NEXT_STAGE");
    return [...closed, { stage, attempt, startedAt: iso(at), endedAt: null, endReason: null }];
}

/**
 * Saat job diklaim: catat waktu antre (queuedAt → claimedAt) lalu buka tahap awal.
 * Entri terbuka sisa percobaan sebelumnya (mis. setelah reaper) ditutup sebagai STALE pada claimedAt.
 */
function onClaim(timings, { attempt, queuedAt, claimedAt, initialStage }) {
    let list = closeOpen(timings, claimedAt, "STALE");
    list = [
        ...list,
        { stage: "QUEUED", attempt, startedAt: iso(queuedAt || claimedAt), endedAt: iso(claimedAt), endReason: "CLAIMED" },
    ];
    return enterStage(list, { stage: initialStage, attempt, at: claimedAt });
}

/** Heartbeat: hanya mencatat bila tahap berubah. Mengembalikan null bila tidak ada perubahan. */
function onHeartbeat(timings, { currentStage, stage, attempt, at }) {
    const list = asList(timings);
    const hasOpen = list.some((t) => !t.endedAt);
    if (stage === currentStage && hasOpen) return null;
    return enterStage(list, { stage, attempt, at });
}

function seconds(t, now) {
    const s = Date.parse(t.startedAt);
    const e = t.endedAt ? Date.parse(t.endedAt) : now instanceof Date ? now.getTime() : Date.parse(now);
    if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
    return Math.max(0, (e - s) / 1000);
}

/**
 * Ringkas per tahap: { [stage]: { seconds, entries, running } }. Entri terbuka dihitung sampai `now`.
 */
function summarizeTimings(timings, now = new Date()) {
    const out = {};
    for (const t of asList(timings)) {
        const k = t.stage;
        if (!out[k]) out[k] = { seconds: 0, entries: 0, running: false };
        out[k].seconds += seconds(t, now);
        out[k].entries += 1;
        if (!t.endedAt) out[k].running = true;
    }
    for (const k of Object.keys(out)) out[k].seconds = round2(out[k].seconds);
    return out;
}

function round2(n) {
    return Math.round(n * 100) / 100;
}

module.exports = { closeOpen, enterStage, onClaim, onHeartbeat, summarizeTimings, round2 };
