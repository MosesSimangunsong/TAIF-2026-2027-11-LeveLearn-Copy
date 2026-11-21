"""LV-010: segmentasi Qwen dengan pemuat PALSU: jendela, penyatuan, validasi, percobaan ulang."""
import json

import pytest

from qg_worker import prompt_segmentasi as P
from qg_worker.config import Config
from qg_worker.model import loader as L
from qg_worker.stages.base import JobContext, TahapError
from qg_worker.stages.mock import buat_potongan
from qg_worker.stages.qwen_segmenter import (QwenSegmenter, bagi_jendela, daerah_milik, gabung_usulan,
                                             galat_usulan, segmen_dari_batas, validasi_segmen)

from fake_model import FakeLoader, jawab_segmentasi, kode_potongan
from kontrak import MODEL_RUN_KEYS, galat_segmen

KODE = [f"T{i:03d}" for i in range(1, 10)]


def cfg(**env):
    return Config.from_env({"WORKER_TOKEN": "x", "SEGMENTER": "qwen", "GEN_RETRY_BACKOFF_SEC": "0", **env})


def ctx(c, tmp_path, durasi=90.0):
    return JobContext(job={"id": 1, "videoId": 7, "title": "Reduksi tabel kebenaran"}, cfg=c, video_path=None,
                      work_dir=tmp_path, duration_sec=durasi)


@pytest.fixture
def pasang(monkeypatch):
    """Ganti get_loader dengan FakeLoader. Kembalikan fungsi pembuat (responder opsional)."""
    def buat(c, responder=None):
        fake = FakeLoader(c, responder)
        monkeypatch.setattr(L, "get_loader", lambda _cfg: fake)
        return fake
    return buat


def seg(i, a, b, topic="t"):
    return {"index": i, "start_chunk": a, "end_chunk": b, "topic": topic}


# ------------------------------------------------------------ jendela
def test_bagi_jendela():
    assert bagi_jendela(9, 120, 20) == [(0, 9)]
    assert bagi_jendela(9, 4, 1) == [(0, 4), (3, 7), (6, 9)]
    assert bagi_jendela(10, 4, 0) == [(0, 4), (4, 8), (8, 10)]
    assert bagi_jendela(0, 4, 1) == []
    j = bagi_jendela(500, 120, 20)
    assert j[0] == (0, 120) and j[-1][1] == 500 and all(b - a <= 120 for a, b in j)
    assert all(a1 == b0 - 20 for (_, b0), (a1, _) in zip(j, j[1:]))
    with pytest.raises(ValueError):
        bagi_jendela(10, 4, 4)


def test_daerah_milik_membagi_tumpang_tindih_di_tengah():
    j = bagi_jendela(9, 4, 2)      # (0,4),(2,6),(4,8),(6,9)
    assert j == [(0, 4), (2, 6), (4, 8), (6, 9)]
    assert daerah_milik(j, 9) == [(0, 3), (3, 5), (5, 7), (7, 9)]


# ------------------------------------------------------------ validasi usulan jendela
def test_usulan_valid():
    norm, err = galat_usulan({"segments": [seg(1, "T001", "T004"), seg(2, "T005", "T009")]}, KODE)
    assert err == [] and [(s["start"], s["end"]) for s in norm] == [(0, 3), (4, 8)]


@pytest.mark.parametrize("segs,kata", [
    ([seg(1, "T001", "T004"), seg(2, "T005", "T099")], "tidak dikenal"),        # ID tidak dikenal
    ([seg(1, "T001", "T004"), seg(2, "T009", "T005")], "sesudah end_chunk"),    # urutan terbalik
    ([seg(1, "T001", "T004"), seg(2, "T006", "T009")], "terlewat"),             # potongan terlewat
    ([seg(1, "T001", "T005"), seg(2, "T005", "T009")], "ganda"),                # potongan ganda
    ([seg(1, "T002", "T009")], "dimulai di T001"),
    ([seg(1, "T001", "T008")], "berakhir di T009"),
    ([seg(1, "T001", "T004"), seg(3, "T005", "T009")], "index"),
    ([seg(1, "T001", "T004", ""), seg(2, "T005", "T009")], "topic kosong"),
])
def test_usulan_tidak_valid(segs, kata):
    _, err = galat_usulan({"segments": segs}, KODE)
    assert err and any(kata in e for e in err), err


def test_usulan_bentuk_salah_dan_batas_ukuran():
    assert galat_usulan([], KODE)[1] == ["respons bukan objek JSON"]
    assert "segments" in galat_usulan({"segmen": []}, KODE)[1][0]
    _, err = galat_usulan({"segments": [seg(1, "T001", "T001"), seg(2, "T002", "T009")]}, KODE, min_potongan=2)
    assert any("minimal 2" in e for e in err)
    _, err = galat_usulan({"segments": [seg(1, "T001", "T002"), seg(2, "T003", "T009")]}, KODE, maks_potongan=5)
    assert any("maksimal 5" in e for e in err)


