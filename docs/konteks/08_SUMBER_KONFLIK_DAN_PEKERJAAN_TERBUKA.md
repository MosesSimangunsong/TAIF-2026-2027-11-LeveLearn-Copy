# Sumber, konflik versi, dan pekerjaan terbuka

## 1. Bagaimana paket ini dibuktikan

Paket ini menyatukan bukti yang tersedia, tetapi tidak menganggap semua bukti sama kuat. Pesan pengguna eksplisit lebih kuat untuk keputusan daripada saran AI. Dokumen proposal membuktikan apa yang tertulis pada rancangan itu, bukan bahwa eksperimen telah dilakukan. Kode membuktikan isi arsip yang dibaca, bukan perilaku deployment.

Riwayat percakapan ditelusuri kembali secara tematik dan terarah. Hasilnya memuat tanggal, atribusi pengguna/AI, dan potongan/ringkasan pesan; sebagian bukan teks pesan penuh. Cuplikan percakapan yang ditampilkan dalam konteks saat ini juga dipakai. Penelusuran tidak menyediakan ekspor seluruh chat. Ketika tidak ada bukti persetujuan, paket menggunakan status terbuka/usulan.

Tidak dilakukan riset web baru untuk memverifikasi seluruh jurnal atau kemampuan produk. Tugas ini adalah konsolidasi konteks historis, bukan audit bibliografi baru. Nama literatur disajikan sebagai yang pernah dibahas, dengan batas verifikasinya.

## 2. Register percakapan

| Kode | Sumber/tanggal | Yang ditopang |
| --- | --- | --- |
| C08 | “Lihat Proyek GitHub”, 8 September 2026; pengguna pada 08:49:26 UTC menurut hasil penelusuran | Satu proyek LeveLearn, dua kelompok, judul berbeda; tautan organisasi GitHub |
| C19SEP | Diskusi tiga ide, 19 September 2026 | Video→materi, video→soal, timestamp; usulan AI lama soal sebagai fokus |
| C28SEP | Percakapan 28 September 2026 | Fokus historis C, URL lintas kanal, banyak rincian belum final |
| C09 | Percakapan 9 Oktober 2026, beberapa pesan | Kebutuhan rangkuman/soal dengan pembahasan pada waktu tertentu; judul; Qwen dengan fine-tuning |
| C10 | “Review Bab 1 LeveLearn”, 10 Oktober 2026 | Instruksi review pengguna; kritik dan nilai 78/100 merupakan jawaban AI |
| C12 | Percakapan 12 Oktober 2026 termasuk permintaan analisis PDF dan penegasan proyek | Tiga keluaran setara; materi lebih luas; pengayaan; domain; fine-tuning; evaluasi mentah dan manfaat belajar terpisah |
| C14 | Catatan diskusi pengamatan video 14 Oktober dalam konteks riwayat | Tim menandai momen, jenis masalah, alasan, ringkasan; belum membuktikan kesulitan peserta |
| C15 | Permintaan penguatan latar belakang/kalimat bukti 15 Oktober dalam konteks riwayat | Empat klaim literatur; sumber 2021–kini/Scopus untuk tugas tersebut; format penandaan PDF |
| C16 | Percakapan/laporan aktivitas 16 Oktober, ditemukan kembali | Identitas kelompok terbaru; progres riset/proposal; topik masih proses finalisasi |
| C19 | “Cari Skill Riset AI”, “Literatur Penyederhanaan Penjelasan”, dan “Pencarian Literatur VLM”, 18–19 Oktober | Efisiensi, DOI benar, 2020–tanggal pencarian, tanpa duplikasi; metode penyederhanaan dan bukti pemahaman |
| C20 | “Menyusun Hipotesis Penelitian”, 20 Oktober; enam catatan dosen terlihat dalam konteks dan ditemukan kembali | Alasan Qwen, jurnal, aplikasi serupa, kelonggaran domain, urgensi VLM, perbandingan model |
| C20-H | Percakapan yang sama, 20 Oktober | Pengguna bertanya arti/langkah hipotesis; usulan H2a/H2b/H3 berasal dari AI; penerimaan final tidak ditemukan |
| C20-L | “Seleksi Literatur LeveLearn”, 20 Oktober | Permintaan memilih file bacaan; jawaban AI terdahulu melaporkan 65 dari 210 dan daftar prioritas |

