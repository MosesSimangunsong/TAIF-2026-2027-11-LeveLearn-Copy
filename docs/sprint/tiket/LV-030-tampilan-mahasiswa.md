# LV-030 — Tampilan mahasiswa: unit, tonton per segmen, latihan, dan pembahasan

| | |
|---|---|
| Epic | H. Tampilan mahasiswa |
| Tipe | Mobile (Flutter) |
| Prioritas | Must (sebelum uji mahasiswa) |
| Estimasi | 8 SP |
| Sprint | 4–5 |
| Bergantung pada | LV-029 |
| Penanggung jawab (usulan) | Yophanci + Sefa |
| Rujukan | ADR-0018; mockup M1–M5 (`docs/pages/stitch_levelearn_mobile_ui_mockup/`, versi yang sudah disesuaikan proposal); Proposal §3.6, §3.7.3 |

## Tujuan
Sebagai mahasiswa, saya ingin memakai paket video, latihan, dan pembahasan yang telah diperiksa dosen di aplikasi LeveLearn.

## Ruang lingkup
- **M1 Daftar unit:** unit terbit per course, dengan durasi, jumlah segmen, dan jumlah soal.
- **M2 Menu unit:** pilihan "Tonton per segmen" atau "Latihan soal".
- **M3 Tonton:** pemutar video dan daftar segmen (waktu awal–akhir, bisa diketuk untuk lompat), dengan segmen aktif disorot. **Tanpa** ringkasan buatan AI.
- **M4 Latihan:** soal satu per satu dengan opsi A–D dan label segmen. Kunci dan pembahasan tidak tampil sebelum kirim.
- **M5 Hasil:** skor dan tinjauan per soal. Pembahasan berisi alasan kunci benar dan alasan tiap opsi lain salah, plus tombol "Lihat Segmen k · mm:ss–mm:ss" yang membuka pemutar di awal segmen.
- Pemutar memakai URL *stream* dari LV-029. Notasi logika tampil dengan Unicode yang benar.

## Kriteria penerimaan
- [ ] Alur M1 → M5 berjalan di perangkat Android pada unit terbit dari backend lokal.
- [ ] Tombol "Lihat Segmen" membuka video di awal segmen (toleransi ≤ 1 detik).
- [ ] Unit yang belum terbit tidak tampil.
- [ ] Fitur lama aplikasi tetap berjalan.

## Catatan
Mockup M1–M5 hanyalah gambaran kasar. Bila berbeda, ikuti proposal dan tiket ini.
