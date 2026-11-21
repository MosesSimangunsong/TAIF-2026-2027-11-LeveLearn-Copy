"""Alokasi acak urutan tes A–B / B–A per kelas (proposal §3.7.3).

Dalam setiap kelas, kode peserta diurutkan lalu diacak dengan seed turunan
`"{seed}:{kelas}"`. Separuh pertama mendapat A–B, separuh kedua B–A; bila
jumlahnya ganjil, urutan peserta terakhir ditentukan acak dengan RNG yang sama.
Selisih kedua urutan dalam satu kelas paling banyak 1.
"""
import platform
import random
from collections import Counter
from datetime import datetime, timezone

from .berkas import GalatData, baca_csv, sha256, tulis_csv, tulis_json

URUTAN = {"A-B": ("A", "B"), "B-A": ("B", "A")}
KOLOM_ALOKASI = ["kode_peserta", "kelas", "urutan", "bentuk_awal", "bentuk_akhir"]


def alokasikan(peserta, seed):
    """peserta: list of (kode, kelas). Mengembalikan list dict urut kelas lalu kode."""
    kode = [k for k, _ in peserta]
    ganda = sorted(k for k, n in Counter(kode).items() if n > 1)
    if ganda:
        raise GalatData(f"kode_peserta ganda: {ganda}")
    if any(not k or not c for k, c in peserta):
        raise GalatData("kode_peserta dan kelas tidak boleh kosong")

    per_kelas = {}
    for k, c in peserta:
        per_kelas.setdefault(c, []).append(k)

    hasil = []
    for kelas in sorted(per_kelas):
        rng = random.Random(f"{seed}:{kelas}")
        anggota = sorted(per_kelas[kelas])
        rng.shuffle(anggota)
        separuh = len(anggota) // 2
        for i, k in enumerate(anggota):
            if i < separuh:
                u = "A-B"
            elif i < 2 * separuh:
                u = "B-A"
            else:
                u = rng.choice(["A-B", "B-A"])
            awal, akhir = URUTAN[u]
            hasil.append({"kode_peserta": k, "kelas": kelas, "urutan": u, "bentuk_awal": awal, "bentuk_akhir": akhir})
    hasil.sort(key=lambda r: (r["kelas"], r["kode_peserta"]))
    return hasil


def jalankan(peserta_csv, seed, keluar_dir):
    baris = baca_csv(peserta_csv, ["kode_peserta", "kelas"])
    hasil = alokasikan([(r["kode_peserta"], r["kelas"]) for r in baris], seed)
    tulis_csv(f"{keluar_dir}/alokasi.csv", KOLOM_ALOKASI, hasil)
    ringkasan = {}
    for r in hasil:
        ringkasan.setdefault(r["kelas"], Counter())[r["urutan"]] += 1
    meta = {
        "seed": seed,
        "metode": "per kelas: urutkan kode, random.Random(f'{seed}:{kelas}').shuffle, separuh A-B / separuh B-A, sisa ganjil acak",
        "waktu_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "python": platform.python_version(),
        "masukan": str(peserta_csv),
        "masukan_sha256": sha256(peserta_csv),
        "jumlah_peserta": len(hasil),
        "per_kelas": {k: dict(sorted(v.items())) for k, v in ringkasan.items()},
    }
    tulis_json(f"{keluar_dir}/alokasi_meta.json", meta)
    return hasil, meta
