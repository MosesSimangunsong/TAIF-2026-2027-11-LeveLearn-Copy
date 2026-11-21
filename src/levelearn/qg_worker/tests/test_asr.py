"""LV-009: perapian potongan ASR (model palsu) + satu uji nyata faster-whisper small (RUN_SLOW=1)."""
import json
import shutil
import time
import wave
from types import SimpleNamespace as NS

import pytest

from qg_worker.config import Config
from qg_worker.stages import asr
from qg_worker.stages.base import JobContext, TahapError

from conftest import PILOT_DIR, VIDEO_UJI

ada_media = pytest.mark.skipif(not VIDEO_UJI.is_file() or not shutil.which("ffmpeg"), reason="butuh video pilot+ffmpeg")


def seg(a, b, t):
    return NS(start=a, end=b, text=t)


def test_rapikan_urut_klip_buang_kosong():
    mentah = [seg(10.004, 15.0, " dua "), seg(0.0, 10.5, "satu"), seg(15.0, 16.0, "   "),
              seg(14.0, 20.123, "tiga"), seg(25.0, 30.0, "")]
    ch = asr.rapikan_potongan(mentah, durasi=137.0)
    assert [c["code"] for c in ch] == ["T001", "T002", "T003"]
    assert [c["text"] for c in ch] == ["satu", "dua", "tiga"]
    assert ch[0] == {"code": "T001", "startSec": 0.0, "endSec": 10.5, "text": "satu"}
    assert ch[1]["startSec"] == 10.5                     # tumpang tindih diklip
    assert ch[2]["startSec"] == 15.0 and ch[2]["endSec"] == 20.12
    for a, b in zip(ch, ch[1:]):
        assert a["endSec"] <= b["startSec"]
    assert all(0 <= c["startSec"] < c["endSec"] <= 137.0 for c in ch)


def test_rapikan_potongan_tertelan_digabung_dan_dijepit():
    ch = asr.rapikan_potongan([(0, 10, "a"), (2, 8, "b"), (9.5, 12.7, "c"), (-1, 0.5, "x0")], durasi=12.0)
    # (-1,0.5) dijepit ke (0,0.5) dan diurutkan pertama; (0,10) diklip jadi (0.5,10); (2,8) tertelan -> digabung
    assert [(c["startSec"], c["endSec"], c["text"]) for c in ch] == [(0.0, 0.5, "x0"), (0.5, 10.0, "a b"),
                                                                    (10.0, 12.0, "c")]


def test_rapikan_kosong():
    assert asr.rapikan_potongan([seg(0, 5, " "), seg(5, 6, "")], 10) == []


class FakeWhisper:
    def __init__(self, segmen, info=None):
        self.segmen, self.dipanggil = segmen, None
        self.info = info or NS(language="id", language_probability=0.97, duration=137.0, duration_after_vad=120.5)

    def transcribe(self, path, **kw):
        self.dipanggil = (path, kw)
        return iter(self.segmen), self.info


def ctx_uji(tmp_path, **env):
    cfg = Config.from_env({"WORKER_TOKEN": "x", "TRANSCRIBER": "faster_whisper", **env})
    return JobContext(job={"id": 1}, cfg=cfg, video_path=VIDEO_UJI, work_dir=tmp_path, duration_sec=137.0)


@ada_media
def test_transcribe_dengan_model_palsu(tmp_path, monkeypatch):
    palsu = FakeWhisper([seg(0.0, 9.876, " halo "), seg(9.5, 70.0, "tabel kebenaran"), seg(70, 71, "")])
    dimuat = []
    monkeypatch.setattr(asr, "muat_whisper", lambda *a: dimuat.append(a) or palsu)
    laporan = []
    ctx = ctx_uji(tmp_path, ASR_BEAM_SIZE="3")
    ctx.report = lambda p, m="": laporan.append((p, m))
    out = asr.FasterWhisperTranscriber().transcribe(ctx)

    assert dimuat == [("small", "cpu", "int8")]
    path, kw = palsu.dipanggil
    assert kw == {"language": "id", "vad_filter": True, "beam_size": 3}
    with wave.open(path) as w:                           # FFmpeg -> mono 16 kHz PCM16
        assert (w.getnchannels(), w.getframerate(), w.getsampwidth()) == (1, 16000, 2)
        assert abs(w.getnframes() / 16000 - 137.0) < 0.5
    assert [(c["code"], c["startSec"], c["endSec"]) for c in out.chunks] == [("T001", 0.0, 9.88), ("T002", 9.88, 70.0)]
    assert laporan and 5 <= laporan[0][0] <= 15
    r = out.model_run
    assert r["task"] == "ASR" and r["mode"] == "model" and r["device"] == "cpu" and r["precision"] == "int8"
    assert r["checkpoint"] == "faster-whisper-small" and r["durationMs"] >= 0
    assert r["generation"] == {"language": "id", "beam_size": 3, "vad_filter": True}
    e = r["extra"]
    assert e["implementation"] == "faster_whisper" and e["modelSize"] == "small"
    assert e["packageVersions"]["faster-whisper"] and e["chunks"] == 2 and e["rawSegments"] == 3


@ada_media
def test_tanpa_ucapan_gagal_dengan_pesan_jelas(tmp_path, monkeypatch):
    monkeypatch.setattr(asr, "muat_whisper", lambda *a: FakeWhisper([seg(0, 3, "  ")]))
    with pytest.raises(TahapError, match="Tidak ada ucapan yang terdeteksi"):
        asr.FasterWhisperTranscriber().transcribe(ctx_uji(tmp_path))


def test_preflight_paket_ada():
    asr.FasterWhisperTranscriber().preflight()   # faster-whisper terpasang di venv worker


@pytest.mark.slow
@ada_media
def test_asr_nyata_small_cpu_pilot(tmp_path):
    """Satu kali jalan nyata (unduh ~0,5 GB bila belum ada). RUN_SLOW=1 pytest ... -s untuk melihat ringkasan."""
    t0 = time.perf_counter()
    out = asr.FasterWhisperTranscriber().transcribe(ctx_uji(tmp_path))
    detik = time.perf_counter() - t0
    ch = out.chunks
    assert ch and [c["code"] for c in ch] == [f"T{i:03d}" for i in range(1, len(ch) + 1)]
    for c in ch:
        assert 0 <= c["startSec"] < c["endSec"] <= 137.0 and c["text"].strip()
    for a, b in zip(ch, ch[1:]):
        assert a["endSec"] <= b["startSec"]
    riset = json.loads((PILOT_DIR / "transkrip.json").read_text(encoding="utf-8"))["segmen"]
    ringkas = {"chunks": len(ch), "first2": ch[:2], "last": ch[-1], "runtimeSec": round(detik, 1),
               "modelRun": out.model_run, "researchChunks": len(riset), "researchFirst2": riset[:2]}
    print("\nRINGKASAN_ASR " + json.dumps(ringkas, ensure_ascii=False, indent=1))
    (tmp_path / "ringkasan_asr.json").write_text(json.dumps(ringkas, ensure_ascii=False, indent=1), encoding="utf-8")
