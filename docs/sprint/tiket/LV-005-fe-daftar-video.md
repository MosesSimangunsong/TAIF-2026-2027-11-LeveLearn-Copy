# LV-005 — Halaman Daftar Video Pembelajaran (dosen)

| | |
|---|---|
| Epic | B. Unggah video |
| Tipe | FE (FrontendWeb) |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 1 |
| Bergantung pada | LV-004 (boleh mulai dengan data tiruan) |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Mockup W1 (`docs/pages/stitch_levelearn_admin_panel_mockups/w1_daftar_unit_pembelajaran`) |

## Tujuan
Sebagai dosen, saya ingin melihat semua video yang saya unggah beserta status penyiapan dan pemeriksaannya, supaya saya tahu mana yang perlu saya periksa.

## Ruang lingkup
- Rute baru (usulan `/course/:courseId/videos`) dan menu di sidebar.
- Kartu statistik: total video, diterbitkan, perlu diperiksa, sedang diproses.
- Tabel: judul + nama berkas, kelompok materi, durasi, "N segmen · M soal", status (`Diunggah`/`Sedang disiapkan`/`Siap diperiksa`/`Gagal disiapkan`/`Diterbitkan`), progres pemeriksaan ("9/12 diperiksa"), dan waktu terakhir diubah.
- Filter status dan kelompok materi, serta pencarian judul.
- Aksi per baris sesuai status: Lihat status (LV-017), Periksa (LV-020), Hapus (hanya bila belum terbit).
- Tombol "Tambah Video" menuju LV-006.

## Kriteria penerimaan
- [ ] Data berasal dari `GET /api/videos`. Keadaan memuat, kosong, dan galat ditampilkan.
- [ ] Status yang sedang diproses diperbarui otomatis (polling ≤ 10 detik) tanpa memuat ulang halaman.
- [ ] Tidak ada tautan atau ikon YouTube.
- [ ] Tampilan bekerja pada lebar 1280 px dan 1600 px.
