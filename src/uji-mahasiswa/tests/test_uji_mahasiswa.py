"""Jalankan dari src/uji-mahasiswa: python -m unittest discover -s tests -v"""
import csv
import json
import tempfile
import unittest
from collections import Counter
from pathlib import Path

from uji_mahasiswa import statistik as st
from uji_mahasiswa.__main__ import main
from uji_mahasiswa.alokasi import alokasikan
from uji_mahasiswa.analisis import analisis
from uji_mahasiswa.berkas import GalatData, baca_csv
from uji_mahasiswa.skor import muat_kunci, nilai

CONTOH = Path(__file__).resolve().parent.parent / "contoh"


def tulis(path, header, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)
    return path


class TestStatistik(unittest.TestCase):
    # Nilai acuan dari tabel distribusi t standar.
    def test_t_cdf_dan_ppf(self):
        self.assertAlmostEqual(st.t_cdf(1.0, 1), 0.75, places=10)            # Cauchy
        self.assertAlmostEqual(2 * (1 - st.t_cdf(2.0, 10)), 0.073388, places=5)
        self.assertAlmostEqual(st.t_ppf(0.975, 10), 2.228139, places=5)
        self.assertAlmostEqual(st.t_ppf(0.975, 54), 2.004879, places=5)
        self.assertAlmostEqual(st.t_ppf(0.975, 4), 2.776445, places=5)
        self.assertAlmostEqual(st.t_cdf(0.0, 7), 0.5, places=12)

    def test_uji_t_berpasangan(self):
        # selisih 2,4,6,8,10: rerata 6, sd = sqrt(10), se = sqrt(2), t = 6/sqrt(2) = 4.2426, df 4
        u = st.uji_t_berpasangan([2, 4, 6, 8, 10])
        self.assertEqual(u["df"], 4)
        self.assertAlmostEqual(u["t"], 4.243, places=3)
        self.assertAlmostEqual(u["p_dua_sisi"], 0.0132, places=4)
        self.assertEqual((u["ik95_bawah"], u["ik95_atas"]), (2.07, 9.93))   # 6 ± 2.776445·√2
        self.assertEqual(u["dz_cohen"], 1.9)
        self.assertIsNone(st.uji_t_berpasangan([5, 5, 5]))                    # sd = 0
        self.assertIsNone(st.uji_t_berpasangan([5]))

    def test_deskriptif(self):
        r = st.ringkas([1, 2, 3, 4])
        self.assertEqual((r["rerata"], r["median"], r["q1"], r["q3"]), (2.5, 2.5, 1.75, 3.25))
        self.assertEqual(r["sd"], 1.29)


class TestAlokasi(unittest.TestCase):
    def peserta(self):
        return [(f"P{i:02d}", "IF1" if i <= 29 else "IF2") for i in range(1, 56)]

    def test_seimbang_per_kelas_dan_deterministik(self):
        a = alokasikan(self.peserta(), "s1")
        self.assertEqual(a, alokasikan(list(reversed(self.peserta())), "s1"))  # urutan masukan tidak berpengaruh
        for kelas, n in (("IF1", 29), ("IF2", 26)):
            c = Counter(r["urutan"] for r in a if r["kelas"] == kelas)
            self.assertEqual(sum(c.values()), n)
            self.assertLessEqual(abs(c["A-B"] - c["B-A"]), 1)
        self.assertTrue(all((r["bentuk_awal"], r["bentuk_akhir"]) in (("A", "B"), ("B", "A")) for r in a))
        self.assertNotEqual([r["urutan"] for r in a], [r["urutan"] for r in alokasikan(self.peserta(), "s2")])

    def test_tolak_kode_ganda_dan_identitas(self):
        with self.assertRaises(GalatData):
            alokasikan([("P1", "IF1"), ("P1", "IF2")], "s")
        with tempfile.TemporaryDirectory() as d:
            f = tulis(Path(d) / "p.csv", ["kode_peserta", "kelas", "nama"], [["P1", "IF1", "Budi"]])
            with self.assertRaisesRegex(GalatData, "identitas"):
                baca_csv(f, ["kode_peserta", "kelas"])


