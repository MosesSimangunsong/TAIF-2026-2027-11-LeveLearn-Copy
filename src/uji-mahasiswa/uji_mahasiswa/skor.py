"""Penskoran tes A/B (proposal §3.7.3).

Benar = 1, salah atau kosong = 0. Skor mentah dikonversi ke 0–100.
Subskor dihitung per dimensi (konsep, penerapan, analisis).
"""
from collections import Counter

from .berkas import GalatData, baca_csv, tulis_csv

DIMENSI = ("konsep", "penerapan", "analisis")
SESI = ("awal", "akhir")


def muat_kunci(kunci_csv):
    """Mengembalikan {bentuk: [(butir, kunci, dimensi), ...]} terurut nomor butir."""
    baris = baca_csv(kunci_csv, ["bentuk", "butir", "kunci", "dimensi"])
    kunci = {}
    for r in baris:
        b = r["bentuk"].upper()
        d = r["dimensi"].lower()
        if b not in ("A", "B"):
            raise GalatData(f"kunci baris {r['_baris']}: bentuk harus A atau B, bukan {r['bentuk']!r}")
        if d not in DIMENSI:
            raise GalatData(f"kunci baris {r['_baris']}: dimensi harus salah satu {DIMENSI}, bukan {r['dimensi']!r}")
        if not r["kunci"]:
            raise GalatData(f"kunci baris {r['_baris']}: kunci kosong")
        try:
            no = int(r["butir"])
        except ValueError:
            raise GalatData(f"kunci baris {r['_baris']}: butir harus angka, bukan {r['butir']!r}") from None
        kunci.setdefault(b, []).append((no, r["kunci"].upper(), d))

    for b in ("A", "B"):
        if b not in kunci:
            raise GalatData(f"kunci bentuk {b} tidak ada")
        nomor = sorted(n for n, _, _ in kunci[b])
        if nomor != list(range(1, len(nomor) + 1)):
            raise GalatData(f"kunci bentuk {b}: nomor butir harus 1..N tanpa celah/ganda, didapat {nomor}")
        kunci[b].sort()
    komposisi = {b: Counter(d for _, _, d in kunci[b]) for b in ("A", "B")}
    if len(kunci["A"]) != len(kunci["B"]) or komposisi["A"] != komposisi["B"]:
        raise GalatData(
            "bentuk A dan B tidak setara: "
            f"A={len(kunci['A'])} butir {dict(komposisi['A'])}, B={len(kunci['B'])} butir {dict(komposisi['B'])}"
        )
    return kunci


def nilai(jawaban, kunci_bentuk):
    """jawaban: {nomor: str}. Mengembalikan (benar, per_dimensi)."""
    benar = 0
    per_dim = Counter()
    for no, k, d in kunci_bentuk:
        if jawaban.get(no, "").strip().upper() == k:
            benar += 1
            per_dim[d] += 1
    return benar, per_dim


def kolom_skor():
    return (["kode_peserta", "kelas", "urutan", "sesi", "bentuk", "benar", "jumlah_butir", "skor_100"]
            + [f"benar_{d}" for d in DIMENSI] + ["catatan"])


def jalankan(alokasi_csv, kunci_csv, jawaban_csv, keluar_dir):
    alokasi = {r["kode_peserta"]: r for r in baca_csv(alokasi_csv, ["kode_peserta", "kelas", "urutan", "bentuk_awal", "bentuk_akhir"])}
    kunci = muat_kunci(kunci_csv)
    n_butir = len(kunci["A"])
    wajib = ["kode_peserta", "sesi", "bentuk"] + [f"b{i}" for i in range(1, n_butir + 1)]
    jawab = baca_csv(jawaban_csv, wajib)

    hasil, dilihat, peringatan = [], set(), []
    for r in jawab:
        kode, sesi, bentuk = r["kode_peserta"], r["sesi"].lower(), r["bentuk"].upper()
        if kode not in alokasi:
            raise GalatData(f"jawaban baris {r['_baris']}: kode {kode!r} tidak ada di alokasi")
        if sesi not in SESI:
            raise GalatData(f"jawaban baris {r['_baris']}: sesi harus 'awal' atau 'akhir', bukan {r['sesi']!r}")
        if bentuk not in kunci:
            raise GalatData(f"jawaban baris {r['_baris']}: bentuk harus A atau B, bukan {r['bentuk']!r}")
        if (kode, sesi) in dilihat:
            raise GalatData(f"jawaban baris {r['_baris']}: {kode} sesi {sesi} tercatat lebih dari sekali")
        dilihat.add((kode, sesi))

        a = alokasi[kode]
        catatan = ""
        harus = a["bentuk_awal"] if sesi == "awal" else a["bentuk_akhir"]
        if bentuk != harus:
            # Tetap dinilai dengan kunci bentuk yang benar-benar dikerjakan, tetapi ditandai.
            catatan = f"bentuk {bentuk} tidak sesuai alokasi ({harus})"
            peringatan.append(f"{kode} sesi {sesi}: {catatan}")

        benar, per_dim = nilai({i: r[f"b{i}"] for i in range(1, n_butir + 1)}, kunci[bentuk])
        baris = {
            "kode_peserta": kode, "kelas": a["kelas"], "urutan": a["urutan"], "sesi": sesi, "bentuk": bentuk,
            "benar": benar, "jumlah_butir": n_butir, "skor_100": round(benar / n_butir * 100, 2), "catatan": catatan,
        }
        for d in DIMENSI:
            baris[f"benar_{d}"] = per_dim[d]
        hasil.append(baris)

    hasil.sort(key=lambda x: (x["kelas"], x["kode_peserta"], SESI.index(x["sesi"])))
    tulis_csv(f"{keluar_dir}/skor.csv", kolom_skor(), hasil)
    return hasil, peringatan
