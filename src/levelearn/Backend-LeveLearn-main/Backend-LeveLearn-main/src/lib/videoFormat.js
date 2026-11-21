/**
 * Aturan format video unggahan (proposal §3.5.1): hanya berkas MP4 dengan
 * video H.264 dan audio AAC. Tidak ada masukan URL.
 *
 * checkProbeInfo menerima keluaran JSON `ffprobe -show_format -show_streams`
 * dan mengembalikan { ok: true, durationSec } atau { ok: false, code, message }.
 */

const ALLOWED_MIME = "video/mp4";
const ALLOWED_EXT = ".mp4";
const VIDEO_CODEC = "h264";
const AUDIO_CODEC = "aac";

function isAllowedUpload(mimetype, originalName) {
    const name = String(originalName || "").toLowerCase();
    return mimetype === ALLOWED_MIME && name.endsWith(ALLOWED_EXT);
}

function checkProbeInfo(info) {
    const streams = Array.isArray(info && info.streams) ? info.streams : [];
    const format = (info && info.format) || {};
    const duration = parseFloat(format.duration);
    const video = streams.find((s) => s.codec_type === "video");
    const audio = streams.find((s) => s.codec_type === "audio");

    if (!video || !Number.isFinite(duration) || duration <= 0) {
        return { ok: false, code: "UNREADABLE", message: "Berkas video tidak dapat dibaca atau durasinya 0" };
    }
    // ffprobe melaporkan wadah MP4 sebagai "mov,mp4,m4a,3gp,3g2,mj2".
    const formatNames = String(format.format_name || "").split(",");
    if (!formatNames.includes("mp4")) {
        return { ok: false, code: "INVALID_TYPE", message: "Berkas harus berformat MP4" };
    }
    if (!audio) {
        return { ok: false, code: "NO_AUDIO", message: "Video tidak memiliki trek audio, sehingga tidak dapat ditranskripsi" };
    }
    if (video.codec_name !== VIDEO_CODEC || audio.codec_name !== AUDIO_CODEC) {
        return {
            ok: false,
            code: "INVALID_CODEC",
            message: `Codec harus video H.264 dan audio AAC (berkas ini: video ${video.codec_name || "?"}, audio ${audio.codec_name || "?"})`,
        };
    }
    return { ok: true, durationSec: Math.round(duration * 100) / 100 };
}

module.exports = { ALLOWED_MIME, ALLOWED_EXT, VIDEO_CODEC, AUDIO_CODEC, isAllowedUpload, checkProbeInfo };
