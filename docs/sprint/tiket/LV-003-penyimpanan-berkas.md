# LV-003 — Penyimpanan berkas video dan frame

| | |
|---|---|
| Epic | A. Fondasi |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 2 SP |
| Sprint | 1 |
| Bergantung pada | — |
| Penanggung jawab (usulan) | Sefa |
| Rujukan | Proposal §3.2 (penyimpanan internal), §3.10 (pengelolaan data); `.gitignore` (`*.mp4` tidak masuk repo) |

## Tujuan
Sebagai sistem, saya perlu tempat penyimpanan internal untuk video unggahan dan *frame* terpilih, dengan akses terbatas sesuai peran.

## Keputusan
**Disk server backend** dipakai untuk saat ini (keputusan tim, 2026-11-14). Supabase Storage tidak dipakai dulu karena batas ukuran berkas dan kuota.

## Ruang lingkup
- Direktori penyimpanan dari konfigurasi `.env` (misalnya `MEDIA_ROOT`), terpisah dari `images/` dan `pdfs/` yang lama, dan **di luar** folder statis publik.
- Struktur: `MEDIA_ROOT/videos/{videoSourceId}/source.{ext}` dan `MEDIA_ROOT/videos/{videoSourceId}/frames/F001.jpg`.
- Helper untuk menulis, membaca *stream* (mendukung HTTP `Range` agar pemutar bisa melompat), dan menghapus.
- Endpoint *stream* video untuk pengguna terautentikasi (dosen/admin pemilik course). Endpoint *frame* dengan aturan yang sama.

## Kriteria penerimaan
- [ ] Video tidak dapat diakses tanpa token. Mahasiswa tidak dapat mengakses video yang belum terbit.
- [ ] Pemutar HTML5 dapat *seek* ke detik tertentu (respons `206 Partial Content`).
- [ ] Folder media masuk `.gitignore`.

## Di luar cakupan
Penyimpanan objek awan (Supabase Storage/S3). Bisa diganti nanti di balik helper yang sama.
