/**
 * Konfigurasi multer untuk unggah video (LV-004) dan frame dari worker (LV-007).
 * Berkas ditulis ke MEDIA_ROOT/tmp lalu dipindahkan oleh service.
 */
const multer = require("multer");
const path = require("path");
const crypto = require("crypto");
const media = require("../services/MediaStorage");
const { ALLOWED_MIME, isAllowedUpload } = require("../lib/videoFormat");

// Hanya MP4 (proposal §3.5.1). Codec H.264/AAC diperiksa ffprobe di VideoService.
function allowedVideoMimes() {
    return [ALLOWED_MIME];
}

function maxVideoBytes() {
    const mb = parseInt(process.env.MAX_VIDEO_UPLOAD_MB || "2048", 10);
    return (Number.isFinite(mb) && mb > 0 ? mb : 2048) * 1024 * 1024;
}

const tmpStorage = multer.diskStorage({
    destination: (req, file, cb) => {
        try {
            cb(null, media.ensureDirSync(media.tmpDir()));
        } catch (e) {
            cb(e);
        }
    },
    filename: (req, file, cb) => {
        cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path.extname(file.originalname || "").toLowerCase()}`);
    },
});

function sendMulterError(err, req, res) {
    if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
            const mb = Math.round(maxVideoBytes() / (1024 * 1024));
            return res.status(413).json({ message: `Ukuran berkas melebihi batas ${mb} MB`, code: "FILE_TOO_LARGE" });
        }
        return res.status(400).json({ message: `Unggahan tidak valid: ${err.message}`, code: "VALIDATION" });
    }
    return res.status(500).json({ message: "Gagal menerima berkas", code: "UPLOAD_ERROR" });
}

const videoMulter = multer({
    storage: tmpStorage,
    limits: { fileSize: maxVideoBytes(), files: 1 },
    fileFilter: (req, file, cb) => {
        if (isAllowedUpload(file.mimetype, file.originalname)) return cb(null, true);
        req.fileValidationError = { message: "Tipe berkas harus video MP4 (.mp4)", code: "INVALID_TYPE" };
        return cb(null, false);
    },
}).single("video");

function uploadVideo(req, res, next) {
    videoMulter(req, res, (err) => {
        if (err) return sendMulterError(err, req, res);
        next();
    });
}

const framesMulter = multer({
    storage: tmpStorage,
    limits: { fileSize: 20 * 1024 * 1024, files: 200 },
    fileFilter: (req, file, cb) => {
        if (["image/jpeg", "image/jpg"].includes(file.mimetype)) return cb(null, true);
        req.fileValidationError = { message: `Frame "${file.originalname}" harus berupa JPEG`, code: "INVALID_TYPE" };
        return cb(null, false);
    },
}).array("frames");

function uploadFrames(req, res, next) {
    framesMulter(req, res, (err) => {
        if (err) {
            if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
                return res.status(413).json({ message: "Ukuran frame melebihi 20 MB", code: "FILE_TOO_LARGE" });
            }
            return sendMulterError(err, req, res);
        }
        next();
    });
}

module.exports = { uploadVideo, uploadFrames, allowedVideoMimes, maxVideoBytes };
