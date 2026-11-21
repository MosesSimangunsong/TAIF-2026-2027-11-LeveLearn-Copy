# LV-018 — Proses ulang video atau segmen tanpa menimpa hasil lama

| | |
|---|---|
| Epic | D. Status pemrosesan |
| Tipe | BE + FE |
| Prioritas | Should |
| Estimasi | 3 SP |
| Sprint | 3 |
| Bergantung pada | LV-015, LV-017, LV-019 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Konteks 06 §7 ("Pemrosesan ulang menghasilkan rekaman baru; jangan menimpa bukti eksperimen lama"); mockup W4 tombol "Tolak & Proses Ulang" |

## Tujuan
Sebagai dosen, saya ingin memproses ulang video yang gagal, atau membangkitkan ulang soal pada satu segmen yang hasilnya buruk, tanpa menghilangkan catatan keluaran sebelumnya.

## Ruang lingkup
- `POST /api/videos/:id/reprocess` dengan `scope` = `all` | `from_stage` | `segment` (+ `segmentId`).
- Hasil lama ditandai `superseded` dan tetap tersimpan beserta `ModelRun`-nya. Slot baru dibuat dengan run baru.
- Keputusan review lama tidak dipindahkan ke slot baru.
- UI: tombol di halaman status (gagal) dan di halaman review (per segmen dan seluruh video), dengan konfirmasi.

## Kriteria penerimaan
- [ ] Setelah proses ulang satu segmen, slot lama masih bisa ditelusuri di riwayat (tidak tampil di daftar aktif).
- [ ] Soal yang sudah terbit tidak berubah akibat proses ulang sampai dosen menerbitkan ulang.
