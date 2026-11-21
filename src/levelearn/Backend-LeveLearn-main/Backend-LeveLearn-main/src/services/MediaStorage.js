/**
 * Penyimpanan berkas video dan frame di disk server (LV-003).
 * Struktur:
 *   MEDIA_ROOT/tmp/...                               (unggahan sementara)
 *   MEDIA_ROOT/videos/{videoId}/source.{ext}
 *   MEDIA_ROOT/videos/{videoId}/frames/{segmentId}/{F001}.jpg
 * Path di database disimpan relatif terhadap MEDIA_ROOT.
 */
const fs = require("fs");
const fsp = require("fs/promises");
const path = require("path");

const BACKEND_ROOT = path.resolve(__dirname, "..", "..");

function mediaRoot() {
    const configured = process.env.MEDIA_ROOT || "./media";
    return path.isAbsolute(configured) ? configured : path.resolve(BACKEND_ROOT, configured);
}

function tmpDir() {
    return path.join(mediaRoot(), "tmp");
}

function ensureDirSync(dir) {
    fs.mkdirSync(dir, { recursive: true });
    return dir;
}

/** Ubah path relatif (dari DB) menjadi absolut, menolak path yang keluar dari MEDIA_ROOT. */
function resolveMediaPath(relPath) {
    const root = mediaRoot();
    const abs = path.resolve(root, relPath);
    if (abs !== root && !abs.startsWith(root + path.sep)) {
        throw new Error("Path media di luar MEDIA_ROOT");
    }
    return abs;
}

function toRelative(absPath) {
    return path.relative(mediaRoot(), absPath).split(path.sep).join("/");
}

function videoDirRel(videoId) {
    return `videos/${videoId}`;
}

function videoSourceRel(videoId, ext) {
    return `${videoDirRel(videoId)}/source${ext}`;
}

function frameRel(videoId, segmentId, code) {
    return `${videoDirRel(videoId)}/frames/${segmentId}/${code}.jpg`;
}

/** Pindahkan berkas (rename; fallback copy+unlink bila beda volume). */
async function moveFile(srcAbs, destRel) {
    const destAbs = resolveMediaPath(destRel);
    await fsp.mkdir(path.dirname(destAbs), { recursive: true });
    try {
        await fsp.rename(srcAbs, destAbs);
    } catch (err) {
        if (err.code !== "EXDEV") throw err;
        await fsp.copyFile(srcAbs, destAbs);
        await fsp.unlink(srcAbs);
    }
    return destAbs;
}

async function removeFile(absOrRel) {
    if (!absOrRel) return;
    const abs = path.isAbsolute(absOrRel) ? absOrRel : resolveMediaPath(absOrRel);
    await fsp.rm(abs, { force: true });
}

async function removeDir(rel) {
    await fsp.rm(resolveMediaPath(rel), { recursive: true, force: true });
}

async function removeVideoDir(videoId) {
    await removeDir(videoDirRel(videoId));
}

async function removeFramesDir(videoId) {
    await removeDir(`${videoDirRel(videoId)}/frames`);
}

/**
 * Kirim berkas dengan dukungan HTTP Range (206) agar pemutar HTML5 bisa seek.
 */
function streamFile(req, res, relPath, mimeType) {
    let abs;
    try {
        abs = resolveMediaPath(relPath);
    } catch (e) {
        return res.status(404).json({ message: "Berkas tidak ditemukan", code: "FILE_NOT_FOUND" });
    }
    fs.stat(abs, (err, stat) => {
        if (err || !stat.isFile()) {
            return res.status(404).json({ message: "Berkas tidak ditemukan", code: "FILE_NOT_FOUND" });
        }
        const size = stat.size;
        const range = req.headers.range;
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Type", mimeType || "application/octet-stream");

        if (!range) {
            res.setHeader("Content-Length", size);
            res.status(200);
            if (req.method === "HEAD") return res.end();
            return pipe(fs.createReadStream(abs), res);
        }

        const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
        let start;
        let end;
        if (m) {
            if (m[1] === "" && m[2] !== "") {
                // sufiks: bytes=-500
                const suffix = parseInt(m[2], 10);
                start = Math.max(size - suffix, 0);
                end = size - 1;
            } else {
                start = m[1] === "" ? 0 : parseInt(m[1], 10);
                end = m[2] === "" ? size - 1 : Math.min(parseInt(m[2], 10), size - 1);
            }
        }
        if (!m || Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
            res.setHeader("Content-Range", `bytes */${size}`);
            return res.status(416).json({ message: "Rentang byte tidak valid", code: "RANGE_NOT_SATISFIABLE" });
        }
        res.status(206);
        res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
        res.setHeader("Content-Length", end - start + 1);
        if (req.method === "HEAD") return res.end();
        return pipe(fs.createReadStream(abs, { start, end }), res);
    });
}

function pipe(stream, res) {
    stream.on("error", () => {
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
    });
    res.on("close", () => stream.destroy());
    stream.pipe(res);
}

module.exports = {
    mediaRoot,
    tmpDir,
    ensureDirSync,
    resolveMediaPath,
    toRelative,
    videoDirRel,
    videoSourceRel,
    frameRel,
    moveFile,
    removeFile,
    removeDir,
    removeVideoDir,
    removeFramesDir,
    streamFile,
};
