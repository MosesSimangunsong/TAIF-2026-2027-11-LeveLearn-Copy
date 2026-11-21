const jwt = require("jsonwebtoken");

const VIDEO_ROLES = ["INSTRUCTOR", "ADMIN"];
/** Peran yang boleh memanggil API mahasiswa (ADR-0017 §8): STUDENT + pratinjau dosen/admin. */
const STUDENT_API_ROLES = ["STUDENT", ...VIDEO_ROLES];

function verify(token, req, res, next, roles = VIDEO_ROLES) {
    if (!token) {
        return res.status(401).json({ message: "Token tidak ada", code: "UNAUTHORIZED" });
    }
    const secret = process.env.JWT_SECRET;
    if (!secret) {
        return res.status(500).json({ message: "JWT secret belum dikonfigurasi", code: "SERVER_CONFIG" });
    }
    try {
        req.user = jwt.verify(token, secret);
    } catch (e) {
        return res.status(401).json({ message: "Token tidak valid atau kedaluwarsa", code: "UNAUTHORIZED" });
    }
    if (!req.user || !roles.includes(req.user.role)) {
        const message = roles.includes("STUDENT")
            ? "Peran Anda tidak dapat mengakses fitur ini"
            : "Hanya dosen atau admin yang dapat mengakses fitur ini";
        return res.status(403).json({ message, code: "FORBIDDEN" });
    }
    next();
}

/** JWT Bearer + peran INSTRUCTOR/ADMIN, galat format ADR-0017. */
function videoAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
    return verify(token, req, res, next);
}

/**
 * Khusus endpoint stream dan frame: token boleh lewat ?token= karena <video>/<img> tidak bisa mengirim header.
 * Endpoint lain tetap hanya Bearer (ADR-0017 §3, §5).
 */
function bearerOrQueryToken(req) {
    const header = req.headers.authorization || "";
    return header.startsWith("Bearer ") ? header.slice(7).trim() : (typeof req.query.token === "string" ? req.query.token : null);
}

function videoStreamAuth(req, res, next) {
    return verify(bearerOrQueryToken(req), req, res, next);
}

/**
 * Khusus GET /api/videos/:id/stream: juga menerima token STUDENT (ADR-0017 §8). Syarat publikasi & keikutsertaan
 * course diperiksa di controller (StudentService.getStudentStreamTarget). Frame tetap hanya dosen/admin.
 */
function videoStreamAuthWithStudent(req, res, next) {
    return verify(bearerOrQueryToken(req), req, res, next, STUDENT_API_ROLES);
}

/** API mahasiswa (ADR-0017 §8): hanya Bearer; STUDENT, INSTRUCTOR, ADMIN. */
function studentAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : null;
    return verify(token, req, res, next, STUDENT_API_ROLES);
}

module.exports = { videoAuth, videoStreamAuth, videoStreamAuthWithStudent, studentAuth, VIDEO_ROLES, STUDENT_API_ROLES };
