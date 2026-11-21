/**
 * API review dosen (ADR-0017 §5, LV-019). Dipasang di /api.
 * Hanya Bearer JWT dengan peran INSTRUCTOR/ADMIN; aturan akses video sama dengan VideoRouter.
 */
const express = require("express");
const reviewController = require("../controllers/ReviewController");
const { videoAuth } = require("../middlewares/VideoAuth");

const router = express.Router();

router.get("/videos/:id/review", videoAuth, reviewController.getReview);
router.get("/slots/:slotId/history", videoAuth, reviewController.getHistory);
router.put("/slots/:slotId/question", videoAuth, reviewController.editQuestion);
router.put("/slots/:slotId/explanation", videoAuth, reviewController.editExplanation);
router.post("/slots/:slotId/decision", videoAuth, reviewController.decide);

module.exports = router;
