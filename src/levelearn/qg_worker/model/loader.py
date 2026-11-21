"""Pemuat Qwen3.5-9B (+ adapter LoRA opsional) sekali per proses, dan pencatatan ModelRun (LV-012).

Mengikuti skrip riset `src/finetuning-qg-ae/scripts/latih_pilot.py`:
- `muat_model`: AutoModelForImageTextToText + BitsAndBytesConfig(4-bit NF4, double quant,
  compute dtype = dtype), `dtype=dtype`, `attn_implementation="sdpa"`, `device_map={"": 0}`;
- `pilih_dtype`: bf16 bila kapabilitas GPU >= 8, selain itu fp16 (T4 = 7.5 -> fp16);
- `generasi`: `apply_chat_template(..., add_generation_prompt=True, enable_thinking=False)` (ADR-0008),
  pixel_values ke dtype, `generate(do_sample=False, num_beams=1, num_return_sequences=1, use_cache=True,
  eos_token_id=[<|im_end|>])` di bawah `inference_mode` + `autocast`, teks mentah di-decode tanpa
  membuang token khusus, `<|im_end|>` di ujung dilepas sebelum parsing;
- adapter: `PeftModel.from_pretrained(model, adapter, is_trainable=False)` (mode_reload).

SEMUA impor berat (torch, transformers, peft, bitsandbytes) ada di dalam fungsi, supaya modul ini
bisa diimpor (dan diuji dengan objek palsu) tanpa paket tersebut.
"""
from __future__ import annotations

import hashlib
import importlib.metadata as md
import logging
import time
from contextlib import nullcontext
from dataclasses import dataclass, field
from pathlib import Path

from ..modelrun import model_run

log = logging.getLogger(__name__)

IM_END = "<|im_end|>"
TASKS = ("SEGMENTATION", "QG", "AE")
TASK_PAKAI_ADAPTER = {"SEGMENTATION": False, "QG": True, "AE": True}  # segmentasi = model dasar
MIN_VRAM_OTOMATIS = {"nf4": 12.0, "none": 22.0}  # GiB; T4 = 14,56 GiB, 9B bf16/fp16 ~ 18 GiB bobot
PAKET = ("torch", "transformers", "peft", "bitsandbytes", "accelerate")


class ModelError(RuntimeError):
    """Galat pemuat model dengan pesan jelas (preflight, adapter tidak ada, dsb.)."""


