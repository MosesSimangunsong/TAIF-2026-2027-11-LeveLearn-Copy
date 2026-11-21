import json

import pytest

from qg_worker.modelrun import model_run
from qg_worker.qg_mapping import map_ae, map_qg, normalisasi_opsi, parse_json
from qg_worker.stages.mock import TERPOTONG_FILE, muat_pool

from kontrak import MODEL_RUN_KEYS, SLOT_STATUS, slot_ok_valid

RUN = model_run("QG", "mock", prompt_version="qg-0.1", input_mode="V")
EVID = {"T001", "T002", "F001"}


def soal(n, key_idx=None, **ubah):
    b = muat_pool()[key_idx if key_idx is not None else n - 1]
    q = {"id": f"q{n}", **b["qg"], "evidence_ids": ["T001", "F001"]}
    q.update(ubah)
    return q


def raw(questions, status="ok", issue=None):
    return json.dumps({"schema_version": "qg-0.1", "status": status, "questions": questions, "issue": issue},
                      ensure_ascii=False)


def statuses(m):
    return [s["status"] for s in m.result["slots"]]


def cek_bentuk(m):
    r = m.result
    assert set(r) == {"modelRun", "rawText", "parseStatus", "slots"}
    assert set(r["modelRun"]) == MODEL_RUN_KEYS
    assert [s["slotIndex"] for s in r["slots"]] == [1, 2, 3]
    for s in r["slots"]:
        assert s["status"] in SLOT_STATUS
        if s["status"] == "OK":
            assert slot_ok_valid(s["question"]) and s["reason"] is None
        else:
            assert s["question"] is None and s["reason"]


def test_tiga_soal_valid():
    teks = raw([soal(1), soal(2), soal(3)])
    m = map_qg(teks, RUN, EVID)
    cek_bentuk(m)
    assert m.result["parseStatus"] == "parsed" and m.result["rawText"] == teks
    assert statuses(m) == ["OK", "OK", "OK"]
    q = m.result["slots"][0]["question"]
    assert q["qid"] == "q1" and q["concept"] == "modus ponens" and q["answerKey"] == "A"
    assert q["options"] == {"A": "q", "B": "¬p", "C": "¬q", "D": "q → p"}
    assert q["evidenceIds"] == ["T001", "F001"] and q["cognitiveTarget"] is None
    assert m.result["slots"][2]["question"]["stimulus"] is None   # stimulus "" -> null
    assert set(m.ok_questions) == {1, 2, 3}
    assert RUN["extra"] == {}  # modelRun masukan tidak dimutasi


def test_lima_soal_dipotong_ke_tiga():
    m = map_qg(raw([soal(i) for i in range(1, 6)]), RUN, EVID)
    cek_bentuk(m)
    assert statuses(m) == ["OK", "OK", "OK"]
    assert [s["question"]["qid"] for s in m.result["slots"]] == ["q1", "q2", "q3"]
    assert m.result["modelRun"]["extra"]["droppedQuestions"] == 2


def test_dua_soal_slot_tiga_gagal():
    m = map_qg(raw([soal(1), soal(2)]), RUN, EVID)
    cek_bentuk(m)
    assert statuses(m) == ["OK", "OK", "GENERATION_FAILED"]
    assert "2 soal" in m.result["slots"][2]["reason"]
    assert set(m.ok_questions) == {1, 2}


def test_json_terpotong_kasus_nyata_pilot02(pilot02):
    teks = (pilot02 / "after_qg.raw.txt").read_text(encoding="utf-8")
    assert TERPOTONG_FILE.read_text(encoding="utf-8") == teks   # fixture = salinan persis
    m = map_qg(teks, RUN, None)
    cek_bentuk(m)
    assert m.result["parseStatus"] == "failed"
    assert m.result["rawText"] == teks
    assert statuses(m) == ["GENERATION_FAILED"] * 3
    assert all("terpotong" in s["reason"] for s in m.result["slots"])
    assert m.ok_questions == {}


def test_insufficient_context_kasus_pilot02(pilot02):
    obj = json.loads((pilot02 / "baseline_qg.parsed.json").read_text(encoding="utf-8"))["objek"]
    teks = json.dumps(obj, ensure_ascii=False)
    m = map_qg(teks, RUN, None)
    cek_bentuk(m)
    assert m.result["parseStatus"] == "parsed"
    assert statuses(m) == ["INSUFFICIENT_CONTEXT"] * 3
    assert m.result["slots"][0]["reason"] == obj["issue"]


def test_duplikat():
    m = map_qg(raw([soal(1), soal(2), soal(3, key_idx=0)]), RUN, EVID)
    cek_bentuk(m)
    assert statuses(m) == ["OK", "OK", "DUPLICATE"]
    assert "slot 1" in m.result["slots"][2]["reason"]
    assert set(m.ok_questions) == {1, 2}


