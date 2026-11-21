const videoService = require("../services/VideoService");
const studentService = require("../services/StudentService");
const opsReportService = require("../services/OpsReportService");
const media = require("../services/MediaStorage");
const { sendError } = require("../lib/apiError");

const uploadVideo = async (req, res) => {
    try {
        const result = await videoService.createVideo({
            user: req.user,
            file: req.file,
            body: req.body || {},
            fileValidationError: req.fileValidationError,
        });
        res.status(201).json(result);
    } catch (err) {
        sendError(res, err, "Gagal mengunggah video");
    }
};

const listVideos = async (req, res) => {
    try {
        res.status(200).json(await videoService.listVideos(req.user, req.query));
    } catch (err) {
        sendError(res, err, "Gagal mengambil daftar video");
    }
};

const getVideo = async (req, res) => {
    try {
        res.status(200).json(await videoService.getVideoDetail(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil detail video");
    }
};

const getStatus = async (req, res) => {
    try {
        res.status(200).json(await videoService.getStatus(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil status pemrosesan");
    }
};

const deleteVideo = async (req, res) => {
    try {
        await videoService.deleteVideo(req.user, req.params.id);
        res.status(204).end();
    } catch (err) {
        sendError(res, err, "Gagal menghapus video");
    }
};

const streamVideo = async (req, res) => {
    try {
        // Mahasiswa: hanya video terbit pada course yang diikuti (ADR-0017 §8).
        const { relPath, mimeType } =
            req.user.role === "STUDENT"
                ? await studentService.getStudentStreamTarget(req.user, req.params.id)
                : await videoService.getStreamTarget(req.user, req.params.id);
        media.streamFile(req, res, relPath, mimeType);
    } catch (err) {
        sendError(res, err, "Gagal memutar video");
    }
};

const getFrame = async (req, res) => {
    try {
        const { relPath, mimeType } = await videoService.getFrameTarget(req.user, req.params.id, req.params.frameId);
        media.streamFile(req, res, relPath, mimeType);
    } catch (err) {
        sendError(res, err, "Gagal mengambil frame");
    }
};

const getSegmentSource = async (req, res) => {
    try {
        res.status(200).json(await videoService.getSegmentSource(req.user, req.params.id, req.params.segmentId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil sumber segmen");
    }
};

const reprocess = async (req, res) => {
    try {
        res.status(202).json(await videoService.reprocessVideo(req.user, req.params.id, req.body));
    } catch (err) {
        sendError(res, err, "Gagal menjadwalkan proses ulang");
    }
};

const listJobs = async (req, res) => {
    try {
        res.status(200).json(await videoService.listJobs(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil riwayat pemrosesan");
    }
};

const getOpsReport = async (req, res) => {
    try {
        if (String(req.query.format || "").toLowerCase() === "csv") {
            const { report, csv } = await opsReportService.getOpsReportCsv(req.user, req.params.id);
            res.setHeader("Content-Type", "text/csv; charset=utf-8");
            res.setHeader("Content-Disposition", `attachment; filename="ops-report-video-${report.video.id}.csv"`);
            return res.status(200).send(csv);
        }
        res.status(200).json(await opsReportService.getOpsReport(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal menyusun laporan operasional");
    }
};

module.exports = { getOpsReport, uploadVideo, listVideos, getVideo, getStatus, deleteVideo, streamVideo, getFrame, getSegmentSource, reprocess, listJobs };
