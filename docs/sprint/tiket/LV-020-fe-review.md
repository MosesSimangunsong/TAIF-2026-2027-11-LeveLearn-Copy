# LV-020 — Halaman Review Draf: daftar soal per segmen dan pemutar

| | |
|---|---|
| Epic | E. Pemeriksaan dosen |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 2 |
| Bergantung pada | LV-019 (boleh mulai dengan data tiruan dari LV-008) |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Mockup W4 (versi yang sudah disesuaikan); Proposal §3.6 paragraf 2 |

## Tujuan
Sebagai dosen, saya ingin satu halaman untuk menonton segmen sumber sambil memeriksa soal-soal dari segmen itu, supaya pemeriksaan cepat dan bisa dicek ke sumbernya.

## Ruang lingkup
- **Kolom kiri:**
  - pemutar video (LV-003, mendukung *seek*);
  - daftar segmen dengan chip rentang waktu (klik untuk lompat ke awal segmen);
  - ringkasan pemeriksaan (diperiksa / disetujui / perlu revisi / ditolak / gagal validasi);
  - catatan "Hanya soal yang disetujui yang diterbitkan".
- **Kolom kanan, tab "Soal (3N)":**
  - soal dikelompokkan per segmen; tiap baris menampilkan nomor slot, stem singkat, status slot, dan status review;
  - slot gagal tampil dengan alasan (JSON terpotong, konteks tidak cukup, duplikat) dan tombol "Isi manual" atau "Bangkitkan ulang segmen" (LV-018).
- **Detail soal yang dibuka:**
  - chip sasaran kognitif, status validasi, versi ("Versi 2 · direvisi dosen · keluaran mentah tersimpan");
  - stem, opsi A–D dengan kunci ditandai;
  - pembahasan dalam tiga bagian: *Alasan kunci benar* (`principle` + `conclusion`), *Langkah penalaran* (`steps`), *Alasan tiap pengecoh salah* (B/C/D);
  - jumlah kata "86/300 kata" (merah bila melewati batas);
  - rujukan "Segmen 2 · 05:27–10:54";
  - checklist kelayakan (Tabel 3.8);
  - tombol Tolak / Revisi / Setujui (alasan wajib untuk tolak dan revisi), dan tombol "Sunting" (LV-021).
- **Header:** progres "9 dari 12 soal sudah diperiksa", tombol Pratinjau mahasiswa (opsional), Terbitkan (LV-025).

## Kriteria penerimaan
- [ ] Tombol Setujui nonaktif sampai checklist lengkap dan pembahasan valid.
- [ ] Klik chip waktu memindahkan pemutar ke awal segmen dengan toleransi ≤ 1 detik.
- [ ] Setelah keputusan disimpan, ringkasan dan status baris diperbarui tanpa memuat ulang halaman.
- [ ] Tidak ada editor "ringkasan materi" atau teks penjelasan buatan AI per segmen.
