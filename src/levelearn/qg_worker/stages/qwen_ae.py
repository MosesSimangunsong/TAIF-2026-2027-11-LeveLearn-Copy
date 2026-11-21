"""Tahap AE Qwen3.5-9B (`AE=qwen`, LV-014).

Satu pemanggilan per soal yang lolos struktur (runner hanya memanggil untuk slot OK). Masukan:
konteks segmen dengan mode yang SAMA dengan QG (`QG_INPUT_MODE`) + soal hasil QG pada kondisi yang sama
(bukan soal acuan), lewat `research.susun_pesan("ae", …, soal)`. Respons mentah disimpan apa adanya;
parsing + `validasi_ae` (question_id, prinsip, langkah, simpulan, tepat 3 pengecoh selain kunci,
evidence_ids) dilakukan runner lewat `qg_mapping.map_ae`. Percobaan ulang hanya untuk galat runtime.
"""
from __future__ import annotations

import logging
import re

from .. import research
from .base import ExplanationGenerator, GenerationOutput, JobContext, Segment
from .qwen_common import QwenStage, generate_dengan_ulang, konteks_segmen, simpan_mentah
from .qwen_qg import extra_frame, run_gagal

log = logging.getLogger(__name__)


class QwenExplanationGenerator(QwenStage, ExplanationGenerator):
    """LV-014: satu pemanggilan AE per soal OK, prompt ae-0.1."""

    def explain(self, ctx: JobContext, segment: Segment, question: dict) -> GenerationOutput:
        cfg = ctx.cfg
        versi = research.versi_prompt("ae")
        k = konteks_segmen(ctx, segment, cfg.qg_input_mode)
        messages = research.susun_pesan("ae", k["segment"], k["frames"], k["transkrip"], question)
        loader = self.loader(cfg)
        qid = str(question.get("id"))
        extra = {**extra_frame(ctx, segment, k), "questionId": qid, "answerKey": question.get("answer_key")}
        h, galat = generate_dengan_ulang(loader, cfg, "AE", messages, k["images"] or None, sleep=self._sleep,
                                         label=f"{k['segment']['segment_id']}/{qid}",
                                         frames_max_side=cfg.frame_max_side if k["images"] else None)
        if h is None:
            log.error("AE segmen %d soal %s gagal setelah %d percobaan runtime", segment.index, qid, len(galat))
            return GenerationOutput("", run_gagal(ctx, "AE", versi, k["input_mode"], galat, extra, loader))
        aman = re.sub(r"[^\w-]", "_", qid)
        simpan_mentah(ctx, f"ae_seg{segment.index:03d}_{aman}.raw.txt", h.raw_text)
        run = loader.model_run(h, versi, k["input_mode"], extra={**extra, "attempts": len(galat) + 1,
                                                                 "runtimeErrors": galat})
        return GenerationOutput(h.raw_text, run, text=h.text)
