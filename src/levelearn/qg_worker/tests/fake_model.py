"""Pemuat Qwen PALSU untuk uji tahap qwen tanpa torch/GPU.

`FakeLoader` mewarisi `QwenLoader` (jadi `model_run` = kode sungguhan `buat_model_run`), tetapi
`siapkan/load/generate` diganti: jawaban dihasilkan `responder(task, messages, images)` yang membaca
ID potongan/frame dari pesan, sehingga keluarannya selalu konsisten dengan masukan.
Responder boleh mengembalikan:
- str: teks JSON; `<|im_end|>` ditambahkan (berhenti karena EOS);
- ("mentah", teks): dikembalikan apa adanya tanpa `<|im_end|>` (mis. respons terpotong batas token);
- Exception: dilempar (galat runtime).
"""
from __future__ import annotations

import json
import re

from qg_worker.model.loader import IM_END, HasilGenerasi, QwenLoader


def teks_user_pertama(messages: list) -> str:
    user = next(m for m in messages if m["role"] == "user")
    return "".join(c.get("text", "") for c in user["content"] if c.get("type") == "text")


def kode_potongan(messages: list) -> list[str]:
    return re.findall(r"^(T\d{3,}) \[", teks_user_pertama(messages), re.M)


def kode_frame(messages: list) -> list[str]:
    return re.findall(r"Frame (F\d{3,}) \|", teks_user_pertama(messages))


def jawab_segmentasi(messages: list, ukuran: int = 4) -> str:
    kode = kode_potongan(messages)
    segs = []
    for n, i in enumerate(range(0, len(kode), ukuran), start=1):
        j = min(i + ukuran, len(kode)) - 1
        segs.append({"index": n, "start_chunk": kode[i], "end_chunk": kode[j], "topic": f"Subtopik {kode[i]}"})
    return json.dumps({"segments": segs}, ensure_ascii=False)


def soal_qg(messages: list, n: int = 3) -> list[dict]:
    t, f = kode_potongan(messages), kode_frame(messages)
    bukti = [t[0]] + ([f[0]] if f else [])
    hasil = []
    for k in range(1, n + 1):
        hasil.append({"id": f"Q{k:03d}", "concept": f"konsep {k}", "cognitive_target": "MENERAPKAN",
                      "stimulus": "", "stem": f"Soal palsu ke-{k}: nilai kebenaran p ∨ (q ∧ r) untuk baris {k}?",
                      "options": {"A": f"benar {k}", "B": f"salah {k}", "C": f"tidak tentu {k}", "D": f"kontradiksi {k}"},
                      "answer_key": "ABCD"[(k - 1) % 4], "evidence_ids": bukti})
    return hasil


def jawab_qg(messages: list, n: int = 3) -> str:
    return json.dumps({"schema_version": "qg-0.1", "status": "ok", "questions": soal_qg(messages, n),
                       "issue": None}, ensure_ascii=False)


def soal_dari_pesan_ae(messages: list) -> dict:
    teks = teks_user_pertama(messages)
    return json.loads(teks.split("\n\nSoal:\n", 1)[1].split("\n\nTugas:\n", 1)[0])


def jawab_ae(messages: list) -> str:
    soal = soal_dari_pesan_ae(messages)
    kunci = soal["answer_key"]
    return json.dumps({
        "schema_version": "ae-0.1", "status": "ok", "question_id": soal["id"],
        "principle": "Disjungsi bernilai benar bila salah satu operannya benar.",
        "steps": [{"order": 1, "statement": "Tentukan nilai p."}, {"order": 2, "statement": "Hitung q ∧ r."}],
        "conclusion": f"Jadi jawaban yang benar adalah {kunci}.",
        "distractor_explanations": [{"option_id": o, "reason": f"Opsi {o} salah karena alasan palsu."}
                                    for o in "ABCD" if o != kunci],
        "evidence_ids": list(soal["evidence_ids"]), "issue": None}, ensure_ascii=False)


def responder_bawaan(task: str, messages: list, images) -> str:
    return {"SEGMENTATION": jawab_segmentasi, "QG": jawab_qg, "AE": jawab_ae}[task](messages)


class FakeLoader(QwenLoader):
    def __init__(self, cfg, responder=None):
        super().__init__(cfg)
        self.responder = responder or responder_bawaan
        self.calls: list[dict] = []
        self.siapkan_calls: list[bool] = []
        self.dtype = "torch.float16"
        self.gpu = {"gpu": "Tesla T4 (palsu)", "vramTotalGiB": 14.56, "capability": [7, 5]}
        self.load_ms = 0

    def siapkan(self, muat: bool = True):
        self.siapkan_calls.append(muat)
        return self

    def load(self):
        self.model = object()
        return self

    def generate(self, task, messages, images=None, use_adapter=None, frames_max_side=None):
        self.calls.append({"task": task, "messages": messages, "images": images, "use_adapter": use_adapter,
                           "frames_max_side": frames_max_side})
        r = self.responder(task, messages, images)
        if isinstance(r, Exception):
            raise r
        if isinstance(r, tuple):
            raw, berhenti = r[1], "batas_max_new_tokens"
        else:
            raw, berhenti = r + IM_END, "eos"
        teks = raw[: -len(IM_END)] if raw.endswith(IM_END) else raw
        pakai = (task != "SEGMENTATION") if use_adapter is None else use_adapter
        return HasilGenerasi(task=task, raw_text=raw, text=teks, input_tokens=1000 + len(teks_user_pertama(messages)),
                             output_tokens=max(1, len(raw) // 4), stop_reason=berhenti, duration_ms=1234,
                             peak_memory_gib=9.5, adapter_used=bool(self.adapter) and pakai,
                             frames_count=len(images or []), frames_max_side=frames_max_side)

    def per_task(self, task: str) -> list[dict]:
        return [c for c in self.calls if c["task"] == task]
