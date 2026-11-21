"""LV-011: potong pita, dedup dHash, pilih merata, kesetaraan dengan cek_sampel.muat_gambar, frame pilot."""
import ast
import shutil
from pathlib import Path

import pytest
from PIL import Image, ImageDraw

from qg_worker import research
from qg_worker.config import Config
from qg_worker.stages.base import JobContext, Segment
from qg_worker.stages.frames import (FfmpegFrameExtractor, buang_mirip, dhash, hamming, jadwal_kandidat,
                                     konfigurasi_frame, muat_gambar, pilih_dari_gambar, pilih_merata, potong_pita)

from conftest import PILOT_DIR, SCRIPTS_RISET, VIDEO_UJI

FRAMES_PILOT = sorted((PILOT_DIR / "frames").glob("frame_*.jpg"))
ada_pilot = pytest.mark.skipif(len(FRAMES_PILOT) != 27, reason="frame pilot tidak ada")


def cfg(**env):
    return Config.from_env({"WORKER_TOKEN": "x", **env})


def slide(w=1920, h=1080, pita=0, teks="p -> q", geser=0):
    """Gambar sintetis: latar terang + kotak/tulisan, opsional pita hitam atas-bawah."""
    img = Image.new("RGB", (w, h), (0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rectangle([0, pita, w - 1, h - 1 - pita], fill=(235, 235, 230))
    d.rectangle([200 + geser, pita + 100, 900 + geser, pita + 400], fill=(30, 60, 160))
    d.text((300, pita + 500), teks, fill=(0, 0, 0))
    return img


def test_potong_pita_banded_vs_tanpa_pita():
    assert potong_pita(slide(pita=162)).size == (1920, 1080 - 2 * 162)
    assert potong_pita(slide(pita=0)).size == (1920, 1080)
    hitam = Image.new("RGB", (64, 48))
    assert potong_pita(hitam).size == (64, 48)       # tanpa piksel terang: tidak dipotong


def test_muat_gambar_potong_lalu_perkecil(tmp_path):
    p = tmp_path / "a.jpg"
    slide(pita=162).save(p, quality=95)
    assert muat_gambar(p, 1024, potong=True).size == (1024, round(756 * 1024 / 1920))
    assert muat_gambar(p, 1024, potong=False).size == (1024, 576)
    assert muat_gambar(p, 4000, potong=False).size == (1920, 1080)   # tidak diperbesar


def test_dhash_duplikat_dan_berbeda():
    a, a2 = slide(), slide()
    a2.putpixel((5, 5), (240, 240, 240))
    b = slide(geser=700, teks="q v r")
    assert hamming(dhash(a), dhash(a2)) <= 1
    assert hamming(dhash(a), dhash(b)) > 5
    assert dhash(slide(pita=162).crop((0, 162, 1920, 918))) == dhash(potong_pita(slide(pita=162)))


def test_buang_mirip_pertahankan_yang_pertama():
    h = [0b0, 0b1, 0b11, 0xFFFF, 0xFFFF, 0xFFFE, 0]
    assert buang_mirip(h, 2) == [0, 3, 6]
    assert buang_mirip(h, -1) == list(range(7))      # dedup mati
    assert buang_mirip([], 5) == []


def test_pilih_merata_sama_dengan_riset():
    xs = list(range(27))
    assert pilih_merata(xs, 5) == [0, 6, 13, 20, 26] == research.pilih_frame(xs, 5)  # F001,F007,F014,F021,F027
    assert pilih_merata(xs[:3], 5) == [0, 1, 2]
    assert pilih_merata(xs, 1) == [0]


def test_jadwal_kandidat_di_dalam_segmen():
    t = jadwal_kandidat(250.0, 387.0, 5)
    assert t[0] == 252.5 and t[-1] < 387.0 and len(t) == 27
    assert jadwal_kandidat(10.0, 11.0, 5) == [10.5]
    assert jadwal_kandidat(5.0, 5.0, 5) == []


def test_pilih_dari_gambar_sintetis(tmp_path):
    """Deretan: 3 duplikat A (berpita), 2 duplikat B, 1 C -> dedup 3 -> semuanya terpilih (N=5)."""
    gambar = [slide(pita=162)] * 3 + [slide(geser=700, teks="B")] * 2 + [slide(geser=350, pita=100, teks="C")]
    paths = []
    for i, g in enumerate(gambar):
        paths.append(tmp_path / f"c{i}.jpg")
        g.save(paths[-1], quality=95)
    idx, info = pilih_dari_gambar(paths, cfg(FRAME_DEDUP_HAMMING="0"))
    assert idx == [0, 3, 5]
    assert info == {"candidates": 6, "afterDedup": 3, "selected": 3, "selectedCandidateIdx": [0, 3, 5]}
    assert pilih_dari_gambar(paths, cfg(FRAME_DEDUP_HAMMING="5"))[0] == [0, 3, 5]
    idx2, _ = pilih_dari_gambar(paths, cfg(FRAME_DEDUP_HAMMING="-1", MAX_FRAMES_PER_SEGMENT="2"))
    assert idx2 == [0, 5]                             # tanpa dedup: pertama & terakhir


def _muat_gambar_riset():
    """Ambil `AMBANG_PITA` + `muat_gambar` dari cek_sampel.py apa adanya (modulnya mengimpor torch)."""
    src = (SCRIPTS_RISET / "cek_sampel.py").read_text(encoding="utf-8")
    pohon = ast.parse(src)
    simpul = [n for n in pohon.body if (isinstance(n, ast.FunctionDef) and n.name == "muat_gambar")
              or (isinstance(n, ast.Assign) and any(getattr(t, "id", "") == "AMBANG_PITA" for t in n.targets))]
    assert len(simpul) == 2, "muat_gambar/AMBANG_PITA tidak ditemukan di cek_sampel.py"
    ns = {"Image": Image}
    exec(compile(ast.Module(body=simpul, type_ignores=[]), "cek_sampel.py", "exec"), ns)
    return ns["muat_gambar"], ns["AMBANG_PITA"]


@ada_pilot
@pytest.mark.parametrize("max_side,potong", [(1024, True), (768, True), (512, False)])
def test_setara_cek_sampel_pada_frame_pilot(max_side, potong):
    riset, ambang = _muat_gambar_riset()
    assert ambang == Config().frame_crop_threshold == 30
    for p in FRAMES_PILOT[:3] + FRAMES_PILOT[13:14] + FRAMES_PILOT[-1:]:
        a, b = riset(p, max_side, potong), muat_gambar(p, max_side, potong, 30)
        assert a.size == b.size and a.tobytes() == b.tobytes(), p.name


@ada_pilot
def test_pilot_pita_dan_pilihan():
    """F001 tanpa pita atas/bawah; F002–F027 berpita ~162 px atas/bawah (ADR-0016)."""
    assert muat_gambar(FRAMES_PILOT[0], 0, True).size[1] == Image.open(FRAMES_PILOT[0]).size[1]
    w, h = Image.open(FRAMES_PILOT[1]).size
    assert muat_gambar(FRAMES_PILOT[1], 0, True).size[1] <= h - 2 * 150
    # bawaan (FRAME_DEDUP_HAMMING=-1, dedup mati) = pilihan riset pilot_02 (F001, F007, F014, F021, F027)
    idx, info = pilih_dari_gambar(FRAMES_PILOT, cfg())
    assert info["afterDedup"] == 27 and [f"F{i + 1:03d}" for i in idx] == ["F001", "F007", "F014", "F021", "F027"]
    # ambang 0: hanya hash identik dibuang; progres coretan slide tetap terwakili
    idx, info = pilih_dari_gambar(FRAMES_PILOT, cfg(FRAME_DEDUP_HAMMING="0"))
    assert info["afterDedup"] == 14 and [f"F{i + 1:03d}" for i in idx] == ["F001", "F009", "F014", "F022", "F027"]
    # ambang longgar meruntuhkan satu slide yang dicoret bertahap (alasan bawaan = 0)
    assert pilih_dari_gambar(FRAMES_PILOT, cfg(FRAME_DEDUP_HAMMING="5"))[1]["afterDedup"] == 2
    print("\nPILOT_DEDUP", info, [f"F{i + 1:03d}" for i in idx])


@pytest.mark.skipif(not VIDEO_UJI.is_file() or not shutil.which("ffmpeg"), reason="butuh video pilot+ffmpeg")
def test_ekstraksi_ffmpeg_segmen(tmp_path):
    c = cfg()
    seg = Segment(id=1, index=2, start_sec=30.0, end_sec=100.0)
    ctx = JobContext(job={"id": 1}, cfg=c, video_path=VIDEO_UJI, work_dir=tmp_path, duration_sec=137.0)
    frames = FfmpegFrameExtractor().extract(ctx, seg)
    assert 1 <= len(frames) <= 5
    assert [f.code for f in frames] == [f"F{i:03d}" for i in range(1, len(frames) + 1)]
    assert [f.t_abs for f in frames] == sorted(f.t_abs for f in frames)
    assert all(30.0 <= f.t_abs < 100.0 for f in frames)
    for f in frames:
        with Image.open(f.path) as im:
            assert im.size == (f.width, f.height) and max(im.size) <= 1024
    assert seg.frame_info["candidates"] == 14 and seg.frame_info["selected"] == len(frames)
    assert seg.frame_info["selectedTimes"] == [f.t_abs for f in frames]
    print("\nSEGMEN_FFMPEG", seg.frame_info, [(f.code, f.width, f.height) for f in frames])


def test_konfigurasi_frame_dicatat():
    k = konfigurasi_frame(cfg(FRAME_DEDUP_HAMMING="3"))
    assert k["maxSide"] == 1024 and k["maxFrames"] == 5 and k["dedupHamming"] == 3 and k["cropThreshold"] == 30
