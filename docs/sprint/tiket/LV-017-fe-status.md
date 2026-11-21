# LV-017 — Halaman Status Penyiapan Video

| | |
|---|---|
| Epic | D. Status pemrosesan |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 1 |
| Bergantung pada | LV-016 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Mockup W3 (varian A sedang disiapkan, varian B gagal) |

## Tujuan
Sebagai dosen, saya ingin melihat langkah-langkah penyiapan secara jelas dan boleh meninggalkan halaman tanpa kehilangan status.

## Ruang lingkup
- Kartu sumber: pemutar video, judul, kelompok materi, nama berkas, pengunggah, dan waktu unggah.
- Langkah: Video diterima → Transkripsi → Segmentasi (N segmen) → Ekstraksi *frame* → Pembangkitan soal & pembahasan (Segmen x dari N, y dari 3N soal) → Validasi struktur & siap diperiksa.
- Polling otomatis sampai selesai atau gagal. Tombol "Segarkan status".
- Keadaan gagal: tahap gagal, pesan, waktu; tombol "Proses ulang" (LV-018) dan "Ganti berkas".
- Setelah siap: tombol "Periksa draf" menuju LV-020.

## Kriteria penerimaan
- [ ] Data dari `GET /api/videos/:id/status`. Tidak ada progres palsu di sisi klien.
- [ ] Varian gagal menampilkan tahap dan alasan yang sama dengan yang tersimpan di backend.
