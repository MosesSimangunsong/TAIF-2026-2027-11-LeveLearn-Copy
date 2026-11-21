# Evaluasi, hipotesis, dan metodologi

## 1. Tiga lapisan evaluasi

Kebutuhan eksplisit pengguna adalah menilai hasil AI sebelum koreksi, membandingkan adaptasi/visual, dan memisahkan manfaat belajar mahasiswa. [C12]

| Lapisan | Objek | Pertanyaan |
| --- | --- | --- |
| Model | Keluaran mentah | Seberapa benar, lengkap, layak, dan tepat bukti waktunya? |
| Sistem | Perilaku integrasi | Apakah pemrosesan, review, publikasi, akses, dan pemutar bekerja? |
| Pengguna | Konten diperiksa + pengalaman aplikasi | Apakah dapat digunakan dan bagaimana hasil pemahamannya? |

Konten yang telah diperbaiki dosen tidak boleh dipakai untuk mengklaim akurasi mentah model. Uji mahasiswa terhadap paket video+materi+latihan+antarmuka tidak mengisolasi pengaruh fine-tuning saja.

## 2. Rumusan masalah pada rancangan proposal

Menurut dokumen 17 Oktober, tiga kelompok pertanyaan penelitian adalah: cara merancang/mengimplementasikan adaptasi dan integrasi; kualitas tiga keluaran serta pengaruh visual/adaptasi; dan kelayakan penggunaan setelah pemeriksaan pengajar. [D17]

Tiga pertanyaan penelitian tidak sama dengan tiga jenis keluaran. Pertanyaan implementasi dan kualitas sama-sama mencakup materi, soal, dan grounding. Pertanyaan penggunaan menilai paket pendampingnya.

Hasil yang diharapkan mencakup korpus terkurasi/teranotasi, model atau adapter beserta konfigurasi, prototipe terintegrasi, dan laporan evaluasi. Ini target penelitian, bukan daftar artefak yang sudah selesai.

## 3. Hipotesis belum final

Pada 20 Oktober pengguna masih meminta cara menyusun hipotesis, bukan mengesahkan rumusan tertentu. [C20-H]

| Arah yang pernah disarankan AI | Status |
| --- | --- |
| Fine-tuning meningkatkan kualitas keluaran | Usulan arah hipotesis; indikator dan redaksi final belum diputuskan |
| Menghilangkan visual menurunkan kualitas | Usulan arah hipotesis/ablasi; bukan hasil dan belum diterima sebagai rumusan final |
| Kelompok LeveLearn lebih baik setelah mempertimbangkan pretest | Usulan hipotesis pengguna; desain dan ukuran sampel belum final |
| Keberhasilan implementasi dan tugas penggunaan | Tujuan/proposisi yang dibahas; jangan otomatis dipaksakan menjadi hipotesis statistik |

Hipotesis merupakan dugaan yang dapat diuji, bukan target yang harus dibuat benar. Langkah pengembangan hipotesis yang belum selesai ialah menghubungkan rumusan masalah → variabel/pembanding → indikator → dasar literatur → prosedur analisis. Paket ini tidak menetapkan hipotesis pengganti atas nama pengguna.

## 4. Rubrik materi pada rancangan 17 Oktober

Enam dimensi: dukungan sumber, kebenaran konsep/simbol, cakupan konsep, kejelasan, ketepatan deduksi ketika relevan, dan kualitas pengayaan yang dinilai terpisah. [D17]

Klaim sumber dibedakan menjadi didukung, bertentangan, atau tidak cukup didukung. Pengayaan yang diberi label benar tidak masuk penyebut kesetiaan terhadap sumber. Tambahan yang disamarkan sebagai isi video tetap merupakan masalah dukungan sumber.

Skala kejelasan 1–4 dalam rancangan: sulit diikuti; perlu banyak perbaikan; cukup jelas dengan perbaikan kecil; jelas/runtut. Nilai bahasa yang tinggi tidak menghapus kesalahan konsep. Dimensi yang tidak berlaku tidak boleh otomatis diberi skor sempurna.

Rumus rancangan:

- Dukungan sumber = klaim sumber didukung / seluruh klaim sumber.
- Cakupan konsep = konsep acuan yang dijelaskan benar / seluruh konsep inti acuan.

Keluaran kosong tidak dianggap mempunyai dukungan sumber sempurna. Dukungan dan cakupan dibaca bersama; keluaran sangat pendek dapat setia tetapi kehilangan banyak konsep penting.

## 5. Rubrik soal

Soal layak harus memenuhi keterjawaban, tepat satu kunci, pembahasan benar/bersumber, relevansi, kejelasan, dan pengecoh yang layak. Jangan meluluskan soal salah kunci karena rata-rata skor bahasanya tinggi. [D17]

Yield soal layak = jumlah soal layak / jumlah soal yang diminta. Bila diminta tiga dan hanya dua keluar, keduanya layak, yield tetap 2/3. Ini ilustrasi definisi, bukan hasil TA. Kegagalan menghasilkan butir tetap diperhitungkan.

Penilaian aspek butir disimpan agar sebab kegagalan bisa dijelaskan. Dalam rancangan, jika model mengeluarkan lebih dari tiga soal, tiga pertama dipakai dan pelanggaran jumlah dicatat; aturan tersebut perlu dibekukan sebelum uji.

## 6. Evaluasi grounding

Rancangan memakai overlap waktu dan pemeriksaan dukungan semantik. [D17]

`tIoU(P,G) = durasi(P ∩ G) / durasi(P ∪ G)`

P adalah gabungan interval prediksi, G gabungan interval acuan yang dibutuhkan. Jika ada beberapa alternatif bukti yang masing-masing cukup, alternatifnya harus dianotasi sebelum melihat prediksi; jangan membuat acuan baru sesudahnya agar skor naik.

