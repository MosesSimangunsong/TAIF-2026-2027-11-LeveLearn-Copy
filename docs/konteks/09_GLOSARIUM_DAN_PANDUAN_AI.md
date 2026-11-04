# Glosarium dan panduan AI penerima

## 1. Istilah internal proyek

| Istilah | Makna dalam konteks ini |
| --- | --- |
| TA | Tugas Akhir; penelitian dan pengembangan untuk program Sarjana Informatika |
| LeveLearn | Aplikasi pembelajaran yang sudah memiliki fondasi; menjadi tempat integrasi penelitian |
| TAIF-2026/2027-11 | Kode kelompok pengguna sekarang |
| TAIF-20252026-10 / -11 | Identitas pada PDF TA pendahulu; bukan kelompok pengguna sekarang |
| IF 25 | Mahasiswa Informatika angkatan 2025 sebagai sasaran rancangan; bukan 25 peserta |
| Login dalam nama Excel | Rujukan Logika Informatika pada konteks pengamatan video; bukan fitur masuk akun |
| Ide 1 | Video menjadi materi tertulis/pendamping |
| Ide 2 | Video menjadi soal, kunci, dan pembahasan |
| Ide 3 / timestamp otomatis | Temporal grounding atau pencarian waktu bukti |
| LA | Laporan Aktivitas; harus mencatat kegiatan nyata, bukan mengubah rencana menjadi capaian |
| RPS | Rencana Pembelajaran Semester; pernah tersedia dalam pembahasan, bukan alasan otomatis membatasi semua video ke materi lama |
| Kelompok Charlos / Bang Ralph | Rujukan informal pada pengembang/TA terdahulu; lihat file 06 |
| Dosen/admin | Pihak yang memasukkan sumber dan menyiapkan konten pada alur yang dibahas |
| Review dosen/pengajar | Pemeriksaan, koreksi, persetujuan/penolakan sebelum konten dipakai mahasiswa |
| Proposal final | Naskah yang selesai disusun untuk tinjauan pada versi tertentu; bukan jaminan semua keputusan disahkan |

## 2. Istilah keluaran dan data

| Istilah | Makna |
| --- | --- |
| Summarization | Pemilihan dan pemadatan isi; bagian dari materi pendamping, bukan keseluruhan kebutuhan |
| Reformulasi/penjelasan ulang | Menyajikan makna dengan bahasa/urutan yang lebih mudah diikuti |
| Lexical simplification | Penyederhanaan pilihan kata/ungkapan dengan menjaga makna |
| Pengayaan | Contoh/analogi tambahan AI yang tidak berasal langsung dari video dan harus dipisahkan |
| QG | Question Generation, pembangkitan pertanyaan/soal |
| QA | Question–Answer, pasangan pertanyaan dan jawaban |
| MCQ | Multiple-Choice Question, soal pilihan ganda |
| Distractor | Opsi pengecoh yang salah tetapi masuk akal |
| Temporal grounding | Menemukan interval video yang mendukung klaim atau jawaban |
| Timestamp / span | Titik waktu / rentang waktu awal–akhir |
| Seek | Memindahkan pemutar ke posisi waktu tertentu |
| Frame / keyframe | Gambar pada suatu waktu / frame terpilih yang mewakili informasi |
| Segmentasi | Membagi video menjadi unit penjelasan yang utuh |
| Offset | Posisi awal segmen relatif terhadap video penuh |
| ASR | Pengubahan ucapan menjadi teks |
| OCR | Pengubahan tulisan pada gambar menjadi teks |
| Kurasi | Memilih sumber yang sesuai dan layak |
| Anotasi | Menambahkan label/acuan untuk materi, soal, konsep, modalitas, atau bukti |
| Ground truth/acuan emas | Referensi yang diperiksa; tidak otomatis sama dengan keluaran AI |
| Klaim atomik | Pernyataan tunggal yang dapat diperiksa dukungannya |
| Sumber/pengayaan | Dua asal konten yang harus dibedakan agar atribusi tidak menyesatkan |

## 3. Istilah model dan eksperimen

