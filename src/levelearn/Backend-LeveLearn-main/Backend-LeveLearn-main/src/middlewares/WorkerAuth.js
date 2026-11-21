const crypto = require("crypto");

/**
 * Autentikasi worker lewat header X-Worker-Token (ADR-0017 §4).
 * JWT pengguna tidak berlaku di /api/worker/*.
 */
function workerAuth(req, res, next) {
    const expected = process.env.WORKER_TOKEN;
    const given = req.headers["x-worker-token"];

    if (!expected) {
        return res.status(500).json({ message: "WORKER_TOKEN belum dikonfigurasi di server", code: "SERVER_CONFIG" });
    }
    if (typeof given !== "string" || !given) {
        return res.status(401).json({ message: "Token worker tidak ada", code: "UNAUTHORIZED" });
    }
    const a = crypto.createHash("sha256").update(given).digest();
    const b = crypto.createHash("sha256").update(expected).digest();
    if (!crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ message: "Token worker tidak valid", code: "UNAUTHORIZED" });
    }
    next();
}

module.exports = workerAuth;