Rancangan recall memakai ambang 0,3; 0,5; 0,7, dengan 0,5 sebagai ambang utama. Satu prediksi didefinisikan sebagai satu himpunan interval per QA; definisi ini perlu dijelaskan bila dibandingkan dengan benchmark lain. Prediksi kosong/tidak valid pada kasus positif mendapat skor nol. Kasus tanpa bukti dinilai lewat kemampuan menolak, terpisah dari tIoU kasus positif.

Interval yang sangat panjang dapat mencakup bukti tetapi juga terlalu banyak bagian tidak relevan. Karena itu overlap dan kebenaran dukungan perlu dilaporkan bersama. Toleransi tombol seek bukan alasan melonggarkan anotasi model.

## 7. Perbandingan dan analisis

Rancangan mendefinisikan `Δadaptasi = skor(M1-V) − skor(M0-V)` dan `Δvisual = skor(M1-V) − skor(M1-T)`. Selisih tidak diasumsikan positif.

Tiga indikator utama yang tercatat dalam [D17] adalah cakupan konsep benar, yield soal layak, dan recall pada tIoU 0,5. Dukungan sumber, kebenaran konsep, dan dukungan semantik tetap dilaporkan. Tidak ada satu skor total yang boleh menyembunyikan kunci salah dengan bahasa bagus.

Skor segmen diringkas pada video. Sumber yang berkaitan tetap dikelompokkan. Banyak soal dari satu video tidak diperlakukan sebagai banyak video independen. Bootstrap berkelompok, interval kepercayaan 95%, uji berpasangan, kemungkinan Wilcoxon, dan koreksi Holm dibahas dalam rancangan; pemilihan analisis akhir bergantung karakter/ukuran data. Tidak ada hasil statistik aktual dalam paket ini.

Dua penilai bekerja independen, kondisi disamarkan sejauh memungkinkan, lalu perbedaan diselesaikan. Kesepakatan dihitung sebelum adjudikasi. Cohen’s kappa/weighted kappa merupakan pilihan yang dijelaskan, bukan angka yang sudah diperoleh. Hasil tidak signifikan tidak berarti kedua kondisi ekuivalen.

ROUGE/BERTScore pernah muncul dalam diskusi/dokumen lama, tetapi bukan metrik utama rancangan 17 Oktober. Inspirasi pemeriksaan klaim dari FActScore tidak berarti menjalankan metrik resmi FActScore. Hakim AI otomatis tidak menggantikan penilaian domain tanpa validasi.

## 8. Uji mahasiswa

Sasaran pada rancangan 17 Oktober adalah mahasiswa Informatika angkatan 2025. Sebutan “IF 25” berarti angkatan tersebut, bukan jumlah 25 peserta. Jumlah peserta, pembagian kelompok aktual, instrumen, dan jadwal belum final. [D17]

| Kelompok rancangan | Pengalaman |
| --- | --- |
| Pembanding | Video yang sama; tes melalui Google Forms |
| LeveLearn | Video yang sama dengan pendamping yang telah diperiksa; tes setara pada LeveLearn |

Pretest–posttest sudah tertulis sebagai rencana dalam dokumen 17 Oktober. Jangan menganggap pembahasan awal yang belum final sebagai bukti pretest telah dilakukan. Video, waktu belajar, tujuan, akses sumber saat tes, dan waktu umpan balik perlu disetarakan sesuai protokol.

Jika pembagian acak tidak dapat dilakukan dan memakai kelas yang ada, jangan melabelinya eksperimen acak. Keberhasilan tugas membuka materi, menjawab latihan, mencari bukti, waktu penyelesaian, dan kendala juga direncanakan diukur. Kuesioner 1–5 tentang kejelasan/kemudahan/kenyamanan adalah instrumen lokal yang diusulkan, bukan otomatis SUS.

Perbedaan skor kelompok dapat dipengaruhi paket fitur dan antarmuka. Jangan mengatribusikan seluruh perbedaan kepada Qwen atau visual saja. Perlu membedakan pemahaman yang diukur tes dari persepsi “lebih nyaman/mudah dibaca”.

## 9. Metodologi dan pengujian sistem

Proposal menggunakan DSRM sebagai kerangka pengembangan artefak. Alur kerja yang dijelaskan meliputi identifikasi masalah/tujuan, kurasi/anotasi, pengembangan, demonstrasi, evaluasi, dan komunikasi. Ini penjabaran pekerjaan proyek; jangan menulisnya sebagai kutipan literal daftar tahap asli DSRM tanpa membaca sumber metodologinya. [D17]

Skenario fungsi dalam rancangan mencakup berkas unggahan tidak valid atau unggahan terputus; worker gagal/permintaan berulang; struktur/waktu tidak valid; review dan persetujuan; pencegahan akses draf; label pengayaan; bukti multiinterval; putar/jeda/geser; kunci sebelum tes selesai; dan perubahan versi sumber/konten. Semua masih hasil yang diharapkan, bukan tes yang sudah lulus.

Analisis kesalahan direncanakan memisahkan ASR, pembacaan simbol, konsep, deduksi, penambahan tidak didukung, ambiguitas soal, kunci, dan temporal. Biaya/waktu mencakup prapemrosesan, inferensi, retry, komputasi, dan pemeriksaan pengajar; belum ada angka aktual.

Jadwal relatif 16 minggu dan pembagian peran pada proposal adalah estimasi sejak protokol disepakati, bukan tanggal kalender atau capaian tim. Hasil negatif tetap dapat menjawab penelitian jika prosedur dan analisisnya benar.
