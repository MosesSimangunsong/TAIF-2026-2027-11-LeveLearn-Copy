# LV-024 — API terbitkan soal yang disetujui

| | |
|---|---|
| Epic | F. Publikasi |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 3 |
| Bergantung pada | LV-019, LV-023 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §3.6 (hanya versi yang disetujui yang dapat dipublikasikan); Tabel 3.10 baris 4, 6, 8 |

## Tujuan
Sebagai dosen, saya ingin menerbitkan semua soal yang telah saya setujui dari satu video ke chapter tujuan.

## Ruang lingkup
- `GET /api/videos/:id/publish-preview`: jumlah soal per status, daftar yang akan terbit, dan peringatan (soal masih `DRAFT`/`NEEDS_REVISION`, chapter belum dipilih, AE melebihi batas).
- **Chapter tujuan dipilih saat menerbitkan** (keputusan tim). Jika video sudah punya `chapterId` dari unggahan, nilai itu hanya dipakai sebagai pilihan awal.
- `POST /api/videos/:id/publish` (`chapterId`, wajib): membuat `PublicationVersion` berisi pasangan (slot, versi soal, versi pembahasan) yang **berstatus APPROVED saja**. Status video menjadi `PUBLISHED`. **Tidak menulis ke tabel `Assessment`** (ADR-0018, opsi 2); mahasiswa membaca lewat LV-029.
- Terbit ulang: membuat `PublicationVersion` baru. Versi sebelumnya disimpan untuk riwayat.
- Tidak boleh terbit bila tidak ada satu pun soal yang disetujui.

## Kriteria penerimaan
- [ ] Soal `DRAFT`, `NEEDS_REVISION`, `REJECTED`, atau slot gagal tidak pernah masuk publikasi (diuji).
- [ ] Panggilan ganda (klik dua kali) tidak membuat dua publikasi (idempoten).
- [ ] Respons mentah model tidak ikut ke data yang dibaca mahasiswa.