class TestSkor(unittest.TestCase):
    def kunci_csv(self, d, rows):
        return tulis(Path(d) / "k.csv", ["bentuk", "butir", "kunci", "dimensi"], rows)

    def test_kunci_harus_setara(self):
        with tempfile.TemporaryDirectory() as d:
            sah = [["A", 1, "a", "konsep"], ["A", 2, "B", "analisis"], ["B", 1, "C", "konsep"], ["B", 2, "D", "analisis"]]
            k = muat_kunci(self.kunci_csv(d, sah))
            self.assertEqual(k["A"][0], (1, "A", "konsep"))                   # kunci dinormalkan ke huruf besar
            with self.assertRaisesRegex(GalatData, "tidak setara"):
                muat_kunci(self.kunci_csv(d, sah[:3] + [["B", 2, "D", "penerapan"]]))
            with self.assertRaisesRegex(GalatData, "1..N"):
                muat_kunci(self.kunci_csv(d, sah[:3] + [["B", 3, "D", "analisis"]]))

    def test_kosong_dan_salah_bernilai_nol(self):
        kb = [(1, "A", "konsep"), (2, "B", "penerapan"), (3, "C", "analisis")]
        benar, per = nilai({1: "a", 2: "", 3: "D"}, kb)
        self.assertEqual(benar, 1)
        self.assertEqual(dict(per), {"konsep": 1})


class TestAnalisis(unittest.TestCase):
    def skor(self, kode, sesi, bentuk, benar):
        return {"kode_peserta": kode, "sesi": sesi, "bentuk": bentuk, "benar": str(benar), "jumlah_butir": "12",
                "skor_100": "", "benar_konsep": "0", "benar_penerapan": "0", "benar_analisis": str(benar), "catatan": ""}

    def test_tidak_hadir_adalah_data_hilang_bukan_nol(self):
        alok = [{"kode_peserta": k, "kelas": "IF1", "urutan": "A-B"} for k in ("P1", "P2", "P3")]
        skor = [self.skor("P1", "awal", "A", 6), self.skor("P1", "akhir", "B", 9), self.skor("P2", "awal", "A", 3)]
        h, pasangan, _ = analisis(alok, skor, {"P3": "pindah kelas"}, min_n_uji=10)
        self.assertEqual(h["jumlah"], {"dialokasikan": 3, "pasangan_lengkap": 1, "data_hilang": 2})
        self.assertEqual(pasangan[0]["perubahan"], 25.0)
        self.assertEqual(h["keseluruhan"]["awal"]["rerata"], 50.0)            # P2 (tanpa tes akhir) tidak ikut
        self.assertEqual({x["kode_peserta"]: x["alasan"] for x in h["data_hilang"]},
                         {"P2": "tidak mengikuti tes akhir", "P3": "pindah kelas"})
        self.assertIsNone(h["uji_berpasangan"])                                # n < min_n_uji

    def test_kejelasan_di_luar_1_5_ditolak(self):
        alok = [{"kode_peserta": "P1", "kelas": "IF1", "urutan": "A-B"}]
        kj = [{"kode_peserta": "P1", "k1": "6", "_baris": 2}]
        with self.assertRaisesRegex(GalatData, "1–5"):
            analisis(alok, [], kejelasan=kj)


class TestUjungKeUjung(unittest.TestCase):
    def test_contoh(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(main(["alokasi", "--peserta", str(CONTOH / "peserta.csv"), "--seed", "contoh-2026", "--keluar", d]), 0)
            # alokasi ulang dengan seed sama harus identik dengan contoh yang dipakai membuat jawaban.csv
            self.assertEqual((Path(d) / "alokasi.csv").read_text(encoding="utf-8"),
                             (CONTOH / "keluaran" / "alokasi.csv").read_text(encoding="utf-8"))
            self.assertEqual(main(["skor", "--alokasi", f"{d}/alokasi.csv", "--kunci", str(CONTOH / "kunci.csv"),
                                   "--jawaban", str(CONTOH / "jawaban.csv"), "--keluar", d]), 0)
            self.assertEqual(main(["analisis", "--alokasi", f"{d}/alokasi.csv", "--skor", f"{d}/skor.csv",
                                   "--kejelasan", str(CONTOH / "kejelasan.csv"),
                                   "--alasan-hilang", str(CONTOH / "alasan_hilang.csv"), "--keluar", d]), 0)
            h = json.loads((Path(d) / "hasil.json").read_text(encoding="utf-8"))
            self.assertEqual(h["jumlah"], {"dialokasikan": 13, "pasangan_lengkap": 11, "data_hilang": 2})
            self.assertEqual(h["kejelasan"]["per_butir"]["k4"]["n"], 10)      # satu butir dikosongkan
            laporan = (Path(d) / "laporan.md").read_text(encoding="utf-8")
            self.assertIn("tanpa kelompok kontrol", laporan)
            self.assertEqual(main(["skor", "--alokasi", f"{d}/alokasi.csv", "--kunci", str(CONTOH / "kunci.csv"),
                                   "--jawaban", str(CONTOH / "peserta.csv"), "--keluar", d]), 2)   # format salah -> galat


if __name__ == "__main__":
    unittest.main()
