"""Ekstraksi dan pemilihan frame per segmen (LV-011, ADR-0016). Dipakai semua mode (tanpa GPU).

Alur per segmen, sama untuk semua segmen dan tidak bergantung pada hasil QG:
1. kandidat: FFmpeg mengambil frame resolusi asli tiap `FRAME_INTERVAL_SEC` di dalam rentang segmen
   (`jadwal_kandidat`: start + interval/2, lalu tiap interval, selalu < end);
2. potong pita hitam per frame (`FRAME_CROP_BANDS`, ambang `FRAME_CROP_THRESHOLD` = 30):
   kotak terkecil yang memuat piksel abu-abu > ambang, SEBELUM diperkecil;
3. buang frame hampir identik: dHash 64-bit; kandidat dibuang bila jarak Hamming ke frame terakhir
   yang dipertahankan <= `FRAME_DEDUP_HAMMING` (yang pertama dari satu deretan mirip dipertahankan);
4. pilih merata `MAX_FRAMES_PER_SEGMENT`, selalu memuat yang pertama dan terakhir
   (`prompt_qg_ae.pilih_frame`, dipakai apa adanya lewat `research`);
5. perkecil sisi terpanjang ke `FRAME_MAX_SIDE` (LANCZOS), simpan JPEG, beri kode F001… berurutan.

Langkah 2 dan 5 sama persis dengan `cek_sampel.muat_gambar(path, max_side, potong_pita=True)`
yang dipakai training (diuji kesetaraannya di tests/test_frames.py). Fungsi itu tidak diimpor
langsung karena modulnya mengimpor torch/transformers di tingkat modul.
"""
from __future__ import annotations

import logging
from pathlib import Path

from .. import media, research
from .base import Frame, FrameExtractor, JobContext, Segment

log = logging.getLogger(__name__)

DEDUP_METODE = "dHash 64-bit (9x8 abu-abu), banding ke frame terakhir yang dipertahankan"
SELEKSI_METODE = "prompt_qg_ae.pilih_frame (merata, memuat pertama & terakhir; ADR-0016)"
JPEG_QUALITY = 92


# ------------------------------------------------------------ jadwal
def jadwal_kandidat(start: float, end: float, interval: float) -> list[float]:
    """Waktu kandidat: start + interval/2, lalu tiap `interval`, selalu < end - 0,05.
    Segmen lebih pendek dari interval/2 mendapat satu kandidat di tengah."""
    if end <= start:
        return []
    batas = end - 0.05
    t, waktu = start + interval / 2, []
    while t < batas:
        waktu.append(round(t, 2))
        t += interval
    if not waktu:
        waktu = [round((start + end) / 2, 2)]
    return waktu


def pilih_merata(items: list, maks: int) -> list:
    """`pilih_frame` riset; maks = 1 -> frame pertama (rumus riset membagi dengan n-1)."""
    if len(items) <= maks:
        return list(items)
    return list(research.pilih_frame(items, maks)) if maks > 1 else [items[0]]


def jadwal_frame(start: float, end: float, interval: float, maks: int) -> list[float]:
    """Jadwal kandidat yang langsung dibatasi `maks` (tanpa dedup). Dipertahankan untuk kompatibilitas."""
    return pilih_merata(jadwal_kandidat(start, end, interval), maks)


# ------------------------------------------------------------ gambar (Pillow)
def potong_pita(img, ambang: int = 30):
    """Kotak terkecil yang memuat piksel abu-abu > ambang (ADR-0016). Tanpa piksel terang -> gambar utuh."""
    kotak = img.convert("L").point(lambda v: 255 if v > ambang else 0).getbbox()
    return img.crop(kotak) if kotak else img


def perkecil(img, max_side: int):
    """Sisi terpanjang <= max_side, rasio dipertahankan, LANCZOS (sama dengan cek_sampel.muat_gambar)."""
    from PIL import Image
    if max_side and max(img.size) > max_side:
        s = max_side / max(img.size)
        img = img.resize((round(img.width * s), round(img.height * s)), Image.LANCZOS)
    return img


def muat_gambar(path, max_side: int, potong: bool = False, ambang: int = 30):
    """Setara `cek_sampel.muat_gambar(path, max_side, potong_pita=potong)` (ambang dapat diatur)."""
    from PIL import Image
    img = Image.open(path).convert("RGB")
    if potong:
        img = potong_pita(img, ambang)
    return perkecil(img, max_side)


