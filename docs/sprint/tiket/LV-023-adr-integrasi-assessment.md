# LV-023 — Keputusan integrasi soal terbit ke Assessment LeveLearn

| | |
|---|---|
| Epic | F. Publikasi |
| Tipe | Dokumen (ADR) |
| Prioritas | Must |
| Estimasi | 1 SP |
| Sprint | 2 |
| Bergantung pada | LV-002 |
| Penanggung jawab (usulan) | Yophanci + Moses |
| Rujukan | ADR-0009 (Konsekuensi: perubahan skema untuk AE adalah keputusan terpisah); `Assessment.questions` = `[{question, options[], answer, type}]`; `prompt_qg_ae.py::ke_levelearn` |

## Tujuan
Tim perlu memutuskan bagaimana soal yang disetujui muncul di LeveLearn: tetap memakai tabel `Assessment` yang sudah ada (dipakai aplikasi mobile) atau dibaca dari tabel baru.

## Ruang lingkup
Tulis `docs/adr/0018-integrasi-publikasi-assessment.md` yang membandingkan:
1. **Salin ke `Assessment.questions`.** `stimulus + stem` menjadi `question`, kunci huruf menjadi teks opsi (`ke_levelearn`), ditambah kunci baru `explanation` dan `segmentRef` yang diabaikan klien lama. Keuntungan: mobile lama langsung bisa menampilkan soal.
2. **Tabel `PublicationVersion` saja**, dengan endpoint mahasiswa baru (nanti).

Putuskan satu opsi beserta pemicu tinjau ulang.

## Kriteria penerimaan
- [ ] ADR berstatus "Diterima" sebelum LV-024 dikerjakan.
- [ ] Pastikan apakah aplikasi mobile rusak bila ada kunci JSON tambahan (cek kode Flutter yang membaca `questions`).
