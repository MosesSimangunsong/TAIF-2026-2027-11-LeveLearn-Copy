# LV-025 — Dialog konfirmasi Terbitkan

| | |
|---|---|
| Epic | F. Publikasi |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 2 SP |
| Sprint | 3 |
| Bergantung pada | LV-024 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Mockup W5 (versi yang sudah disesuaikan) |

## Tujuan
Sebagai dosen, saya ingin melihat ringkasan apa yang akan terbit sebelum mengonfirmasi, supaya tidak menerbitkan soal yang belum saya periksa.

## Ruang lingkup
- Isi dialog dari `publish-preview`:
  - "12 soal dari 4 segmen diperiksa · 11 disetujui · 1 ditolak";
  - daftar peringatan;
  - pilihan chapter tujuan;
  - catatan "Hanya soal yang disetujui yang diterbitkan".
- Tombol "Ya, Terbitkan" memanggil LV-024. Notifikasi berhasil atau gagal muncul **setelah** respons diterima.
- Status video di daftar (LV-005) menjadi "Diterbitkan".

## Kriteria penerimaan
- [ ] Bila ada soal yang belum diperiksa, dialog menampilkan peringatan jelas, tetapi tetap mengizinkan terbit sebagian (hanya yang disetujui).
- [ ] Tombol konfirmasi nonaktif selama permintaan berjalan.
