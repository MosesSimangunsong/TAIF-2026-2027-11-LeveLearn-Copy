"""Tipe data dan antarmuka tahap yang bisa ditukar (LV-008).

Setiap tahap punya implementasi tiruan (tanpa GPU) dan nyata; pilihannya per tahap
lewat env (ADR-0017 §6, `Config.pilihan_tahap`). Runner tidak tahu implementasi mana
yang dipakai; ia hanya memanggil antarmuka ini.

Aturan penting untuk implementasi model:
- QuestionGenerator / ExplanationGenerator hanya mengembalikan TEKS MENTAH
  model + ModelRun. Parsing, validasi, dan penempatan slot dilakukan runner
  lewat `qg_mapping` (jalur yang sama untuk mock dan model).
- Waktu selalu detik absolut video, dibulatkan 0,01.
"""
from __future__ import annotations

import abc
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from ..config import Config


class TahapError(RuntimeError):
    """Kegagalan tahap dengan pesan jelas untuk dosen/operator (dikirim apa adanya lewat POST fail)."""


@dataclass
class JobContext:
    job: dict                      # objek `job` dari /claim
    cfg: Config
    video_path: Path | None        # None untuk job SEGMENT (video tidak diunduh, ADR-0017 §7.3)
    work_dir: Path
    duration_sec: float
    report: Callable[[int, str], None] = lambda progress, message="": None  # heartbeat dalam tahap
    segments: list["Segment"] = field(default_factory=list)  # diisi runner setelah segmen diterima backend

    @property
    def job_id(self) -> int:
        return self.job["id"]


@dataclass
class Frame:
    code: str          # F001… unik dalam segmen
    t_abs: float       # detik absolut video
    path: Path         # berkas JPEG lokal
    width: int
    height: int


@dataclass
class Segment:
    """Segmen setelah diterima backend (id dari backend, waktu turunan backend)."""
    id: int
    index: int
    start_sec: float
    end_sec: float
    topic: str = ""
    chunks: list[dict] = field(default_factory=list)   # potongan transkrip {code,startSec,endSec,text}
    frames: list[Frame] = field(default_factory=list)
    frame_info: dict = field(default_factory=dict)      # ringkasan pemilihan frame (LV-011), dicatat di ModelRun QG
    frame_limit: int | None = None                      # batas jumlah frame ke model setelah OOM (ADR-0020); diisi tahap QG

    def evidence_ids(self, frames: bool = True) -> set[str]:
        """ID yang sah untuk evidence_ids. Mode masukan T (tanpa frame) -> hanya kode transkrip."""
        return {c["code"] for c in self.chunks} | ({f.code for f in self.frames} if frames else set())


@dataclass
class TranscriptOutput:
    chunks: list[dict]             # [{code:"T001", startSec, endSec, text}]
    model_run: dict


@dataclass
class SegmentationOutput:
    segments: list[dict]           # [{index, startChunk, endChunk, topic}]
    model_run: dict


@dataclass
class GenerationOutput:
    raw_text: str                  # respons mentah model apa adanya (dikirim sebagai rawText)
    model_run: dict
    text: str | None = None        # teks untuk parser (mis. tanpa <|im_end|> di ujung); None = raw_text

    @property
    def teks_parse(self) -> str:
        return self.raw_text if self.text is None else self.text


class Transcriber(abc.ABC):
    @abc.abstractmethod
    def transcribe(self, ctx: JobContext) -> TranscriptOutput: ...


class Segmenter(abc.ABC):
    @abc.abstractmethod
    def segment(self, ctx: JobContext, chunks: list[dict]) -> SegmentationOutput: ...


class FrameExtractor(abc.ABC):
    @abc.abstractmethod
    def extract(self, ctx: JobContext, segment: Segment) -> list[Frame]: ...


class QuestionGenerator(abc.ABC):
    @abc.abstractmethod
    def generate(self, ctx: JobContext, segment: Segment) -> GenerationOutput:
        """Satu pemanggilan QG per segmen; kembalikan teks mentah (format ADR-0015 qg-0.1)."""


class ExplanationGenerator(abc.ABC):
    @abc.abstractmethod
    def explain(self, ctx: JobContext, segment: Segment, question: dict) -> GenerationOutput:
        """Satu pemanggilan AE per soal OK. `question` = soal ADR-0015 hasil QG (bukan soal acuan)."""


@dataclass
class Stages:
    transcriber: Transcriber
    segmenter: Segmenter
    frame_extractor: FrameExtractor
    question_generator: QuestionGenerator
    explanation_generator: ExplanationGenerator

    def preflight(self) -> list[str]:
        """Pemeriksaan awal tiap tahap (method opsional `preflight()` yang melempar galat bila tidak siap,
        misalnya paket belum dipasang, atau tahap qwen tanpa CUDA). Dijalankan SEBELUM klaim.
        Kembalikan daftar masalah; kosong = siap."""
        masalah = []
        for s in vars(self).values():
            cek = getattr(s, "preflight", None)
            if cek is None:
                continue
            try:
                cek()
            except Exception as e:
                masalah.append(f"{type(s).__name__}: {e}")
        return masalah