# ------------------------------------------------------------ validasi akhir (aturan kontrak)
def _hasil(*pasangan):
    return [{"index": i, "startChunk": a, "endChunk": b, "topic": "x"} for i, (a, b) in enumerate(pasangan, 1)]


def test_validasi_segmen_akhir():
    chunks = buat_potongan(90, 10)
    assert validasi_segmen(chunks, _hasil(("T001", "T004"), ("T005", "T009")), 90) == []
    assert "tidak dikenal" in validasi_segmen(chunks, _hasil(("T001", "T004"), ("T005", "T010")))[0]
    assert "startChunk > endChunk" in validasi_segmen(chunks, _hasil(("T001", "T004"), ("T009", "T005")))[0]
    assert "terlewat" in validasi_segmen(chunks, _hasil(("T001", "T004"), ("T006", "T009")))[0]
    assert "ganda" in validasi_segmen(chunks, _hasil(("T001", "T005"), ("T005", "T009")))[0]
    assert "di luar durasi" in validasi_segmen(chunks, _hasil(("T001", "T009")), durasi=60)[0]
    assert validasi_segmen([], _hasil(("T001", "T001"))) == ["tidak ada potongan transkrip"]
    # setara dengan validator sisi uji (salinan aturan backend)
    for segs in (_hasil(("T001", "T004"), ("T005", "T009")), _hasil(("T001", "T004"), ("T006", "T009"))):
        assert (validasi_segmen(chunks, segs) == []) == (galat_segmen(chunks, segs) == [])


# ------------------------------------------------------------ penyatuan
def test_gabung_usulan_buang_duplikat_dan_artefak_awal_jendela():
    j = [(0, 4), (3, 7), (6, 9)]           # milik: [0,3) [3,6) [6,9)
    usulan = [
        [{"start": 0, "end": 1, "topic": "A"}, {"start": 2, "end": 3, "topic": "B"}],    # batas 2
        [{"start": 0, "end": 1, "topic": "x"}, {"start": 2, "end": 3, "topic": "C"}],    # 3 = awal jendela (artefak), 5
        [{"start": 0, "end": 0, "topic": "y"}, {"start": 1, "end": 2, "topic": "D"}],    # 6 = artefak, 7
    ]
    batas, topik, info = gabung_usulan(9, j, usulan)
    assert batas == [0, 2, 5, 7] and topik == {0: "A", 2: "B", 5: "C", 7: "D"}
    assert info["droppedBoundaries"] == 2
    segs = segmen_dari_batas(buat_potongan(90, 10), batas, topik)
    assert [(s["startChunk"], s["endChunk"]) for s in segs] == [("T001", "T002"), ("T003", "T005"), ("T006", "T007"),
                                                               ("T008", "T009")]


def test_gabung_usulan_batas_di_daerah_tetangga_dibuang():
    j = [(0, 6), (4, 9)]                   # tumpang tindih [4,6), potong di 5
    usulan = [[{"start": 0, "end": 3, "topic": "A"}, {"start": 4, "end": 5, "topic": "B"}],   # batas 4 (milik w1)
              [{"start": 0, "end": 0, "topic": "x"}, {"start": 1, "end": 4, "topic": "C"}]]   # batas 5 (milik w2)
    batas, topik, _ = gabung_usulan(9, j, usulan)
    assert batas == [0, 4, 5]
    batas, _, info = gabung_usulan(9, j, usulan, min_potongan=2)   # [4,5) terlalu pendek -> gabung ke sebelumnya
    assert batas == [0, 5] and info["mergedShortSegments"] == 1


# ------------------------------------------------------------ tahap
def test_satu_jendela_model_dasar(pasang, tmp_path):
    c = cfg()
    fake = pasang(c)
    chunks = buat_potongan(90, 10)
    out = QwenSegmenter(c).segment(ctx(c, tmp_path), chunks)
    assert [(s["startChunk"], s["endChunk"]) for s in out.segments] == [("T001", "T004"), ("T005", "T008"),
                                                                        ("T009", "T009")]
    assert out.segments[0]["topic"] == "Subtopik T001" and galat_segmen(chunks, out.segments) == []
    (call,) = fake.calls
    assert call["task"] == "SEGMENTATION" and call["use_adapter"] is False and call["images"] is None
    teks = call["messages"][1]["content"][0]["text"]
    assert "T001 [0.0–10.0]" in teks and "Segmen pertama dimulai di T001" in teks and "berakhir di T009" in teks
    assert call["messages"][0]["content"][0]["text"] == P.SYSTEM
    r = out.model_run
    assert set(r) == MODEL_RUN_KEYS and r["task"] == "SEGMENTATION" and r["mode"] == "model"
    assert r["promptVersion"] == "seg-0.1" and r["adapter"] is None and r["inputMode"] == "T"
    assert r["generation"]["do_sample"] is False and r["generation"]["enable_thinking"] is False
    ex = r["extra"]
    assert ex["callCount"] == 1 and ex["calls"][0]["rawText"].endswith("<|im_end|>") and ex["baseModelOnly"]
    assert ex["windows"] == [["T001", "T009"]] and ex["adapterUsed"] is False
    assert (tmp_path / "model_raw" / "seg_w01_a1.raw.txt").is_file()


