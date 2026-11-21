/**
 * Aturan terbit (LV-024, ADR-0017 §7.2, ADR-0018). Fungsi murni (diuji unit).
 * Item terbit = slot aktif berstatus APPROVED + id versi soal & pembahasan terbaru.
 * Respons mentah model tidak pernah masuk item.
 */

/**
 * Bangun item terbit dari segmen aktif (urut indeks) yang memuat slot aktif dengan versi terbaru
 * (`questions[0]`, `explanations[0]`, seperti LATEST_SLOT_INCLUDE di ReviewService).
 * Slot APPROVED tanpa soal/pembahasan dilewati (tidak dapat terbit).
 */
function buildPublicationItems(segments, aeWordLimit) {
    const items = [];
    const segs = [...(segments || [])].sort((a, b) => a.index - b.index);
    for (const seg of segs) {
        const slots = [...(seg.slots || [])].sort((a, b) => a.slotIndex - b.slotIndex);
        for (const sl of slots) {
            if (sl.reviewStatus !== "APPROVED") continue;
            const q = sl.questions && sl.questions[0];
            const e = sl.explanations && sl.explanations[0];
            if (!q || !e) continue;
            items.push({
                slotId: sl.id,
                segmentId: seg.id,
                segmentIndex: seg.index,
                slotIndex: sl.slotIndex,
                questionVersionId: q.id,
                explanationVersionId: e.id,
                stem: q.stem,
                overLimit: Number.isInteger(aeWordLimit) ? e.wordCount > aeWordLimit : !!e.overLimit,
            });
        }
    }
    return items;
}

/** Bentuk item yang disimpan di PublicationVersion.items (PublicationDto.items). */
function toStoredItem(it) {
    return {
        slotId: it.slotId,
        segmentId: it.segmentId,
        segmentIndex: it.segmentIndex,
        slotIndex: it.slotIndex,
        questionVersionId: it.questionVersionId,
        explanationVersionId: it.explanationVersionId,
    };
}

/** Bentuk item pratinjau. */
function toPreviewItem(it) {
    return {
        slotId: it.slotId,
        segmentIndex: it.segmentIndex,
        slotIndex: it.slotIndex,
        stem: it.stem,
        questionVersionId: it.questionVersionId,
        explanationVersionId: it.explanationVersionId,
    };
}

function itemKey(it) {
    return `${it.slotId}:${it.questionVersionId}:${it.explanationVersionId}`;
}

/** Himpunan (slotId, questionVersionId, explanationVersionId) sama, tanpa memedulikan urutan. */
function sameItemSet(a, b) {
    const ka = new Set((a || []).map(itemKey));
    const kb = new Set((b || []).map(itemKey));
    if (ka.size !== kb.size) return false;
    for (const k of ka) if (!kb.has(k)) return false;
    return true;
}

/** Terbit ulang idempoten bila publikasi terbaru punya chapterId dan himpunan item yang sama. */
function isSamePublication(latest, chapterId, items) {
    if (!latest) return false;
    return latest.chapterId === chapterId && sameItemSet(Array.isArray(latest.items) ? latest.items : [], items);
}

/** Apakah daftar item berubah dibanding publikasi terakhir (tanpa publikasi: berubah bila ada item). */
function changedSince(latest, items) {
    if (!latest) return (items || []).length > 0;
    return !sameItemSet(Array.isArray(latest.items) ? latest.items : [], items);
}

/**
 * Peringatan pratinjau (ADR-0017 §7.2).
 * @param {object} p
 * @param {object} p.summary        ringkasan review (draft, needsRevision, …) atas slot aktif
 * @param {object[]} p.items        item terbit (memuat overLimit)
 * @param {number} p.aeWordLimit
 * @param {boolean} p.jobActive
 * @param {number|null} p.defaultChapterId
 * @param {number} p.chapterCount
 */
function buildWarnings({ summary, items, aeWordLimit, jobActive, defaultChapterId, chapterCount }) {
    const w = [];
    if (summary.draft > 0) w.push({ code: "UNREVIEWED", message: `${summary.draft} soal belum diperiksa dan tidak akan terbit` });
    if (summary.needsRevision > 0) {
        w.push({ code: "NEEDS_REVISION", message: `${summary.needsRevision} soal perlu revisi dan tidak akan terbit` });
    }
    const over = (items || []).filter((it) => it.overLimit).length;
    if (over > 0) {
        w.push({ code: "OVER_WORD_LIMIT", message: `${over} pembahasan yang disetujui melebihi batas ${aeWordLimit} kata` });
    }
    if (jobActive) w.push({ code: "JOB_ACTIVE", message: "Masih ada pemrosesan yang berjalan; terbitkan setelah selesai" });
    if (chapterCount === 0) {
        w.push({ code: "NO_CHAPTER", message: "Course ini belum memiliki chapter Materi Video; buat chapter berjenis Materi Video terlebih dahulu" });
    } else if (!defaultChapterId) {
        w.push({ code: "NO_CHAPTER", message: "Chapter tujuan belum dipilih" });
    }
    return w;
}

function toIso(d) {
    return d ? new Date(d).toISOString() : null;
}

/** PublicationDto (ADR-0017 §7.2). */
function toPublicationDto(p) {
    const items = Array.isArray(p.items) ? p.items.map(toStoredItem) : [];
    return {
        id: p.id,
        videoId: p.videoSourceId,
        chapterId: p.chapterId,
        itemCount: items.length,
        items,
        publishedBy: p.publishedBy ? { id: p.publishedBy.id, name: p.publishedBy.name } : null,
        publishedAt: toIso(p.publishedAt),
    };
}

module.exports = {
    buildPublicationItems,
    toStoredItem,
    toPreviewItem,
    sameItemSet,
    isSamePublication,
    changedSince,
    buildWarnings,
    toPublicationDto,
};
