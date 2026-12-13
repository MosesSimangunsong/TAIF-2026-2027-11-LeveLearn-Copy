"""LV-010: segmentasi Qwen dengan pemuat PALSU: jendela, penyatuan, validasi, percobaan ulang."""
import json

import pytest

from qg_worker import prompt_segmentasi as P
from qg_worker.config import Config
from qg_worker.model import loader as L
from qg_worker.stages.base import JobContext, TahapError
from qg_worker.stages.mock import buat_potongan
from qg_worker.stages.qwen_segmenter import (QwenSegmenter, bagi_jendela, batasi_durasi, daerah_milik,
                                             gabung_usulan, galat_usulan, pecah_satu_segmen, segmen_dari_batas,
                                             validasi_segmen)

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


# ------------------------------------------------------------ batas durasi segmen (ADR-0020)
def potongan_waktu(panjang: list[float], jeda: list[float] | None = None) -> list[dict]:
    """Potongan berurutan; `jeda[i]` = detik hening tepat SEBELUM potongan ke-i (jeda[0] diabaikan)."""
    jeda = jeda or [0.0] * len(panjang)
    t, hasil = 0.0, []
    for i, (p, j) in enumerate(zip(panjang, jeda)):
        t += j if i else 0.0
        hasil.append({"code": f"T{i + 1:03d}", "startSec": round(t, 2), "endSec": round(t + p, 2), "text": f"k{i}"})
        t += p
    return hasil


def lama_bagian(chunks, awal, akhir, potong):
    batas = [awal] + potong + [akhir + 1]
    return [chunks[b - 1]["endSec"] - chunks[a]["startSec"] for a, b in zip(batas, batas[1:])]


def test_pecah_tidak_perlu_bila_dalam_batas():
    chunks = potongan_waktu([3.0] * 40)                   # 120 dtk
    assert pecah_satu_segmen(chunks, 0, 39, 120.0) == []
    assert pecah_satu_segmen(chunks, 0, 39, 0) == []      # 0 = tanpa batas
    assert pecah_satu_segmen(chunks, 5, 5, 10.0) == []


def test_pecah_menjadi_bagian_rata_dan_tidak_melebihi_batas():
    chunks = potongan_waktu([3.0] * 100)                  # 300 dtk -> 3 bagian ≤ 120
    potong = pecah_satu_segmen(chunks, 0, 99, 120.0)
    assert len(potong) == 2 and potong == sorted(set(potong)) and 0 < potong[0] < potong[1] <= 99
    bagian = lama_bagian(chunks, 0, 99, potong)
    assert max(bagian) <= 120.0 and abs(sum(bagian) - 300.0) < 1e-6


def test_pecah_memilih_jeda_terpanjang_dekat_titik_ideal():
    # 60 potongan @4 dtk = 240 dtk, maks 130 -> 2 bagian, ideal 120 dtk, toleransi 24 dtk
    panjang, jeda = [4.0] * 60, [0.0] * 60
    jeda[28] = 3.0      # potongan ke-28 dimulai ±112+3 dtk: jeda terpanjang di dekat ideal
    jeda[31] = 1.0
    jeda[5] = 9.0       # jeda besar tetapi jauh dari titik ideal: tidak boleh dipilih
    chunks = potongan_waktu(panjang, jeda)
    (p,) = pecah_satu_segmen(chunks, 0, 59, 130.0)
    assert p == 28
    assert lama_bagian(chunks, 0, 59, [p])[0] <= 130.0 and lama_bagian(chunks, 0, 59, [p])[1] <= 130.0


def test_pecah_potongan_tunggal_lebih_panjang_dari_batas_tidak_macet():
    chunks = potongan_waktu([500.0, 5.0, 5.0, 5.0])
    potong = pecah_satu_segmen(chunks, 0, 3, 100.0)       # mustahil dipenuhi: tidak boleh error / macet
    assert all(0 < p <= 3 for p in potong) and potong == sorted(set(potong))


