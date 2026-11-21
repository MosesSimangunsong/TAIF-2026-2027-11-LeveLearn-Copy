const workerService = require("../services/WorkerService");
const media = require("../services/MediaStorage");
const { sendError } = require("../lib/apiError");

const wrap = (fn, fallback) => async (req, res) => {
    try {
        await fn(req, res);
    } catch (err) {
        sendError(res, err, fallback);
    }
};

const claim = wrap(async (req, res) => {
    const result = await workerService.claimJob((req.body || {}).workerId);
    if (!result) return res.status(204).end();
    res.status(200).json(result);
}, "Gagal mengklaim pekerjaan");

const video = wrap(async (req, res) => {
    const { relPath, mimeType } = await workerService.getJobVideo(req.params.id);
    media.streamFile(req, res, relPath, mimeType);
}, "Gagal mengirim berkas video");

const heartbeat = wrap(async (req, res) => {
    res.status(200).json(await workerService.heartbeat(req.params.id, req.body));
}, "Gagal mencatat heartbeat");

const transcript = wrap(async (req, res) => {
    res.status(200).json(await workerService.saveTranscript(req.params.id, req.body));
}, "Gagal menyimpan transkrip");

const segments = wrap(async (req, res) => {
    res.status(200).json(await workerService.saveSegments(req.params.id, req.body));
}, "Gagal menyimpan segmen");

const frames = wrap(async (req, res) => {
    const result = await workerService.saveFrames(
        req.params.id,
        req.params.segmentId,
        req.files,
        (req.body || {}).meta,
        req.fileValidationError
    );
    res.status(200).json(result);
}, "Gagal menyimpan frame");

const segmentContext = wrap(async (req, res) => {
    res.status(200).json(await workerService.getSegmentContext(req.params.id, req.params.segmentId));
}, "Gagal mengambil konteks segmen");

const frame = wrap(async (req, res) => {
    const { relPath, mimeType } = await workerService.getJobFrame(req.params.id, req.params.frameId);
    media.streamFile(req, res, relPath, mimeType);
}, "Gagal mengirim berkas frame");

const qg = wrap(async (req, res) => {
    res.status(200).json(await workerService.saveQg(req.params.id, req.params.segmentId, req.body));
}, "Gagal menyimpan hasil QG");

const ae = wrap(async (req, res) => {
    res.status(200).json(await workerService.saveAe(req.params.id, req.params.slotId, req.body));
}, "Gagal menyimpan hasil AE");

const complete = wrap(async (req, res) => {
    res.status(200).json(await workerService.completeJob(req.params.id));
}, "Gagal menyelesaikan pekerjaan");

const fail = wrap(async (req, res) => {
    res.status(200).json(await workerService.failJob(req.params.id, req.body));
}, "Gagal mencatat kegagalan pekerjaan");

module.exports = { claim, video, heartbeat, transcript, segments, frames, segmentContext, frame, qg, ae, complete, fail };
