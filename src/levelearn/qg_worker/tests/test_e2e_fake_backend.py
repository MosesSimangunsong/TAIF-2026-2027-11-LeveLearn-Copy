"""Uji ujung-ke-ujung: Runner mode tiruan vs backend palsu (http.server) dengan video pilot nyata."""
import shutil

import pytest

from qg_worker.config import Config
from qg_worker.media import ukuran_jpeg
from qg_worker.runner import Runner
from qg_worker.stages.mock import TERPOTONG_FILE

from conftest import VIDEO_UJI
from fake_backend import FakeBackend
from kontrak import JOB_STAGES, MODEL_RUN_KEYS, galat_segmen, waktu_segmen

pytestmark = pytest.mark.skipif(not VIDEO_UJI.is_file() or not shutil.which("ffmpeg") or not shutil.which("ffprobe"),
                                reason="butuh video pilot dan ffmpeg/ffprobe")
TOKEN = "rahasia-uji"


def buat_runner(fb, tmp_path, **env):
    e = {"BACKEND_URL": fb.url, "WORKER_TOKEN": TOKEN, "WORKER_ID": "uji-01", "WORKER_MODE": "mock",
         "POLL_INTERVAL_SEC": "0", "HEARTBEAT_INTERVAL_SEC": "0", "MAX_RETRIES": "0",
         "WORK_DIR": str(tmp_path / "work"), "KEEP_WORK_FILES": "true"}
    e.update(env)
    return Runner(Config.from_env(e), sleep=lambda s: None)


def jenis(call):
    p = call["path"]
    for k in ("claim", "heartbeat", "video", "transcript", "frames", "qg", "ae", "complete", "fail"):
        if p.endswith("/" + k):
            return k
    if p.endswith("/segments"):
        return "segments"
    return p


