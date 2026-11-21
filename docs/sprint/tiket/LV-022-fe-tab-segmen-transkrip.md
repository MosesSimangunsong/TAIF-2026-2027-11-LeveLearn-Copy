# LV-022 — Tab Segmen & Transkrip (sumber pemeriksaan, hanya-baca)

| | |
|---|---|
| Epic | E. Pemeriksaan dosen |
| Tipe | FE + BE (endpoint baca) |
| Prioritas | Should |
| Estimasi | 2 SP |
| Sprint | 3 |
| Bergantung pada | LV-020 |
| Penanggung jawab (usulan) | Sefa |
| Rujukan | Proposal §3.6 paragraf 2 (pengajar memeriksa kecocokan sumber melalui video/transkrip/*frame*); §1.4 butir 8 (tanpa peringkasan) |

## Tujuan
Sebagai dosen, saya ingin membaca transkrip dan melihat *frame* tiap segmen, supaya dapat memastikan soal didukung isi video.

## Ruang lingkup
- `GET /api/videos/:id/segments/:segmentId/source` berisi potongan transkrip (`T…`, waktu, teks) dan *frame* (`F…`, waktu, URL).
- Tab "Segmen & Transkrip (N)": per segmen, chip waktu, transkrip hanya-baca (klik baris untuk lompat ke waktu itu), dan galeri *frame*.
- `evidence_ids` pada soal atau pembahasan menyorot potongan atau *frame* terkait saat soal dibuka.

## Kriteria penerimaan
- [ ] Tidak ada isian yang dapat disunting di tab ini.
- [ ] Teks yang tampil adalah transkrip ASR mentah (versi yang dipakai model).