Kode C14/C15 terutama berasal dari konteks riwayat yang tersedia, bukan pembacaan transkrip penuh baru. Detail yang tidak diperlukan tidak ditambahkan. Tanggal lebih tua tidak boleh mengalahkan instruksi terbaru hanya karena dokumennya lebih panjang.

Contoh pesan eksplisit yang menjadi jangkar:

- Pada 8 September pengguna menjelaskan bahwa proyek LeveLearn dikerjakan dua kelompok, judul berbeda, proyek satu.
- Pada 20 Oktober pengguna menulis: “tidak harus dibuat vdio pembelajaran untuk mata kuliah dan materi yang ada di levelearn sebelumnya”. Kelonggaran ini tidak menyebut domain pengganti.
- Dalam percakapan hipotesis pengguna memperjelas: “maksud saya gimana cara mengerjakan nya?” Ini kebutuhan bantuan proses, bukan persetujuan hipotesis final.

## 3. Register dokumen yang dibaca

| Kode | Berkas | Cakupan pemeriksaan dan otoritas |
| --- | --- | --- |
| D17 | `Konteks_Lengkap_Proposal_LeveLearn_Bab_I-III.md`, dibuat 17 Oktober | Dibaca bagian penjelasan konteks/metode hingga awal transkripsi; dokumen total 1.740 baris. Sumber sekunder yang menjelaskan proposal; lampiran transkripsi penuh tidak dibaca seluruhnya |
| D06 | `Konteks_Riset_Empiris_Bab_1_LeveLearn.md`, dibuat 6 Oktober | Seluruh 114 baris dibaca; domain, batas literatur, alur, dan batas klaim |
| PDF-CONTOH | `Proposal_TA_LeveLearn_Bab_I-III(1).pdf` | Bagian awal dibaca; abstrak menguraikan Python/percabangan/perulangan dan empat input OCR/frame. D17 menyebutnya acuan struktur |
| LAMA11 | `S1IF_TAIF-20252026-11.pdf` | Teks diekstrak; bagian awal/sampul dibaca untuk identitas/topik adaptive gamification. Tidak dilakukan review seluruh isi |
| LAMA10 | `S1IF_TAIF-20252026-10.pdf` | Teks diekstrak; bagian awal/sampul dibaca untuk identitas/topik chatbot. Tidak dilakukan review seluruh isi |
| KONSEP-VLM | `Penelitian VLM untuk E-Learning(2).docx` | Teks paragraf dibaca; rancangan konseptual tiga ide dan daftar literatur awal. Tidak dianggap bibliografi terverifikasi |
| KODE | Lima ZIP backend, web, mobile, ml_service, essay_grader | Inventaris dan komponen terpilih dibaca statis; rincian pada file 06. Tidak dijalankan |

KONSEP-VLM memuat pembahasan streaming/real-time dan daftar judul dengan tahun rentang atau metadata belum lengkap. Keberadaan teks itu tidak membuat streaming menjadi scope terbaru dan tidak membuktikan setiap judul/venue/DOI benar. Paket ini sengaja tidak menyalin daftar tersebut sebagai daftar pustaka sah.

## 4. Lokator dokumen untuk penelusuran ulang

ID berikut adalah pengenal sumber yang benar-benar terlihat pada sesi penyusunan. AI lain mungkin tidak mempunyai akses ke penyimpanan yang sama; jika tidak, minta berkas yang relevan, jangan mengarang isinya.

| Nama | ID sumber |
| --- | --- |
| Konteks proposal 17 Oktober | `libfile_80d36e83e6808191a0029916ab14192c` |
| Konteks riset empiris 6 Oktober | `libfile_37ff977a22a48191aad81a2b913ae2da` |
| PDF contoh proposal | `libfile_9196b0531be08191bef01e8ca65f1540` |
| TA pendahulu -11 | `libfile_07c38a7355b88191999d05c4b2fb2f47` |
| TA pendahulu -10 | `libfile_b4beeaa55c048191b055bae6fe572e21` |
| essay_grader ZIP | `libfile_64fb457215d4819198d53372586bbca8` |
| ml_service ZIP | `libfile_4d25fb5760c48191b632aefd2ae16d98` |
| FrontendWeb ZIP | `libfile_cf165d26ee0881919dd01f28685d152a` |
| Mobile ZIP | `libfile_ec988a86983c81918053f307d422815e` |
| Backend ZIP | `libfile_9f83c7558ab48191be2347b4567aeac6` |


## 5. Konflik dan cara menyelesaikannya