| Istilah | Makna |
| --- | --- |
| VLM | Vision-Language Model, model yang menghubungkan informasi visual dan bahasa |
| LLM | Large Language Model, model bahasa besar |
| Multimodal | Menggunakan lebih dari satu bentuk informasi; rancangan utama menggunakan frame dan transkrip |
| Checkpoint | Versi bobot model tertentu |
| Fine-tuning | Adaptasi parameter melalui contoh pelatihan; berbeda dari prompt saja |
| LoRA / QLoRA | Pilihan teknik adaptasi parameter; QLoRA memanfaatkan kuantisasi bobot dasar dalam pendekatannya |
| Adapter | Parameter tambahan yang dilatih untuk adaptasi |
| Inferensi | Penggunaan model untuk menghasilkan keluaran |
| M0 / M1 | Model dasar / model setelah adaptasi pada rancangan proposal |
| V / T | Dengan frame / tanpa frame pada kondisi inferensi |
| Ablasi | Menghilangkan komponen untuk menilai pengaruhnya |
| Pilot | Uji pendahuluan untuk kelayakan dan penyempurnaan protokol |
| Split | Pembagian data latih, validasi, dan uji |
| Leakage | Kebocoran informasi/data uji ke pengembangan atau masukan yang tidak seharusnya |
| End-to-end | Evaluasi rangkaian keluaran model sendiri, termasuk hubungan kegagalan antarbagian |
| tIoU | Irisan durasi prediksi/acuan dibagi gabungannya |
| Yield soal layak | Jumlah soal layak dibagi jumlah yang diminta, sehingga kegagalan menghasilkan tetap dihitung |
| Adjudikasi | Penyelesaian perbedaan setelah penilaian independen |
| Pretest/posttest | Tes sebelum/sesudah perlakuan belajar |
| DSRM | Kerangka penelitian pengembangan dan evaluasi artefak |
| Provenance | Jejak sumber, versi model, konfigurasi, dan perubahan keluaran |

Definisi ini untuk orientasi proyek, bukan pengganti sumber ilmiah atau dokumentasi model yang benar-benar dipilih.

## 4. Istilah domain logika

| Istilah | Penjelasan singkat |
| --- | --- |
| Proposisi | Pernyataan yang dapat dinilai benar atau salah dalam konteks logika |
| Formula | Susunan simbol sesuai aturan bahasa formal |
| Interpretasi | Penetapan nilai untuk menentukan nilai formula |
| Konektif/operator | Misalnya negasi, konjungsi, disjungsi, implikasi, ekuivalensi |
| Premis / konklusi | Dasar argumen / kesimpulan yang diturunkan |
| Validitas | Tidak ada interpretasi yang membuat seluruh premis benar tetapi konklusi salah |
| Tableaux | Metode bercabang untuk menganalisis keterpenuhan/kontradiksi formula |
| Gentzen | Rujukan sistem deduksi; bentuk yang dipakai harus ditentukan dari materi, jangan mencampur deduksi natural dan kalkulus sekuen tanpa penjelasan |
| Hilbert | Sistem yang menggunakan skema aksioma dan aturan inferensi |

Label video “logika” belum memastikan ia membahas domain yang dipilih. Logika predikat/kuantor dan logika temporal berbeda dari logika proposisi. Jangan menggunakan istilah grounding temporal sebagai alasan memasukkan logika temporal ke korpus.

## 5. Panduan kerja AI berikutnya

1. Baca file 00, 02, dan 08, kemudian seluruh file topik yang diperlukan. Untuk orientasi penuh, baca kesepuluh file.
2. Nyatakan mana keputusan pengguna, arahan dosen, rancangan proposal, temuan kode, dan usulan baru.
3. Pertahankan tiga keluaran setara dan cakupan materi yang lebih luas daripada ringkasan.
4. Saat membahas domain, bawa kelonggaran dosen 20 Oktober tanpa mengarang pengganti.
5. Saat membahas Qwen, bawa rencana fine-tuning serta kebutuhan pembandingan model; jangan mengklaim keunggulan yang belum diuji.
6. Saat membantu hipotesis, mulai dari pertanyaan dan indikator; jangan memperlakukan usulan AI lama sebagai hipotesis final.
7. Saat menulis proposal, baca naskah yang benar-benar akan diedit. Paket ini bukan transkripsi lengkap semua versi proposal.
8. Saat mengutip literatur, baca sumber asli dan verifikasi metadata; daftar peran literatur di paket ini tidak menggantikan artikel.
9. Saat membuat dataset, bedakan kandidat, pilot, latih, validasi, dan uji. Jangan menggunakan semua angka lama sebagai satu dataset final.
10. Saat mengevaluasi model, gunakan keluaran sebelum koreksi pengajar; saat uji mahasiswa, gunakan versi yang diperiksa.
11. Saat coding, inspeksi repository yang diberikan sekarang. Nama entitas pada proposal belum tentu tabel yang sudah ada.
12. Saat melaporkan progres, gunakan pekerjaan yang terbukti selesai. Jangan menulis “berhasil meningkatkan” sebelum hasil tersedia.
13. Jelaskan istilah internal sebelum memakai singkatannya. Gunakan bahasa yang mudah dipahami tanpa menghilangkan ketepatan.
14. Pertahankan ketidakpastian yang berpengaruh; jangan bertanya ulang hal yang sudah eksplisit, tetapi jangan pula mengisi kekosongan dengan asumsi.

