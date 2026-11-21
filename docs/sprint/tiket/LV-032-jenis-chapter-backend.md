# LV-032 — Jenis chapter (Materi Biasa / Materi Video) di backend

| | |
|---|---|
| Epic | J. Chapter video |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 5 |
| Bergantung pada | — |
| Rujukan | ADR-0019 §1–3 |

## Tujuan
Sebagai dosen, saya ingin memilih jenis chapter saat menambahkannya, supaya chapter Materi Video berisi video penelitian dan chapter Materi Biasa tetap memakai alur lama.

## Ruang lingkup
- Enum `ChapterType { REGULAR, VIDEO }` dan kolom `Chapter.type` (bawaan `REGULAR`) + migrasi.
- `POST /chapter` menerima `type`; nilai lain ditolak `400`. `PUT /chapter/:id` menolak perubahan `type`.
- Unggah video (`chapterId` opsional) dan terbit (`chapterId` wajib) hanya ke chapter `VIDEO` (`422 CHAPTER_NOT_VIDEO`).
- `GET /api/student/courses/:courseId/units?chapterId=` menyaring unit per chapter.

## Kriteria penerimaan
- [ ] Chapter lama tetap `REGULAR`; course lama tidak berubah.
- [ ] Terbit ke chapter `REGULAR` ditolak dengan pesan jelas.
- [ ] Daftar unit per chapter hanya memuat video chapter itu.
