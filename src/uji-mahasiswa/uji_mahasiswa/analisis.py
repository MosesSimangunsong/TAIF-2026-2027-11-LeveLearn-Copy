"""Analisis uji mahasiswa (proposal §3.8.4).

- Hanya pasangan skor lengkap (awal dan akhir) yang masuk perhitungan perubahan.
- Ketidakhadiran pada salah satu tes = data hilang dengan alasan, bukan skor 0.
- Uji-t berpasangan dan IK 95% hanya disajikan bila n pasangan >= min_n_uji.
- Rincian per urutan bentuk (A–B vs B–A) untuk memeriksa ketidakseimbangan bentuk.
- Kejelasan dilaporkan per butir dengan distribusi respons, terpisah dari skor.
- Tidak ada klaim kausal: rancangan satu kelompok tanpa kontrol.
"""
from collections import Counter
from pathlib import Path

from . import statistik as st
from .berkas import GalatData, baca_csv, tulis_csv, tulis_json
from .skor import DIMENSI

BUTIR_KEJELASAN = {
    "k1": "Bahasa dan istilah pembahasan jelas",
    "k2": "Langkah pembahasan mudah diikuti",
    "k3": "Alasan kunci jawaban jelas",
    "k4": "Alasan pengecoh berguna",
    "k5": "Pembahasan mudah dihubungkan dengan sumber video",
}
KOLOM_KOMENTAR = ("komentar_bingung", "saran")


def _skor(s):
    return int(s["benar"]) / int(s["jumlah_butir"]) * 100


def pasangkan(alokasi, skor, alasan_manual):
    per_peserta = {}
    for s in skor:
        per_peserta.setdefault(s["kode_peserta"], {})[s["sesi"]] = s
    pasangan, hilang = [], []
    for a in alokasi:
        kode = a["kode_peserta"]
        sesi = per_peserta.get(kode, {})
        if "awal" in sesi and "akhir" in sesi:
            aw, ak = sesi["awal"], sesi["akhir"]
            baris = {
                "kode_peserta": kode, "kelas": a["kelas"], "urutan": a["urutan"],
                "bentuk_awal": aw["bentuk"], "bentuk_akhir": ak["bentuk"],
                # dihitung ulang dari jumlah benar agar tidak membawa galat pembulatan skor_100
                "skor_awal": _skor(aw), "skor_akhir": _skor(ak),
                "catatan": "; ".join(x for x in (aw.get("catatan", ""), ak.get("catatan", "")) if x),
            }
            baris["perubahan"] = baris["skor_akhir"] - baris["skor_awal"]
            for d in DIMENSI:
                baris[f"perubahan_{d}"] = int(ak[f"benar_{d}"]) - int(aw[f"benar_{d}"])
            pasangan.append(baris)
        else:
            if not sesi:
                bawaan = "tidak mengikuti tes awal dan tes akhir"
            elif "awal" not in sesi:
                bawaan = "tidak mengikuti tes awal"
            else:
                bawaan = "tidak mengikuti tes akhir"
            hilang.append({"kode_peserta": kode, "kelas": a["kelas"], "urutan": a["urutan"],
                           "alasan": alasan_manual.get(kode) or bawaan})
    return pasangan, hilang


def _blok(pasangan):
    return {
        "awal": st.ringkas([p["skor_awal"] for p in pasangan]),
        "akhir": st.ringkas([p["skor_akhir"] for p in pasangan]),
        "perubahan": st.ringkas([p["perubahan"] for p in pasangan]),
    }


def analisis_kejelasan(baris_kejelasan, kode_sah):
    per_butir = {}
    for k in BUTIR_KEJELASAN:
        nilai = []
        for r in baris_kejelasan:
            v = r.get(k, "")
            if v == "":
                continue
            if v not in {"1", "2", "3", "4", "5"}:
                raise GalatData(f"kejelasan baris {r['_baris']}: {k} harus 1–5 atau kosong, bukan {v!r}")
            nilai.append(int(v))
        dist = Counter(nilai)
        per_butir[k] = {
            "pernyataan": BUTIR_KEJELASAN[k],
            "n": len(nilai),
            "distribusi": {str(s): dist.get(s, 0) for s in range(1, 6)},
            "rerata": round(st.rerata(nilai), 2) if nilai else None,
            "median": st.median(nilai) if nilai else None,
            "persen_setuju_4_5": round(100 * sum(1 for x in nilai if x >= 4) / len(nilai), 1) if nilai else None,
        }
    tidak_dikenal = sorted({r["kode_peserta"] for r in baris_kejelasan} - kode_sah)
    if tidak_dikenal:
        raise GalatData(f"kejelasan: kode tidak ada di alokasi: {tidak_dikenal}")
    komentar = [
        {"kode_peserta": r["kode_peserta"], "jenis": kolom, "teks": r[kolom], "tema": ""}
        for r in baris_kejelasan for kolom in KOLOM_KOMENTAR if r.get(kolom)
    ]
    return {"n_responden": len(baris_kejelasan), "per_butir": per_butir}, komentar