# ------------------------------------------------------------ utilitas murni (diuji tanpa torch)
def sha256_berkas(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for blok in iter(lambda: f.read(1 << 20), b""):
            h.update(blok)
    return h.hexdigest()


def info_adapter(adapter_path: str) -> dict | None:
    """None bila tanpa adapter. Folder lokal: sha256 adapter_model.safetensors. Selain itu dianggap ID Hub."""
    if not adapter_path:
        return None
    p = Path(adapter_path)
    if p.is_dir():
        berkas = p / "adapter_model.safetensors"
        if not berkas.is_file():
            raise ModelError(f"ADAPTER_PATH {p} tidak berisi adapter_model.safetensors")
        return {"path": str(p), "source": "local", "file": berkas.name, "sha256": sha256_berkas(berkas)}
    if p.suffix or p.is_absolute() or str(adapter_path).startswith((".", "/", "\\")):
        raise ModelError(f"ADAPTER_PATH tidak ditemukan: {adapter_path}")
    return {"path": adapter_path, "source": "hub", "file": None, "sha256": None}


def versi_paket() -> dict[str, str | None]:
    out = {}
    for p in PAKET:
        try:
            out[p] = md.version(p)
        except md.PackageNotFoundError:
            out[p] = None
    return out


def nama_dtype(dtype) -> str:
    s = str(dtype)
    return {"torch.bfloat16": "bf16", "torch.float16": "fp16", "torch.float32": "fp32"}.get(s, s)


def pilih_dtype(torch):
    """latih_pilot.pilih_dtype: bf16 bila kapabilitas >= 8 (Ampere+), selain itu fp16."""
    return torch.bfloat16 if torch.cuda.get_device_capability(0)[0] >= 8 else torch.float16


def max_new_tokens(cfg, task: str) -> int:
    return {"QG": cfg.max_new_tokens_qg, "AE": cfg.max_new_tokens_ae,
            "SEGMENTATION": cfg.max_new_tokens_segmentation}[task]


def kwargs_generasi(cfg, task: str) -> dict:
    """Konfigurasi decoding yang dicatat di ModelRun.generation (proposal §3.3.2)."""
    return {"do_sample": False, "num_beams": 1, "num_return_sequences": 1, "max_new_tokens": max_new_tokens(cfg, task),
            "use_cache": True, "enable_thinking": False}


def kwargs_model(cfg, dtype, bnb_config_cls=None) -> dict:
    """Argumen `from_pretrained` (latih_pilot.muat_model). bnb_config_cls disuntik supaya bisa diuji."""
    kw = {"dtype": dtype, "attn_implementation": "sdpa", "device_map": {"": 0}}
    if cfg.model_revision:
        kw["revision"] = cfg.model_revision
    if cfg.model_quant == "nf4":
        if bnb_config_cls is None:
            from transformers import BitsAndBytesConfig as bnb_config_cls
        kw["quantization_config"] = bnb_config_cls(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                                                   bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=dtype)
    return kw


def preflight(cfg, torch) -> dict:
    """GPU dan VRAM. Gagal cepat dengan pesan jelas bila CUDA tidak ada atau memori kurang."""
    if not torch.cuda.is_available():
        raise ModelError("CUDA tidak tersedia: Qwen3.5-9B butuh GPU NVIDIA (mis. Colab T4). "
                         "Di laptop tanpa GPU yang cukup, pakai SEGMENTER/QG/AE=mock.")
    props = torch.cuda.get_device_properties(0)
    total = props.total_memory / 2**30
    bebas = None
    try:
        bebas = torch.cuda.mem_get_info(0)[0] / 2**30
    except Exception:  # tidak semua versi/driver mendukung
        pass
    minimum = cfg.model_min_vram_gib or MIN_VRAM_OTOMATIS[cfg.model_quant]
    info = {"gpu": torch.cuda.get_device_name(0), "capability": list(torch.cuda.get_device_capability(0)),
            "vramTotalGiB": round(total, 2), "vramFreeGiB": round(bebas, 2) if bebas is not None else None,
            "vramMinGiB": minimum, "cuda": getattr(torch.version, "cuda", None)}
    tersedia = bebas if bebas is not None else total
    if tersedia < minimum:
        raise ModelError(f"Memori GPU tidak cukup: {info['gpu']} {'bebas' if bebas is not None else 'total'} "
                         f"{tersedia:.1f} GiB < {minimum:.1f} GiB yang dibutuhkan Qwen3.5-9B "
                         f"(MODEL_QUANT={cfg.model_quant}). Pakai GPU lebih besar (Colab T4 16 GB) "
                         "atau MODEL_QUANT=nf4.")
    return info


# ------------------------------------------------------------ hasil generasi
@dataclass
class HasilGenerasi:
    task: str
    raw_text: str          # keluaran mentah apa adanya (termasuk <|im_end|> bila ada)
    text: str              # tanpa <|im_end|> di ujung (masukan parser)
    input_tokens: int
    output_tokens: int
    stop_reason: str       # eos | batas_max_new_tokens | lain
    duration_ms: int
    peak_memory_gib: float | None
    adapter_used: bool
    frames_count: int
    frames_max_side: int | None
    extra: dict = field(default_factory=dict)


class QwenLoader:
    """Memuat model+processor sekali; dipakai bersama oleh segmentasi, QG, dan AE."""

    def __init__(self, cfg):
        self.cfg = cfg
        self.model = None
        self.processor = None
        self.dtype = None
        self.gpu: dict = {}
        self.adapter: dict | None = None
        self.load_ms: int | None = None

    @property
    def dimuat(self) -> bool:
        return self.model is not None

    def siapkan(self, muat: bool = True) -> "QwenLoader":
        """Pemeriksaan awal sebelum klaim (dipanggil `preflight()` tahap qwen; aman dipanggil berkali-kali).
        Paket terpasang, CUDA + VRAM cukup, ADAPTER_PATH ada; lalu memuat model bila `muat` (MODEL_PRELOAD)
        supaya galat pemuatan tidak membuat pekerjaan diklaim lalu digagalkan."""
        if self.dimuat:
            return self
        wajib = ["torch", "transformers", "accelerate"]
        if self.cfg.model_quant == "nf4":
            wajib.append("bitsandbytes")
        if self.cfg.adapter_path:
            wajib.append("peft")
        versi = versi_paket()
        kurang = [p for p in wajib if versi.get(p) is None]
        if kurang:
            raise ModelError(f"paket model belum dipasang: {', '.join(kurang)} "
                             "(pip install -r qg_worker/requirements-model.txt, hanya di mesin GPU)")
        import torch
        self.gpu = preflight(self.cfg, torch)
        self.adapter = info_adapter(self.cfg.adapter_path)
        if muat:
            self.load()
        return self

    def load(self) -> "QwenLoader":
        if self.dimuat:
            return self
        import torch
        from transformers import AutoModelForImageTextToText, AutoProcessor
        t0 = time.perf_counter()
        self.gpu = preflight(self.cfg, torch)
        self.adapter = info_adapter(self.cfg.adapter_path)  # cek adapter sebelum memuat 9B
        self.dtype = pilih_dtype(torch)
        log.info("Memuat %s (rev=%s, %s, quant=%s) di %s…", self.cfg.model_id_or_path,
                 self.cfg.model_revision or "-", nama_dtype(self.dtype), self.cfg.model_quant, self.gpu["gpu"])
        rev = {"revision": self.cfg.model_revision} if self.cfg.model_revision else {}
        self.processor = AutoProcessor.from_pretrained(self.cfg.model_id_or_path, **rev)
        model = AutoModelForImageTextToText.from_pretrained(self.cfg.model_id_or_path,
                                                            **kwargs_model(self.cfg, self.dtype))
        if self.adapter:
            from peft import PeftModel
            log.info("Memasang adapter %s", self.adapter["path"])
            model = PeftModel.from_pretrained(model, self.adapter["path"], is_trainable=False)
        model.eval()
        self.model = model
        self.load_ms = int((time.perf_counter() - t0) * 1000)
        log.info("Model dimuat dalam %.1f dtk", self.load_ms / 1000)
        return self

    def _konteks_adapter(self, pakai: bool):
        """Matikan adapter sementara untuk tugas model dasar (segmentasi)."""
        if self.adapter and not pakai:
            return self.model.disable_adapter()
        return nullcontext()

    def generate(self, task: str, messages: list, images: list | None = None,
                 use_adapter: bool | None = None, frames_max_side: int | None = None) -> HasilGenerasi:
        if task not in TASKS:
            raise ValueError(f"task generasi tidak dikenal: {task}")
        self.load()
        import torch
        from transformers import set_seed
        pakai = TASK_PAKAI_ADAPTER[task] if use_adapter is None else use_adapter
        gen = kwargs_generasi(self.cfg, task)
        proc, tok = self.processor, self.processor.tokenizer
        prompt = proc.apply_chat_template(messages, tokenize=False, add_generation_prompt=True,
                                          enable_thinking=False)
        masuk = proc(text=[prompt], images=images or None, return_tensors="pt")
        masuk = {k: (v.to(self.dtype) if k == "pixel_values" else v).to("cuda") for k, v in masuk.items()}
        n_in = int(masuk["input_ids"].shape[1])
        eos = [tok.convert_tokens_to_ids(IM_END)]
        set_seed(self.cfg.model_seed)
        torch.cuda.reset_peak_memory_stats()
        t0 = time.perf_counter()
        with self._konteks_adapter(pakai), torch.inference_mode(), torch.autocast("cuda", dtype=self.dtype):
            out = self.model.generate(**masuk, max_new_tokens=gen["max_new_tokens"], do_sample=False, num_beams=1,
                                      num_return_sequences=1, use_cache=True, eos_token_id=eos,
                                      pad_token_id=tok.pad_token_id)
        torch.cuda.synchronize()
        dur = int((time.perf_counter() - t0) * 1000)
        baru = out[0, n_in:].tolist()
        raw = tok.decode(baru, skip_special_tokens=False)
        teks = raw[: -len(IM_END)] if raw.endswith(IM_END) else raw
        berhenti = ("eos" if baru and baru[-1] in eos
                    else "batas_max_new_tokens" if len(baru) >= gen["max_new_tokens"] else "lain")
        puncak = torch.cuda.max_memory_allocated() / 2**30
        return HasilGenerasi(task=task, raw_text=raw, text=teks, input_tokens=n_in, output_tokens=len(baru),
                             stop_reason=berhenti, duration_ms=dur, peak_memory_gib=round(puncak, 2),
                             adapter_used=bool(self.adapter) and pakai, frames_count=len(images or []),
                             frames_max_side=frames_max_side)

    def model_run(self, hasil: HasilGenerasi, prompt_version: str | None, input_mode: str | None = None,
                  extra: dict | None = None) -> dict:
        """ModelRun lengkap untuk satu pemanggilan (ADR-0017 §4, LV-012)."""
        return buat_model_run(self.cfg, hasil, prompt_version, input_mode, dtype_nama=nama_dtype(self.dtype),
                              gpu=self.gpu, adapter=self.adapter, load_ms=self.load_ms, extra=extra)


def buat_model_run(cfg, hasil: HasilGenerasi, prompt_version, input_mode, *, dtype_nama: str, gpu: dict,
                   adapter: dict | None, load_ms: int | None = None, extra: dict | None = None) -> dict:
    if input_mode is None:
        input_mode = "V" if hasil.frames_count else "T"
    dipakai = adapter if hasil.adapter_used else None
    return model_run(
        hasil.task, "model", checkpoint=cfg.model_id_or_path, revision=cfg.model_revision or None,
        adapter=dipakai["path"] if dipakai else None, prompt_version=prompt_version, input_mode=input_mode,
        seed=cfg.model_seed, precision=dtype_nama, quantization=cfg.model_quant if cfg.model_quant != "none" else None,
        generation=kwargs_generasi(cfg, hasil.task),
        frames={"count": hasil.frames_count, "maxSide": hasil.frames_max_side}, device=gpu.get("gpu"),
        duration_ms=hasil.duration_ms,
        extra={"implementation": "qwen", "adapterUsed": bool(dipakai),
               "adapterSha256": dipakai["sha256"] if dipakai else None,
               "adapterLoaded": adapter["path"] if adapter else None,
               "inputTokens": hasil.input_tokens, "outputTokens": hasil.output_tokens,
               "stopReason": hasil.stop_reason, "peakMemoryGiB": hasil.peak_memory_gib,
               "vramTotalGiB": gpu.get("vramTotalGiB"), "gpuCapability": gpu.get("capability"),
               "loadMs": load_ms, "packageVersions": versi_paket(), **hasil.extra, **(extra or {})})


_loader: QwenLoader | None = None


def get_loader(cfg) -> QwenLoader:
    """Singleton per proses. Konfigurasi model dari pemanggilan pertama yang dipakai."""
    global _loader
    if _loader is None:
        _loader = QwenLoader(cfg)
    return _loader
