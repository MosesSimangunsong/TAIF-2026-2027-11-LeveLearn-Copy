"""Jembatan ke modul riset `src/finetuning-qg-ae/scripts/prompt_qg_ae.py` (ADR-0015).

Modul itu dipakai ulang APA ADANYA (tidak disalin), supaya prompt dan validator
sama persis antara training, evaluasi, dan worker. `prompt_qg_ae.py` hanya
mengimpor pustaka standar (json, re, pathlib), jadi aman diimpor di mode tiruan
tanpa torch/transformers.

Lokasi folder `scripts` dicari dari:
1. variabel lingkungan `PROMPT_QG_AE_DIR` (bila diisi), lalu
2. tata letak repo: `<repo>/src/finetuning-qg-ae/scripts` (relatif dari paket ini).
"""
from __future__ import annotations

import importlib.util
import os
from pathlib import Path
from types import ModuleType

_DEFAULT_DIR = Path(__file__).resolve().parents[2] / "finetuning-qg-ae" / "scripts"
_modul: ModuleType | None = None


def lokasi_scripts() -> Path:
    return Path(os.environ.get("PROMPT_QG_AE_DIR") or _DEFAULT_DIR)


def prompt_qg_ae() -> ModuleType:
    """Muat `prompt_qg_ae.py` sekali (berdasarkan path, tanpa mengubah sys.path)."""
    global _modul
    if _modul is None:
        path = lokasi_scripts() / "prompt_qg_ae.py"
        if not path.is_file():
            raise FileNotFoundError(
                f"prompt_qg_ae.py tidak ditemukan di {path}. Jalankan dari repo lengkap "
                "atau set PROMPT_QG_AE_DIR ke folder src/finetuning-qg-ae/scripts.")
        spec = importlib.util.spec_from_file_location("prompt_qg_ae", path)
        modul = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(modul)
        _modul = modul
    return _modul


# Akses singkat. Fungsi dipanggil lewat modul supaya selalu memakai versi riset.
def susun_pesan(*args, **kwargs):
    return prompt_qg_ae().susun_pesan(*args, **kwargs)


def validasi_qg(obj, id_valid):
    return prompt_qg_ae().validasi_qg(obj, id_valid)


def validasi_ae(obj, soal, id_valid):
    return prompt_qg_ae().validasi_ae(obj, soal, id_valid)


def pilih_frame(frames, n):
    return prompt_qg_ae().pilih_frame(frames, n)


def baca_transkrip(path, offset_abs):
    return prompt_qg_ae().baca_transkrip(path, offset_abs)


def ke_levelearn(q):
    return prompt_qg_ae().ke_levelearn(q)


def opsi_huruf() -> tuple[str, ...]:
    return tuple(prompt_qg_ae().OPSI)


def versi_prompt(task: str) -> str:
    """Versi prompt QG/AE untuk ModelRun.promptVersion. Diambil dari modul riset bila mendefinisikan
    `PROMPT_VERSION_QG`/`PROMPT_VERSION_AE`; selain itu versi skema ADR-0015 (`qg-0.1`/`ae-0.1`),
    karena prompt dan skema JSON v0.1 ditetapkan bersama di ADR-0015."""
    task = task.lower()
    if task not in ("qg", "ae"):
        raise ValueError(task)
    return str(getattr(prompt_qg_ae(), f"PROMPT_VERSION_{task.upper()}", f"{task}-0.1"))
