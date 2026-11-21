"""Ujung-ke-ujung terhadap backend palsu:
- job ALL dengan SEGMENTER/QG/AE=qwen memakai pemuat PALSU (tanpa torch/GPU);
- job SEGMENT (ADR-0017 §7.3) dengan tahap mock dan dengan tahap qwen palsu.
"""
import io
import shutil

import pytest

from qg_worker.config import Config
from qg_worker.model import loader as L
from qg_worker.runner import Runner

from conftest import VIDEO_UJI
from fake_backend import FakeBackend
from fake_model import FakeLoader
from kontrak import JOB_STAGES, MODEL_RUN_KEYS, galat_segmen

TOKEN = "rahasia-uji"
ADA_VIDEO = VIDEO_UJI.is_file() and shutil.which("ffmpeg") and shutil.which("ffprobe")
QWEN = {"SEGMENTER": "qwen", "QG": "qwen", "AE": "qwen"}


def buat_runner(fb, tmp_path, **env):
    e = {"BACKEND_URL": fb.url, "WORKER_TOKEN": TOKEN, "WORKER_ID": "uji-01", "WORKER_MODE": "mock",
         "POLL_INTERVAL_SEC": "0", "HEARTBEAT_INTERVAL_SEC": "0", "MAX_RETRIES": "0", "GEN_RETRY_BACKOFF_SEC": "0",
         "WORK_DIR": str(tmp_path / "work"), "KEEP_WORK_FILES": "true"}
    e.update(env)
    return Runner(Config.from_env(e), sleep=lambda s: None)


def jenis(call):
    p = call["path"]
    for k in ("claim", "heartbeat", "video", "transcript", "frames", "qg", "ae", "complete", "fail", "context"):
        if p.endswith("/" + k):
            return k
    if p.endswith("/segments"):
        return "segments"
    if "/frames/" in p and call["method"] == "GET":
        return "frame"
    return p


@pytest.fixture
def fake_loader(monkeypatch):
    dibuat = {}

    def buat(cfg):
        if "x" not in dibuat:
            dibuat["x"] = FakeLoader(cfg)
        return dibuat["x"]
    monkeypatch.setattr(L, "get_loader", buat)
    return dibuat


def jpeg(warna) -> bytes:
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", (96, 54), warna).save(b, "JPEG")
    return b.getvalue()


KONTEKS = {
    "segment": {"id": 102, "index": 2, "startSec": 60.0, "endSec": 105.0},
    "chunks": [{"code": f"T{i:03d}", "startSec": 15.0 * (i - 1), "endSec": 15.0 * i,
                "text": f"potongan {i}: dosen mereduksi tabel kebenaran"} for i in range(5, 8)],
    "frames": [{"id": 91, "code": "F001", "tAbsSec": 62.5, "width": 96, "height": 54, "bytes": jpeg((200, 30, 30))},
               {"id": 92, "code": "F002", "tAbsSec": 92.5, "width": 96, "height": 54, "bytes": jpeg((30, 200, 30))}],
}


