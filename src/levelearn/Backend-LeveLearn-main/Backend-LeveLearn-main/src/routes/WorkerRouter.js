/**
 * API worker (ADR-0017 §4, §7.3). Dipasang di /api/worker, SEBELUM parser JSON global
 * agar batas ukuran body sendiri (transkrip/rawText bisa > 100 KB) berlaku.
 */
const express = require("express");
const workerController = require("../controllers/WorkerController");
const workerAuth = require("../middlewares/WorkerAuth");
const { uploadFrames } = require("../middlewares/VideoUpload");

const router = express.Router();

router.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} (worker) from ${req.ip}`);
    next();
});
router.use(workerAuth);
router.use(express.json({ limit: process.env.WORKER_JSON_LIMIT || "25mb" }));
router.use((err, req, res, next) => {
    if (err && err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Payload JSON tidak valid", code: "VALIDATION" });
    }
    if (err && err.type === "entity.too.large") {
        return res.status(413).json({ message: "Payload terlalu besar", code: "PAYLOAD_TOO_LARGE" });
    }
    next(err);
});

router.post("/jobs/claim", workerController.claim);
router.get("/jobs/:id/video", workerController.video);
router.post("/jobs/:id/heartbeat", workerController.heartbeat);
router.post("/jobs/:id/transcript", workerController.transcript);
router.post("/jobs/:id/segments", workerController.segments);
router.post("/jobs/:id/segments/:segmentId/frames", uploadFrames, workerController.frames);
// Job SEGMENT (ADR-0017 §7.3): konteks segmen & frame yang sudah ada
router.get("/jobs/:id/segments/:segmentId/context", workerController.segmentContext);
router.get("/jobs/:id/frames/:frameId", workerController.frame);
router.post("/jobs/:id/segments/:segmentId/qg", workerController.qg);
router.post("/jobs/:id/slots/:slotId/ae", workerController.ae);
router.post("/jobs/:id/complete", workerController.complete);
router.post("/jobs/:id/fail", workerController.fail);

module.exports = router;