@pytest.mark.parametrize("maks", [60.0, 120.0, 240.0])
def test_pecah_properti_semua_bagian_dalam_batas(maks):
    import random
    rnd = random.Random(7)
    panjang = [rnd.uniform(1.0, 8.0) for _ in range(400)]
    jeda = [rnd.choice([0.0, 0.0, 0.4, 1.5]) for _ in range(400)]
    chunks = potongan_waktu(panjang, jeda)
    potong = pecah_satu_segmen(chunks, 0, 399, maks)
    assert potong == sorted(set(potong)) and all(0 < p <= 399 for p in potong)
    bagian = lama_bagian(chunks, 0, 399, potong)
    assert max(bagian) <= maks + 1e-6, bagian
    assert len(bagian) >= -(-(chunks[-1]["endSec"] - chunks[0]["startSec"]) // maks)   # tidak kurang dari ceil(durasi/maks)


@pytest.mark.parametrize("seed", range(12))
def test_pecah_potongan_panjang_dibanding_batas_tetap_dalam_batas(seed):
    """Regresi: pembagian rata ke ceil(durasi/maks) bagian bisa mustahil bila potongan panjang dibanding batas;
    jalur cadangan harus tetap menjamin batas selama tiap potongan sendiri <= batas."""
    import random
    rnd = random.Random(seed)
    panjang = [rnd.uniform(5.0, 30.0) for _ in range(300)]
    jeda = [rnd.choice([0.0, 0.3, 1.0, 3.0]) for _ in range(300)]
    chunks = potongan_waktu(panjang, jeda)
    for maks in (60.0, 90.0, 240.0):
        potong = pecah_satu_segmen(chunks, 0, 299, maks)
        assert potong == sorted(set(potong)) and all(0 < p <= 299 for p in potong)
        assert max(lama_bagian(chunks, 0, 299, potong)) <= maks + 1e-6, (seed, maks)


def test_batasi_durasi_menamai_bagian_dan_membiarkan_segmen_pendek():
    chunks = potongan_waktu([3.0] * 150)                  # 450 dtk
    batas, topik = [0, 20], {0: "Pendahuluan", 20: "Inti"}     # segmen 1 = 60 dtk, segmen 2 = 390 dtk
    baru, topik_baru, catatan = batasi_durasi(chunks, batas, topik, 150.0)
    assert baru[0] == 0 and baru[1] == 20 and len(baru) == 2 + 2   # segmen 2 -> 3 bagian
    assert topik_baru[0] == "Pendahuluan"
    assert [topik_baru[b] for b in baru[1:]] == [f"Inti (bagian {i}/3)" for i in (1, 2, 3)]
    assert len(catatan) == 1 and catatan[0]["parts"] == 3 and catatan[0]["startChunk"] == "T021"
    assert catatan[0]["durationSec"] == 390.0 and len(catatan[0]["cutBefore"]) == 2
    assert batasi_durasi(chunks, batas, topik, 0)[0] == batas       # 0 = nonaktif


def test_segmen_model_terlalu_panjang_dibelah_kode(pasang, tmp_path):
    c = cfg(SEG_MAX_DURATION_SEC="240")
    pasang(c, lambda t, m, i: jawab_segmentasi(m, ukuran=999))    # model memberi SATU segmen untuk semuanya
    chunks = buat_potongan(600, 10)                        # 60 potongan, 600 dtk
    out = QwenSegmenter(c).segment(ctx(c, tmp_path, 600), chunks)
    assert len(out.segments) == 3 and galat_segmen(chunks, out.segments) == []
    waktu = {k["code"]: k for k in chunks}
    for sg in out.segments:
        assert waktu[sg["endChunk"]]["endSec"] - waktu[sg["startChunk"]]["startSec"] <= 240.0
    assert [sg["topic"] for sg in out.segments] == [f"Subtopik T001 (bagian {i}/3)" for i in (1, 2, 3)]
    ex = out.model_run["extra"]
    assert ex["maxDurationSec"] == 240.0 and ex["segmentCount"] == 3
    assert len(ex["splitByDuration"]) == 1 and ex["splitByDuration"][0]["parts"] == 3
    assert validasi_segmen(chunks, out.segments, 600.0) == []


def test_batas_durasi_nonaktif_membiarkan_segmen_panjang(pasang, tmp_path):
    c = cfg(SEG_MAX_DURATION_SEC="0")
    pasang(c, lambda t, m, i: jawab_segmentasi(m, ukuran=999))
    chunks = buat_potongan(600, 10)
    out = QwenSegmenter(c).segment(ctx(c, tmp_path, 600), chunks)
    assert len(out.segments) == 1 and out.model_run["extra"]["maxDurationSec"] is None
    assert out.model_run["extra"]["splitByDuration"] == []


def test_segmen_model_yang_sudah_pendek_tidak_diubah(pasang, tmp_path):
    c = cfg(SEG_MAX_DURATION_SEC="240")
    pasang(c, lambda t, m, i: jawab_segmentasi(m, ukuran=10))       # 10 potongan @10 dtk = 100 dtk per segmen
    chunks = buat_potongan(600, 10)
    out = QwenSegmenter(c).segment(ctx(c, tmp_path, 600), chunks)
    assert len(out.segments) == 6 and out.model_run["extra"]["splitByDuration"] == []
    assert all("(bagian" not in sg["topic"] for sg in out.segments)
