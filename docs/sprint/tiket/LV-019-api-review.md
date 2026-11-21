# LV-019 — API review draf: daftar, sunting berversi, dan keputusan

| | |
|---|---|
| Epic | E. Pemeriksaan dosen |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 8 SP |
| Sprint | 2 |
| Bergantung pada | LV-015 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §2.6, §3.6 (pengajar memilih, merevisi, menyetujui, atau menolak; persetujuan tidak boleh hanya karena validasi struktur lulus; perubahan sesudah persetujuan kembali ke pemeriksaan); Tabel 3.10 baris 4–5, 8 |

## Tujuan
Sebagai dosen, saya ingin memeriksa, mengoreksi, menyetujui, meminta revisi, atau menolak setiap soal beserta pembahasannya. Setiap koreksi tersimpan sebagai versi baru tanpa menimpa keluaran model.

## Ruang lingkup
- `GET /api/videos/:id/review` berisi:
  - segmen (urutan, waktu, topik), slot per segmen (status slot, status review, versi terbaru soal dan pembahasan, jumlah kata, pelanggaran batas, rujukan);
  - ringkasan: diperiksa / disetujui / perlu revisi / ditolak / gagal validasi.
- `GET /api/slots/:slotId/history`: semua versi dan keputusan, termasuk respons mentah (khusus dosen).
- `PUT /api/slots/:slotId/question`: membuat `QuestionVersion` baru (`INSTRUCTOR_EDIT`). Validasi 4 opsi A–D unik, 1 kunci yang ada, stem tidak kosong.
- `PUT /api/slots/:slotId/explanation`: membuat `ExplanationVersion` baru, hitung ulang jumlah kata. Wajib 3 alasan pengecoh untuk opsi selain kunci **terbaru** (bila kunci diganti, alasan pengecoh harus disesuaikan).
- Slot yang gagal dibangkitkan boleh diisi manual oleh dosen (versi pertama `INSTRUCTOR_EDIT`). Pembuatannya ditandai agar tidak dihitung sebagai keluaran model.
- `POST /api/slots/:slotId/decision` dengan `decision` = `APPROVE` | `NEEDS_REVISION` | `REJECT` dan `reason` (wajib untuk tolak dan revisi), plus `checklist` (format, kejelasan, keterjawaban, kunci, pengecoh, keunikan; Tabel 3.8) yang wajib diisi untuk `APPROVE`.
- Aturan:
  - tidak bisa `APPROVE` jika pembahasan tidak ada atau tidak valid strukturnya, atau ada isian wajib kosong;
  - suntingan setelah `APPROVED` mengembalikan status ke `DRAFT`;
  - `ReviewRecord` mencatat versi soal dan pembahasan yang diputuskan.
- Kunci jawaban dan pembahasan tidak pernah terbuka untuk mahasiswa lewat endpoint ini.

## Kriteria penerimaan
- [ ] Riwayat menunjukkan v1 = mentah model (tidak berubah) dan v2, v3, dan seterusnya = suntingan dosen dengan penyunting dan waktu.
- [ ] Mengganti kunci dari A ke B tanpa memperbarui alasan pengecoh → `422` dengan pesan jelas.
- [ ] Menyunting soal berstatus disetujui → status kembali `DRAFT` (diuji).
- [ ] Mahasiswa memanggil endpoint mana pun di atas → `403`.
