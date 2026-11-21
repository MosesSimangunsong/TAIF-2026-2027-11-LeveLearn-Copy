"""Pembentuk objek ModelRun (ADR-0017 §4). Semua field selalu ada; yang tidak relevan = null."""
from __future__ import annotations

TASKS = ("ASR", "SEGMENTATION", "QG", "AE")


def model_run(task: str, mode: str, *, checkpoint: str | None = None, revision: str | None = None,
              adapter: str | None = None, prompt_version: str | None = None, input_mode: str | None = None,
              seed: int | None = None, precision: str | None = None, quantization: str | None = None,
              generation: dict | None = None, frames: dict | None = None, device: str | None = None,
              duration_ms: int | None = None, extra: dict | None = None) -> dict:
    if task not in TASKS:
        raise ValueError(f"task ModelRun tidak dikenal: {task}")
    if mode not in ("mock", "model"):
        raise ValueError(f"mode ModelRun tidak dikenal: {mode}")
    if input_mode not in (None, "T", "V"):
        raise ValueError(f"inputMode tidak dikenal: {input_mode}")
    return {
        "task": task, "mode": mode, "checkpoint": checkpoint, "revision": revision, "adapter": adapter,
        "promptVersion": prompt_version, "inputMode": input_mode, "seed": seed, "precision": precision,
        "quantization": quantization, "generation": generation, "frames": frames, "device": device,
        "durationMs": duration_ms, "extra": dict(extra or {}),
    }
