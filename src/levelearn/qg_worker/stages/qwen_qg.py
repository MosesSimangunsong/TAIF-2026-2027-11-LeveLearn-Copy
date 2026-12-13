"""Tahap QG Qwen3.5-9B (`QG=qwen`, LV-013).

Satu pemanggilan per segmen yang menargetkan 3 soal pilihan ganda (4 opsi A–D, 1 kunci):
- pesan dari `research.susun_pesan("qg", …)` (Layout A, ADR-0015): metadata segmen -> frame berlabel
  ID+waktu (gambar dari tahap frame, ADR-0016) -> transkrip berlabel ID+waktu -> instruksi QG;
- `QG_INPUT_MODE=V` (bawaan) mengirim frame; `T` hanya transkrip (tanpa gambar);
- generasi lewat pemuat bersama (adapter dipakai bila ADAPTER_PATH diisi; do_sample=False, num_beams=1,
  thinking mati, ADR-0008);
- respons mentah disimpan APA ADANYA (folder kerja + rawText) sebelum parsing. Parsing, validasi, dan
  pemetaan 3 slot (hanya 3 soal pertama) dilakukan runner lewat `qg_mapping.map_qg`;
- percobaan ulang HANYA untuk galat runtime (GEN_MAX_ATTEMPTS), tidak pernah untuk memperbaiki isi.
  CUDA OOM tidak diulang dengan masukan sama: jumlah frame diturunkan bertahap (ADR-0020) dan dicatat di
  `extra.oomFallback`. Bila semua percobaan gagal, rawText kosong + `extra.generationError` -> ketiga slot
  GENERATION_FAILED.
"""
from __future__ import annotations

import logging

from .. import research
from ..modelrun import model_run as buat_run
from .base import GenerationOutput, JobContext, QuestionGenerator, Segment
from .frames import konfigurasi_frame
from .qwen_common import QwenStage, generate_tahan_oom, label_segmen, ringkas_oom, simpan_mentah

log = logging.getLogger(__name__)


def extra_frame(ctx: JobContext, segment: Segment, k: dict) -> dict:
    return {"frameConfig": konfigurasi_frame(ctx.cfg), "frameSelection": dict(segment.frame_info),
            "frameIds": [f["id"] for f in k["frames"]], "inputModeConfig": ctx.cfg.qg_input_mode,
            "segmentLabel": k["segment"]["segment_id"], "chunkCount": len(k["transkrip"])}


def run_gagal(ctx: JobContext, task: str, prompt_version: str, input_mode: str, galat: list[str],
              extra: dict, loader) -> dict:
    """ModelRun bila semua percobaan runtime gagal (tidak ada HasilGenerasi)."""
    cfg = ctx.cfg
    from ..model.loader import kwargs_generasi
    adapter = getattr(loader, "adapter", None)
    return buat_run(task, "model", checkpoint=cfg.model_id_or_path, revision=cfg.model_revision or None,
                    adapter=adapter["path"] if adapter else None,
                    prompt_version=prompt_version, input_mode=input_mode, seed=cfg.model_seed,
                    quantization=cfg.model_quant if cfg.model_quant != "none" else None,
                    generation=kwargs_generasi(cfg, task), device=(getattr(loader, "gpu", {}) or {}).get("gpu"),
                    extra={"implementation": "qwen", "generationError": galat[-1] if galat else "tidak diketahui",
                           "attempts": len(galat), "runtimeErrors": galat, **extra})


class QwenQuestionGenerator(QwenStage, QuestionGenerator):
    """LV-013: Qwen3.5-9B (+ adapter opsional), prompt qg-0.1 dari prompt_qg_ae.susun_pesan."""

    def generate(self, ctx: JobContext, segment: Segment) -> GenerationOutput:
        cfg = ctx.cfg
        versi = research.versi_prompt("qg")
        loader = self.loader(cfg)
        r = generate_tahan_oom(
            loader, cfg, "QG", ctx, segment,
            lambda k: research.susun_pesan("qg", k["segment"], k["frames"], k["transkrip"]),
            sleep=self._sleep, label=label_segmen(ctx, segment))
        k, h, galat = r.k, r.hasil, r.galat
        extra = {**extra_frame(ctx, segment, k), **ringkas_oom(r)}
        if h is None:
            log.error("QG segmen %d gagal setelah %d percobaan runtime", segment.index, len(galat))
            return GenerationOutput("", run_gagal(ctx, "QG", versi, k["input_mode"], galat, extra, loader))
        if r.turun:
            segment.frame_limit = r.n_frame   # AE segmen ini mulai dari jumlah frame yang terbukti muat
        simpan_mentah(ctx, f"qg_seg{segment.index:03d}.raw.txt", h.raw_text)
        run = loader.model_run(h, versi, k["input_mode"], extra={**extra, "attempts": len(galat) + 1,
                                                                 "runtimeErrors": galat})
        log.info("QG segmen %d: %d token masuk, %d keluar, berhenti=%s, %.1f dtk", segment.index,
                 h.input_tokens, h.output_tokens, h.stop_reason, h.duration_ms / 1000)
        return GenerationOutput(h.raw_text, run, text=h.text)