def test_satu_pekerjaan_mock_lengkap(tmp_path):
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path).run(once=True)
    assert kode == 0
    calls = fb.calls
    assert all(c["token"] == TOKEN for c in calls)

    # --- urutan panggilan (heartbeat dipisah)
    tanpa_hb = [jenis(c) for c in calls if jenis(c) != "heartbeat"]
    harap = (["claim", "video", "transcript", "segments"] + ["frames"] * 4
             + ["qg"] + ["ae"] * 3 + ["qg"] + ["ae"] * 3 + ["qg"] + ["qg"] + ["ae"] * 3 + ["complete"])
    assert tanpa_hb == harap
    assert jenis(calls[1]) == "heartbeat" and calls[1]["json"]["stage"] == "TRANSCRIBING"  # sebelum unduh

    # --- heartbeat: tahap berurutan, progres naik, semua tahap kerja muncul
    hb = [c["json"] for c in calls if jenis(c) == "heartbeat"]
    urutan = [JOB_STAGES.index(h["stage"]) for h in hb]
    assert urutan == sorted(urutan)
    assert [h["progress"] for h in hb] == sorted(h["progress"] for h in hb)
    assert all(0 <= h["progress"] <= 100 for h in hb)
    assert {h["stage"] for h in hb} == {"TRANSCRIBING", "SEGMENTING", "EXTRACTING_FRAMES", "GENERATING",
                                        "VALIDATING"}
    # heartbeat tahap muncul tepat sebelum panggilan pertama tahap itu
    idx = {k: next(i for i, c in enumerate(calls) if jenis(c) == k) for k in ("segments", "frames", "qg")}
    assert calls[idx["segments"] - 1]["json"]["stage"] == "SEGMENTING"
    assert calls[idx["frames"] - 1]["json"]["stage"] == "EXTRACTING_FRAMES"
    assert calls[idx["qg"] - 1]["json"]["stage"] == "GENERATING"

    # --- claim & transkrip
    claim = calls[0]
    assert claim["method"] == "POST" and claim["json"] == {"workerId": "uji-01"}
    tr = next(c["json"] for c in calls if jenis(c) == "transcript")
    assert set(tr) == {"modelRun", "chunks"}
    ch = tr["chunks"]
    assert ch[0]["startSec"] == 0 and ch[-1]["endSec"] == 137.0 and len(ch) == 9
    assert all(set(c) == {"code", "startSec", "endSec", "text"} for c in ch)

    # --- segmen
    sg = next(c["json"] for c in calls if jenis(c) == "segments")
    assert len(sg["segments"]) == 4 and galat_segmen(ch, sg["segments"]) == []
    rentang = dict(zip((101, 102, 103, 104), waktu_segmen(ch, sg["segments"], 137.0)))

    # --- frame: multipart, meta cocok dengan berkas, waktu di dalam segmen, sisi <= 1024 (ADR-0016)
    fr = [c for c in calls if jenis(c) == "frames"]
    for c in fr:
        sid = int(c["path"].split("/")[-2])
        mp = c["multipart"]
        assert c["contentType"].startswith("multipart/form-data")
        assert 1 <= len(mp["frames"]) <= 5 and len(mp["meta"]) == len(mp["frames"])
        assert [m["fileName"] for m in mp["meta"]] == [f["fileName"] for f in mp["frames"]]
        assert [m["code"] for m in mp["meta"]] == [f"F{i:03d}" for i in range(1, len(mp["meta"]) + 1)]
        a, b = rentang[sid]
        for m, f in zip(mp["meta"], mp["frames"]):
            assert set(m) == {"code", "tAbsSec", "fileName", "width", "height"}
            assert a <= m["tAbsSec"] < b
            assert f["contentType"] == "image/jpeg" and f["bytes"][:2] == b"\xff\xd8"
            assert max(m["width"], m["height"]) <= 1024

    # --- QG: segmen 3 gagal (JSON terpotong nyata), lainnya 3 slot OK
    qg = {int(c["path"].split("/")[-2]): c["json"] for c in calls if jenis(c) == "qg"}
    assert sorted(qg) == [101, 102, 103, 104]
    for sid, r in qg.items():
        assert set(r) == {"modelRun", "rawText", "parseStatus", "slots"}
        assert set(r["modelRun"]) == MODEL_RUN_KEYS and r["modelRun"]["mode"] == "mock"
        assert r["modelRun"]["task"] == "QG" and r["modelRun"]["frames"]["maxSide"] == 1024
        fc = r["modelRun"]["extra"]["frameConfig"]   # LV-011: konfigurasi frame tercatat di ModelRun QG
        assert fc["maxFrames"] == 5 and fc["cropBands"] is True and fc["cropThreshold"] == 30
        sel = r["modelRun"]["extra"]["frameSelection"]
        assert sel["selected"] == r["modelRun"]["frames"]["count"] <= sel["afterDedup"] <= sel["candidates"]
        assert [s["slotIndex"] for s in r["slots"]] == [1, 2, 3]
        if sid == 103:
            assert r["parseStatus"] == "failed"
            assert r["rawText"] == TERPOTONG_FILE.read_text(encoding="utf-8")
            assert [s["status"] for s in r["slots"]] == ["GENERATION_FAILED"] * 3
        else:
            assert r["parseStatus"] == "parsed"
            assert [s["status"] for s in r["slots"]] == ["OK"] * 3
            for s in r["slots"]:
                assert sorted(s["question"]["options"]) == ["A", "B", "C", "D"]
                assert set(s["question"]["evidenceIds"]) <= {x["code"] for x in ch} | {"F001"}
    assert sum(s["status"] == "OK" for s in fb.slots.values()) == 9
    assert len(fb.slots) == 12

    # --- AE: satu per slot OK, pengecoh = opsi selain kunci
    ae = [c for c in calls if jenis(c) == "ae"]
    assert len(ae) == 9
    for c in ae:
        slot = fb.slots[int(c["path"].split("/")[-2])]
        assert slot["status"] == "OK"
        r = c["json"]
        assert set(r) == {"modelRun", "rawText", "parseStatus", "explanation", "failureReason"}
        assert r["parseStatus"] == "parsed" and r["failureReason"] is None
        assert r["modelRun"]["task"] == "AE" and r["modelRun"]["mode"] == "mock"
        e = r["explanation"]
        kunci = slot["question"]["answerKey"]
        assert sorted(d["optionId"] for d in e["distractorExplanations"]) == sorted({"A", "B", "C", "D"} - {kunci})
        assert e["status"] == "ok" and e["principle"] and e["steps"] and e["conclusion"]

    for k in ("transcript", "segments"):
        mr = next(c["json"]["modelRun"] for c in calls if jenis(c) == k)
        assert set(mr) == MODEL_RUN_KEYS and mr["mode"] == "mock"
    assert not any(jenis(c) == "fail" for c in calls)