def analisis(alokasi, skor, alasan_manual=None, kejelasan=None, min_n_uji=10):
    alasan_manual = alasan_manual or {}
    pasangan, hilang = pasangkan(alokasi, skor, alasan_manual)
    hasil = {
        "catatan_rancangan": "Satu kelompok, tes sebelum–sesudah, tanpa kelompok kontrol; perubahan skor tidak dapat "
                             "diatribusikan pada model atau AE saja (proposal §3.8.4).",
        "jumlah": {"dialokasikan": len(alokasi), "pasangan_lengkap": len(pasangan), "data_hilang": len(hilang)},
        "data_hilang": hilang,
        "keseluruhan": _blok(pasangan),
        "uji_berpasangan": None,
        "per_urutan": {u: _blok([p for p in pasangan if p["urutan"] == u]) for u in ("A-B", "B-A")},
        "per_bentuk": {
            b: st.ringkas([p["skor_awal"] for p in pasangan if p["bentuk_awal"] == b]
                          + [p["skor_akhir"] for p in pasangan if p["bentuk_akhir"] == b])
            for b in ("A", "B")
        },
        "per_kelas": {k: _blok([p for p in pasangan if p["kelas"] == k]) for k in sorted({a["kelas"] for a in alokasi})},
        "perubahan_per_dimensi_benar": {d: st.ringkas([p[f"perubahan_{d}"] for p in pasangan]) for d in DIMENSI},
        "bentuk_tidak_sesuai_alokasi": [p["kode_peserta"] for p in pasangan if p["catatan"]],
        "kejelasan": None,
    }
    if len(pasangan) >= min_n_uji:
        hasil["uji_berpasangan"] = st.uji_t_berpasangan([p["perubahan"] for p in pasangan])
    hasil["uji_berpasangan_keterangan"] = (
        f"disajikan karena n pasangan >= {min_n_uji}" if hasil["uji_berpasangan"]
        else f"tidak disajikan: n pasangan {len(pasangan)} < {min_n_uji} atau semua perubahan sama"
    )
    komentar = []
    if kejelasan is not None:
        hasil["kejelasan"], komentar = analisis_kejelasan(kejelasan, {a["kode_peserta"] for a in alokasi})
    return hasil, pasangan, komentar


def _baris_ringkas(label, r):
    if not r.get("n"):
        return f"| {label} | 0 | – | – | – | – |"
    sd = "–" if r["sd"] is None else r["sd"]
    return f"| {label} | {r['n']} | {r['rerata']} | {r['median']} | {sd} | {r['min']}–{r['maks']} |"


