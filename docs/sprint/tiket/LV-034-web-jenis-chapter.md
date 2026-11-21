# LV-034 — Web: pilihan jenis chapter dan chapter video

| | |
|---|---|
| Epic | J. Chapter video |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 5 |
| Bergantung pada | LV-032 |
| Rujukan | ADR-0019 §1–3 |

## Tujuan
Sebagai dosen, saya ingin memilih "Materi Biasa" atau "Materi Video" saat menambah chapter, lalu mengelola video langsung dari chapter video.

## Ruang lingkup
- Modal Add Chapter: pilihan jenis (Materi Biasa / Materi Video). Tabel chapter menampilkan kolom Jenis.
- Chapter video: tombol **Tambah Video** menggantikan tombol Material/Assessment/Assignment. Halaman video berada di dalam course: unggah `/course/:courseId/chapter/:chapterId/video/new` (course & chapter terkunci), status `/course/:courseId/video/:id/status`, review `/course/:courseId/video/:id/review`. Alamat lama `/videos/:id/status|review` dialihkan otomatis. Menu sidebar "Video Pembelajaran" tetap menjadi daftar semua video.
- Form unggah dan dialog terbit hanya menampilkan chapter `VIDEO`.

## Kriteria penerimaan
- [ ] Chapter biasa tetap punya tombol Material/Assessment/Assignment seperti sebelumnya.
- [ ] Dari chapter video, Tambah Video membuka form dengan course dan chapter sudah terpilih.
