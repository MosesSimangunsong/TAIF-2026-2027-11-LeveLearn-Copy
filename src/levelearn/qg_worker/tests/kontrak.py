"""Aturan validasi dari ADR-0017 §4, ditulis ulang di sisi uji (tidak memakai kode worker)."""

SLOT_STATUS = {"OK", "GENERATION_FAILED", "INVALID_STRUCTURE", "INSUFFICIENT_CONTEXT", "DUPLICATE"}
JOB_STAGES = ["QUEUED", "TRANSCRIBING", "SEGMENTING", "EXTRACTING_FRAMES", "GENERATING", "VALIDATING", "DONE",
              "FAILED"]
MODEL_RUN_KEYS = {"task", "mode", "checkpoint", "revision", "adapter", "promptVersion", "inputMode", "seed",
                  "precision", "quantization", "generation", "frames", "device", "durationMs", "extra"}


def galat_segmen(chunks: list[dict], segments: list[dict]) -> list[str]:
    """Kosong = lolos validasi segmen backend."""
    kode = [c["code"] for c in chunks]
    pos = {k: i for i, k in enumerate(kode)}
    err = []
    if not segments:
        return ["tidak ada segmen"]
    for n, s in enumerate(segments, start=1):
        if s.get("index") != n:
            err.append(f"indeks {s.get('index')} != {n}")
        if s.get("startChunk") not in pos or s.get("endChunk") not in pos:
            err.append(f"segmen {n}: kode potongan tidak dikenal")
            continue
        if pos[s["startChunk"]] > pos[s["endChunk"]]:
            err.append(f"segmen {n}: startChunk > endChunk")
    if err:
        return err
    if segments[0]["startChunk"] != kode[0]:
        err.append("segmen pertama tidak mulai di potongan pertama")
    if segments[-1]["endChunk"] != kode[-1]:
        err.append("segmen terakhir tidak berakhir di potongan terakhir")
    for a, b in zip(segments, segments[1:]):
        if pos[b["startChunk"]] != pos[a["endChunk"]] + 1:
            err.append(f"segmen {b['index']} tidak mulai tepat setelah segmen {a['index']}")
    return err


def waktu_segmen(chunks: list[dict], segments: list[dict], durasi: float) -> list[tuple[float, float]]:
    c = {x["code"]: x for x in chunks}
    hasil = []
    for i, s in enumerate(segments):
        start = 0.0 if i == 0 else c[s["startChunk"]]["startSec"]
        end = durasi if i == len(segments) - 1 else c[s["endChunk"]]["endSec"]
        hasil.append((start, end))
    return hasil


def slot_ok_valid(q: dict) -> bool:
    """Validasi ulang slot OK oleh backend."""
    if not q or not str(q.get("stem", "")).strip():
        return False
    o = q.get("options") or {}
    if sorted(o) != ["A", "B", "C", "D"] or not all(str(v).strip() for v in o.values()):
        return False
    if len({str(v).strip() for v in o.values()}) != 4:
        return False
    return q.get("answerKey") in ("A", "B", "C", "D")
