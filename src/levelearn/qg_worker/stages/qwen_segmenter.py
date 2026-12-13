"""Tahap segmentasi topik Qwen3.5-9B (`SEGMENTER=qwen`, LV-010, proposal §3.5.1).

Alur:
1. Potongan transkrip ber-ID dibagi menjadi jendela `SEG_WINDOW_CHUNKS` potongan dengan tumpang tindih
   `SEG_WINDOW_OVERLAP` (transkrip pendek = satu jendela, satu pemanggilan).
2. Per jendela, model DASAR (adapter dimatikan) menerima prompt `seg-0.1` (`prompt_segmentasi`) dan
   mengusulkan segmen sebagai ID potongan: {"segments":[{"index","start_chunk","end_chunk","topic"}]}.
   Model tidak pernah membuat waktu; waktu segmen diturunkan backend dari waktu ASR.
3. Usulan divalidasi lokal (aturan sama dengan backend, ADR-0017 §4, dibatasi ke jendela): ID dikenal,
   index 1..N, start <= end, berurutan tanpa celah/tumpang tindih, mulai di potongan pertama jendela dan
   berakhir di potongan terakhir jendela, topic terisi, opsional SEG_MIN_CHUNKS/SEG_MAX_CHUNKS.
   Usulan tidak valid diulang sampai `SEG_MAX_ATTEMPTS` percobaan. Karena decoding deterministik, percobaan
   ulang menyertakan respons sebelumnya + daftar galat (`prompt_segmentasi.pesan_perbaikan`). Tetap gagal
   -> `TahapError` (pekerjaan FAILED di tahap SEGMENTING).
4. Penyatuan jendela: batas = posisi potongan awal segmen (selain potongan pertama transkrip). Daerah
   tumpang tindih dibagi dua di tengah; setiap jendela hanya "memiliki" batas di daerahnya sendiri
   (batas dari jendela tetangga di daerah itu dibuang sebagai duplikasi). Awal jendela bukan batas segmen
   (pembagian teknis masukan, proposal §3.5.1), jadi batas tepat di awal jendela > 1 diabaikan.
   Batas identik dihapus (himpunan). Segmen yang lebih pendek dari SEG_MIN_CHUNKS akibat penyatuan
   digabung ke segmen sebelumnya.
5. Hasil akhir divalidasi ulang dengan aturan kontrak penuh sebelum dikirim.

ModelRun (task SEGMENTATION): satu objek untuk POST segments; tiap pemanggilan model (jendela x percobaan)
tercatat di `extra.calls` beserta respons mentahnya.
"""
from __future__ import annotations

import copy
import logging
import math
import time

from .. import prompt_segmentasi as P
from ..qg_mapping import parse_json
from .base import JobContext, SegmentationOutput, Segmenter, TahapError
from .qwen_common import QwenStage, simpan_mentah

log = logging.getLogger(__name__)

METODE_GABUNG = ("batas = potongan awal segmen; daerah tumpang tindih dibagi di tengah, tiap jendela hanya "
                 "memiliki batas di daerahnya; awal jendela bukan batas; batas identik dihapus; segmen < "
                 "SEG_MIN_CHUNKS hasil penyatuan digabung ke sebelumnya")


# ------------------------------------------------------------ jendela
def bagi_jendela(n: int, ukuran: int, tumpang: int) -> list[tuple[int, int]]:
    """Jendela [a, b) atas n potongan. Langkah = ukuran - tumpang; jendela terakhir berakhir di n."""
    if n <= 0:
        return []
    if not 0 <= tumpang < ukuran:
        raise ValueError("0 <= tumpang < ukuran")
    if n <= ukuran:
        return [(0, n)]
    hasil, a = [], 0
    while True:
        b = min(a + ukuran, n)
        hasil.append((a, b))
        if b >= n:
            return hasil
        a = b - tumpang