## 6. Salah tafsir yang harus dicegah

| Salah tafsir | Koreksi |
| --- | --- |
| Tiga keluaran berarti salah satunya boleh sekadar pelengkap | Pengguna meminta kedudukan setara |
| Semua tambahan AI dilarang | Pengayaan diperbolehkan jika dipisahkan dan diperiksa |
| Semua materi termasuk pengayaan boleh diberi timestamp sumber | Timestamp tidak boleh mengatribusikan contoh baru ke video |
| Materi yang lebih pendek otomatis lebih dipahami | Pemahaman perlu bukti dan pengukuran tersendiri |
| Qwen-VL yang dipilih pasti Qwen3-VL 8B | Varian/ukuran final belum ditemukan |
| Fine-tuning berarti mahasiswa melatih ulang saat membuka video | Adaptasi adalah tahap penelitian, bukan aktivitas belajar rutin |
| Ada ml_service berarti modul video AI sudah tersedia | Arsip itu berisi pengelompokan pengguna untuk gamifikasi |
| Essay grader adalah pemeriksa kebenaran deduksi | Arsip menghitung kemiripan embedding |
| 17 video unik berarti dataset siap fine-tuning | Masih kandidat dan memerlukan kurasi/anotasi |
| Empat kondisi berarti empat keluarga model berbeda | Rancangan memakai satu checkpoint, dua status adaptasi, dua input |
| Review dosen adalah bukti otomatis keluaran mentah berkualitas | Kualitas setelah edit berbeda dari kualitas model |
| Hasil uji mahasiswa membuktikan efek murni visual | Pengalaman belajar mencakup beberapa komponen |
| Dosen membolehkan domain baru berarti domain sudah diganti | Belum ditemukan pilihan pengganti |
| Hipotesis adalah hasil yang wajib diwujudkan | Hipotesis diuji dan dapat tidak didukung |
| Penelitian gagal bila model tidak unggul | Hasil negatif yang diuji dengan benar tetap temuan penelitian |

## 7. Konteks minimum bila kapasitas AI terbatas

LeveLearn adalah aplikasi pembelajaran bersama dengan dua kelompok TA yang harus memiliki judul berbeda. Kelompok pengguna TAIF-2026/2027-11 mengerjakan arah VLM untuk tiga keluaran setara: materi penjelasan, soal pilihan ganda dengan kunci/pembahasan, dan bukti waktu. Materi harus lebih dari ringkasan, menjaga makna, dan membedakan pengayaan AI. Dosen/admin menyiapkan URL, AI membuat draf, pengajar memeriksa sebelum mahasiswa memakai. Qwen-VL dengan fine-tuning adalah arah pengguna, tetapi checkpoint dan konfigurasi belum final. Model dinilai sebelum koreksi; manfaat belajar diuji terpisah. Fokus kerja sebelumnya Logika Proposisi/Sistem Deduksi Proposisi; dosen 20 Oktober membolehkan video di luar materi lama tanpa menetapkan domain pengganti. Dosen juga meminta justifikasi Qwen, jurnal, aplikasi serupa, urgensi VLM, dan pembandingan model lain. Hipotesis dan rincian eksperimen belum final. Tidak ada hasil fine-tuning atau peningkatan belajar yang telah dibuktikan dalam paket ini. Baca file lain sebelum memberi keputusan teknis atau mengedit proposal.
