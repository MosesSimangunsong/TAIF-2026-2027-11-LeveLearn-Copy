/**
 * API video untuk dosen/admin (ADR-0017 §3, §7.2). Dipasang di /api.
 * Middleware dipasang per rute (bukan router.use) agar tidak memengaruhi rute /api lain.
 */
const express = require("express");
const videoController = require("../controllers/VideoController");
const publicationController = require("../controllers/PublicationController");
const { videoAuth, videoStreamAuth, videoStreamAuthWithStudent } = require("../middlewares/VideoAuth");
const { uploadVideo } = require("../middlewares/VideoUpload");

const router = express.Router();

router.post("/videos", videoAuth, uploadVideo, videoController.uploadVideo);
router.get("/videos", videoAuth, videoController.listVideos);
// Stream juga menerima token STUDENT untuk video terbit pada course yang diikuti (ADR-0017 §8).
router.get("/videos/:id/stream", videoStreamAuthWithStudent, videoController.streamVideo);
router.get("/videos/:id/status", videoAuth, videoController.getStatus);
// Frame juga menerima ?token= agar dapat dipakai <img> (ADR-0017 §5).
router.get("/videos/:id/frames/:frameId", videoStreamAuth, videoController.getFrame);
router.get("/videos/:id/segments/:segmentId/source", videoAuth, videoController.getSegmentSource);
router.post("/videos/:id/reprocess", videoAuth, videoController.reprocess);
router.get("/videos/:id/jobs", videoAuth, videoController.listJobs);
// Laporan waktu & biaya operasional (LV-027); ?format=csv untuk CSV.
router.get("/videos/:id/ops-report", videoAuth, videoController.getOpsReport);
router.get("/videos/:id/publish-preview", videoAuth, publicationController.getPreview);
router.post("/videos/:id/publish", videoAuth, publicationController.publish);
router.get("/videos/:id/publications", videoAuth, publicationController.listPublications);
router.get("/videos/:id", videoAuth, videoController.getVideo);
router.delete("/videos/:id", videoAuth, videoController.deleteVideo);

module.exports = router;
