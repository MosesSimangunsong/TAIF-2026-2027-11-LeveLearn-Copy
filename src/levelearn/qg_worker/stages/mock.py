"""Implementasi tahap mode tiruan (`WORKER_MODE=mock`), tanpa GPU dan tanpa model.

- Transkrip: potongan sintetis tiap ~MOCK_CHUNK_SEC detik sepanjang durasi video
  sungguhan, teks ditandai "[tiruan]".
- Segmen: potongan dibagi menjadi <= MOCK_MAX_SEGMENTS segmen berurutan yang
  menutup semua potongan tepat sekali (aturan validasi ADR-0017 §4).
- QG: 3 soal dari `fixtures/pool_soal_logika.json`, diserialisasi sebagai teks
  JSON qg-0.1 sehingga melewati jalur `qg_mapping` yang sama dengan mode model.
  Satu segmen (MOCK_FAIL_SEGMENT) sengaja memakai respons terpotong nyata dari
  `runs/pilot_02/after_qg.raw.txt` agar jalur kegagalan teruji.
- AE: pembahasan dari fixture yang sama, dipasangkan lewat stem soal.
"""
from __future__ import annotations

import json
import math
import time
from functools import lru_cache
from pathlib import Path

from ..config import PAKET_DIR
from ..modelrun import model_run
from .frames import konfigurasi_frame
from .base import (ExplanationGenerator, GenerationOutput, JobContext, QuestionGenerator, Segment,
                   SegmentationOutput, Segmenter, Transcriber, TranscriptOutput)

FIXTURES = PAKET_DIR / "fixtures"
POOL_FILE = FIXTURES / "pool_soal_logika.json"
TERPOTONG_FILE = FIXTURES / "qg_terpotong_pilot02.raw.txt"

_KALIMAT = [
    "pada bagian ini dosen menjelaskan notasi logika proposisi.",
    "dosen menuliskan premis dan aturan inferensi di papan.",
    "dibahas contoh penerapan modus ponens langkah demi langkah.",
    "dosen menyusun tabel kebenaran untuk memeriksa ekuivalensi.",
    "mahasiswa diajak menentukan kesimpulan yang sah dari premis.",
]


@lru_cache(maxsize=1)
def muat_pool(path: Path = POOL_FILE) -> list[dict]:
    return json.loads(Path(path).read_text(encoding="utf-8"))["butir"]


def teks_terpotong() -> str:
    return TERPOTONG_FILE.read_text(encoding="utf-8")


# ------------------------------------------------------------ transkrip
def buat_potongan(durasi: float, panjang: float = 15.0) -> list[dict]:
    """Potongan [0, durasi] tiap `panjang` detik. Ekor < min(5, panjang/3) digabung ke potongan sebelumnya."""
    if durasi <= 0:
        raise ValueError("durasi harus > 0")
    n = max(1, math.ceil(durasi / panjang - 1e-9))
    batas = [round(min(i * panjang, durasi), 2) for i in range(n)] + [round(durasi, 2)]
    if n > 1 and (batas[-1] - batas[-2]) < min(5.0, panjang / 3):
        del batas[-2]
    potongan = []
    for i in range(len(batas) - 1):
        a, b = batas[i], batas[i + 1]
        potongan.append({"code": f"T{i + 1:03d}", "startSec": a, "endSec": b,
                         "text": f"[tiruan] Potongan {i + 1} ({a:.1f}–{b:.1f} dtk): {_KALIMAT[i % len(_KALIMAT)]}"})
    return potongan


