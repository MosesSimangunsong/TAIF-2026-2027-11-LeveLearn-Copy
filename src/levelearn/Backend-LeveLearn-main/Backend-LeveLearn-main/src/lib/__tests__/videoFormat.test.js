// Jalankan: node --test src/lib/__tests__/videoFormat.test.js
const test = require("node:test");
const assert = require("node:assert");
const { isAllowedUpload, checkProbeInfo } = require("../videoFormat");

const MP4 = "mov,mp4,m4a,3gp,3g2,mj2";
const info = (formatName, vCodec, aCodec, duration = "137.2") => ({
    format: { format_name: formatName, duration },
    streams: [
        ...(vCodec ? [{ codec_type: "video", codec_name: vCodec }] : []),
        ...(aCodec ? [{ codec_type: "audio", codec_name: aCodec }] : []),
    ],
});

test("hanya MIME video/mp4 dengan ekstensi .mp4 yang diterima", () => {
    assert.strictEqual(isAllowedUpload("video/mp4", "kuliah.mp4"), true);
    assert.strictEqual(isAllowedUpload("video/mp4", "KULIAH.MP4"), true);
    assert.strictEqual(isAllowedUpload("video/webm", "kuliah.webm"), false);
    assert.strictEqual(isAllowedUpload("video/mp4", "kuliah.webm"), false);
    assert.strictEqual(isAllowedUpload("video/quicktime", "kuliah.mov"), false);
    assert.strictEqual(isAllowedUpload("text/plain", "catatan.txt"), false);
});

test("MP4 H.264 + AAC lolos dan durasi dibulatkan 2 desimal", () => {
    assert.deepStrictEqual(checkProbeInfo(info(MP4, "h264", "aac", "137.2049")), { ok: true, durationSec: 137.2 });
});

test("wadah bukan MP4 ditolak INVALID_TYPE", () => {
    const r = checkProbeInfo(info("matroska,webm", "vp9", "opus"));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.code, "INVALID_TYPE");
});

test("codec selain H.264/AAC ditolak INVALID_CODEC", () => {
    assert.strictEqual(checkProbeInfo(info(MP4, "hevc", "aac")).code, "INVALID_CODEC");
    assert.strictEqual(checkProbeInfo(info(MP4, "mpeg4", "aac")).code, "INVALID_CODEC");
    assert.strictEqual(checkProbeInfo(info(MP4, "h264", "mp3")).code, "INVALID_CODEC");
});

test("tanpa audio ditolak NO_AUDIO; tanpa video atau durasi 0 ditolak UNREADABLE", () => {
    assert.strictEqual(checkProbeInfo(info(MP4, "h264", null)).code, "NO_AUDIO");
    assert.strictEqual(checkProbeInfo(info(MP4, null, "aac")).code, "UNREADABLE");
    assert.strictEqual(checkProbeInfo(info(MP4, "h264", "aac", "0")).code, "UNREADABLE");
    assert.strictEqual(checkProbeInfo({}).code, "UNREADABLE");
});
