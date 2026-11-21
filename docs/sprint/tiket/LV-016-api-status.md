# LV-016 — API status pemrosesan per video dan segmen

| | |
|---|---|
| Epic | D. Status pemrosesan |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 2 SP |
| Sprint | 1 |
| Bergantung pada | LV-002, LV-007 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §3.5.1 (status keberhasilan/kegagalan tiap segmen disimpan); Tabel 3.10 baris terakhir |

## Tujuan
Sebagai dosen, saya ingin tahu tahap yang sedang berjalan, progresnya, dan bila gagal, di tahap mana dan kenapa.

## Ruang lingkup
- `GET /api/videos/:id/status` berisi:
  - tahap aktif dan daftar tahap dengan status (`done`/`running`/`waiting`/`failed`) serta waktunya;
  - progres;
  - jumlah segmen, soal lolos dan gagal per segmen ("Segmen 3 dari 4 · 7 dari 12 soal");
  - pesan galat dan tahap gagal;
  - waktu antrean dan waktu proses.

## Kriteria penerimaan
- [ ] Kegagalan sebagian (misalnya 1 segmen gagal) **tidak** dilaporkan sebagai keberhasilan penuh.
- [ ] Hanya dosen atau admin pada course terkait yang dapat membaca status.