# ------------------------------------------------------------ segmen
def bagi_segmen(chunks: list[dict], maks_segmen: int = 4, min_potongan: int = 2) -> list[dict]:
    """Bagi potongan menjadi N segmen berurutan, N = clamp(len // min_potongan, 1, maks_segmen).
    Ukuran sebisa mungkin rata; sisa dibagikan ke segmen awal."""
    if not chunks:
        raise ValueError("tidak ada potongan transkrip untuk disegmentasi")
    n = max(1, min(maks_segmen, len(chunks) // min_potongan))
    dasar, sisa = divmod(len(chunks), n)
    segmen, mulai = [], 0
    for i in range(n):
        ukuran = dasar + (1 if i < sisa else 0)
        akhir = mulai + ukuran - 1
        segmen.append({"index": i + 1, "startChunk": chunks[mulai]["code"], "endChunk": chunks[akhir]["code"],
                       "topic": f"[tiruan] Topik segmen {i + 1}"})
        mulai = akhir + 1
    return segmen


def segmen_gagal(cfg_target: int, jumlah_segmen: int) -> int | None:
    """Indeks segmen yang sengaja gagal, atau None. Tidak dipakai bila hanya ada 1 segmen,
    supaya video pendek tetap punya slot OK."""
    if cfg_target <= 0 or jumlah_segmen < 2:
        return None
    return min(cfg_target, jumlah_segmen)


def _ms(t0: float) -> int:
    return int((time.perf_counter() - t0) * 1000)


class MockTranscriber(Transcriber):
    def transcribe(self, ctx: JobContext) -> TranscriptOutput:
        t0 = time.perf_counter()
        chunks = buat_potongan(ctx.duration_sec, ctx.cfg.mock_chunk_sec)
        return TranscriptOutput(chunks, model_run("ASR", "mock", device="cpu", duration_ms=_ms(t0),
                                                  extra={"chunkSec": ctx.cfg.mock_chunk_sec}))


class MockSegmenter(Segmenter):
    def segment(self, ctx: JobContext, chunks: list[dict]) -> SegmentationOutput:
        t0 = time.perf_counter()
        segs = bagi_segmen(chunks, ctx.cfg.mock_max_segments)
        return SegmentationOutput(segs, model_run("SEGMENTATION", "mock", device="cpu", duration_ms=_ms(t0),
                                                  extra={"rule": "bagi rata, maks MOCK_MAX_SEGMENTS"}))


def _run_gen(task: str, ctx: JobContext, segment: Segment, t0: float, extra: dict) -> dict:
    return model_run(task, "mock", prompt_version="qg-0.1" if task == "QG" else "ae-0.1",
                     input_mode="V" if segment.frames else "T", device="cpu",
                     frames={"count": len(segment.frames), "maxSide": ctx.cfg.frame_max_side},
                     duration_ms=_ms(t0), extra={**extra, "implementation": "mock",
                                                 "frameConfig": konfigurasi_frame(ctx.cfg),
                                                 "frameSelection": dict(segment.frame_info)})


def _evidence(segment: Segment) -> list[str]:
    ids = [segment.chunks[0]["code"]] if segment.chunks else []
    if segment.frames:
        ids.append(segment.frames[0].code)
    return ids


class MockQuestionGenerator(QuestionGenerator):
    def generate(self, ctx: JobContext, segment: Segment) -> GenerationOutput:
        t0 = time.perf_counter()
        if segment.index == segmen_gagal(ctx.cfg.mock_fail_segment, len(ctx.segments) or 1):
            return GenerationOutput(teks_terpotong(), _run_gen("QG", ctx, segment, t0, {
                "fixture": TERPOTONG_FILE.name, "sengajaGagal": True}))
        pool = muat_pool()
        mulai = 3 * (segment.index - 1)
        kunci, questions = [], []
        for k in range(3):
            butir = pool[(mulai + k) % len(pool)]
            kunci.append(butir["key"])
            questions.append({"id": f"q{k + 1}", **butir["qg"], "evidence_ids": _evidence(segment)})
        obj = {"schema_version": "qg-0.1", "status": "ok", "questions": questions, "issue": None}
        return GenerationOutput(json.dumps(obj, ensure_ascii=False),
                                _run_gen("QG", ctx, segment, t0, {"fixture": POOL_FILE.name, "keys": kunci}))


class MockExplanationGenerator(ExplanationGenerator):
    def explain(self, ctx: JobContext, segment: Segment, question: dict) -> GenerationOutput:
        t0 = time.perf_counter()
        # Beberapa butir berbagi stem ("Kesimpulan yang sah ..."), jadi cocokkan stimulus + stem.
        butir = next((b for b in muat_pool() if b["qg"]["stem"] == question.get("stem")
                      and (b["qg"]["stimulus"] or "") == (question.get("stimulus") or "")), None)
        if butir is None:
            obj = {"schema_version": "ae-0.1", "status": "insufficient_context", "question_id": question.get("id"),
                   "issue": "[tiruan] tidak ada pembahasan fixture untuk soal ini"}
            key = None
        else:
            obj = {"schema_version": "ae-0.1", "status": "ok", "question_id": question.get("id"), **butir["ae"],
                   "evidence_ids": list(question.get("evidence_ids") or _evidence(segment)), "issue": None}
            key = butir["key"]
        return GenerationOutput(json.dumps(obj, ensure_ascii=False),
                                _run_gen("AE", ctx, segment, t0, {"fixture": POOL_FILE.name, "key": key}))
