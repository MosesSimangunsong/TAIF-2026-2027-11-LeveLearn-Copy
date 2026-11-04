# Identitas dan maksud penelitian LeveLearn

Status per 21 Oktober 2026. Baca aturan status di file 00.

## 1. Identitas kelompok

Identitas berikut sesuai pesan pengguna 16 Oktober yang ditemukan kembali dan dokumen konteks proposal 17 Oktober. [C16, D17]

| Unsur | Isi |
| --- | --- |
| Kelompok | TAIF-2026/2027-11 |
| Anggota | 11S23003 — Sefa Nathan Situmeang |
| Anggota | 11S23011 — Moses Romulus Simangunsong |
| Anggota | 11S23020 — D. Yophanci P. Sihombing |
| Program studi | Sarjana Informatika |
| Institusi | Institut Teknologi Del |
| Fakultas pada naskah | Fakultas Informatika dan Teknik Elektro |
| Pembimbing pada naskah 17 Oktober | Ranty Deviana Siahaan, S.Kom., M.Eng. |
| Pembimbing pendamping pada naskah 17 Oktober | Romasi Gohanna Sibarani, S.Kom., M.Eng. |

Nama pembimbing dicatat sebagai isi naskah, bukan bukti tanda tangan/pengesahan. Riwayat lebih lama pernah memuat variasi nama dan NIM Yophanci yang berbeda; gunakan identitas terbaru di atas untuk konteks kerja, tetapi dokumen administratif tetap perlu dicocokkan dengan data resmi. Jangan menggunakan identitas mahasiswa 11S22 pada PDF TA pendahulu untuk kelompok sekarang.

## 2. Satu aplikasi, dua kelompok TA

Pada 8 September, pengguna menyampaikan bahwa LeveLearn dikerjakan dua kelompok, proyeknya satu, tetapi judul yang dibawakan harus berbeda. Pengguna juga merujuk organisasi/repository `https://github.com/levelearn-2-0`. [C08]

Makna operasionalnya: aplikasi bersama tidak berarti semua kelompok mengerjakan penelitian yang identik. Judul, kontribusi, dan pengujian kelompok pengguna tidak boleh disalin begitu saja ke kelompok lain. Detail pembagian fitur dan judul terbaru kelompok lain belum ditemukan secara lengkap; jangan mengarangnya.

Ada pula dua PDF TA tahun akademik 2025/2026 yang dilampirkan. PDF itu konteks pengembangan terdahulu, bukan identitas TA kelompok pengguna tahun 2026/2027. Nama internal seperti “kelompok Bang Ralph” dan “kelompok Charlos” perlu dijelaskan sebagai rujukan ke pengembang/penelitian terdahulu, bukan otomatis nama dua kelompok TA pengguna saat ini. Lihat file 06.

## 3. Judul kerja dan tujuan

Judul terakhir yang ditegaskan dalam percakapan:

**Multimodal Video Understanding Berbasis Vision-Language Model untuk Summarization, Question Generation, dan Temporal Grounding pada LeveLearn.** [C09, C12]

Judul tersebut adalah acuan kerja; keberadaannya tidak membuktikan persetujuan seminar. Dalam laporan aktivitas masih terdapat ungkapan “topik belum difinalisasi”. Ini dapat berarti proses akademik masih berlangsung, bukan otomatis membatalkan judul kerja.

Maksud pengembangan adalah mengolah isi video pembelajaran menjadi pendamping yang membantu mahasiswa membaca kembali penjelasan, mencoba latihan, dan menelusuri bagian video yang menjadi sumber. AI diharapkan memahami hubungan antara penjelasan verbal dan tampilan visual. Pada fokus logika, tampilan itu dapat berupa simbol, formula, tabel kebenaran, atau langkah deduksi.

Pengguna tidak hanya menginginkan fitur yang “bisa mengeluarkan teks”. Ia membutuhkan penjelasan yang lebih mudah dipahami, benar secara makna, dan jelas sumbernya; soal yang mempunyai kunci/pembahasan yang dapat dipertanggungjawabkan; dan waktu bukti yang benar. [C12, C19]

## 4. Masalah yang ingin ditangani

Alur argumentasi yang dibahas adalah sebagai berikut:

