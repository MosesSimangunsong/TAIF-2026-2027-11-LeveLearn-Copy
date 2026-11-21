"""Bagian bersama tahap Qwen (`SEGMENTER/QG/AE=qwen`): akses pemuat, preflight, percobaan ulang runtime,
konteks segmen untuk `susun_pesan`, dan penyimpanan respons mentah di folder kerja.

Pemuat diambil lewat `model.loader.get_loader(cfg)` (singleton per proses; uji menggantinya dengan
pemuat palsu). Tidak ada impor torch di modul ini.
"""
from __future__ import annotations

import logging
import time
from pathlib import Path
from typing import Callable

from .base import JobContext, Segment

log = logging.getLogger(__name__)


def get_loader(cfg):
    from ..model import loader as L
    return L.get_loader(cfg)


class QwenStage:
    """Campuran untuk tahap qwen: menyimpan cfg dan menyediakan preflight sebelum klaim."""
    IMPLEMENTASI = "qwen"

    def __init__(self, cfg, sleep: Callable[[float], None] = time.sleep):
        self.cfg = cfg
        self._sleep = sleep

    def preflight(self) -> None:
        """Paket model, CUDA + VRAM, ADAPTER_PATH; memuat model bila MODEL_PRELOAD (bawaan true).
        Gagal -> runner keluar kode 2 tanpa mengklaim pekerjaan."""
        get_loader(self.cfg).siapkan(muat=self.cfg.model_preload)

    def loader(self, cfg=None):
        return get_loader(cfg or self.cfg)


def generate_dengan_ulang(loader, cfg, task: str, messages: list, images: list | None, *,
                          sleep: Callable[[float], None] = time.sleep, label: str = "",
                          **kw):
    """Panggil `loader.generate` dengan percobaan ulang HANYA untuk galat runtime (proposal §3.3.2):
    pengulangan dipakai untuk memperoleh respons ketika pemanggilan gagal, bukan untuk memperbaiki isi.
    Kembalikan (HasilGenerasi | None, daftar galat per percobaan). `ModelError` (konfigurasi/preflight)
    tidak diulang dan diteruskan."""
    from ..model.loader import ModelError
    galat: list[str] = []
    for percobaan in range(1, cfg.gen_max_attempts + 1):
        try:
            return loader.generate(task, messages, images, **kw), galat
        except ModelError:
            raise
        except Exception as e:  # runtime (mis. CUDA OOM): ulang dengan masukan yang SAMA
            galat.append(f"percobaan {percobaan}: {type(e).__name__}: {e}")
            log.warning("%s %s gagal (%s/%d): %s", task, label, percobaan, cfg.gen_max_attempts, e)
            _bersihkan_cuda()
            if percobaan < cfg.gen_max_attempts and cfg.gen_retry_backoff_sec > 0:
                sleep(cfg.gen_retry_backoff_sec)
    return None, galat


def _bersihkan_cuda():
    try:
        import torch
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
    except Exception:  # torch tidak ada (uji) atau CUDA rusak: abaikan
        pass


def _angka(x: float):
    x = round(float(x), 2)
    return int(x) if x == int(x) else x


def label_segmen(ctx: JobContext, segment: Segment) -> str:
    return f"video{ctx.job.get('videoId', '?')}_s{segment.index:03d}"


def konteks_segmen(ctx: JobContext, segment: Segment, input_mode: str) -> dict:
    """Masukan `research.susun_pesan` untuk satu segmen (Layout A, ADR-0015) + gambar.
    input_mode V: frame segmen (sudah dipotong pita + diperkecil oleh tahap frame, ADR-0016) dimuat apa
    adanya, urutan sama dengan label; T: tanpa frame. V tanpa frame tersedia -> efektif T."""
    seg = {"segment_id": label_segmen(ctx, segment), "start": _angka(segment.start_sec),
           "end": _angka(segment.end_sec)}
    transkrip = [{"id": c["code"], "t_abs_start": float(c["startSec"]), "t_abs_end": float(c["endSec"]),
                  "text": c["text"]} for c in segment.chunks]
    frames, images = [], []
    if input_mode == "V" and segment.frames:
        from PIL import Image
        for f in segment.frames:
            with Image.open(f.path) as im:
                images.append(im.convert("RGB"))
            frames.append({"id": f.code, "t_abs": _angka(f.t_abs)})
    efektif = "V" if frames else "T"
    return {"segment": seg, "frames": frames, "images": images, "transkrip": transkrip, "input_mode": efektif,
            "id_valid": segment.evidence_ids(frames=bool(frames)),
            "max_side": max((max(f.width, f.height) for f in segment.frames), default=None) if frames else None}


def simpan_mentah(ctx: JobContext, nama: str, teks: str) -> Path | None:
    """Respons mentah disimpan ke folder kerja SEBELUM parsing (jejak lokal; rawText juga dikirim ke backend)."""
    try:
        p = Path(ctx.work_dir) / "model_raw" / nama
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(teks, encoding="utf-8")
        return p
    except OSError as e:
        log.warning("gagal menyimpan respons mentah %s: %s", nama, e)
        return None
