/**
 * Terbitkan soal yang disetujui (LV-024; ADR-0017 §7.2; ADR-0018 opsi 2).
 * Terbit hanya membuat PublicationVersion (slot APPROVED + id versi soal & pembahasan). Tidak menulis ke Assessment.
 */
const prisma = require("../prismaClient");
const { ApiError } = require("../lib/apiError");
const { findAccessibleVideo, findOpenJob } = require("./VideoService");
const { loadActiveSegments, toSlotDto, summarize, aeWordLimit } = require("./ReviewService");
const {
    buildPublicationItems,
    toStoredItem,
    toPreviewItem,
    isSamePublication,
    changedSince,
    buildWarnings,
    toPublicationDto,
} = require("../lib/publication");

const PUBLISHER = { publishedBy: { select: { id: true, name: true } } };

function latestPublication(client, videoId) {
    return client.publicationVersion.findFirst({ where: { videoSourceId: videoId }, orderBy: { id: "desc" }, include: PUBLISHER });
}

/** Ringkasan + item terbit dari data aktif video. */
async function collectActive(video, client = prisma) {
    const segments = await loadActiveSegments(video, client);
    const slotDtos = [];
    for (const seg of segments) for (const sl of seg.slots) slotDtos.push(toSlotDto(sl, seg));
    const limit = aeWordLimit();
    return { summary: summarize(slotDtos), items: buildPublicationItems(segments, limit), limit };
}

async function getPublishPreview(user, id) {
    const video = await findAccessibleVideo(user, id);
    const [{ summary, items, limit }, openJob, chapters, latest] = await Promise.all([
        collectActive(video),
        findOpenJob(prisma, video.id),
        // ADR-0019: hanya chapter Materi Video yang boleh menjadi tujuan terbit.
        prisma.chapter.findMany({ where: { courseId: video.courseId, type: "VIDEO" }, orderBy: [{ level: "asc" }, { id: "asc" }], select: { id: true, name: true } }),
        latestPublication(prisma, video.id),
    ]);
    return {
        counts: {
            reviewable: summary.reviewable,
            approved: summary.approved,
            needsRevision: summary.needsRevision,
            rejected: summary.rejected,
            draft: summary.draft,
        },
        items: items.map(toPreviewItem),
        warnings: buildWarnings({
            summary,
            items,
            aeWordLimit: limit,
            jobActive: !!openJob,
            defaultChapterId: video.chapterId,
            chapterCount: chapters.length,
        }),
        chapters,
        defaultChapterId: video.chapterId,
        currentPublication: latest
            ? {
                  id: latest.id,
                  chapterId: latest.chapterId,
                  itemCount: Array.isArray(latest.items) ? latest.items.length : 0,
                  publishedAt: latest.publishedAt ? latest.publishedAt.toISOString() : null,
                  publishedBy: latest.publishedBy ? { id: latest.publishedBy.id, name: latest.publishedBy.name } : null,
              }
            : null,
        changedSinceLastPublication: changedSince(latest, items),
    };
}

/**
 * Terbitkan. Baris video dikunci (FOR UPDATE) sehingga klik ganda berurutan: panggilan kedua melihat publikasi
 * pertama dan mengembalikannya (idempoten, 200).
 * @returns {{ created: boolean, publication: object }}
 */
async function publish(user, id, body) {
    const video = await findAccessibleVideo(user, id);
    const raw = body && typeof body === "object" ? body.chapterId : undefined;
    const chapterId = Number(raw);
    if (raw === undefined || raw === null || raw === "" || !Number.isInteger(chapterId) || chapterId <= 0) {
        throw new ApiError(422, "VALIDATION", "Chapter tujuan wajib dipilih", { fields: { chapterId: "chapterId wajib diisi" } });
    }
    const chapter = await prisma.chapter.findUnique({ where: { id: chapterId }, select: { courseId: true, type: true } });
    if (!chapter || chapter.courseId !== video.courseId) {
        throw new ApiError(422, "VALIDATION", "Chapter tidak ditemukan pada course video ini", {
            fields: { chapterId: "Chapter harus milik course video ini" },
        });
    }
    if (chapter.type !== "VIDEO") {
        throw new ApiError(422, "CHAPTER_NOT_VIDEO", "Chapter tujuan harus berjenis Materi Video", {
            fields: { chapterId: "Pilih chapter berjenis Materi Video" },
        });
    }

    return prisma.$transaction(
        async (tx) => {
            await tx.$queryRaw`SELECT id FROM video_sources WHERE id = ${video.id} FOR UPDATE`;
            const fresh = await tx.videoSource.findUnique({ where: { id: video.id } });
            if (await findOpenJob(tx, fresh.id)) {
                throw new ApiError(409, "JOB_ACTIVE", "Masih ada pemrosesan yang berjalan; terbitkan setelah selesai");
            }
            const { items } = await collectActive(fresh, tx);
            if (!items.length) throw new ApiError(422, "NOTHING_TO_PUBLISH", "Belum ada soal yang disetujui untuk diterbitkan");

            const stored = items.map(toStoredItem);
            const latest = await latestPublication(tx, fresh.id);
            if (isSamePublication(latest, chapterId, stored)) {
                return { created: false, publication: toPublicationDto(latest) };
            }
            const pub = await tx.publicationVersion.create({
                data: { videoSourceId: fresh.id, chapterId, items: stored, publishedById: user.id },
                include: PUBLISHER,
            });
            // Chapter terakhir dipakai sebagai pilihan awal terbit berikutnya.
            await tx.videoSource.update({ where: { id: fresh.id }, data: { status: "PUBLISHED", chapterId } });
            return { created: true, publication: toPublicationDto(pub) };
        },
        { timeout: 30000 }
    );
}

async function listPublications(user, id) {
    const video = await findAccessibleVideo(user, id);
    const pubs = await prisma.publicationVersion.findMany({ where: { videoSourceId: video.id }, orderBy: { id: "desc" }, include: PUBLISHER });
    return { items: pubs.map(toPublicationDto) };
}

module.exports = { getPublishPreview, publish, listPublications };
