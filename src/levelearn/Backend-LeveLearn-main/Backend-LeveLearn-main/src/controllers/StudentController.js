const studentService = require("../services/StudentService");
const { sendError } = require("../lib/apiError");

const listUnits = async (req, res) => {
    try {
        res.status(200).json(await studentService.listUnits(req.user, req.params.courseId, req.query.chapterId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil daftar unit");
    }
};

const getUnit = async (req, res) => {
    try {
        res.status(200).json(await studentService.getUnit(req.user, req.params.videoId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil detail unit");
    }
};

const getPractice = async (req, res) => {
    try {
        res.status(200).json(await studentService.getPractice(req.user, req.params.videoId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil soal latihan");
    }
};

const submitAttempt = async (req, res) => {
    try {
        res.status(201).json(await studentService.submitAttempt(req.user, req.params.videoId, req.body));
    } catch (err) {
        sendError(res, err, "Gagal menyimpan jawaban latihan");
    }
};

const getLatestAttempt = async (req, res) => {
    try {
        res.status(200).json(await studentService.getLatestAttempt(req.user, req.params.videoId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil hasil latihan terakhir");
    }
};

module.exports = { listUnits, getUnit, getPractice, submitAttempt, getLatestAttempt };
