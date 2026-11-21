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
            "baseModelOnly": True})
        log.info("Segmentasi: %d potongan -> %d segmen (%d jendela, %d pemanggilan)", len(chunks), len(segments),
                 K, len(calls))
        return SegmentationOutput(segments, run)
