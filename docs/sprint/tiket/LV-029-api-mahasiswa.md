# LV-029 — API mahasiswa: unit terbit, latihan, dan pembahasan

| | |
|---|---|
| Epic | H. Tampilan mahasiswa |
| Tipe | BE |
| Prioritas | Must (sebelum uji mahasiswa) |
| Estimasi | 5 SP |
| Sprint | 4 |
| Bergantung pada | LV-024 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | ADR-0018 (opsi 2); Proposal §3.6 paragraf terakhir (mahasiswa hanya melihat versi terbit; pembahasan dibuka setelah jawaban dikirim; rujukan membuka segmen sumber; dalam tes penelitian kunci dan pembahasan ditahan), §3.7.3 |

## Tujuan
Sebagai mahasiswa, saya ingin melihat unit video yang sudah terbit, menonton per segmen, mengerjakan latihan, dan setelah mengirim jawaban, membaca pembahasan beserta tautan ke segmen sumbernya.

## Ruang lingkup
- `GET /api/student/courses/:courseId/units`: unit (video) yang punya `PublicationVersion` terbaru di course yang diikuti mahasiswa (`UserCourse`). Isinya judul, durasi, jumlah segmen, dan jumlah soal.
- `GET /api/student/units/:videoId`: metadata unit, daftar segmen (nomor, waktu awal–akhir, jumlah soal), dan URL *stream* (token mahasiswa diizinkan **hanya** untuk video yang sudah terbit).
- `GET /api/student/units/:videoId/practice`: soal terbit (stimulus, stem, opsi A–D, rujukan segmen) **tanpa** kunci dan pembahasan.
- `POST /api/student/units/:videoId/practice/attempts`: menerima `{ answers: [{ publishedItemId, choice }] }` dan menyimpan percobaan (tabel baru, misalnya `PracticeAttempt` dan `PracticeAnswer`, dengan id `PublicationVersion`). Respons berisi skor, benar/salah per soal, kunci, dan pembahasan (alasan kunci + tiap pengecoh), serta rujukan segmen.
- `GET /api/student/units/:videoId/practice/attempts/latest`: hasil terakhir.
- Konten yang dikembalikan selalu dari versi yang tercatat di `PublicationVersion`, tidak pernah dari draf atau versi mentah.

## Kriteria penerimaan
- [ ] Mahasiswa tidak dapat mengakses video, soal, atau pembahasan dari unit yang belum terbit, atau dari course yang tidak diikuti (`403`/`404`).
- [ ] Endpoint latihan tidak pernah membocorkan kunci atau pembahasan sebelum jawaban dikirim.
- [ ] Penilaian memakai huruf kunci dari versi terbit.
- [ ] Terbit ulang tidak mengubah percobaan lama, karena percobaan menyimpan id versi terbit yang dipakai.

## Di luar cakupan
Instrumen tes sebelum–sesudah penelitian (tes A/B, proposal §3.7.3) dan kuesioner kejelasan. Keduanya tiket terpisah bila akan dijalankan di LeveLearn.