def test_kunci_tidak_valid_dan_opsi_kurang():
    q2 = soal(2, answer_key="E")
    q3 = soal(3, options={"A": "x", "B": "y", "C": "z"})
    m = map_qg(raw([soal(1), q2, q3]), RUN, EVID)
    cek_bentuk(m)
    assert statuses(m) == ["OK", "INVALID_STRUCTURE", "INVALID_STRUCTURE"]
    assert "answer_key" in m.result["slots"][1]["reason"]


def test_evidence_tidak_ada_di_segmen():
    m = map_qg(raw([soal(1, evidence_ids=["T999"]), soal(2), soal(3)]), RUN, EVID)
    assert statuses(m) == ["INVALID_STRUCTURE", "OK", "OK"]
    assert "T999" in m.result["slots"][0]["reason"]


def test_opsi_bentuk_list_pilot02_dinormalisasi():
    assert normalisasi_opsi(["A. Baris 1", "B) Baris 2", "C: Baris 3", "D. Baris 4"]) == \
        {"A": "Baris 1", "B": "Baris 2", "C": "Baris 3", "D": "Baris 4"}
    q = soal(1, options=["A. q", "B. ¬p", "C. ¬q", "D. q → p"])
    m = map_qg(raw([q, soal(2), soal(3)]), RUN, EVID)
    assert statuses(m) == ["OK", "OK", "OK"]
    assert m.result["slots"][0]["question"]["options"]["D"] == "q → p"


def test_pagar_markdown_dan_respons_kosong():
    m = map_qg("```json\n" + raw([soal(1), soal(2), soal(3)]) + "\n```", RUN, EVID)
    assert statuses(m) == ["OK"] * 3
    for kosong in ("", None, "   "):
        m = map_qg(kosong, RUN, EVID)
        assert m.result["parseStatus"] == "failed" and statuses(m) == ["GENERATION_FAILED"] * 3
    assert parse_json("[1,2]").obj is None


def test_status_tidak_dikenal():
    m = map_qg(raw([soal(1), soal(2), soal(3)], status="sukses"), RUN, EVID)
    assert statuses(m) == ["INVALID_STRUCTURE"] * 3


# ------------------------------------------------------------ AE
def ae_raw(q, **ubah):
    b = next(x for x in muat_pool() if x["qg"]["stem"] == q["stem"] and x["qg"]["stimulus"] == q["stimulus"])
    obj = {"schema_version": "ae-0.1", "status": "ok", "question_id": q["id"], **b["ae"],
           "evidence_ids": ["T001"], "issue": None}
    obj.update(ubah)
    return json.dumps(obj, ensure_ascii=False)


AE_RUN = model_run("AE", "mock", prompt_version="ae-0.1", input_mode="V")


def test_ae_valid():
    q = soal(2)  # modus tollens, kunci B
    r = map_ae(ae_raw(q), AE_RUN, q, EVID)
    assert r["parseStatus"] == "parsed" and r["failureReason"] is None
    e = r["explanation"]
    assert e["status"] == "ok" and e["principle"] and e["conclusion"]
    assert [s["order"] for s in e["steps"]] == [1, 2, 3]
    assert sorted(d["optionId"] for d in e["distractorExplanations"]) == ["A", "C", "D"]
    assert e["evidenceIds"] == ["T001"]


def test_ae_pengecoh_menyebut_kunci():
    q = soal(1)
    salah = [{"option_id": o, "reason": "x"} for o in ("A", "B", "C")]
    r = map_ae(ae_raw(q, distractor_explanations=salah), AE_RUN, q, EVID)
    assert r["parseStatus"] == "parsed" and "pengecoh" in r["failureReason"]


def test_ae_invalid_question_dan_rusak():
    q = soal(1)
    r = map_ae(json.dumps({"schema_version": "ae-0.1", "status": "invalid_question", "question_id": "q1",
                           "issue": "kunci tidak tunggal"}), AE_RUN, q, EVID)
    assert r["explanation"]["status"] == "invalid_question" and r["failureReason"] == "kunci tidak tunggal"
    r = map_ae('{"schema_version": "ae-0.1", "status": "ok", "principle": "Modus', AE_RUN, q, EVID)
    assert r["parseStatus"] == "failed" and r["explanation"] is None and "terpotong" in r["failureReason"]


@pytest.mark.parametrize("butir", muat_pool(), ids=lambda b: b["key"])
def test_fixture_pool_lolos_validator_riset(butir):
    """Setiap butir fixture harus lolos validasi_qg/validasi_ae dari prompt_qg_ae.py."""
    from qg_worker import research
    q = {"id": "q1", **butir["qg"], "evidence_ids": ["T001"]}
    obj = {"schema_version": "qg-0.1", "status": "insufficient_context", "issue": "-", "questions": [q]}
    assert research.validasi_qg(obj, {"T001"}) == []
    ae = {"schema_version": "ae-0.1", "status": "ok", "question_id": "q1", **butir["ae"],
          "evidence_ids": ["T001"], "issue": None}
    assert research.validasi_ae(ae, q, {"T001"}) == []
    research.ke_levelearn(q)  # tidak boleh assert opsi duplikat
