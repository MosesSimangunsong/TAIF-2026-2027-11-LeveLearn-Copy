/**
 * Laporan waktu & biaya operasional per video (LV-027; proposal §3.8.5). Hanya dosen/admin (aturan akses §3).
 * Format: docs/log-eksperimen/format-ops-report.md.
 */
const prisma = require("../prismaClient");
const { findAccessibleVideo } = require("./VideoService");
const { buildOpsReport, opsReportToCsv } = require("../lib/opsReport");

async function getOpsReport(user, id) {
    const video = await findAccessibleVideo(user, id);
    const activeSlotWhere = { superseded: false, segment: { videoSourceId: video.id, generation: video.currentGeneration } };
    const [jobs, modelRuns, activeSegments, activeSlots, okSlots, approvedSlots, reviews] = await Promise.all([
        prisma.processingJob.findMany({ where: { videoSourceId: video.id }, orderBy: { id: "asc" } }),
        prisma.modelRun.findMany({
            where: { job: { videoSourceId: video.id } },
            select: { id: true, jobId: true, attempt: true, task: true, mode: true, config: true, durationMs: true },
        }),
        prisma.videoSegment.count({ where: { videoSourceId: video.id, generation: video.currentGeneration } }),
        prisma.questionSlot.count({ where: activeSlotWhere }),
        prisma.questionSlot.count({ where: { ...activeSlotWhere, status: "OK" } }),
        prisma.questionSlot.count({ where: { ...activeSlotWhere, reviewStatus: "APPROVED" } }),
        // Waktu pemeriksaan dihitung dari semua keputusan pada video (termasuk generasi/percobaan lama): tetap biaya.
        prisma.reviewRecord.findMany({ where: { slot: { segment: { videoSourceId: video.id } } }, select: { reviewDurationSec: true } }),
    ]);
    return buildOpsReport({
        video,
        jobs,
        modelRuns,
        counts: { activeSegments, activeSlots, okSlots, approvedSlots },
        reviews,
    });
}

async function getOpsReportCsv(user, id) {
    const report = await getOpsReport(user, id);
    return { report, csv: opsReportToCsv(report) };
}

module.exports = { getOpsReport, getOpsReportCsv };
