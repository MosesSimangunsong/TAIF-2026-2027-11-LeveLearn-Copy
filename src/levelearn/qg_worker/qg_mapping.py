"""Konversi keluaran model QG/AE (format ADR-0015) ke QgResult/AeResult (ADR-0017 §4).

Jalur ini SAMA untuk mode tiruan dan mode model: generator hanya menghasilkan
teks mentah, lalu modul ini mem-*parse*, memvalidasi (memakai `validasi_qg` /
`validasi_ae` dari `prompt_qg_ae.py`), dan menempatkan soal ke 3 slot.

Aturan slot (LV-013):
- JSON tidak terbaca/terpotong -> parseStatus "failed", ketiga slot GENERATION_FAILED,
  rawText tetap dikirim apa adanya;
- status `insufficient_context` -> ketiga slot INSUFFICIENT_CONTEXT (reason = issue);
- hanya 3 soal pertama dipakai; kelebihannya dicatat di modelRun.extra;
- kurang dari 3 soal -> slot sisa GENERATION_FAILED;
- soal yang gagal struktur -> INVALID_STRUCTURE;
- soal yang mengulang soal sebelumnya (stimulus+stem sama) -> DUPLICATE.
Slot selain OK dikirim dengan `question: null`; isi lengkap tetap ada di rawText.
"""
from __future__ import annotations

import copy
import json
import re
from dataclasses import dataclass, field

from . import research

SLOT_COUNT = 3
OPSI = ("A", "B", "C", "D")
COGNITIVE_TARGETS = ("MEMAHAMI", "MENERAPKAN", "MENGANALISIS")
AE_STATUSES = ("ok", "insufficient_context", "invalid_question")

_FENCE = re.compile(r"^```[a-zA-Z]*\s*\n(.*)\n```$", re.S)
_OPSI_LIST = re.compile(r"^\s*\(?([A-Da-d])\s*[.):]\s*(.*)$", re.S)


# ---------------------------------------------------------------- parsing
@dataclass
class HasilParse:
    obj: dict | None
    galat: str | None
    berpagar: bool = False


def parse_json(raw: str | None) -> HasilParse:
    """Parse ketat: satu objek JSON utuh. Pagar Markdown ```json ... ``` di seluruh teks dilepas
    (dicatat), selain itu tidak ada perbaikan isi."""
    if raw is None or not raw.strip():
        return HasilParse(None, "respons kosong")
    teks = raw.strip()
    berpagar = False
    m = _FENCE.match(teks)
    if m:
        teks, berpagar = m.group(1).strip(), True
    try:
        obj = json.loads(teks)
    except json.JSONDecodeError as e:
        if e.pos >= len(teks) - 1 or e.msg.startswith("Unterminated string"):
            return HasilParse(None, f"JSON terpotong: respons berakhir sebelum objek selesai ({e.msg}, "
                                    f"baris {e.lineno}, kolom {e.colno})", berpagar)
        return HasilParse(None, f"JSON rusak: {e.msg} (baris {e.lineno}, kolom {e.colno})", berpagar)
    if not isinstance(obj, dict):
        return HasilParse(None, f"JSON bukan objek, melainkan {type(obj).__name__}", berpagar)
    return HasilParse(obj, None, berpagar)


def normalisasi_opsi(options) -> dict | None:
    """Terima dict {A..D} atau list ["A. ...", ...] (bentuk yang muncul di pilot_02 baseline).
    Kembalikan dict {huruf: teks} atau None bila bentuknya tidak dikenali."""
    if isinstance(options, dict):
        return {str(k).strip().upper(): ("" if v is None else str(v)) for k, v in options.items()}
    if isinstance(options, list):
        hasil = {}
        for item in options:
            m = _OPSI_LIST.match(str(item))
            if not m:
                return None
            huruf = m.group(1).upper()
            if huruf in hasil:
                return None
            hasil[huruf] = m.group(2).strip()
        return hasil
    return None


def _kunci_duplikat(q: dict) -> str:
    teks = f"{q.get('stimulus') or ''}\n{q.get('stem') or ''}"
    return re.sub(r"\s+", " ", teks).strip().lower()


def _validasi_satu_soal(q: dict, id_valid: set[str] | None) -> list[str]:
    """Jalankan `validasi_qg` riset untuk SATU soal. Dibungkus sebagai objek
    `insufficient_context` ber-issue agar validator hanya melaporkan galat per-soal."""
    ids = set(id_valid) if id_valid is not None else set(q.get("evidence_ids") or [])
    bungkus = {"schema_version": "qg-0.1", "status": "insufficient_context",
               "issue": "(pemeriksaan per soal)", "questions": [q]}
    return research.validasi_qg(bungkus, ids)


