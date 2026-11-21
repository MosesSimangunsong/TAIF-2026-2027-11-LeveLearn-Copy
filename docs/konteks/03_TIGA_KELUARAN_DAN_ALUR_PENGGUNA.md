# Tiga keluaran dan alur pengguna

Kebutuhan inti berasal dari penegasan pengguna 12 Oktober; rincian operasional di bawah mengikuti rancangan proposal 17 Oktober dan tetap berstatus rencana. [C12, D17]

## 1. Materi pendamping: lebih luas daripada ringkasan

Materi pendamping adalah penyajian kembali isi video agar pembaca dapat mengikuti konsep dan penalaran. Ringkasan inti tetap ada, tetapi bukan satu-satunya isi. Pengguna menginginkan penjelasan istilah teknis, simbol, formula, dan langkah penalaran/pembuktian dengan bahasa yang lebih mudah dipahami tanpa kehilangan ketepatan makna.

Pada fokus logika, materi dapat mencakup makna istilah proposisi/premis, arti operator, hubungan suatu formula dengan tabel kebenaran, dan alasan penggunaan aturan inferensi. Ini penjelasan jenis isi yang dikehendaki, bukan klaim bahwa semua video memuat semua unsur tersebut.

**Ilustrasi buatan untuk menerangkan maksud, bukan kutipan video/data:** jika video membahas `p ∧ q`, materi dapat menjelaskan bahwa keduanya harus benar agar konjungsi benar. Memendekkan kalimat menjadi “konjungsi p dan q” belum tentu membantu orang yang belum memahami simbolnya.

Penyederhanaan tidak boleh menghilangkan syarat, negasi, urutan, atau asumsi yang menentukan kebenaran. Bahasa yang lancar tidak cukup jika konsepnya salah. Kebutuhan bukti bahwa penjelasan sederhana benar-benar membantu pemahaman masih menjadi pekerjaan literatur dan evaluasi, bukan temuan TA yang sudah tersedia. [C19]

## 2. Isi sumber dan pengayaan AI

| Aspek | Materi berbasis sumber | Pengayaan AI |
| --- | --- | --- |
| Asal | Informasi yang diucapkan/ditampilkan atau dijelaskan ulang dari sumber | Contoh atau analogi baru yang tidak terdapat dalam video |
| Tujuan | Menjelaskan isi video secara setia | Membantu pemahaman dengan tambahan yang relevan |
| Label | Terhubung dengan sumber video | Terpisah dan jelas sebagai tambahan |
| Timestamp | Menunjuk bukti isi yang benar-benar didukung | Jangan memberi waktu yang menyatakan contoh baru itu ada di video |
| Pemeriksaan | Dukungan sumber dan kebenaran konsep | Kebenaran, relevansi, dan risiko menyesatkan |

Pengayaan diperbolehkan; tidak wajib selalu ada. Draf pengayaan belum boleh diberi label “telah diperiksa pengajar” sebelum pemeriksaan dilakukan. Soal berbasis video tidak boleh diam-diam memerlukan fakta dari pengayaan sebagai satu-satunya sumber jawaban. [D17]

Kebenaran konsep berbeda dari kesetiaan pada video. Sebuah video dapat keliru; menyalin kekeliruannya setia terhadap sumber tetapi tidak benar secara ilmiah. Sebaliknya, tambahan yang benar belum tentu berasal dari video. Rubrik perlu memisahkan dua dimensi itu.

## 3. Soal, kunci, dan pembahasan

Question Generation berarti membangkitkan soal. Bentuk yang dibahas adalah soal pilihan ganda beserta opsi, kunci, dan pembahasan. Proposal 17 Oktober merencanakan empat opsi A–D, tepat satu kunci, dan target tiga soal untuk segmen yang mempunyai cukup konsep. Angka itu rancangan protokol, bukan ketentuan final semua video. [D17]

Kelayakan soal melibatkan:

1. Dapat dijawab dari isi video atau penerapan konsep yang cukup dijelaskan video.
2. Pokok soal jelas dan tidak ambigu.
3. Satu opsi benar; opsi lain menjadi pengecoh yang masuk akal.
4. Kunci sesuai konsep.
5. Pembahasan menjelaskan alasan kunci, bukan hanya mengulang pilihan.
6. Pembahasan memiliki dukungan sumber yang dapat ditelusuri.

“Berbasis video” tidak mengharuskan menyalin satu kalimat persis. Namun, pertanyaan tidak boleh mengandalkan teori luar yang belum tersedia lalu diklaim terjawab oleh video. Dua opsi yang sebenarnya ekuivalen dapat membuat soal tidak layak walaupun bahasa terlihat baik.