def daerah_milik(jendela: list[tuple[int, int]], n: int) -> list[tuple[int, int]]:
    """Daerah [mulai, akhir) yang 'dimiliki' tiap jendela: daerah tumpang tindih dibagi di tengah."""
    potong = []
    for (a0, b0), (a1, _b1) in zip(jendela, jendela[1:]):
        potong.append(a1 + max(0, b0 - a1) // 2)
    batas = [0] + potong + [n]
    return list(zip(batas, batas[1:]))


# ------------------------------------------------------------ validasi
def galat_usulan(obj, kode: list[str], min_potongan: int = 1, maks_potongan: int = 0) -> tuple[list[dict], list[str]]:
    """Validasi usulan satu jendela. kode = ID potongan jendela berurutan.
    Kembalikan (segmen ternormalisasi [{start, end, topic}] dalam posisi relatif jendela, daftar galat)."""
    if not isinstance(obj, dict):
        return [], ["respons bukan objek JSON"]
    segs = obj.get("segments")
    if not isinstance(segs, list) or not segs:
        return [], ["field segments tidak ada atau kosong"]
    pos = {k: i for i, k in enumerate(kode)}
    err: list[str] = []
    norm: list[dict] = []
    for n, s in enumerate(segs, start=1):
        if not isinstance(s, dict):
            err.append(f"segmen ke-{n} bukan objek")
            continue
        if s.get("index") != n:
            err.append(f"segmen ke-{n}: index {s.get('index')!r}, harus {n}")
        a, b = s.get("start_chunk"), s.get("end_chunk")
        tidak_dikenal = [x for x in (a, b) if x not in pos]
        if tidak_dikenal:
            err.append(f"segmen {n}: ID potongan tidak dikenal {tidak_dikenal} (hanya {kode[0]}–{kode[-1]})")
            continue
        if pos[a] > pos[b]:
            err.append(f"segmen {n}: start_chunk {a} sesudah end_chunk {b}")
            continue
        topik = s.get("topic")
        if not isinstance(topik, str) or not topik.strip():
            err.append(f"segmen {n}: topic kosong")
        panjang = pos[b] - pos[a] + 1
        if panjang < min_potongan:
            err.append(f"segmen {n}: {panjang} potongan, minimal {min_potongan}")
        if maks_potongan and panjang > maks_potongan:
            err.append(f"segmen {n}: {panjang} potongan, maksimal {maks_potongan}")
        norm.append({"start": pos[a], "end": pos[b], "topic": topik.strip() if isinstance(topik, str) else ""})
    if err:
        return norm, err
    if norm[0]["start"] != 0:
        err.append(f"segmen pertama harus dimulai di {kode[0]}, bukan {kode[norm[0]['start']]}")
    if norm[-1]["end"] != len(kode) - 1:
        err.append(f"segmen terakhir harus berakhir di {kode[-1]}, bukan {kode[norm[-1]['end']]}")
    for i, (x, y) in enumerate(zip(norm, norm[1:]), start=2):
        if y["start"] <= x["end"]:
            err.append(f"segmen {i} tumpang tindih dengan segmen {i - 1} (potongan {kode[y['start']]} ganda)")
        elif y["start"] > x["end"] + 1:
            err.append(f"potongan {kode[x['end'] + 1]}–{kode[y['start'] - 1]} terlewat di antara segmen {i - 1} "
                       f"dan {i}")
    return norm, err


def validasi_segmen(chunks: list[dict], segments: list[dict], durasi: float | None = None) -> list[str]:
    """Aturan kontrak penuh (ADR-0017 §4) untuk hasil akhir [{index, startChunk, endChunk, topic}].
    Ditambah: rentang potongan di dalam [0, durasi] bila durasi diberikan. Kosong = lolos."""
    if not chunks:
        return ["tidak ada potongan transkrip"]
    if not segments:
        return ["tidak ada segmen"]
    kode = [c["code"] for c in chunks]
    pos = {k: i for i, k in enumerate(kode)}
    err = []
    if len(pos) != len(kode):
        err.append("kode potongan transkrip ganda")
    if durasi is not None:
        luar = [c["code"] for c in chunks if float(c["startSec"]) < 0 or float(c["endSec"]) > durasi + 0.01]
        if luar:
            err.append(f"potongan di luar durasi video ({durasi} dtk): {luar[:5]}")
    for n, s in enumerate(segments, start=1):
        if s.get("index") != n:
            err.append(f"indeks {s.get('index')} != {n}")
        if s.get("startChunk") not in pos or s.get("endChunk") not in pos:
            err.append(f"segmen {n}: kode potongan tidak dikenal")
            continue
        if pos[s["startChunk"]] > pos[s["endChunk"]]:
            err.append(f"segmen {n}: startChunk > endChunk")
    if err:
        return err
    if segments[0]["startChunk"] != kode[0]:
        err.append(f"segmen pertama tidak mulai di potongan pertama ({kode[0]})")
    if segments[-1]["endChunk"] != kode[-1]:
        err.append(f"segmen terakhir tidak berakhir di potongan terakhir ({kode[-1]})")
    for a, b in zip(segments, segments[1:]):
        if pos[b["startChunk"]] <= pos[a["endChunk"]]:
            err.append(f"segmen {b['index']} tumpang tindih dengan segmen {a['index']} (potongan ganda)")
        elif pos[b["startChunk"]] != pos[a["endChunk"]] + 1:
            err.append(f"segmen {b['index']} tidak mulai tepat setelah segmen {a['index']} (potongan terlewat)")
    return err


# ------------------------------------------------------------ penyatuan
def gabung_usulan(n: int, jendela: list[tuple[int, int]], usulan: list[list[dict]],
                  min_potongan: int = 1) -> tuple[list[int], dict[int, str], dict]:
    """Satukan usulan per jendela (posisi relatif jendela) menjadi batas global.
    Kembalikan (batas terurut termasuk 0, topik per batas, ringkasan)."""
    milik = daerah_milik(jendela, n)
    topik: dict[int, str] = {}
    batas: set[int] = {0}
    dibuang = 0
    for (a, _b), (m0, m1), segs in zip(jendela, milik, usulan):
        for s in segs:
            p = a + s["start"]
            if p == 0:
                topik.setdefault(0, s["topic"])
                continue
            if p == a or not m0 <= p < m1:   # awal jendela (artefak) atau milik jendela tetangga
                dibuang += 1
                continue
            batas.add(p)
            topik[p] = s["topic"]
    urut = sorted(batas)
    digabung = 0
    while min_potongan > 1 and len(urut) > 1:
        ukuran = [(urut[i + 1] if i + 1 < len(urut) else n) - urut[i] for i in range(len(urut))]
        i = next((i for i, u in enumerate(ukuran) if u < min_potongan), None)
        if i is None:
            break
        hapus = 1 if i == 0 else i   # segmen pertama digabung ke berikutnya; lainnya ke sebelumnya
        topik.pop(urut[hapus], None)
        del urut[hapus]
        digabung += 1
    for p in urut:
        topik.setdefault(p, "")
    return urut, {p: topik[p] for p in urut}, {"windowsOwned": milik, "droppedBoundaries": dibuang,
                                                "mergedShortSegments": digabung}


# ------------------------------------------------------------ batas durasi (ADR-0020)
def _mulai(chunks: list[dict], p: int) -> float:
    return float(chunks[p]["startSec"])


def _jeda(chunks: list[dict], p: int) -> float:
    """Jeda bicara (detik) tepat sebelum potongan p."""
    return max(0.0, _mulai(chunks, p) - float(chunks[p - 1]["endSec"]))


def _pecah_dengan_k(chunks: list[dict], awal: int, akhir: int, maks_detik: float, k: int) -> list[int]:
    """Pembagian ke `k` bagian: titik potong dipilih berurutan (lihat `pecah_satu_segmen`)."""
    t0, t1 = _mulai(chunks, awal), float(chunks[akhir]["endSec"])
    panjang_ideal = (t1 - t0) / k
    toleransi = 0.2 * panjang_ideal
    potong: list[int] = []
    prev = awal
    for j in range(1, k):
        if prev >= akhir:
            break
        ideal = t0 + panjang_ideal * j
        t_prev = _mulai(chunks, prev)
        kandidat = []
        for p in range(prev + 1, akhir + 1):
            tp = _mulai(chunks, p)
            if tp - t_prev > maks_detik + 1e-6:
                break                                   # bagian ini sudah terlalu panjang; selanjutnya lebih panjang
            if t1 - tp > (k - j) * maks_detik + 1e-6:
                continue                                # sisa durasi tidak akan muat di bagian yang tersisa
            kandidat.append(p)
        if not kandidat:
            kandidat = list(range(prev + 1, akhir + 1))
        dekat = [p for p in kandidat if abs(_mulai(chunks, p) - ideal) <= toleransi]
        if dekat:
            p = max(dekat, key=lambda x: (_jeda(chunks, x), -abs(_mulai(chunks, x) - ideal)))
        else:
            p = min(kandidat, key=lambda x: abs(_mulai(chunks, x) - ideal))
        potong.append(p)
        prev = p
    return potong


def _pecah_serakah(chunks: list[dict], awal: int, akhir: int, maks_detik: float) -> list[int]:
    """Cadangan yang menjamin tiap bagian <= maks_detik selama tiap potongan sendiri <= maks_detik: dari awal
    bagian, ambil potongan selama masih muat; titik potong dipilih di jeda terpanjang pada rentang 60%-100%
    batas (seri: yang lebih akhir). Bagian bisa kurang rata dibanding `_pecah_dengan_k`."""
    potong: list[int] = []
    s = awal
    while True:
        ts = _mulai(chunks, s)
        e = s
        while e + 1 <= akhir and float(chunks[e + 1]["endSec"]) - ts <= maks_detik + 1e-6:
            e += 1
        if e >= akhir:
            return potong
        kandidat = [c for c in range(s + 1, e + 2) if float(chunks[c - 1]["endSec"]) - ts >= 0.6 * maks_detik]
        c = max(kandidat or [e + 1], key=lambda x: (_jeda(chunks, x), x))
        potong.append(c)
        s = c


def _bagian_terpanjang(chunks: list[dict], awal: int, akhir: int, potong: list[int]) -> float:
    """Durasi isi (awal potongan pertama sampai akhir potongan terakhir) bagian terpanjang."""
    batas = [awal] + potong + [akhir + 1]
    return max(float(chunks[b - 1]["endSec"]) - _mulai(chunks, a) for a, b in zip(batas, batas[1:]))


def pecah_satu_segmen(chunks: list[dict], awal: int, akhir: int, maks_detik: float) -> list[int]:
    """Posisi awal bagian-bagian BARU (tanpa `awal`) bila segmen potongan [awal, akhir] lebih panjang dari
    `maks_detik`; kosong bila tidak perlu dibelah.

    Segmen dibagi menjadi k bagian, mulai dari k = ceil(durasi / maks). Tiap titik potong dipilih di antara awal
    potongan yang membuat bagian itu tidak melebihi `maks_detik` dan bagian-bagian sisanya masih muat. Di dekat
    waktu ideal (pembagian rata, toleransi 20% panjang bagian), dipilih jeda bicara terpanjang supaya pemotongan
    jatuh di antara kalimat/gagasan, bukan di tengah penjelasan. Tanpa kandidat di dekat ideal, dipilih yang
    paling dekat dengan ideal.

    Bila durasi hampir pas kelipatan batas atau potongan panjang dibanding batas, pembagian ke k bagian bisa
    gagal di tengah jalan (granularitas potongan): k dinaikkan sampai 5 kali, lalu dipakai `_pecah_serakah`.
    Bila tetap mustahil (satu potongan lebih panjang dari batas), dipakai pembagian dengan bagian terpanjang
    paling pendek, dan bagian itu boleh melebihi batas."""
    t0, t1 = _mulai(chunks, awal), float(chunks[akhir]["endSec"])
    if maks_detik <= 0 or t1 - t0 <= maks_detik:
        return []
    k0 = math.ceil((t1 - t0) / maks_detik - 1e-9)
    terbaik: tuple[float, list[int]] | None = None
    for k in range(k0, k0 + 6):
        potong = _pecah_dengan_k(chunks, awal, akhir, maks_detik, k)
        terpanjang = _bagian_terpanjang(chunks, awal, akhir, potong)
        if terpanjang <= maks_detik + 1e-6:
            return potong
        if terbaik is None or terpanjang < terbaik[0]:
            terbaik = (terpanjang, potong)
    potong = _pecah_serakah(chunks, awal, akhir, maks_detik)
    terpanjang = _bagian_terpanjang(chunks, awal, akhir, potong)
    return potong if terpanjang <= maks_detik + 1e-6 or terpanjang < terbaik[0] else terbaik[1]


def batasi_durasi(chunks: list[dict], batas: list[int], topik: dict[int, str],
                  maks_detik: float) -> tuple[list[int], dict[int, str], list[dict]]:
    """Belah setiap segmen yang lebih panjang dari `maks_detik` (lihat `pecah_satu_segmen`). Topik bagian
    diturunkan dari topik segmen asal + " (bagian i/k)". Kembalikan (batas baru, topik baru, catatan pembelahan)."""
    if maks_detik <= 0:
        return batas, topik, []
    n = len(chunks)
    baru: list[int] = []
    topik_baru: dict[int, str] = {}
    catatan: list[dict] = []
    for i, p in enumerate(batas):
        q = (batas[i + 1] if i + 1 < len(batas) else n) - 1
        potong = pecah_satu_segmen(chunks, p, q, maks_detik)
        dasar = topik.get(p, "")
        if not potong:
            baru.append(p)
            topik_baru[p] = dasar
            continue
        awal_bagian = [p] + potong
        for m, a in enumerate(awal_bagian, start=1):
            baru.append(a)
            topik_baru[a] = f"{dasar or 'Segmen panjang'} (bagian {m}/{len(awal_bagian)})"
        catatan.append({"startChunk": chunks[p]["code"], "endChunk": chunks[q]["code"],
                        "durationSec": round(float(chunks[q]["endSec"]) - _mulai(chunks, p), 2),
                        "parts": len(awal_bagian), "cutBefore": [chunks[a]["code"] for a in potong]})
    return baru, topik_baru, catatan


def segmen_dari_batas(chunks: list[dict], batas: list[int], topik: dict[int, str]) -> list[dict]:
    n = len(chunks)
    hasil = []
    for i, p in enumerate(batas):
        q = (batas[i + 1] if i + 1 < len(batas) else n) - 1
        hasil.append({"index": i + 1, "startChunk": chunks[p]["code"], "endChunk": chunks[q]["code"],
                      "topic": topik.get(p) or f"Segmen {i + 1}"})
    return hasil


# ------------------------------------------------------------ tahap
class QwenSegmenter(QwenStage, Segmenter):
    """LV-010: segmentasi topik dengan model dasar (adapter dimatikan), prompt seg-0.1."""

    def segment(self, ctx: JobContext, chunks: list[dict]) -> SegmentationOutput:
        from ..model.loader import ModelError
        cfg = ctx.cfg
        if not chunks:
            raise TahapError("Segmentasi gagal: tidak ada potongan transkrip")
        loader = self.loader(cfg)
        jendela = bagi_jendela(len(chunks), cfg.seg_window_chunks, cfg.seg_window_overlap)
        K = len(jendela)
        t0 = time.perf_counter()
        usulan: list[list[dict]] = []
        calls: list[dict] = []
        runs: list[dict] = []
        for w, (a, b) in enumerate(jendela, start=1):
            bagian = chunks[a:b]
            kode = [c["code"] for c in bagian]
            ctx.report(15 + round(5 * (w - 1) / K), f"Segmentasi jendela {w}/{K} ({kode[0]}–{kode[-1]})")
            pesan = P.susun_pesan(bagian, judul=str(ctx.job.get("title") or ""), jendela=w, total_jendela=K,
                                  total_potongan=len(chunks), min_potongan=cfg.seg_min_chunks,
                                  maks_potongan=cfg.seg_max_chunks)
            msgs, galat_terakhir, segs = pesan, [], None
            for percobaan in range(1, cfg.seg_max_attempts + 1):
                catat = {"window": w, "chunks": [kode[0], kode[-1]], "attempt": percobaan}
                try:
                    h = loader.generate("SEGMENTATION", msgs, None, use_adapter=False)
                except ModelError:
                    raise
                except Exception as e:  # runtime: ulang dengan pesan yang sama, dihitung sebagai percobaan
                    galat_terakhir = [f"galat runtime {type(e).__name__}: {e}"]
                    calls.append({**catat, "rawText": None, "errors": galat_terakhir})
                    log.warning("segmentasi jendela %d percobaan %d: %s", w, percobaan, e)
                    continue
                simpan_mentah(ctx, f"seg_w{w:02d}_a{percobaan}.raw.txt", h.raw_text)
                p = parse_json(h.text)
                norm, galat = (galat_usulan(p.obj, kode, cfg.seg_min_chunks, cfg.seg_max_chunks)
                               if p.obj is not None else ([], [p.galat]))
                run = loader.model_run(h, P.PROMPT_VERSION, "T")
                runs.append(run)
                calls.append({**catat, "rawText": h.raw_text, "errors": galat, "durationMs": h.duration_ms,
                              "inputTokens": h.input_tokens, "outputTokens": h.output_tokens,
                              "stopReason": h.stop_reason, "adapterUsed": h.adapter_used})
                if not galat:
                    segs = norm
                    break
                galat_terakhir = galat
                log.warning("segmentasi jendela %d/%d percobaan %d/%d tidak valid: %s", w, K, percobaan,
                            cfg.seg_max_attempts, "; ".join(galat[:5]))
                msgs = P.pesan_perbaikan(pesan, h.text, galat)
            if segs is None:
                raise TahapError(
                    f"Segmentasi gagal: usulan batas jendela {w}/{K} (potongan {kode[0]}–{kode[-1]}) tetap tidak "
                    f"valid setelah {cfg.seg_max_attempts} percobaan: " + "; ".join(galat_terakhir[:5]))
            usulan.append(segs)

        batas, topik, ringkas = gabung_usulan(len(chunks), jendela, usulan, cfg.seg_min_chunks)
        sebelum = len(batas)
        batas, topik, dibelah = batasi_durasi(chunks, batas, topik, cfg.seg_max_duration_sec)
        if dibelah:
            log.info("Batas durasi %.0f dtk: %d segmen usulan model dibelah menjadi %d segmen",
                     cfg.seg_max_duration_sec, len(dibelah), len(batas) - sebelum + len(dibelah))
        segments = segmen_dari_batas(chunks, batas, topik)
        galat = validasi_segmen(chunks, segments, ctx.duration_sec or None)
        if galat:
            raise TahapError("Segmentasi gagal: hasil penyatuan tidak valid: " + "; ".join(galat[:5]))
        ctx.report(20, f"{len(segments)} segmen dari {K} jendela")

        run = copy.deepcopy(runs[-1])
        run["durationMs"] = int((time.perf_counter() - t0) * 1000)
        ex = run["extra"]
        ex.update({
            "inputTokens": sum(c.get("inputTokens") or 0 for c in calls),
            "outputTokens": sum(c.get("outputTokens") or 0 for c in calls),
            "stopReason": None, "callCount": len(calls), "calls": calls,
            "windowChunks": cfg.seg_window_chunks, "windowOverlap": cfg.seg_window_overlap,
            "windows": [[chunks[a]["code"], chunks[b - 1]["code"]] for a, b in jendela],
            "maxAttempts": cfg.seg_max_attempts, "minChunks": cfg.seg_min_chunks,
            "maxChunks": cfg.seg_max_chunks or None, "merge": METODE_GABUNG,
            "droppedBoundaries": ringkas["droppedBoundaries"],
            "mergedShortSegments": ringkas["mergedShortSegments"], "segmentCount": len(segments),
            "maxDurationSec": cfg.seg_max_duration_sec or None, "splitByDuration": dibelah,
            "baseModelOnly": True})
        log.info("Segmentasi: %d potongan -> %d segmen (%d jendela, %d pemanggilan)", len(chunks), len(segments),
                 K, len(calls))
        return SegmentationOutput(segments, run)