def dhash(img, ukuran: int = 8) -> int:
    """Difference hash: abu-abu (ukuran+1)x(ukuran), bit = piksel kiri > kanan. 64 bit untuk ukuran 8."""
    from PIL import Image
    g = img.convert("L").resize((ukuran + 1, ukuran), Image.LANCZOS)
    px = g.tobytes()  # mode L: satu byte per piksel, urutan baris
    nilai = 0
    for baris in range(ukuran):
        for kol in range(ukuran):
            kiri, kanan = px[baris * (ukuran + 1) + kol], px[baris * (ukuran + 1) + kol + 1]
            nilai = (nilai << 1) | (1 if kiri > kanan else 0)
    return nilai


def hamming(a: int, b: int) -> int:
    return bin(a ^ b).count("1")


def buang_mirip(hashes: list[int], ambang: int) -> list[int]:
    """Indeks yang dipertahankan. Kandidat dibuang bila jarak ke frame terakhir yang dipertahankan <= ambang.
    Membandingkan ke yang terakhir dipertahankan (bukan ke tetangga) supaya perubahan bertahap pada satu slide
    (mis. coretan bertambah) tetap menghasilkan frame baru setelah perubahannya cukup besar."""
    if ambang < 0 or not hashes:
        return list(range(len(hashes)))
    simpan = [0]
    for i in range(1, len(hashes)):
        if hamming(hashes[i], hashes[simpan[-1]]) > ambang:
            simpan.append(i)
    return simpan


def konfigurasi_frame(cfg) -> dict:
    """Konfigurasi pemilihan frame yang dicatat di ModelRun QG/AE (LV-011)."""
    return {"intervalSec": cfg.frame_interval_sec, "maxFrames": cfg.max_frames_per_segment,
            "maxSide": cfg.frame_max_side, "cropBands": cfg.frame_crop_bands,
            "cropThreshold": cfg.frame_crop_threshold, "dedup": DEDUP_METODE,
            "dedupHamming": cfg.frame_dedup_hamming, "selection": SELEKSI_METODE}


def pilih_dari_gambar(paths: list[Path], cfg) -> tuple[list[int], dict]:
    """Langkah 2–4 untuk berkas kandidat berurutan. Kembalikan (indeks terpilih, ringkasan)."""
    from PIL import Image
    hashes = []
    for p in paths:
        with Image.open(p) as im:
            img = im.convert("RGB")
        if cfg.frame_crop_bands:
            img = potong_pita(img, cfg.frame_crop_threshold)
        hashes.append(dhash(img))
    unik = buang_mirip(hashes, cfg.frame_dedup_hamming)
    terpilih = pilih_merata(unik, cfg.max_frames_per_segment)
    return terpilih, {"candidates": len(paths), "afterDedup": len(unik), "selected": len(terpilih),
                      "selectedCandidateIdx": terpilih}


class FfmpegFrameExtractor(FrameExtractor):
    IMPLEMENTASI = "ffmpeg"

    def preflight(self) -> None:
        try:
            import PIL  # noqa: F401
        except ImportError as e:
            raise RuntimeError("paket Pillow belum dipasang (pip install -r requirements.txt)") from e

    def extract(self, ctx: JobContext, segment: Segment) -> list[Frame]:
        if not media.ada_ffmpeg():
            log.warning("ffmpeg tidak ada di PATH; segmen %d tanpa frame", segment.index)
            segment.frame_info = {"candidates": 0, "afterDedup": 0, "selected": 0, "catatan": "ffmpeg tidak ada"}
            return []
        cfg = ctx.cfg
        folder = ctx.work_dir / "frames" / f"seg{segment.index:02d}"
        kandidat: list[tuple[float, Path]] = []
        for k, t in enumerate(jadwal_kandidat(segment.start_sec, segment.end_sec, cfg.frame_interval_sec)):
            out = folder / "kandidat" / f"c{k:04d}_{t:.2f}.jpg"
            if media.ambil_frame_asli(ctx.video_path, t, out):
                kandidat.append((t, out))
            else:
                log.warning("frame t=%.2f segmen %d kosong, dilewati", t, segment.index)
        if not kandidat:
            segment.frame_info = {"candidates": 0, "afterDedup": 0, "selected": 0}
            return []
        idx, info = pilih_dari_gambar([p for _, p in kandidat], cfg)
        frames: list[Frame] = []
        for i in idx:
            t, src = kandidat[i]
            code = f"F{len(frames) + 1:03d}"
            img = muat_gambar(src, cfg.frame_max_side, cfg.frame_crop_bands, cfg.frame_crop_threshold)
            out = folder / f"{code}_{t:.2f}.jpg"
            img.save(out, "JPEG", quality=JPEG_QUALITY)
            frames.append(Frame(code=code, t_abs=t, path=out, width=img.width, height=img.height))
        info["selectedTimes"] = [f.t_abs for f in frames]
        segment.frame_info = info
        log.info("segmen %d: %d kandidat -> %d setelah dedup -> %d frame", segment.index, info["candidates"],
                 info["afterDedup"], len(frames))
        return frames
