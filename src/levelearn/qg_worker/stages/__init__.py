"""Pabrik tahap: pilih implementasi PER TAHAP dari env (ADR-0017 §6) tanpa mengubah kode.

TRANSCRIBER=mock|faster_whisper, SEGMENTER=mock|qwen, FRAME_EXTRACTOR=ffmpeg, QG=mock|qwen, AE=mock|qwen.
Env tahap yang kosong mengikuti WORKER_MODE (lihat `Config.pilihan_tahap`). Impor implementasi dilakukan
di dalam fungsi supaya implementasi yang tidak dipilih tidak perlu paketnya. Tahap qwen menerima cfg
(untuk preflight CUDA/pemuatan model sebelum klaim) dan tidak mengimpor torch di tingkat modul.
"""
from __future__ import annotations

from ..config import Config
from .base import (ExplanationGenerator, Frame, FrameExtractor, GenerationOutput, JobContext, QuestionGenerator,
                   Segment, SegmentationOutput, Segmenter, Stages, TahapError, Transcriber, TranscriptOutput)
from .frames import FfmpegFrameExtractor


def _transcriber(nama: str) -> Transcriber:
    if nama == "mock":
        from .mock import MockTranscriber
        return MockTranscriber()
    if nama == "faster_whisper":
        from .asr import FasterWhisperTranscriber
        return FasterWhisperTranscriber()
    raise ValueError(f"TRANSCRIBER tidak dikenal: {nama}")


def _segmenter(nama: str, cfg: Config) -> Segmenter:
    if nama == "mock":
        from .mock import MockSegmenter
        return MockSegmenter()
    if nama == "qwen":
        from .qwen_segmenter import QwenSegmenter
        return QwenSegmenter(cfg)
    raise ValueError(f"SEGMENTER tidak dikenal: {nama}")


def _frame_extractor(nama: str) -> FrameExtractor:
    if nama == "ffmpeg":
        return FfmpegFrameExtractor()
    raise ValueError(f"FRAME_EXTRACTOR tidak dikenal: {nama}")


def _qg(nama: str, cfg: Config) -> QuestionGenerator:
    if nama == "mock":
        from .mock import MockQuestionGenerator
        return MockQuestionGenerator()
    if nama == "qwen":
        from .qwen_qg import QwenQuestionGenerator
        return QwenQuestionGenerator(cfg)
    raise ValueError(f"QG tidak dikenal: {nama}")


def _ae(nama: str, cfg: Config) -> ExplanationGenerator:
    if nama == "mock":
        from .mock import MockExplanationGenerator
        return MockExplanationGenerator()
    if nama == "qwen":
        from .qwen_ae import QwenExplanationGenerator
        return QwenExplanationGenerator(cfg)
    raise ValueError(f"AE tidak dikenal: {nama}")


def build_stages(cfg: Config) -> Stages:
    p = cfg.pilihan_tahap()
    return Stages(_transcriber(p["TRANSCRIBER"]), _segmenter(p["SEGMENTER"], cfg),
                  _frame_extractor(p["FRAME_EXTRACTOR"]), _qg(p["QG"], cfg), _ae(p["AE"], cfg))


__all__ = ["build_stages", "Stages", "JobContext", "Segment", "Frame", "Transcriber", "Segmenter",
           "FrameExtractor", "QuestionGenerator", "ExplanationGenerator", "TranscriptOutput",
           "SegmentationOutput", "GenerationOutput", "TahapError"]