| Konflik | Penanganan dalam paket |
| --- | --- |
| NIM Yophanci pada hasil riwayat 12 September berbeda | Memakai pesan 16 Oktober dan D17: 11S23020; data administratif resmi tetap menjadi rujukan jika diperbarui |
| Fokus C/Python pada dokumen lama vs logika pada dokumen terbaru | Menandai C/Python historis/contoh struktur; tidak memindahkannya ke scope terbaru |
| Logika “tetap” pada D17 vs kelonggaran dosen 20 Oktober | Mempertahankan fokus kerja sambil mencatat keputusan domain final terbuka |
| QG fokus utama pada usulan September vs tiga keluaran setara | Penegasan pengguna 12 Oktober mengendalikan |
| Qwen sebagai rencana vs dosen meminta pembanding | Rencana Qwen+fine-tuning tetap ada; justifikasi/perbandingan belum selesai, bukan keputusan pindah model |
| “Belum ada video” vs penyisipan/pemutar yang ditemukan | Menghindari klaim absolut; membedakan tampilan video dan pipeline VLM |
| 20+4 video vs 17 kandidat unik | Angka berbeda konteks, bukan kontradiksi dataset final; keduanya belum ukuran final eksperimen |
| Pretest awal belum final vs sudah tertulis dalam D17 | D17 membuktikan rancangan tertulis; tidak membuktikan pelaksanaan/pengesahan |
| Hipotesis disarankan AI vs pengguna masih meminta langkah | Tetap usulan, tidak dipromosikan menjadi keputusan |
| “Proposal final” vs belum ada hasil | Final naskah untuk tinjauan tidak sama dengan final penelitian |

## 6. Pekerjaan terbuka setelah 20 Oktober

Daftar ini mencatat kekosongan bukti/keputusan, bukan menetapkan penugasan baru kepada anggota.

| Area | Belum tersedia/final | Dampak |
| --- | --- | --- |
| Domain | Pilihan setelah kelonggaran dosen | Menentukan data, argumen, rubrik, dan peserta |
| Model | Versi/ukuran Qwen, pembanding, justifikasi final | Menentukan kelayakan dan makna klaim keunggulan |
| Hipotesis | Rumusan yang diterima, variabel, indikator, arah uji | Belum boleh diberi label hipotesis final |
| Data | Video/kelompok sumber final, durasi, segmen, akses | Belum ada ukuran dataset final |
| Anotasi | Acuan materi/soal/bukti, penilai tersedia, protokol negatif | Belum ada ground truth final |
| Komputasi | GPU/memori, ASR, frame, konfigurasi adaptasi | Belum dapat menjanjikan biaya/kecepatan |
| Perbandingan lintas model | Daftar kandidat dan protokol adil | Empat kondisi satu checkpoint belum cukup menjawabnya |
| Aplikasi serupa | Bukti implementasi VLM dan perbandingan fungsi | Jangan menebak dari klaim pemasaran |
| Implementasi | API/skema final, worker, versi publikasi, pengujian | Diagram proposal bukan bukti fitur tersedia |
| Evaluasi pengguna | Peserta, instrumen, penempatan kelompok, jadwal | Belum dapat mengklaim dampak belajar |
| Hasil | Skor, statistik, biaya, latensi, error analysis aktual | Tidak boleh diisi angka ilustrasi |
| Akademik | Persetujuan judul/protokol dan jadwal resmi | Nama file “final” bukan bukti pengesahan |
| Kolaborasi | Pembagian final antarkelompok dan antaranggota | Usulan peran bukan kesepakatan pekerjaan |

## 7. Cara memperbarui sumber konteks

Saat ada keputusan baru, catat tanggal, siapa yang memutuskan, sumber pesan/dokumen, bagian lama yang diganti, dan akibatnya pada file lain. Jangan hanya menambah kalimat baru sehingga dua keputusan berlawanan terlihat sama-sama aktif.

Jika pengguna memilih domain baru, perbarui file 00–05 dan kebutuhan literatur di file 07. Jika model/checkpoint dipilih, perbarui file 04–05. Jika hipotesis disetujui, bedakan rumusan final dari usulan lama di file 02 dan 05. Jika ada hasil eksperimen, simpan metode/config dan sumber hasil sebelum menuliskan kesimpulan.

Paket ini mengutamakan batas yang jujur daripada kelengkapan palsu. Informasi yang tidak ditemukan tidak diisi dari kebiasaan umum penelitian atau dugaan tentang niat dosen.
