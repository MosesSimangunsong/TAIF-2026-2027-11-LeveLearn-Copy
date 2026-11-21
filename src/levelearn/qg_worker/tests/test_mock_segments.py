import pytest

from qg_worker.config import Config
from qg_worker.stages.frames import jadwal_frame
from qg_worker.stages.mock import bagi_segmen, buat_potongan, segmen_gagal

from kontrak import galat_segmen


@pytest.mark.parametrize("durasi", [0.5, 4.0, 14.9, 15.0, 16.0, 19.0, 30.0, 61.3, 137.0, 1450.2])
def test_potongan_menutup_durasi(durasi):
    ch = buat_potongan(durasi, 15.0)
    assert ch[0]["startSec"] == 0 and ch[-1]["endSec"] == round(durasi, 2)
    assert [c["code"] for c in ch] == [f"T{i:03d}" for i in range(1, len(ch) + 1)]
    for a, b in zip(ch, ch[1:]):
        assert a["endSec"] == b["startSec"]
    for c in ch:
        assert 0 <= c["startSec"] < c["endSec"] <= durasi
        assert c["text"].startswith("[tiruan]")


def test_ekor_pendek_digabung():
    ch = buat_potongan(137.0, 15.0)   # video uji: 9 potongan, terakhir 120–137
    assert len(ch) == 9 and ch[-1]["startSec"] == 120.0


@pytest.mark.parametrize("n_potongan,harap", [(1, 1), (2, 1), (3, 1), (4, 2), (5, 2), (7, 3), (8, 4), (9, 4),
                                              (97, 4)])
def test_bagi_segmen_aturan_kontrak(n_potongan, harap):
    ch = [{"code": f"T{i:03d}", "startSec": i * 15.0, "endSec": (i + 1) * 15.0, "text": "x"}
          for i in range(1, n_potongan + 1)]
    seg = bagi_segmen(ch, 4)
    assert len(seg) == harap
    assert galat_segmen(ch, seg) == []
    assert all(s["topic"] for s in seg)


def test_bagi_segmen_video_uji():
    ch = buat_potongan(137.0)
    seg = bagi_segmen(ch, 4)
    assert [(s["startChunk"], s["endChunk"]) for s in seg] == [("T001", "T003"), ("T004", "T005"),
                                                               ("T006", "T007"), ("T008", "T009")]


def test_bagi_segmen_kosong():
    with pytest.raises(ValueError):
        bagi_segmen([], 4)


def test_segmen_gagal():
    assert segmen_gagal(3, 4) == 3
    assert segmen_gagal(3, 2) == 2
    assert segmen_gagal(3, 1) is None   # video pendek: tetap ada slot OK
    assert segmen_gagal(0, 4) is None


@pytest.mark.parametrize("a,b,interval,maks", [(0, 45, 10, 8), (0, 200, 10, 8), (120, 137, 10, 8),
                                               (5, 5.5, 10, 8), (0, 100, 10, 1)])
def test_jadwal_frame_di_dalam_segmen(a, b, interval, maks):
    w = jadwal_frame(a, b, interval, maks)
    assert 1 <= len(w) <= maks
    assert w == sorted(w) and all(a <= t < b for t in w)


def test_config_dari_env():
    cfg = Config.from_env({"WORKER_MODE": "model", "BACKEND_URL": "http://x:1/", "FRAME_MAX_SIDE": "512"})
    assert cfg.worker_mode == "model" and cfg.backend_url == "http://x:1" and cfg.frame_max_side == 512
    with pytest.raises(ValueError):
        Config.from_env({"WORKER_MODE": "gpu"})
