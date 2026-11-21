# LV-004 — API unggah video (berkas)

| | |
|---|---|
| Epic | B. Unggah video |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 1 |
| Bergantung pada | LV-002, LV-003 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §3.5.1 (unggah video utuh, backend memeriksa sumber, durasi, dan hak akses, lalu membuat pekerjaan); Tabel 3.10 baris 1; mockup W2 |

## Tujuan
Sebagai dosen, saya ingin mengunggah satu berkas rekaman kuliah utuh beserta judul dan kelompok materi, supaya sistem mulai menyiapkan draf soal dan pembahasan.

## Ruang lingkup
- `POST /api/videos` (multipart): `video` (berkas), `title`, `courseId`, `chapterId?`, `materialGroup`, `permissionConfirmed` (wajib `true`).
- Hanya peran `INSTRUCTOR` dan `ADMIN` (pakai `AuthMiddleware` + `RoleMiddleware` yang ada).
- Validasi:
  - hanya MP4: MIME `video/mp4` dan ekstensi `.mp4`; wadah MP4 dengan codec video H.264 dan audio AAC diperiksa lewat `ffprobe` (proposal §3.5.1). Selain itu ditolak `INVALID_TYPE`/`INVALID_CODEC`;
  - ukuran maksimum dari konfigurasi `MAX_VIDEO_UPLOAD_MB` (default 2048 MB = 2 GB, keputusan tim);
  - berkas dapat dibaca `ffprobe`, durasi > 0, dan ada trek audio.
- Hitung `sha256`. Tolak duplikat pada course yang sama dengan pesan jelas (kembalikan id video lama).
- Buat `VideoSource` (status `UPLOADED`) dan `ProcessingJob` (`QUEUED`) dalam satu transaksi.
- `GET /api/videos?courseId=&status=&q=`: daftar beserta ringkasan (durasi, jumlah segmen, jumlah soal, status review).
- `GET /api/videos/:id`: detail.
- `DELETE /api/videos/:id`: hanya bila belum terbit.

## Kriteria penerimaan
- [ ] Unggah MP4 24 menit berhasil. Respons berisi id video, durasi dari `ffprobe`, dan id pekerjaan berstatus `QUEUED`.
- [ ] Berkas bukan video, WebM atau format lain, codec selain H.264/AAC, berkas rusak, tanpa audio, atau melebihi batas ditolak dengan `400`/`413` dan pesan berbahasa Indonesia. Tidak ada berkas yatim yang tertinggal di disk.
- [ ] `permissionConfirmed` tidak `true` → ditolak.
- [ ] Permintaan tanpa berkas `video` (misalnya hanya mengirim URL) ditolak dengan `400`. Endpoint tidak menerima isian URL sumber.
- [ ] Mahasiswa memanggil endpoint → `403`.
- [ ] Jika penyimpanan berhasil tetapi penulisan database gagal (atau sebaliknya), berkas dan baris dibersihkan.

## Catatan teknis
- Tambahkan konfigurasi `multer` khusus video di `src/middlewares/FileUpload.js` (disk storage ke `MEDIA_ROOT`).
- `ffprobe` dipanggil lewat `child_process`. Dokumentasikan bahwa FFmpeg wajib terpasang di mesin backend.

## Di luar cakupan
- Masukan lewat URL dalam bentuk apa pun (YouTube, URL internal, tautan penyimpanan awan). Ini keputusan tetap, bukan *backlog*: sumber video hanya berkas yang diimpor (proposal §1.4 butir 3, §3.5.1).
- Unggah bertahap (*resumable*).
