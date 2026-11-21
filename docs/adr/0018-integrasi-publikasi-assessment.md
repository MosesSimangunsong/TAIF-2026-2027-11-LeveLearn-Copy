# ADR-0018: Soal terbit disimpan di PublicationVersion, tidak disalin ke Assessment

- **Status:** Diterima
- **Tanggal:** 2026-11-15
- **Tiket:** LV-023
- **Pemicu tinjau ulang:** Ada kebutuhan agar soal hasil fitur ini muncul di alur `Assessment` lama (misalnya untuk poin gamifikasi), atau tampilan mahasiswa baru tidak selesai sebelum uji mahasiswa.

## Konteks
- Aplikasi mobile lama membaca `Assessment.questions` (string JSON) dan hanya memakai `question`, `options`, `answer` (teks opsi), dan `type` (`lib/service/chapter_service.dart` baris 57–62). Aplikasi itu tidak dapat menampilkan pembahasan maupun rujukan segmen.
- Proposal (RM3, §3.7.3) menguji paket **video + latihan + pembahasan** yang telah diperiksa dosen, dengan pembahasan dibuka setelah jawaban dikirim dan rujukan membuka segmen sumber (§3.6).
- `PublicationVersion` (LV-002) mencatat slot serta versi soal dan pembahasan yang terbit.

## Opsi yang dipertimbangkan
1. **Salin ke `Assessment` + `PublicationVersion`.** Mobile lama langsung dapat mengerjakan soal, tetapi pembahasan tidak tampil, data berada di dua tempat (dapat berbeda bila disunting lewat halaman lama), dan penilaian memakai pencocokan teks opsi.
2. **Hanya `PublicationVersion`, ditambah API dan tampilan mahasiswa baru.**

## Keputusan
**Opsi 2.**
- Terbit (`POST /api/videos/:id/publish`) hanya membuat `PublicationVersion` berisi slot `APPROVED` beserta id versi soal dan pembahasan. **Tidak ada penulisan ke `Assessment`.**
- Mahasiswa membaca konten terbit lewat **API mahasiswa baru** (LV-029), lalu mengerjakannya lewat **tampilan mahasiswa baru** (LV-030, mengikuti mockup M1–M5 yang disesuaikan proposal).
- Penilaian memakai huruf kunci (A–D) dari versi soal yang terbit. Jawaban mahasiswa disimpan di tabel baru, terpisah dari `UserChapter`.

## Alasan
- **Sumber kebenaran tunggal.** Tidak ada salinan data yang bisa berbeda dengan versi terbit, sehingga konten yang dilihat mahasiswa dapat ditelusuri ke versi tertentu, sesuai kebutuhan evaluasi penelitian.
- **Opsi 1 tidak memenuhi kebutuhan RM3.** Uji mahasiswa membutuhkan pembahasan dan rujukan segmen, jadi tampilan baru tetap diperlukan.
- **Penilaian berbasis huruf kunci** menghindari ambiguitas pencocokan teks opsi.

## Konsekuensi
- Perlu dua tiket baru sebelum uji mahasiswa (minggu 13–14 proposal):
  - LV-029 API mahasiswa;
  - LV-030 tampilan mahasiswa.
- Soal dari fitur ini **tidak** muncul di daftar asesmen lama dan tidak memberi poin gamifikasi lama, kecuali diintegrasikan kemudian (pemicu tinjau ulang).
- LV-024 lebih sederhana karena tidak menulis ke `Assessment` dan tidak perlu pemeriksaan opsi duplikat berbasis teks.

## Rujukan
ADR-0009, ADR-0015, ADR-0017; proposal §3.6, §3.7.3; `Mobile-LeveLearn-main/lib/service/chapter_service.dart`; tiket LV-023, LV-024, LV-029, LV-030.
