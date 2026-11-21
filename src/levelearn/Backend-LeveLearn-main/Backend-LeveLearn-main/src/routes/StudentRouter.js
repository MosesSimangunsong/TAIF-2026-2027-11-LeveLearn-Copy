/**
 * API mahasiswa (ADR-0017 §8, LV-029). Dipasang di /api.
 * Bearer JWT: STUDENT (course yang diikuti) atau INSTRUCTOR/ADMIN (pratinjau, aturan akses video §3).
 */
const express = require("express");
const studentController = require("../controllers/StudentController");
const { studentAuth } = require("../middlewares/VideoAuth");

const router = express.Router();

router.get("/student/courses/:courseId/units", studentAuth, studentController.listUnits);
router.get("/student/units/:videoId", studentAuth, studentController.getUnit);
router.get("/student/units/:videoId/practice", studentAuth, studentController.getPractice);
router.post("/student/units/:videoId/practice/attempts", studentAuth, studentController.submitAttempt);
router.get("/student/units/:videoId/practice/attempts/latest", studentAuth, studentController.getLatestAttempt);

module.exports = router;