def test_segmen_ditolak_422_lapor_fail(tmp_path):
    with FakeBackend(VIDEO_UJI, TOKEN, segments_422=True) as fb:
        kode = buat_runner(fb, tmp_path).run(once=True)
    assert kode == 1
    jenis_calls = [jenis(c) for c in fb.calls]
    assert "complete" not in jenis_calls and jenis_calls[-1] == "fail"
    body = fb.calls[-1]["json"]
    assert body["stage"] == "SEGMENTING" and "INVALID_SEGMENTS" in body["message"]


def test_token_salah_berhenti(tmp_path):
    with FakeBackend(VIDEO_UJI, "token-lain") as fb:
        kode = buat_runner(fb, tmp_path).run(once=True)
    assert kode == 2 and [jenis(c) for c in fb.calls] == ["claim"]


def test_mode_model_tanpa_gpu_menolak_klaim(tmp_path, monkeypatch):
    """WORKER_MODE=model di mesin tanpa paket model/CUDA: preflight gagal SEBELUM klaim (kode 2)."""
    from qg_worker.model import loader as L
    monkeypatch.setattr(L, "_loader", None)
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path, WORKER_MODE="model").run(once=True)
    assert kode == 2 and fb.calls == []


def _cek_asr_nyata_e2e(fb, kode, n_potongan=None):
    assert kode == 0
    calls = fb.calls
    assert not any(jenis(c) == "fail" for c in calls) and jenis(calls[-1]) == "complete"
    tr = next(c["json"] for c in calls if jenis(c) == "transcript")
    mr = tr["modelRun"]
    assert set(mr) == MODEL_RUN_KEYS and mr["task"] == "ASR" and mr["mode"] == "model"
    assert mr["extra"]["implementation"] == "faster_whisper"
    ch = tr["chunks"]
    if n_potongan is not None:
        assert len(ch) == n_potongan
    assert [c["code"] for c in ch] == [f"T{i:03d}" for i in range(1, len(ch) + 1)]
    for a, b in zip(ch, ch[1:]):
        assert a["endSec"] <= b["startSec"]
    assert all(0 <= c["startSec"] < c["endSec"] <= 137.0 and c["text"].strip() for c in ch)
    sg = next(c["json"] for c in calls if jenis(c) == "segments")
    assert galat_segmen(ch, sg["segments"]) == [] and sg["modelRun"]["mode"] == "mock"
    qg = [c["json"] for c in calls if jenis(c) == "qg"]
    assert qg and all(r["modelRun"]["mode"] == "mock" for r in qg)
    return tr, sg, qg


def test_asr_faster_whisper_palsu_qg_tiruan(tmp_path, monkeypatch):
    """TRANSCRIBER=faster_whisper (model Whisper palsu) + tahap lain tiruan: alur lengkap tanpa unduh model."""
    from types import SimpleNamespace as NS
    from qg_worker.stages import asr

    class Palsu:
        def transcribe(self, path, **kw):
            segs = [NS(start=i * 10.0, end=i * 10.0 + 9.5, text=f"kalimat {i}") for i in range(13)]
            return iter(segs), NS(language="id", language_probability=1.0, duration=137.0, duration_after_vad=120)
    monkeypatch.setattr(asr, "muat_whisper", lambda *a: Palsu())
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path, TRANSCRIBER="faster_whisper").run(once=True)
    _cek_asr_nyata_e2e(fb, kode, n_potongan=13)


@pytest.mark.slow
def test_asr_faster_whisper_nyata_qg_tiruan(tmp_path):
    """RUN_SLOW=1: faster-whisper small CPU sungguhan + segmen/QG/AE tiruan terhadap backend palsu."""
    import json
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path, TRANSCRIBER="faster_whisper").run(once=True)
    tr, sg, qg = _cek_asr_nyata_e2e(fb, kode)
    ringkas = {"chunks": len(tr["chunks"]), "segments": len(sg["segments"]),
               "qgParse": [r["parseStatus"] for r in qg], "okSlots": sum(s["status"] == "OK" for s in fb.slots.values()),
               "asrMs": tr["modelRun"]["durationMs"],
               "frames": [r["modelRun"]["extra"]["frameSelection"] for r in qg]}
    print("\nRINGKASAN_E2E_ASR " + json.dumps(ringkas, ensure_ascii=False))
