# LV-033 — Poin dan progres chapter video

| | |
|---|---|
| Epic | J. Chapter video |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 5 |
| Bergantung pada | LV-032 |
| Rujukan | ADR-0019 §5–7 |

## Tujuan
Sebagai mahasiswa, saya ingin latihan video menambah poin dan menyelesaikan chapter, sama seperti kuis dan tugas di chapter biasa.

## Ruang lingkup
- Saat latihan dikirim (STUDENT saja), dalam satu transaksi: poin += skor bila ini percobaan pertama untuk video itu; `UserChapter` dibuat bila belum ada; chapter selesai bila semua video terbit di chapter sudah dikerjakan.
- `currentChapter` naik dan melompati chapter yang sudah selesai; progres course = chapter selesai / jumlah chapter.
- Rumus progres yang sama dipakai saat tugas chapter biasa dikumpulkan.
- Respons kirim latihan memuat `reward { pointsAwarded, firstAttempt, chapterCompleted, courseProgress }`.

## Kriteria penerimaan
- [ ] Percobaan kedua tidak menambah poin.
- [ ] Chapter selesai hanya setelah semua video di chapter dikerjakan.
- [ ] Pratinjau dosen tidak mengubah poin/progres.
- [ ] Course 6 chapter yang semuanya selesai = progres 100%.
