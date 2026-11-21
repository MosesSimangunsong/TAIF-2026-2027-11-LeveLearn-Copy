const reviewService = require("../services/ReviewService");
const { sendError } = require("../lib/apiError");

const getReview = async (req, res) => {
    try {
        res.status(200).json(await reviewService.getReview(req.user, req.params.id));
    } catch (err) {
        sendError(res, err, "Gagal mengambil data review");
    }
};

const getHistory = async (req, res) => {
    try {
        res.status(200).json(await reviewService.getHistory(req.user, req.params.slotId));
    } catch (err) {
        sendError(res, err, "Gagal mengambil riwayat slot");
    }
};

const editQuestion = async (req, res) => {
    try {
        res.status(200).json(await reviewService.editQuestion(req.user, req.params.slotId, req.body));
    } catch (err) {
        sendError(res, err, "Gagal menyimpan suntingan soal");
    }
};

const editExplanation = async (req, res) => {
    try {
        res.status(200).json(await reviewService.editExplanation(req.user, req.params.slotId, req.body));
    } catch (err) {
        sendError(res, err, "Gagal menyimpan suntingan pembahasan");
    }
};

const decide = async (req, res) => {
    try {
        res.status(200).json(await reviewService.decide(req.user, req.params.slotId, req.body));
    } catch (err) {
        sendError(res, err, "Gagal menyimpan keputusan review");
    }
};

module.exports = { getReview, getHistory, editQuestion, editExplanation, decide };