def laporan_md(h):
    j = h["jumlah"]
    L = ["# Ringkasan uji mahasiswa", "", f"> {h['catatan_rancangan']}", "",
         f"Dialokasikan **{j['dialokasikan']}**, pasangan lengkap **{j['pasangan_lengkap']}**, data hilang **{j['data_hilang']}**.", "",
         "## Skor (0–100), pasangan lengkap", "", "| | n | Rerata | Median | SD | Rentang |", "|---|---|---|---|---|---|"]
    k = h["keseluruhan"]
    L += [_baris_ringkas("Tes awal", k["awal"]), _baris_ringkas("Tes akhir", k["akhir"]), _baris_ringkas("Perubahan", k["perubahan"]), ""]
    u = h["uji_berpasangan"]
    if u:
        L += ["## Uji-t berpasangan", "",
              f"Rerata perubahan {u['rerata_perubahan']} (IK 95% {u['ik95_bawah']} s.d. {u['ik95_atas']}), "
              f"t({u['df']}) = {u['t']}, p = {u['p_dua_sisi']}, d_z = {u['dz_cohen']}.", ""]
    else:
        L += ["## Uji-t berpasangan", "", f"Tidak disajikan ({h['uji_berpasangan_keterangan']}).", ""]
    L += ["## Per urutan bentuk", "", "| Urutan | n | Rerata awal | Rerata akhir | Rerata perubahan |", "|---|---|---|---|---|"]
    for urut, b in h["per_urutan"].items():
        n = b["perubahan"].get("n", 0)
        L.append(f"| {urut} | {n} | {b['awal'].get('rerata', '–')} | {b['akhir'].get('rerata', '–')} | {b['perubahan'].get('rerata', '–')} |")
    L += ["", "Rerata skor per bentuk (awal + akhir digabung): "
          + ", ".join(f"{b} = {r.get('rerata', '–')} (n={r.get('n', 0)})" for b, r in h["per_bentuk"].items()) + ".", ""]
    L += ["## Per kelas", "", "| Kelas | n | Rerata awal | Rerata akhir | Rerata perubahan |", "|---|---|---|---|---|"]
    for kelas, b in h["per_kelas"].items():
        L.append(f"| {kelas} | {b['perubahan'].get('n', 0)} | {b['awal'].get('rerata', '–')} | {b['akhir'].get('rerata', '–')} | {b['perubahan'].get('rerata', '–')} |")
    L += ["", "## Perubahan jumlah benar per dimensi", "", "| Dimensi | Rerata | Median |", "|---|---|---|"]
    for d, r in h["perubahan_per_dimensi_benar"].items():
        L.append(f"| {d} | {r.get('rerata', '–')} | {r.get('median', '–')} |")
    L += ["", "## Data hilang", ""]
    L += [f"- {x['kode_peserta']} ({x['kelas']}, {x['urutan']}): {x['alasan']}" for x in h["data_hilang"]] or ["Tidak ada."]
    if h["bentuk_tidak_sesuai_alokasi"]:
        L += ["", "**Perhatian:** bentuk tes tidak sesuai alokasi pada " + ", ".join(h["bentuk_tidak_sesuai_alokasi"]) + "."]
    if h["kejelasan"]:
        kj = h["kejelasan"]
        L += ["", f"## Penilaian kejelasan (n responden = {kj['n_responden']})", "",
              "| Butir | Pernyataan | n | 1 | 2 | 3 | 4 | 5 | Median | % setuju (4–5) |", "|---|---|---|---|---|---|---|---|---|---|"]
        for kode, b in kj["per_butir"].items():
            d = b["distribusi"]
            L.append(f"| {kode} | {b['pernyataan']} | {b['n']} | {d['1']} | {d['2']} | {d['3']} | {d['4']} | {d['5']} | "
                     f"{b['median'] if b['median'] is not None else '–'} | {b['persen_setuju_4_5'] if b['persen_setuju_4_5'] is not None else '–'} |")
        L += ["", "Komentar terbuka ada di `komentar.csv`; isi kolom `tema` secara manual."]
    return "\n".join(L) + "\n"


def jalankan(alokasi_csv, skor_csv, keluar_dir, kejelasan_csv=None, alasan_csv=None, min_n_uji=10):
    alokasi = baca_csv(alokasi_csv, ["kode_peserta", "kelas", "urutan"])
    skor = baca_csv(skor_csv, ["kode_peserta", "sesi", "bentuk", "benar", "jumlah_butir"] + [f"benar_{d}" for d in DIMENSI])
    alasan = {}
    if alasan_csv:
        alasan = {r["kode_peserta"]: r["alasan"] for r in baca_csv(alasan_csv, ["kode_peserta", "alasan"])}
    kejelasan = baca_csv(kejelasan_csv, ["kode_peserta"]) if kejelasan_csv else None

    hasil, pasangan, komentar = analisis(alokasi, skor, alasan, kejelasan, min_n_uji)
    out = Path(keluar_dir)
    tulis_json(out / "hasil.json", hasil)
    (out / "laporan.md").write_text(laporan_md(hasil), encoding="utf-8")
    pasangan_csv = [{**p, **{k: round(p[k], 2) for k in ("skor_awal", "skor_akhir", "perubahan")}} for p in pasangan]
    tulis_csv(out / "pasangan.csv",
              ["kode_peserta", "kelas", "urutan", "bentuk_awal", "bentuk_akhir", "skor_awal", "skor_akhir", "perubahan"]
              + [f"perubahan_{d}" for d in DIMENSI] + ["catatan"], pasangan_csv)
    tulis_csv(out / "data_hilang.csv", ["kode_peserta", "kelas", "urutan", "alasan"], hasil["data_hilang"])
    if kejelasan is not None:
        tulis_csv(out / "komentar.csv", ["kode_peserta", "jenis", "teks", "tema"], komentar)
    return hasil