def test_jendela_bertumpang_tindih_disatukan(pasang, tmp_path):
    c = cfg(SEG_WINDOW_CHUNKS="6", SEG_WINDOW_OVERLAP="2")
    fake = pasang(c, lambda t, m, i: jawab_segmentasi(m, ukuran=3))
    chunks = buat_potongan(200, 10)                       # 20 potongan -> jendela (0,6) (4,10) (8,14) (12,18) (16,20)
    out = QwenSegmenter(c).segment(ctx(c, tmp_path, 200), chunks)
    assert len(fake.calls) == 5
    assert [kode_potongan(x["messages"])[0] for x in fake.calls] == ["T001", "T005", "T009", "T013", "T017"]
    assert "bagian 2 dari 5" in fake.calls[1]["messages"][1]["content"][0]["text"]
    assert galat_segmen(chunks, out.segments) == []
    assert out.model_run["extra"]["windows"][1] == ["T005", "T010"]
    assert out.model_run["extra"]["droppedBoundaries"] > 0
    # setiap batas berasal dari jendela pemiliknya (bukan artefak awal jendela T005/T009/T013/T017)
    awal = [s["startChunk"] for s in out.segments]
    assert awal[0] == "T001" and not {"T005", "T009", "T013", "T017"} & set(awal[1:])


def test_usulan_tidak_valid_diulang_dengan_umpan_balik(pasang, tmp_path):
    c = cfg()
    jawaban = iter([json.dumps({"segments": [seg(1, "T001", "T004"), seg(2, "T006", "T009")]}), None])

    def responder(task, messages, images):
        j = next(jawaban)
        return j if j is not None else jawab_segmentasi(messages)
    fake = pasang(c, responder)
    out = QwenSegmenter(c).segment(ctx(c, tmp_path), buat_potongan(90, 10))
    assert len(fake.calls) == 2 and len(out.segments) == 3
    ulang = fake.calls[1]["messages"]
    assert [m["role"] for m in ulang] == ["system", "user", "assistant", "user"]
    assert "terlewat" in ulang[3]["content"][0]["text"] and "T006" in ulang[2]["content"][0]["text"]
    calls = out.model_run["extra"]["calls"]
    assert [x["attempt"] for x in calls] == [1, 2] and calls[0]["errors"] and calls[1]["errors"] == []


def test_tetap_tidak_valid_gagal_di_segmenting(pasang, tmp_path):
    c = cfg(SEG_MAX_ATTEMPTS="2")
    fake = pasang(c, lambda t, m, i: '{"segments": [{"index": 1, "start_chunk": "T001", "end_chunk": "T003"')
    with pytest.raises(TahapError) as e:
        QwenSegmenter(c).segment(ctx(c, tmp_path), buat_potongan(90, 10))
    assert len(fake.calls) == 2
    assert "tetap tidak valid setelah 2 percobaan" in str(e.value) and "JSON terpotong" in str(e.value)


def test_galat_runtime_dihitung_sebagai_percobaan(pasang, tmp_path):
    c = cfg()
    hasil = iter([RuntimeError("CUDA out of memory"), None])
    fake = pasang(c, lambda t, m, i: next(hasil) or jawab_segmentasi(m))
    out = QwenSegmenter(c).segment(ctx(c, tmp_path), buat_potongan(90, 10))
    assert len(fake.calls) == 2 and fake.calls[0]["messages"] == fake.calls[1]["messages"]
    assert "CUDA out of memory" in out.model_run["extra"]["calls"][0]["errors"][0]


def test_model_error_tidak_diulang(pasang, tmp_path):
    c = cfg()
    fake = pasang(c, lambda t, m, i: L.ModelError("CUDA tidak tersedia"))
    with pytest.raises(L.ModelError):
        QwenSegmenter(c).segment(ctx(c, tmp_path), buat_potongan(90, 10))
    assert len(fake.calls) == 1


def test_batas_ukuran_masuk_prompt():
    pesan = P.susun_pesan(buat_potongan(30, 10), min_potongan=2, maks_potongan=8)
    assert "berisi 2 sampai 8 potongan" in pesan[1]["content"][0]["text"]
    assert "sebagian dari transkrip" not in pesan[1]["content"][0]["text"]


def test_preflight_memakai_pemuat(pasang):
    c = cfg(MODEL_PRELOAD="false")
    fake = pasang(c)
    QwenSegmenter(c).preflight()
    assert fake.siapkan_calls == [False]
