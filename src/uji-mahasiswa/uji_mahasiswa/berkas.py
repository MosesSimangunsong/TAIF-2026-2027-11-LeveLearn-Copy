"""Baca/tulis CSV dan penjaga kolom identitas (proposal §3.10: identitas disimpan terpisah)."""
import csv
import hashlib
import json
from pathlib import Path

KOLOM_IDENTITAS = {"nama", "nama_lengkap", "nim", "email", "surel", "no_hp", "telepon"}


class GalatData(ValueError):
    """Masukan tidak memenuhi format; pesan ditujukan ke peneliti."""


def baca_csv(path, wajib):
    path = Path(path)
    # utf-8-sig: ekspor Google Form/Excel sering memakai BOM.
    with path.open(encoding="utf-8-sig", newline="") as f:
        r = csv.DictReader(f)
        kolom = [c.strip().lower() for c in (r.fieldnames or [])]
        terlarang = sorted(KOLOM_IDENTITAS & set(kolom))
        if terlarang:
            raise GalatData(
                f"{path.name}: kolom identitas {terlarang} tidak boleh ada. "
                "Pakai kode peserta saja; simpan tabel identitas terpisah."
            )
        kurang = [k for k in wajib if k not in kolom]
        if kurang:
            raise GalatData(f"{path.name}: kolom wajib {kurang} tidak ada (kolom: {kolom})")
        baris = []
        for i, row in enumerate(r, start=2):
            bersih = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
            if not any(bersih.values()):
                continue
            bersih["_baris"] = i
            baris.append(bersih)
        return baris


def tulis_csv(path, kolom, baris):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=kolom, extrasaction="ignore")
        w.writeheader()
        w.writerows(baris)


def tulis_json(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