1. Video menggabungkan penjelasan lisan dan informasi visual.
2. Dalam pembelajaran, informasi penting dapat terlewat; istilah atau ungkapan tertentu dapat sulit dipahami.
3. Pada materi formal, kesulitan itu juga dapat melibatkan simbol, formula, hubungan premis–kesimpulan, dan alasan suatu langkah.
4. Pendamping tertulis dapat menyajikan ulang informasi secara lebih terstruktur dan menjelaskan istilah dengan bahasa yang mudah diikuti.
5. Latihan membantu memeriksa pemahaman, sedangkan bukti waktu memungkinkan kembali ke sumber penjelasan.
6. Pemakaian AI multimodal diajukan untuk diuji karena transkrip mungkin tidak mempertahankan semua informasi yang terlihat.

Poin-poin tersebut adalah argumentasi dan kebutuhan bukti, bukan laporan bahwa seluruh mahasiswa IT Del telah terbukti mengalami masalah tertentu. Pengamatan video oleh tim tidak sama dengan survei kesulitan mahasiswa. Literatur tentang video secara umum juga tidak otomatis membuktikan keberhasilan LeveLearn. [D06, C15, D17]

Pengguna meminta dukungan literatur untuk empat hubungan: melewatkan informasi penting; kesulitan istilah/ungkapan; hambatan menghubungkan verbal–visual; dan manfaat penjelasan yang lebih sederhana. Pada 19 Oktober fokus itu diperjelas menjadi dua kebutuhan: **metode transformasi penjelasan** dan **bukti empiris dampaknya pada pemahaman**. [C15, C19]

## 5. Ruang lingkup sebelum arahan 20 Oktober

Dokumen riset empiris 6 Oktober memuat pilihan berikut. [D06]

| Domain | Cakupan yang dibahas |
| --- | --- |
| Logika Proposisi | Formula, interpretasi, ekuivalensi, tableaux |
| Sistem Deduksi Proposisi | Gentzen dan Hilbert |

Istilah, operator, tabel kebenaran, validitas argumen, aturan inferensi, dan urutan pembuktian masuk konteks pembahasan. Ketersediaan video yang benar-benar meliputi tableaux/Gentzen/Hilbert belum dapat diasumsikan hanya dari label video “logika”.

Pada batas lama, logika predikat, kuantor, resolusi predikat, Skolemization, BDD, dan logika temporal bukan korpus utama. Gerbang logika bukan otomatis bagian korpus utama. Hal ini adalah batas domain yang dipakai saat itu, dan perlu ditinjau kembali bila pengguna/dosen kemudian menetapkan perluasan domain.

“Temporal grounding” pada judul berarti mencari waktu bukti di video; **bukan mata kuliah/topik logika temporal**. “Login” dalam nama workbook observasi adalah konteks Logika Informatika, bukan autentikasi aplikasi.

## 6. Perubahan terbaru mengenai domain

Pada 20 Oktober, pengguna menyampaikan arahan dosen bahwa video pembelajaran **tidak harus untuk mata kuliah dan materi yang sudah ada di LeveLearn sebelumnya**. [C20]

Ini membuka pilihan objek video. Namun, bukti yang tersedia belum menetapkan mata kuliah, bahasa pemrograman, atau domain pengganti. Status yang benar: fokus kerja terdokumentasi adalah logika, dengan kelonggaran domain dari dosen yang belum diterjemahkan menjadi pilihan final. File konteks ini tidak memilih domain baru atas nama pengguna.

Jika domain berubah, perubahan perlu diterapkan konsisten pada latar belakang, gap, korpus, anotasi, rubrik, contoh soal, target peserta, dan kesimpulan. Mengubah satu kalimat judul saja tidak cukup untuk menyelaraskan rancangan.

## 7. Kontribusi yang dimaksud dan batasnya

Pada rancangan 17 Oktober, kontribusi diarahkan pada adaptasi model dan evaluasi tiga keluaran yang saling terhubung, beserta integrasi draf–review–publikasi yang dapat ditelusuri. Pengguna juga kini membutuhkan pembandingan Qwen-VL dengan model lain. [D17, C20]

Menggunakan Qwen, menggunakan bahasa Indonesia, atau menambahkan tiga tombol tidak sendiri membuktikan kebaruan ilmiah. Kebaruan harus dijelaskan lewat perbandingan penelitian terdekat dan pertanyaan yang benar-benar diuji. Jangan mengklaim sistem pertama di dunia atau model terbaik tanpa bukti.

Penelitian ini belum dilaporkan selesai. Belum ada hasil aktual fine-tuning, skor model, peningkatan belajar, biaya produksi, maupun keberhasilan seluruh fungsi yang bisa diklaim dari konteks yang diperiksa.
