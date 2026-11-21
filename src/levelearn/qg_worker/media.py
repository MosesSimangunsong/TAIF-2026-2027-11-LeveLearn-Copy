"""Utilitas FFmpeg/ffprobe dan pembaca ukuran JPEG (tanpa Pillow)."""
from __future__ import annotations

import json
import shutil
import struct
import subprocess
from pathlib import Path


class MediaError(RuntimeError):
    pass


def ada_ffmpeg() -> bool:
    return shutil.which("ffmpeg") is not None


def ada_ffprobe() -> bool:
    return shutil.which("ffprobe") is not None


def durasi_video(path: Path) -> float:
    """Durasi (detik) dari ffprobe. MediaError bila gagal atau 0."""
    if not ada_ffprobe():
        raise MediaError("ffprobe tidak ditemukan di PATH")
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
                       capture_output=True, text=True)
    if p.returncode != 0:
        raise MediaError(f"ffprobe gagal: {p.stderr.strip()[:300]}")
    try:
        dur = float(json.loads(p.stdout)["format"]["duration"])
    except (KeyError, ValueError, TypeError) as e:
        raise MediaError(f"durasi tidak terbaca dari ffprobe: {e}") from e
    if dur <= 0:
        raise MediaError("durasi video 0")
    return dur


def ambil_frame(video: Path, t: float, out: Path, max_side: int) -> bool:
    """Ekstrak satu frame JPEG pada detik t, sisi terpanjang <= max_side (rasio dipertahankan).
    Kembalikan False bila FFmpeg tidak menghasilkan berkas (mis. t di luar video)."""
    out.parent.mkdir(parents=True, exist_ok=True)
    vf = f"scale='min(iw,{max_side})':'min(ih,{max_side})':force_original_aspect_ratio=decrease"
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                        "-vf", vf, "-q:v", "3", str(out)], capture_output=True, text=True)
    if p.returncode != 0:
        raise MediaError(f"ffmpeg gagal pada t={t:.2f}: {p.stderr.strip()[:300]}")
    return out.is_file() and out.stat().st_size > 0


def ekstrak_audio(video: Path, out: Path, sample_rate: int = 16000) -> Path:
    """Audio mono 16 kHz PCM 16-bit (WAV) untuk ASR (LV-009)."""
    if not ada_ffmpeg():
        raise MediaError("ffmpeg tidak ditemukan di PATH")
    out.parent.mkdir(parents=True, exist_ok=True)
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(video), "-vn", "-ac", "1", "-ar", str(sample_rate),
                        "-c:a", "pcm_s16le", str(out)], capture_output=True, text=True)
    if p.returncode != 0:
        raise MediaError(f"ffmpeg gagal mengekstrak audio: {p.stderr.strip()[:300]}")
    if not out.is_file() or out.stat().st_size <= 44:  # 44 = header WAV saja
        raise MediaError("video tidak memiliki trek audio")
    return out


def ambil_frame_asli(video: Path, t: float, out: Path) -> bool:
    """Frame kandidat resolusi asli (tanpa skala) pada detik t; pemotongan pita dan pengecilan dilakukan
    kemudian dengan Pillow (ADR-0016: potong dulu, baru perkecil). False bila FFmpeg tidak menghasilkan berkas."""
    out.parent.mkdir(parents=True, exist_ok=True)
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", str(video), "-frames:v", "1",
                        "-q:v", "2", str(out)], capture_output=True, text=True)
    if p.returncode != 0:
        raise MediaError(f"ffmpeg gagal pada t={t:.2f}: {p.stderr.strip()[:300]}")
    return out.is_file() and out.stat().st_size > 0


def ukuran_jpeg(path: Path) -> tuple[int, int]:
    """(lebar, tinggi) dari penanda SOF JPEG."""
    with open(path, "rb") as f:
        if f.read(2) != b"\xff\xd8":
            raise MediaError(f"bukan JPEG: {path}")
        while True:
            b = f.read(1)
            while b and b != b"\xff":
                b = f.read(1)
            while b == b"\xff":
                b = f.read(1)
            if not b:
                break
            marker = b[0]
            if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
                continue
            (panjang,) = struct.unpack(">H", f.read(2))
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                _, h, w = struct.unpack(">BHH", f.read(5))
                return w, h
            f.seek(panjang - 2, 1)
    raise MediaError(f"penanda SOF tidak ditemukan: {path}")