# ------------------------------------------------------------ ALL + qwen palsu
@pytest.mark.skipif(not ADA_VIDEO, reason="butuh video pilot dan ffmpeg/ffprobe")
def test_all_qwen_palsu_lengkap(tmp_path, fake_loader):
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path, **QWEN).run(once=True)
    assert kode == 0
    fake = fake_loader["x"]
    assert fake.siapkan_calls == [True, True, True]          # preflight 3 tahap qwen sebelum klaim
    calls = fb.calls
    tanpa_hb = [jenis(c) for c in calls if jenis(c) != "heartbeat"]
    assert tanpa_hb == (["claim", "video", "transcript", "segments"] + ["frames"] * 3
                        + (["qg"] + ["ae"] * 3) * 3 + ["complete"])
    hb = [c["json"] for c in calls if jenis(c) == "heartbeat"]
    assert [JOB_STAGES.index(h["stage"]) for h in hb] == sorted(JOB_STAGES.index(h["stage"]) for h in hb)

    tr = next(c["json"] for c in calls if jenis(c) == "transcript")
    sg = next(c["json"] for c in calls if jenis(c) == "segments")
    assert galat_segmen(tr["chunks"], sg["segments"]) == []
    assert [(s["startChunk"], s["endChunk"]) for s in sg["segments"]] == [("T001", "T004"), ("T005", "T008"),
                                                                          ("T009", "T009")]
    mr = sg["modelRun"]
    assert set(mr) == MODEL_RUN_KEYS and mr["task"] == "SEGMENTATION" and mr["mode"] == "model"
    assert mr["promptVersion"] == "seg-0.1" and mr["adapter"] is None and mr["extra"]["callCount"] == 1

    seg_calls = fake.per_task("SEGMENTATION")
    assert len(seg_calls) == 1 and seg_calls[0]["use_adapter"] is False
    qg_calls, ae_calls = fake.per_task("QG"), fake.per_task("AE")
    assert len(qg_calls) == 3 and len(ae_calls) == 9
    fr = {int(c["path"].split("/")[-2]): len(c["multipart"]["frames"]) for c in calls if jenis(c) == "frames"}
    assert [len(c["images"] or []) for c in qg_calls] == [fr[101], fr[102], fr[103]]

    for c in (c for c in calls if jenis(c) == "qg"):
        r = c["json"]
        assert r["parseStatus"] == "parsed" and r["rawText"].endswith("<|im_end|>")
        assert r["modelRun"]["mode"] == "model" and r["modelRun"]["promptVersion"] == "qg-0.1"
        assert r["modelRun"]["inputMode"] == "V" and r["modelRun"]["extra"]["frameSelection"]["selected"] >= 1
        assert [s["status"] for s in r["slots"]] == ["OK"] * 3
    for c in (c for c in calls if jenis(c) == "ae"):
        r = c["json"]
        assert r["parseStatus"] == "parsed" and r["failureReason"] is None
        assert r["modelRun"]["task"] == "AE" and r["modelRun"]["promptVersion"] == "ae-0.1"
    assert sum(s["status"] == "OK" for s in fb.slots.values()) == 9 and not any(jenis(c) == "fail" for c in calls)


@pytest.mark.skipif(not ADA_VIDEO, reason="butuh video pilot dan ffmpeg/ffprobe")
def test_all_segmentasi_tetap_tidak_valid_fail_segmenting(tmp_path, fake_loader, monkeypatch):
    real = FakeLoader.__init__

    def init(self, cfg, responder=None):
        real(self, cfg, lambda t, m, i: '{"segments": []}')
    monkeypatch.setattr(FakeLoader, "__init__", init)
    with FakeBackend(VIDEO_UJI, TOKEN) as fb:
        kode = buat_runner(fb, tmp_path, SEG_MAX_ATTEMPTS="2", **QWEN).run(once=True)
    assert kode == 1
    j = [jenis(c) for c in fb.calls]
    assert "segments" not in j and "complete" not in j and j[-1] == "fail"
    body = fb.calls[-1]["json"]
    assert body["stage"] == "SEGMENTING" and "setelah 2 percobaan" in body["message"]
    assert len(fake_loader["x"].per_task("SEGMENTATION")) == 2


