# LV-031 — Skrip alokasi urutan tes dan analisis uji mahasiswa

| | |
|---|---|
| Epic | I. Uji mahasiswa |
| Tipe | Skrip (Python, pustaka standar) |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 5 |
| Bergantung pada | — (tes dan kuesioner berjalan di luar aplikasi) |
| Penanggung jawab (usulan) | Moses |
| Rujukan | Proposal §3.7.3 (tes A/B, urutan acak, penskoran, kejelasan), §3.8.4 (analisis), §3.10 (kode peserta) |

## Keputusan
Tes awal, tes akhir, dan penilaian kejelasan **dijalankan di luar LeveLearn** (Google Form atau kertas), keputusan tim 2026-11-19. LeveLearn hanya dipakai untuk paket video, latihan, dan pembahasan yang telah diperiksa pengajar. Tiket ini hanya membuat skrip pendukung.

## Tujuan
Sebagai peneliti, saya ingin membagi urutan tes secara acak dan dapat diaudit, menskor jawaban dengan aturan yang sama untuk semua peserta, lalu menghasilkan ringkasan §3.8.4 tanpa hitung manual.

## Ruang lingkup
- `alokasi`: dari daftar `kode_peserta,kelas`, bagi urutan A–B dan B–A secara acak **per kelas** dengan selisih paling banyak 1. *Seed*, *hash* berkas masukan, dan hasil dicatat.
- `skor`: jawaban dari formulir (A/B, awal/akhir) dinilai dengan kunci; benar = 1, salah atau kosong = 0; skor 0–12 dikonversi ke 0–100; subskor per dimensi (konsep, penerapan, analisis). Bentuk yang tidak sesuai alokasi ditandai.
- `analisis`: pasangan skor lengkap per peserta; skor awal/akhir, perubahan individual, rerata, median, sebaran; data hilang beserta alasan (tidak hadir = data hilang, **bukan** skor 0); interval kepercayaan 95% dan uji-t berpasangan bila n memadai; rincian per urutan bentuk, per kelas, per dimensi; kejelasan per butir dengan distribusi respons; komentar terbuka diekspor untuk pengelompokan tema.
- Identitas peserta tidak diproses: berkas berisi kolom `nama`, `nim`, atau `email` ditolak.

## Kriteria penerimaan
- [ ] Alokasi dengan *seed* sama menghasilkan berkas identik; selisih A–B dan B–A per kelas ≤ 1.
- [ ] Peserta yang hanya mengikuti satu tes tidak masuk perhitungan perubahan dan tercantum sebagai data hilang beserta alasannya.
- [ ] Kunci A dan B wajib setara (jumlah butir dan komposisi dimensi sama).
- [ ] Uji-t berpasangan dan interval kepercayaan cocok dengan nilai acuan (diuji unit).
- [ ] Laporan tidak memuat klaim kausal (tidak ada kelompok kontrol).

## Di luar cakupan
Formulir tes dan kuesioner itu sendiri; pengelompokan tema komentar (dilakukan manual dari `komentar.csv`); fitur tes di dalam LeveLearn.