def _ke_question_kontrak(q: dict) -> dict:
    target = q.get("cognitive_target")
    target = target.upper() if isinstance(target, str) and target.upper() in COGNITIVE_TARGETS else None
    stimulus = q.get("stimulus")
    return {
        "qid": str(q["id"]),
        "concept": str(q.get("concept", "")).strip(),
        "cognitiveTarget": target,
        "stimulus": stimulus.strip() if isinstance(stimulus, str) and stimulus.strip() else None,
        "stem": str(q["stem"]).strip(),
        "options": {k: str(q["options"][k]).strip() for k in OPSI},
        "answerKey": q["answer_key"],
        "evidenceIds": list(q.get("evidence_ids") or []),
    }


def _slot(idx: int, status: str, reason: str | None = None, question: dict | None = None) -> dict:
    return {"slotIndex": idx, "status": status, "reason": reason, "question": question}


# ---------------------------------------------------------------- QG
@dataclass
class QgMapping:
    result: dict                                  # QgResult siap kirim
    ok_questions: dict[int, dict] = field(default_factory=dict)  # slotIndex -> soal ADR-0015 (untuk AE)
    catatan: list[str] = field(default_factory=list)


def _galat_runtime(run: dict, raw: str) -> str | None:
    """Alasan bila generasi gagal di runtime setelah semua percobaan (tahap qwen mengisi
    modelRun.extra.generationError dan rawText kosong)."""
    err = (run.get("extra") or {}).get("generationError")
    if err and not raw.strip():
        return f"generasi gagal (galat runtime setelah semua percobaan): {err}"
    return None


def map_qg(raw_text: str | None, model_run: dict, id_valid: set[str] | None = None,
           teks_parse: str | None = None) -> QgMapping:
    """raw_text: respons mentah model (dikirim apa adanya sebagai rawText). teks_parse: teks yang di-parse
    bila berbeda dari raw_text (mis. tanpa <|im_end|> di ujung). id_valid: kode T…/F… yang ada di segmen
    (None = tidak dicek)."""
    run = copy.deepcopy(model_run)
    extra = run.setdefault("extra", {}) or {}
    run["extra"] = extra
    catatan: list[str] = []
    raw = "" if raw_text is None else raw_text

    def selesai(parse_status: str, slots: list[dict], ok: dict[int, dict] | None = None) -> QgMapping:
        extra["qgMapping"] = catatan
        return QgMapping({"modelRun": run, "rawText": raw, "parseStatus": parse_status, "slots": slots},
                         ok or {}, catatan)

    galat_rt = _galat_runtime(run, raw)
    if galat_rt:
        catatan.append(galat_rt)
        return selesai("failed", [_slot(i, "GENERATION_FAILED", galat_rt) for i in range(1, SLOT_COUNT + 1)])
    p = parse_json(raw if teks_parse is None else teks_parse)
    if p.obj is None:
        catatan.append(p.galat)
        return selesai("failed", [_slot(i, "GENERATION_FAILED", p.galat) for i in range(1, SLOT_COUNT + 1)])
    if p.berpagar:
        catatan.append("respons dibungkus pagar Markdown; pagar dilepas sebelum parsing")
    obj = p.obj

    # Validasi tingkat objek dengan validator riset, dicatat untuk penelusuran.
    galat_objek = research.validasi_qg(obj, set(id_valid) if id_valid is not None else _semua_evidence(obj))
    if galat_objek:
        extra["validasiQg"] = galat_objek

    if obj.get("schema_version") != "qg-0.1":
        alasan = f"schema_version tidak dikenal: {obj.get('schema_version')!r}"
        catatan.append(alasan)
        return selesai("parsed", [_slot(i, "INVALID_STRUCTURE", alasan) for i in range(1, SLOT_COUNT + 1)])
    status = obj.get("status")
    if status == "insufficient_context":
        alasan = str(obj.get("issue") or "model melaporkan konteks segmen tidak cukup").strip()
        n = len(obj.get("questions") or [])
        catatan.append(f"status insufficient_context; {n} kandidat soal disimpan di rawText")
        return selesai("parsed", [_slot(i, "INSUFFICIENT_CONTEXT", alasan) for i in range(1, SLOT_COUNT + 1)])
    if status != "ok":
        alasan = f"status tidak dikenal: {status!r}"
        catatan.append(alasan)
        return selesai("parsed", [_slot(i, "INVALID_STRUCTURE", alasan) for i in range(1, SLOT_COUNT + 1)])
    if obj.get("issue") is not None:
        catatan.append("status ok tetapi issue tidak null (diabaikan)")

    qs = obj.get("questions")
    if not isinstance(qs, list):
        qs = []
        catatan.append("questions bukan list")
    if len(qs) > SLOT_COUNT:
        catatan.append(f"model menghasilkan {len(qs)} soal; hanya {SLOT_COUNT} pertama dipakai, "
                       f"{len(qs) - SLOT_COUNT} dibuang")
        extra["droppedQuestions"] = len(qs) - SLOT_COUNT
    dipakai = qs[:SLOT_COUNT]

    slots, ok, terlihat = [], {}, {}
    for idx in range(1, SLOT_COUNT + 1):
        if idx > len(dipakai):
            slots.append(_slot(idx, "GENERATION_FAILED", f"model hanya menghasilkan {len(dipakai)} soal"))
            continue
        q = dipakai[idx - 1]
        if not isinstance(q, dict):
            slots.append(_slot(idx, "INVALID_STRUCTURE", "soal bukan objek JSON"))
            continue
        q = dict(q)
        opsi = normalisasi_opsi(q.get("options"))
        if opsi is not None:
            if not isinstance(q.get("options"), dict):
                catatan.append(f"slot {idx}: opsi berbentuk list dinormalisasi ke {{A..D}}")
            q["options"] = opsi
        galat = _validasi_satu_soal(q, id_valid)
        kunci = _kunci_duplikat(q)
        if galat:
            slots.append(_slot(idx, "INVALID_STRUCTURE", "; ".join(galat)))
        elif kunci in terlihat:
            slots.append(_slot(idx, "DUPLICATE", f"mengulang soal pada slot {terlihat[kunci]}"))
        else:
            slots.append(_slot(idx, "OK", None, _ke_question_kontrak(q)))
            ok[idx] = q
        terlihat.setdefault(kunci, idx)
    return selesai("parsed", slots, ok)


