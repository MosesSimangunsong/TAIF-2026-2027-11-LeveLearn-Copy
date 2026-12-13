"""Bagian bersama tahap Qwen (`SEGMENTER/QG/AE=qwen`): akses pemuat, preflight, percobaan ulang runtime,
konteks segmen untuk `susun_pesan`, dan penyimpanan respons mentah di folder kerja.

Pemuat diambil lewat `model.loader.get_loader(cfg)` (singleton per proses; uji menggantinya dengan
pemuat palsu). Tidak ada impor torch di modul ini.
"""
from __future__ import annotations

import gc
import logging
import time
from dataclasses import dataclass, field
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


def adalah_oom(e: BaseException) -> bool:
    """CUDA out of memory (torch.cuda.OutOfMemoryError atau RuntimeError berpesan "out of memory")."""
    return type(e).__name__ == "OutOfMemoryError" or "out of memory" in str(e).lower()


def indeks_merata(total: int, n: int) -> list[int]:
    """n indeks berjarak merata dari `total` butir, selalu memuat yang pertama dan terakhir (sama dengan
    `prompt_qg_ae.pilih_frame`, ADR-0016). n <= 0 -> kosong; n >= total -> semua."""
    if n <= 0 or total <= 0:
        return []
    if n >= total:
        return list(range(total))
    if n == 1:
        return [0]
    return sorted({round(i * (total - 1) / (n - 1)) for i in range(n)})


def tangga_frame(n_awal: int, langkah: list[int]) -> list[int]:
    """Jumlah frame yang dicoba berurutan: n_awal, lalu tiap langkah yang lebih kecil dari sebelumnya."""
    hasil = [n_awal]
    for x in langkah:
        if x < hasil[-1]:
            hasil.append(x)
    return hasil


@dataclass
class HasilBertahap:
    hasil: object | None                 # HasilGenerasi, atau None bila semua percobaan gagal
    galat: list[str]                     # galat runtime per percobaan (semua anak tangga)
    n_frame: int                         # jumlah frame pada percobaan terakhir
    turun: list[dict] = field(default_factory=list)   # anak tangga yang gagal OOM: [{"frames", "error"}]
    k: dict = field(default_factory=dict)             # konteks segmen (konteks_segmen) pada percobaan terakhir


def generate_tahan_oom(loader, cfg, task: str, ctx: JobContext, segment: Segment,
                       bangun_pesan: Callable[[dict], list], *, sleep: Callable[[float], None] = time.sleep,
                       label: str = "") -> HasilBertahap:
    """Panggil `loader.generate` untuk satu segmen dengan penanganan galat runtime (proposal §3.3.2, ADR-0020):

    - CUDA OOM: masukan yang SAMA pasti gagal lagi, jadi tidak diulang. Jumlah frame diturunkan bertahap
      (`GEN_OOM_FRAME_STEPS`, bawaan 5 -> 3 -> 0), dan pesan disusun ulang lewat `bangun_pesan(k)`.
      Di anak tangga terakhir OOM diperlakukan seperti galat runtime lain.
    - Galat runtime lain: diulang dengan masukan yang sama sampai `GEN_MAX_ATTEMPTS` per anak tangga
      (pengulangan memperoleh respons, bukan memperbaiki isi).
    - `ModelError` (konfigurasi/preflight) tidak diulang dan diteruskan.
    Jumlah frame awal dibatasi `segment.frame_limit` (diisi tahap QG yang sudah turun, supaya AE tidak
    mengulang kegagalan yang sama)."""
    from ..model.loader import ModelError
    k = konteks_segmen(ctx, segment, cfg.qg_input_mode, maks_frame=segment.frame_limit)
    tangga = tangga_frame(len(k["frames"]), cfg.oom_frame_steps())
    galat: list[str] = []
    turun: list[dict] = []
    for r, n in enumerate(tangga):
        if r > 0:
            k = konteks_segmen(ctx, segment, cfg.qg_input_mode, maks_frame=n)
        messages = bangun_pesan(k)
        kw = {"frames_max_side": cfg.frame_max_side if k["images"] else None}
        pindah = False
        for percobaan in range(1, cfg.gen_max_attempts + 1):
            try:
                return HasilBertahap(loader.generate(task, messages, k["images"] or None, **kw), galat, n, turun, k)
            except ModelError:
                raise
            except Exception as e:  # runtime (mis. CUDA OOM). Hanya teks yang disimpan: jejak tumpukan menahan tensor
                teks, oom = f"{type(e).__name__}: {e}", adalah_oom(e)
            galat.append(f"percobaan {len(galat) + 1}: {teks}")
            log.warning("%s %s gagal (%d frame, percobaan %d/%d): %s", task, label, n, percobaan,
                        cfg.gen_max_attempts, teks)
            _bersihkan_cuda()
            if oom and r + 1 < len(tangga):
                turun.append({"frames": n, "error": teks[:300]})
                log.warning("%s %s: CUDA OOM dengan %d frame; mencoba %d frame", task, label, n, tangga[r + 1])
                pindah = True
                break
            if percobaan < cfg.gen_max_attempts and cfg.gen_retry_backoff_sec > 0:
                sleep(cfg.gen_retry_backoff_sec)
        if not pindah:
            return HasilBertahap(None, galat, n, turun, k)
    return HasilBertahap(None, galat, tangga[-1], turun, k)


def ringkas_oom(r: HasilBertahap, n_awal: int | None = None) -> dict:
    """Catatan ModelRun.extra bila penurunan karena OOM terjadi (kosong bila tidak)."""
    if not r.turun:
        return {}
    return {"oomFallback": {"steps": r.turun, "framesStart": r.turun[0]["frames"], "framesUsed": r.n_frame,
                            "succeeded": r.hasil is not None}}


def _bersihkan_cuda():
    gc.collect()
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


def konteks_segmen(ctx: JobContext, segment: Segment, input_mode: str, maks_frame: int | None = None) -> dict:
    """Masukan `research.susun_pesan` untuk satu segmen (Layout A, ADR-0015) + gambar.
    input_mode V: frame segmen (sudah dipotong pita + diperkecil oleh tahap frame, ADR-0016) dimuat apa
    adanya, urutan sama dengan label; T: tanpa frame. V tanpa frame tersedia -> efektif T.
    maks_frame (penurunan saat OOM, ADR-0020): bila lebih kecil dari jumlah frame segmen, dipilih frame yang
    berjarak merata (pertama dan terakhir ikut); 0 -> tanpa frame (efektif T)."""
    seg = {"segment_id": label_segmen(ctx, segment), "start": _angka(segment.start_sec),
           "end": _angka(segment.end_sec)}
    transkrip = [{"id": c["code"], "t_abs_start": float(c["startSec"]), "t_abs_end": float(c["endSec"]),
                  "text": c["text"]} for c in segment.chunks]
    frames, images = [], []
    daftar = list(segment.frames)
    if maks_frame is not None and maks_frame < len(daftar):
        daftar = [daftar[i] for i in indeks_merata(len(daftar), maks_frame)]
    if input_mode == "V" and daftar:
        from PIL import Image
        for f in daftar:
            with Image.open(f.path) as im:
                images.append(im.convert("RGB"))
            frames.append({"id": f.code, "t_abs": _angka(f.t_abs)})
    efektif = "V" if frames else "T"
    return {"segment": seg, "frames": frames, "images": images, "transkrip": transkrip, "input_mode": efektif,
            "id_valid": {c["code"] for c in segment.chunks} | {f["id"] for f in frames},
            "max_side": max((max(f.width, f.height) for f in daftar), default=None) if frames else None}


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