# ------------------------------------------------------------ SEGMENT
def _cek_segment(fb, kode):
    assert kode == 0
    calls = fb.calls
    j = [jenis(c) for c in calls if jenis(c) != "heartbeat"]
    assert j == ["claim", "context", "frame", "frame", "qg", "ae", "ae", "ae", "complete"]
    assert not {"video", "transcript", "segments", "frames"} & set(j)        # tanpa ASR/segmentasi/frame
    hb = [c["json"]["stage"] for c in calls if jenis(c) == "heartbeat"]
    assert hb[0] == "GENERATING" and set(hb) == {"GENERATING", "VALIDATING"}
    assert jenis(calls[1]) == "heartbeat"                                      # sebelum context
    assert calls[2]["path"] == "/api/worker/jobs/1/segments/102/context"
    assert [c["path"] for c in calls if jenis(c) == "frame"] == ["/api/worker/jobs/1/frames/91",
                                                                 "/api/worker/jobs/1/frames/92"]
    qg = next(c for c in calls if jenis(c) == "qg")
    assert qg["path"] == "/api/worker/jobs/1/segments/102/qg"
    r = qg["json"]
    assert r["parseStatus"] == "parsed" and [s["status"] for s in r["slots"]] == ["OK"] * 3
    for s in r["slots"]:
        assert set(s["question"]["evidenceIds"]) <= {"T005", "T006", "T007", "F001", "F002"}
    assert r["modelRun"]["extra"]["frameSelection"]["selected"] == 2
    ae = [c for c in calls if jenis(c) == "ae"]
    assert [int(c["path"].split("/")[-2]) for c in ae] == [1021, 1022, 1023]
    assert all(c["json"]["parseStatus"] == "parsed" and c["json"]["failureReason"] is None for c in ae)
    return r


def test_segment_mock(tmp_path):
    with FakeBackend(None, TOKEN, scope="SEGMENT", konteks=KONTEKS) as fb:
        kode = buat_runner(fb, tmp_path).run(once=True)
    r = _cek_segment(fb, kode)
    assert r["modelRun"]["mode"] == "mock" and r["modelRun"]["frames"]["count"] == 2
    assert (tmp_path / "work" / "job_1_a1" / "frames" / "seg02" / "F002.jpg").read_bytes() == \
        KONTEKS["frames"][1]["bytes"]


def test_segment_qwen_palsu(tmp_path, fake_loader):
    with FakeBackend(None, TOKEN, scope="SEGMENT", konteks=KONTEKS) as fb:
        kode = buat_runner(fb, tmp_path, **QWEN).run(once=True)
    r = _cek_segment(fb, kode)
    fake = fake_loader["x"]
    assert fake.per_task("SEGMENTATION") == []
    (qg,) = fake.per_task("QG")
    assert len(qg["images"]) == 2 and [im.size for im in qg["images"]] == [(96, 54), (96, 54)]
    teks = qg["messages"][1]["content"]
    assert teks[0]["text"].startswith("Segmen video7_s002 | waktu: detik absolut video | 60–105 dtk")
    assert "Frame F001 | 62.5 dtk" in teks[1]["text"] and "T005 [60.0–75.0]" in teks[-1]["text"]
    assert r["modelRun"]["mode"] == "model" and r["modelRun"]["inputMode"] == "V"
    assert len(fake.per_task("AE")) == 3
    jejak = tmp_path / "work" / "job_1_a1"           # KEEP_WORK_FILES=true: jejak lokal untuk dikirim balik
    assert (jejak / "model_runs" / "qg_seg002.json").is_file() and (jejak / "model_raw" / "qg_seg002.raw.txt").is_file()
    assert len(list((jejak / "model_runs").glob("ae_seg002_slot*.json"))) == 3


def test_segment_konteks_salah_lapor_fail_generating(tmp_path):
    konteks = {**KONTEKS, "chunks": []}
    with FakeBackend(None, TOKEN, scope="SEGMENT", konteks=konteks) as fb:
        kode = buat_runner(fb, tmp_path).run(once=True)
    assert kode == 1
    body = fb.calls[-1]["json"]
    assert jenis(fb.calls[-1]) == "fail" and body["stage"] == "GENERATING" and "tanpa potongan" in body["message"]


def test_qwen_tanpa_paket_model_tidak_klaim(tmp_path, monkeypatch):
    monkeypatch.setattr(L, "_loader", None)
    monkeypatch.setattr(L, "versi_paket", lambda: {p: None for p in L.PAKET})
    with FakeBackend(None, TOKEN, scope="SEGMENT", konteks=KONTEKS) as fb:
        kode = buat_runner(fb, tmp_path, **QWEN).run(once=True)
    assert kode == 2 and fb.calls == []
