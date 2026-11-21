"""CLI: python -m uji_mahasiswa {alokasi|skor|analisis} ..."""
import argparse
import sys

from . import alokasi, analisis, skor
from .berkas import GalatData


def main(argv=None):
    p = argparse.ArgumentParser(prog="python -m uji_mahasiswa", description="Skrip uji mahasiswa (LV-031, proposal §3.7.3, §3.8.4)")
    sub = p.add_subparsers(dest="perintah", required=True)

    a = sub.add_parser("alokasi", help="bagi urutan tes A-B/B-A secara acak per kelas")
    a.add_argument("--peserta", required=True, help="CSV: kode_peserta,kelas")
    a.add_argument("--seed", required=True, help="seed acak; catat di log eksperimen")
    a.add_argument("--keluar", required=True, help="folder keluaran")

    s = sub.add_parser("skor", help="nilai jawaban tes dengan kunci")
    s.add_argument("--alokasi", required=True)
    s.add_argument("--kunci", required=True, help="CSV: bentuk,butir,kunci,dimensi")
    s.add_argument("--jawaban", required=True, help="CSV: kode_peserta,sesi,bentuk,b1..bN")
    s.add_argument("--keluar", required=True)

    n = sub.add_parser("analisis", help="ringkasan §3.8.4")
    n.add_argument("--alokasi", required=True)
    n.add_argument("--skor", required=True, help="skor.csv dari perintah skor")
    n.add_argument("--kejelasan", help="CSV: kode_peserta,k1..k5,komentar_bingung,saran")
    n.add_argument("--alasan-hilang", help="CSV: kode_peserta,alasan (opsional, menimpa alasan otomatis)")
    n.add_argument("--min-n-uji", type=int, default=10, help="n pasangan minimum untuk menyajikan uji-t (bawaan 10)")
    n.add_argument("--keluar", required=True)

    arg = p.parse_args(argv)
    try:
        if arg.perintah == "alokasi":
            hasil, meta = alokasi.jalankan(arg.peserta, arg.seed, arg.keluar)
            print(f"{len(hasil)} peserta dialokasikan; per kelas: {meta['per_kelas']}")
        elif arg.perintah == "skor":
            hasil, peringatan = skor.jalankan(arg.alokasi, arg.kunci, arg.jawaban, arg.keluar)
            print(f"{len(hasil)} lembar jawaban dinilai")
            for w in peringatan:
                print(f"PERINGATAN: {w}")
        else:
            h = analisis.jalankan(arg.alokasi, arg.skor, arg.keluar, arg.kejelasan, arg.alasan_hilang, arg.min_n_uji)
            print(f"pasangan lengkap {h['jumlah']['pasangan_lengkap']}, data hilang {h['jumlah']['data_hilang']}; "
                  f"lihat {arg.keluar}/laporan.md")
    except GalatData as e:
        print(f"GALAT: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
