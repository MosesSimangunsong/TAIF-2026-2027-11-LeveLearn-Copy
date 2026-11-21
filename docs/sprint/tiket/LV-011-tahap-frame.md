# LV-011 — Tahap ekstraksi dan pemilihan frame

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 2 |
| Bergantung pada | LV-008 (memakai segmen dari LV-010 atau *fixture*) |
| Penanggung jawab (usulan) | Sefa |
| Rujukan | Proposal §2.3.3, §3.5.1 paragraf 3; ADR-0016 (potong pita dan pemilihan frame); `src/finetuning-qg-ae/scripts/cek_sampel.py` |

## Tujuan
Sebagai sistem, saya perlu *frame* terpilih per segmen (dengan waktu sumber) agar model dapat membaca formula, tabel, dan diagram di layar.

## Ruang lingkup
- Ekstraksi periodik dengan FFmpeg di dalam rentang segmen. Interval, jumlah maksimum *frame* per segmen, sisi terpanjang, dan aturan potong pita dari konfigurasi (ADR-0016).
- Pengurangan *frame* hampir identik (misalnya selisih histogram atau *perceptual hash*; ambang dari konfigurasi).
- ID `F001…` unik dalam segmen, dengan `t_abs`. Unggah ke backend (LV-007) supaya bisa dilihat di halaman review.

## Kriteria penerimaan
- [ ] Setiap segmen punya 1 sampai N *frame* sesuai konfigurasi, berurutan, dan `t_abs` berada di dalam rentang segmen.
- [ ] Kebijakan pemilihan sama untuk semua segmen dan tidak bergantung pada hasil QG.
- [ ] Konfigurasi yang dipakai tercatat di `ModelRun` QG terkait.