Latihan yang dibuat AI berbeda dari instrumen tes penelitian. Tes untuk mengukur pemahaman mahasiswa perlu disusun/disahkan pengajar dan setara antarkelompok. Jangan memakai jawaban latihan yang sudah dibahas sebagai posttest lalu menafsirkan skor sebagai bukti pemahaman baru tanpa mempertimbangkan kebocoran. [D17]

## 4. Temporal grounding

Temporal grounding adalah pencarian lokasi waktu yang mendukung klaim materi atau jawaban. Pengguna menginginkan mahasiswa dapat kembali ke bagian video yang menjelaskan jawaban, bukan sekadar mendapat teks pembahasan. [C09, C12]

Timestamp dapat berupa satu titik, sedangkan kebutuhan bukti lebih tepat dinyatakan sebagai rentang awal–akhir. Satu jawaban mungkin memerlukan beberapa rentang yang saling melengkapi, atau mempunyai beberapa bukti alternatif yang masing-masing cukup. Rancangan anotasi perlu membedakan keduanya. [D17]

**Ilustrasi, bukan data:** definisi di 01:10–01:30 dan contoh di 03:00–03:20 sama-sama diperlukan. Itu dua bagian wajib, bukan pilihan salah satu. Jika penjelasan lengkap diulang pada 05:00–05:25, pengulangan dapat menjadi alternatif bukti yang cukup.

Waktu yang valid secara format belum tentu relevan secara isi. Angka 02:00 berada dalam durasi video, tetapi bisa menunjuk pembukaan yang tidak mendukung jawaban. Jika sumber tidak memuat bukti, sistem perlu dapat menyatakan bukti tidak cukup, bukan mengarang interval.

Bedakan tiga fungsi:

- **Prediksi bukti:** model menentukan bagian relevan.
- **Navigasi pemutar:** aplikasi membuka posisi yang sudah ditentukan.
- **Sinkronisasi materi:** bagian materi yang ditandai mengikuti waktu pemutaran.

Tombol seek yang bekerja tidak membuktikan grounding benar. Grounding yang benar juga masih memerlukan integrasi pemutar yang bekerja.

## 5. Alur pengajar dan mahasiswa

Alur konseptual yang konsisten dalam diskusi adalah sebagai berikut. [D06, C12, D17]

1. Dosen/admin mengimpor berkas video pembelajaran (MP4) melalui seret-lepas atau tombol pilih berkas. Masukan lewat URL tidak didukung.
2. Sistem memeriksa berkas dan menyiapkan transkrip, frame, segmen, dan waktu sesuai konfigurasi yang nanti dipilih.
3. Model menghasilkan draf materi, soal/pembahasan, dan bukti waktu.
4. Draf mentah disimpan untuk evaluasi, bersama sumber dan konfigurasi pembangkitannya.
5. Pengajar memeriksa, menyunting, menyetujui, atau menolak keluaran.
6. Konten yang disetujui dipublikasikan di LeveLearn.
7. Mahasiswa menonton, membaca pendamping, mengerjakan latihan, melihat pembahasan sesuai aturan, dan membuka bukti video.

Pemrosesan yang terjadi sebelum konten diterbitkan berbeda dari tampilan yang mengikuti video ketika mahasiswa menonton. Tidak ada keputusan bahwa model harus menghasilkan semua konten secara live saat video diputar. Proposal justru mengecualikan pemrosesan siaran langsung dari rancangan utama.

Fine-tuning juga bukan proses yang diulang setiap pengajar mengunggah video. Fine-tuning adalah tahap adaptasi model dalam penelitian; inferensi memakai model tersebut untuk menghasilkan keluaran.

## 6. Kebutuhan aplikasi dalam rancangan

| Kebutuhan | Perilaku yang direncanakan |
| --- | --- |
| Berkas dan metadata | Berkas tidak valid (format, ukuran, rusak, tanpa audio) ditolak dengan alasan jelas |
| Status pemrosesan | Pengajar dapat mengetahui antrean, proses, selesai, atau gagal |
| Keterkaitan keluaran | Materi, soal, dan bukti merujuk sumber dan versi yang tepat |
| Sumber vs pengayaan | Dipisah agar asal konten tidak menyesatkan |
| Review | Draf dapat disunting/disetujui/ditolak; versi mentah tetap terjaga |
| Materi tersinkronisasi | Posisi video membantu menandai materi; navigasi manual tetap tersedia |
| Latihan | Kunci/pembahasan ditampilkan sesuai aturan pengerjaan |
| Bukti | Dapat membuka satu atau beberapa interval yang relevan |
| Evaluasi | Konfigurasi, respons, kegagalan, penilaian, waktu dapat ditelusuri |

Tabel ini menjelaskan kebutuhan dalam [D17], bukan laporan fitur sudah dibangun. Nama endpoint, format JSON, sistem antrean, deployment, dan ambang kinerja belum dibakukan dalam konteks yang tersedia.
