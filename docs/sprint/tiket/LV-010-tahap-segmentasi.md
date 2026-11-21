# LV-010 — Tahap segmentasi berbantuan Qwen dan validasi batas

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker + BE |
| Prioritas | Must |
| Estimasi | 8 SP |
| Sprint | 3 |
| Bergantung pada | LV-009, LV-012 |
| Penanggung jawab (usulan) | Sefa + Moses |
| Rujukan | Proposal §3.5.1 (paragraf 1–2), §3.3.2 (segmentasi sekali dengan Qwen sebelum *fine-tuning*); Tabel 3.10 baris "Batas segmen tidak valid…" |

## Tujuan
Sebagai sistem, saya ingin membagi video menjadi segmen per subtopik supaya setiap pemanggilan QG/AE punya konteks utuh.

## Ruang lingkup
- **Worker:**
  - *Prompt* segmentasi terpisah dari QG/AE, dengan versi tercatat;
  - model menerima potongan transkrip ber-ID dan mengusulkan batas **berupa ID potongan** (bukan waktu baru);
  - transkrip yang melebihi batas masukan dibagi menjadi jendela bertumpang tindih, lalu usulan disatukan dan duplikasinya dihapus (ukuran jendela dan tumpang tindih dari konfigurasi);
  - menggunakan checkpoint **dasar** tanpa adapter.
- **Validasi** (di backend saat menerima `POST …/segments`, dan di *worker* sebelum mengirim):
  - setiap potongan transkrip masuk tepat satu segmen;
  - segmen berurutan dan tidak tumpang tindih;
  - menutup awal sampai akhir video;
  - ID valid;
  - aturan jeda tanpa ucapan konsisten.
- Usulan tidak valid diulang sampai batas percobaan (konfigurasi). Jika tetap gagal, pekerjaan `FAILED` di tahap `SEGMENTING`.
- Waktu segmen = waktu ASR dari potongan pertama dan terakhir.

## Kriteria penerimaan
- [ ] Uji unit validator untuk: ID tidak dikenal, urutan terbalik, potongan terlewat, potongan ganda, rentang di luar durasi.
- [ ] Video yang gagal segmentasi tidak pernah tampil sebagai "Siap diperiksa".
- [ ] Mode tiruan (LV-008) tetap berfungsi lewat *fixture* segmen.
- [ ] Hasil segmentasi disimpan dan tidak berubah saat QG/AE diproses ulang (LV-018), kecuali dosen meminta segmentasi ulang.

## Catatan
Kelayakan isi batas (keutuhan konsep) diperiksa di uji pendahuluan, bukan di tiket ini.
