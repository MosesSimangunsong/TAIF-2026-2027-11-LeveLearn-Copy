/** Galat API dengan format ADR-0017: { message, code, ...extra }. */
class ApiError extends Error {
    constructor(status, code, message, extra = {}) {
        super(message);
        this.status = status;
        this.code = code;
        this.extra = extra;
    }
}

function sendError(res, err, fallbackMessage = "Terjadi kesalahan pada server") {
    if (err instanceof ApiError) {
        return res.status(err.status).json({ message: err.message, code: err.code, ...err.extra });
    }
    console.error(err);
    return res.status(500).json({ message: fallbackMessage, code: "INTERNAL_ERROR" });
}

module.exports = { ApiError, sendError };