def _semua_evidence(obj: dict) -> set[str]:
    ids: set[str] = set()
    for q in obj.get("questions") or []:
        if isinstance(q, dict):
            ids.update(str(i) for i in q.get("evidence_ids") or [])
    return ids


# ---------------------------------------------------------------- AE
def map_ae(raw_text: str | None, model_run: dict, soal: dict, id_valid: set[str] | None = None,
           teks_parse: str | None = None) -> dict:
    """Kembalikan AeResult. soal: soal QG (format ADR-0015) yang dikirim ke AE. teks_parse: lihat map_qg."""
    run = copy.deepcopy(model_run)
    run["extra"] = run.get("extra") or {}
    raw = "" if raw_text is None else raw_text

    def gagal(alasan: str) -> dict:
        return {"modelRun": run, "rawText": raw, "parseStatus": "failed",
                "explanation": None, "failureReason": alasan}

    galat_rt = _galat_runtime(run, raw)
    if galat_rt:
        return gagal(galat_rt)
    p = parse_json(raw if teks_parse is None else teks_parse)
    if p.obj is None:
        return gagal(p.galat)
    obj = p.obj
    status = obj.get("status")
    if status not in AE_STATUSES:
        return gagal(f"status AE tidak dikenal: {status!r}")

    ids = set(id_valid) if id_valid is not None else {str(i) for i in obj.get("evidence_ids") or []}
    galat = research.validasi_ae(obj, soal, ids)
    if galat:
        run["extra"]["validasiAe"] = galat

    steps = []
    for n, s in enumerate(obj.get("steps") or [], start=1):
        if isinstance(s, dict):
            order = s.get("order") if isinstance(s.get("order"), int) else n
            steps.append({"order": order, "statement": str(s.get("statement", "")).strip()})
    distraktor = [{"optionId": str(d.get("option_id", "")).strip().upper(), "reason": str(d.get("reason", "")).strip()}
                  for d in obj.get("distractor_explanations") or [] if isinstance(d, dict)]
    explanation = {
        "status": status,
        "principle": str(obj.get("principle") or "").strip(),
        "steps": steps,
        "conclusion": str(obj.get("conclusion") or "").strip(),
        "distractorExplanations": distraktor,
        "evidenceIds": [str(i) for i in obj.get("evidence_ids") or []],
    }
    alasan = None
    if status != "ok":
        alasan = str(obj.get("issue") or f"model melaporkan {status}").strip()
    if galat:
        alasan = "; ".join(([alasan] if alasan else []) + galat)
    return {"modelRun": run, "rawText": raw, "parseStatus": "parsed",
            "explanation": explanation, "failureReason": alasan}
