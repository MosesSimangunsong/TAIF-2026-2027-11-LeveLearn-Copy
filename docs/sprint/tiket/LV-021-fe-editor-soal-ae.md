# LV-021 — Editor soal dan pembahasan dengan toolbar notasi logika

| | |
|---|---|
| Epic | E. Pemeriksaan dosen |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 2 |
| Bergantung pada | LV-019, LV-020 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §2.5.3, Tabel 2.5 (dimensi ketepatan notasi), Tabel 3.6 |

## Tujuan
Sebagai dosen, saya ingin mengoreksi soal dan pembahasan langsung di halaman review, termasuk menulis simbol logika dengan benar, tanpa merusak struktur paket.

## Ruang lingkup
- Mode sunting pada detail soal, dengan isian:
  - stimulus (opsional), stem;
  - opsi A–D;
  - pilihan kunci (*radio*);
  - konsep, sasaran kognitif (memahami konsep / menerapkan aturan / menganalisis pembuktian);
  - prinsip, langkah (tambah, hapus, urutkan), kesimpulan;
  - alasan pengecoh untuk setiap opsi selain kunci, yang otomatis menyesuaikan saat kunci diganti dan menandai alasan yang perlu ditulis ulang.
- Toolbar simbol: `¬ ∧ ∨ → ↔ ⊢ ⊨ ⊤ ⊥ ( )`, disisipkan di posisi kursor, plus pintasan ketik (misalnya `->` menjadi `→`, ditampilkan sebagai saran).
- Penghitung kata langsung (aturan sama dengan LV-015, modul dipakai bersama atau diporting dengan uji kasus yang sama).
- Tampilan *diff* versi terbaru terhadap versi mentah (minimal penyorotan isian yang berubah).
- Simpan memanggil LV-019 dan menampilkan galat validasi di isian yang bersangkutan.

## Kriteria penerimaan
- [ ] Mengganti kunci dari A ke C membuat alasan untuk C hilang dari daftar pengecoh dan meminta alasan untuk A.
- [ ] Simbol yang disisipkan tersimpan sebagai Unicode dan tampil sama setelah dimuat ulang.
- [ ] Batal sunting tidak membuat versi baru.
