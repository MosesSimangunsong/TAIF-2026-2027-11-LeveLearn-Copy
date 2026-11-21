# Skrip uji mahasiswa (LV-031)

Pendukung uji keterpahaman mahasiswa (proposal §3.7.3 dan §3.8.4). Tes awal, tes akhir, dan penilaian kejelasan dijalankan **di luar LeveLearn** (Google Form atau kertas). LeveLearn hanya dipakai untuk paket video, latihan, dan pembahasan yang telah diperiksa pengajar.

Hanya butuh Python 3.10+ (pustaka standar, tanpa `pip install`). Semua perintah dijalankan dari folder ini.

## Alur

| Langkah | Kapan | Perintah | Keluaran |
|---|---|---|---|
| 1. Alokasi urutan tes | Sebelum sesi pengukuran | `alokasi` | `alokasi.csv`, `alokasi_meta.json` |
| 2. Penskoran | Setelah tes akhir | `skor` | `skor.csv` |
| 3. Analisis | Setelah penskoran | `analisis` | `laporan.md`, `hasil.json`, `pasangan.csv`, `data_hilang.csv`, `komentar.csv` |

```powershell
python -m uji_mahasiswa alokasi --peserta data\peserta.csv --seed <seed> --keluar data\keluaran
python -m uji_mahasiswa skor --alokasi data\keluaran\alokasi.csv --kunci data\kunci.csv --jawaban data\jawaban.csv --keluar data\keluaran
python -m uji_mahasiswa analisis --alokasi data\keluaran\alokasi.csv --skor data\keluaran\skor.csv --kejelasan data\kejelasan.csv --alasan-hilang data\alasan_hilang.csv --keluar data\keluaran
```

Catat `seed` dan `masukan_sha256` dari `alokasi_meta.json` di log eksperimen. Alokasi dengan seed dan daftar peserta yang sama selalu menghasilkan berkas yang identik.

## Format berkas masukan

Semua CSV memakai baris judul. Ekspor Google Form/Excel (UTF-8, dengan atau tanpa BOM) dapat dipakai langsung asalkan nama kolomnya sesuai.

| Berkas | Kolom | Catatan |
|---|---|---|
| `peserta.csv` | `kode_peserta,kelas` | Hanya kode peserta. Kolom `nama`, `nim`, `email`, dan sejenisnya **ditolak**; tabel identitas disimpan terpisah (proposal §3.10). |
| `kunci.csv` | `bentuk,butir,kunci,dimensi` | Bentuk `A`/`B`, butir 1..N, dimensi `konsep`/`penerapan`/`analisis`. A dan B wajib setara (jumlah butir dan komposisi dimensi sama, rencana: 12 butir = 4/4/4). |
| `jawaban.csv` | `kode_peserta,sesi,bentuk,b1..bN` | `sesi` = `awal`/`akhir`. Jawaban kosong = 0. Satu baris per peserta per sesi. |
| `kejelasan.csv` | `kode_peserta,k1..k5,komentar_bingung,saran` | Skala 1–5; butir yang dikosongkan tidak dihitung pada butir itu. |
| `alasan_hilang.csv` | `kode_peserta,alasan` | Opsional; menimpa alasan otomatis ("tidak mengikuti tes akhir", dll.). |

Butir kejelasan (proposal §3.7.3): k1 bahasa/istilah, k2 kemudahan mengikuti langkah, k3 alasan kunci, k4 kegunaan alasan pengecoh, k5 kemudahan menghubungkan pembahasan dengan sumber.

## Aturan yang diterapkan

- Alokasi acak **per kelas**; selisih A–B dan B–A paling banyak 1.
- Benar = 1, salah atau kosong = 0; skor 0–N dikonversi ke 0–100.
- Bentuk yang dikerjakan tidak sesuai alokasi tetap dinilai dengan kunci bentuk tersebut, tetapi ditandai di `skor.csv` dan laporan.
- Peserta yang tidak mengikuti salah satu tes = **data hilang**, bukan skor 0, dan tidak masuk perhitungan perubahan.
- Uji-t berpasangan dan IK 95% hanya disajikan bila n pasangan ≥ `--min-n-uji` (bawaan 10).
- Laporan memuat rincian per urutan bentuk untuk memeriksa ketidakseimbangan A dan B.
- Tema komentar dikelompokkan manual: isi kolom `tema` di `komentar.csv`.
- Laporan tidak memuat klaim kausal karena rancangannya satu kelompok tanpa kontrol.

## Data

Simpan data nyata di `data/` (diabaikan git). Folder `contoh/` berisi data **sintetis** 13 peserta untuk mencoba alur dan untuk uji otomatis; bukan hasil penelitian.

## Uji

```powershell
python -m unittest discover -s tests -v
```
