# **BAB III** **METODOLOGI**

Bab ini menjelaskan pendekatan penelitian, objek, tahapan pengembangan artefak, pengumpulan dan analisis data, kebutuhan perangkat, serta jadwal. Semua kegiatan pelatihan model, pengujian dan evaluasi diuraikan sebagai rencana penelitian, bukan hasil yang telah diperoleh. Rancangan mempertahankan tiga keluaran yang dinilai setara, yaitu materi penjelasan, soal pilihan ganda beserta kunci dan pembahasan, serta rentang waktu bukti video.

## **3.1 Pendekatan** 

### **3.1.1 Basis aplikasi dan titik pengembangan**

LeveLearn menjadi lingkungan integrasi fitur pembelajaran yang dikembangkan dalam penelitian ini, melanjutkan pengembangan platform pada penelitian sebelumnya \[2\], \[3\]. Layanan baru akan memproses video di latar belakang agar antarmuka pengajar tidak harus menunggu satu permintaan HTTP sampai selesai. Pengembangan dipisahkan dari fitur yang tidak menjadi objek penelitian dan diuji pada salinan lingkungan pengembangan sebelum migrasi data.

### **3.1.2 Studi pendahuluan video**

Dua berkas pengamatan tim memuat 8 dan 10 entri video. Setelah pencocokan identitas YouTube, terdapat 17 video unik karena video dengan ID hbeomrVgmJY tercantum pada kedua berkas. Lembar analisis berisi 11 dan 35 catatan berentang waktu, sehingga terdapat 46 catatan. Satu catatan merupakan unit pengamatan, bukan satu sampel independen atau satu bukti kesulitan mahasiswa.

Judul dan isi catatan menunjukkan 11 kandidat utama mengenai proposisi,  tabel kebenaran, ekuivalensi, dan inferensi; 3 video mengenai predikat atau kuantor; serta 3 video gerbang logika. Pengelompokan ini merupakan hasil penyaringan dokumen, bukan hasil verifikasi ulang seluruh video. Video predikat dan kuantor dikeluarkan dari korpus utama. Video gerbang logika tidak dimasukkan kecuali segmen tertentu benar-benar sesuai batas proposisional dan disetujui dalam kurasi.

**Tabel 3.1 Temuan studi pendahuluan dan tindak lanjut**

| Temuan pada berkas  | Makna untuk penelitian | Tindak lanjut |
| ----- | ----- | ----- |
| Ada video yang tercatat dua kali. Contohnya video “Hukum-hukum Logika Proposisi” muncul di daftar awal dan di daftar akhir dengan tautan yang sama.  | Satu sumber terhitung ganda, sehingga jumlah sumber tampak lebih banyak dari yang sebenarnya.  | Samakan video berdasarkan tautan atau ID video. Pertahankan satu entri, dan simpan kedua catatan aslinya sebagai bahan pembanding.  |
| Catatan pengamatan sudah mencakup tiap video, tetapi baru berupa catatan awal. Isinya cuplikan konsep, rumus, soal, dan waktu kemunculannya.  | Bahan awal ini cukup untuk memetakan konsep dan urutan waktu penjelasan.  | Periksa setiap catatan dan beri anotasi acuan sebelum dipakai sebagai data.  |
| Hampir semua catatan hanya menyebut “suara dan visual”. Belum ada catatan tentang apa yang ditambahkan visual di luar ucapan pengajar.  | Kehadiran suara dan visual bersamaan sudah terlihat, tetapi belum terbukti bahwa visual memberi informasi tambahan.  | Tambahkan kolom informasi yang hanya muncul lewat visual, seperti diagram, tulisan di layar, atau simbol. Dengan begitu informasi yang hilang bisa dilihat jika yang tersedia hanya transkrip.  |
| Waktu pada kolom uraian tidak selalu cocok dengan kolom waktu. Contohnya beberapa catatan tertulis rentang waktu yang sama dengan video lain, padahal kolom waktunya berbeda.  | Rentang waktu belum sepenuhnya dapat diandalkan.  | Putar ulang sumber, lalu seragamkan penulisan waktu di semua catatan.  |
| Metadata video belum seragam. Format durasi berbeda-beda, dan penilaian suara, visual, serta keutuhan penjelasan ditulis dengan istilah yang tidak baku. Beberapa video disebut bersuara kurang jelas karena musik atau suara terlalu halus.  | Kualitas sumber belum terdokumentasi dengan merata.  | Lengkapi dan bakukan durasi, bahasa, kualitas suara, kualitas visual, dan keutuhan penjelasan, dengan skala penilaian yang sama untuk semua video.  |
| Materi yang tercatat baru proposisi, operator logika, hukum ekuivalensi, inferensi, kuantor, dan gerbang logika. Tableaux, Gentzen, dan Hilbert belum dibahas secara eksplisit di video mana pun.  | Kumpulan awal belum mewakili seluruh sistem deduksi.  | Cari video tambahan dan laporan cakupan yang benar-benar tersedia. Jika sumbernya memang tidak ada, tuliskan itu sebagai keterbatasan penelitian  |

Sebagai contoh kebutuhan pemeriksaan, pada salah satu catatan, uraian evaluasi mengulang rentang waktu dari catatan lain, sehingga tidak sesuai dengan kolom waktunya. Pada catatan lain, waktu akhir pengamatan sedikit melampaui durasi yang tertulis di daftar video. Ketidaksesuaian ini belum menunjukkan mana waktu yang benar, sehingga sumber perlu diperiksa langsung. Uraian tentang validitas argumen juga perlu ditulis hati-hati. Yang diuji adalah apakah gabungan premis secara tautologis mengimplikasikan kesimpulan, bukan apakah gabungan semua premis dan kesimpulan selalu benar.

Studi pendahuluan ini menunjukkan bahwa calon materi sudah tersedia dan masih ada pekerjaan kurasi yang harus diselesaikan. Studi ini belum membuktikan bahwa mahasiswa mengalami kesulitan tertentu, bahwa visual selalu diperlukan, atau bahwa data sudah cukup untuk *fine-tuning*. Temuan ini dipakai untuk merancang anotasi dan pengambilan sampel, bukan sebagai bukti keberhasilan metode.

## **3.2 Lokasi, Waktu, dan Objek Penelitian**

Pengguna utama terdiri atas dosen/admin sebagai pengelola dan pemeriksa konten, serta mahasiswa sebagai pengguna materi. Peneliti membutuhkan akses ke keluaran mentah dan catatan eksperimen tanpa mengubah versi publikasi. Hak akses dibedakan agar mahasiswa tidak melihat draf, kunci sebelum waktunya, atau konten yang ditolak.

**Tabel 3.2 Kebutuhan fungsional yang diusulkan**

| Kode | Kebutuhan | Kriteria penerimaan |
| :---- | :---- | :---- |
| F01 | Mendaftarkan URL dan metadata video | Identitas video tersimpan; masukan tidak valid menghasilkan pesan yang jelas |
| F02 | Menjalankan pemrosesan dan melihat status | Status antre, diproses, selesai, atau gagal tercatat dan dapat diperiksa |
| F03 | Menghasilkan soal, kunci, dan pembahasan | Setiap keluaran merujuk segmen dan versi pemrosesan yang sama |
| F04 | Memisahkan sumber dan pengayaan | Jenis isi terlihat; pengayaan tidak memiliki bukti sumber palsu |
| F05 | Memeriksa, menyunting, menyetujui, atau menolak | Draf mentah tetap tersimpan; hanya versi disetujui dapat diterbitkan |
| F06 | Menampilkan rujukan segmen sumber | ID dan waktu sesuai metadata; tidak memakai prediksi interval |
| F07 | Menyajikan latihan dan umpan balik | Kunci dan pembahasan muncul setelah aturan pengerjaan terpenuhi |
| F08 | Membuka segmen pada pemutar | Tautan membuka video serta posisi yang sesuai versi konten |
| F09 | Mengekspor data evaluasi | Identitas kondisi, keluaran, waktu proses, dan penilaian dapat ditelusuri |

Kebutuhan nonfungsional meliputi keterlacakan versi, pencegahan publikasi tanpa persetujuan, pemulihan kegagalan tanpa duplikasi, dan keterbacaan notasi pada layar. Waktu pemrosesan serta penggunaan memori dicatat sebagai ukuran kelayakan. Ambang layanan dipilih berdasarkan hasil pilot dan tidak dinyatakan telah terpenuhi sebelum pengukuran.

## **3.3 Tahapan Penelitian**

### **3.3.1 Kondisi dan unit pembandingan**

Eksperimen menggunakan rancangan 2 × 2: keadaan model sebelum atau sesudah *fine-tuning*, dan masukan dengan atau tanpa *frame*. Semua kondisi memakai checkpoint dasar yang sama. Model yang disebut “dasar” adalah checkpoint instruksi yang dipilih sebelum adaptasi domain, bukan model yang sama sekali belum pernah dilatih.

**Tabel 3.3 Kondisi eksperimen**

| Kode | Keadaan model | Masukan | Peran |
| :---- | :---- | :---- | :---- |
| M0-V | Model dasar | Transkrip, waktu, dan frame | Pembanding utama sebelum fine-tuning |
| M1-V | Model hasil fine-tuning | Transkrip, waktu, dan frame | Kondisi pengembangan utama |
| M0-T | Model dasar yang sama | Transkrip dan waktu; tanpa frame | Ablasi visual pada model dasar |
| M1-T | Model hasil fine-tuning yang sama | Transkrip dan waktu; tanpa frame | Ablasi visual setelah adaptasi |

Sumber: rancangan penelitian.

Perbandingan utama adalah M1-V terhadap M0-V. Perbandingan M1-V terhadap M1-T dan M0-V terhadap M0-T memeriksa ketergantungan terhadap masukan visual. M1-T tetap menggunakan model yang dilatih dengan data multimodal, sehingga penurunan nilainya dapat dipengaruhi perubahan distribusi masukan. Ablasi ini tidak membuktikan keunggulan terhadap model teks yang dilatih secara optimal.

Unit analisis utama adalah video atau kelompok sumber yang independen. Segmen dan soal dalam video yang sama tidak dihitung sebagai tambahan video independen. Hasil per segmen tetap disimpan untuk analisis kesalahan, kemudian diagregasi per video sebelum perbandingan statistik.

### **3.3.2 Kontrol dan prosedur inferensi**

Semua kondisi menggunakan segmen, transkrip otomatis, instruksi tugas, anggaran panjang jawaban, serta aturan pembangkitan yang sama. Kondisi visual menggunakan *frame* yang identik. Inferensi utama direncanakan deterministik dengan sampling dinonaktifkan apabila didukung, sehingga tidak diperlukan pemilihan hasil terbaik dari beberapa percobaan. Ketidakdeterministikan perangkat dicatat bila terjadi.

Setiap segmen yang lolos kurasi ditargetkan menghasilkan tiga soal berbeda, masing-masing dengan empat opsi dan satu kunci. Target jumlah merupakan ketentuan rancangan, bukan temuan bahwa durasi tertentu selalu cukup untuk tiga soal. Pada uji pendahuluan, kecukupan konsep dan pengulangan butir diperiksa. Segmen yang belum utuh dapat digabung dengan konteks bersebelahan yang masih satu topik sebelum konfigurasi dibekukan. Pada evaluasi utama, jumlah soal yang kurang, soal berulang, dan informasi tidak didukung tetap dihitung sebagai kegagalan; generator tidak menerima soal atau kunci acuan.

Batas segmen dan kebijakan pemilihan *frame* ditetapkan sebelum evaluasi utama, lalu digunakan sama pada seluruh kondisi. Pengajar memeriksa dukungan isi segmen terhadap setiap soal dan pembahasan tanpa memberikan jawaban acuan kepada generator. Rujukan waktu disalin dari metadata segmen; tidak ada eksperimen yang meminta model menemukan interval bukti dari pasangan pertanyaan–jawaban.

**Tabel 3.4 Kontrol eksperimen dan pencatatannya**

| Komponen | Aturan kontrol |
| :---- | :---- |
| Model | Nama checkpoint, revisi, adapter, kuantisasi, dan versi pustaka dicatat |
| Masukan | Batas segmen dan transkrip sama pada seluruh kondisi; modalitas mengikuti rancangan pembanding |
| Prompt | Templat serta batas keluaran dibekukan setelah pilot |
| Referensi | Disusun sebelum melihat keluaran uji; tidak diberikan kepada generator |
| Pemilihan konfigurasi | Pemilihan durasi dan batas hanya pada data pendahuluan; dibekukan sebelum uji |
| Kegagalan | Keluaran kosong, format salah, dan bukti tidak cukup tetap tercatat |
| Penilaian | Urutan diacak, kode kondisi disamarkan, rubrik sama |

Sumber: rancangan penelitian.

### **3.3.3 Uji pendahuluan dan keputusan konfigurasi**

Pilot memeriksa apakah model dapat membaca formula pada resolusi yang dipilih, memuat jumlah *frame*, menghasilkan format yang dapat diparsing, dan menjalankan pelatihan sesuai memori yang tersedia. Konfigurasi dimulai dari checkpoint yang paling realistis untuk perangkat, lalu disesuaikan berdasarkan validasi. Ukuran model tidak diperbesar hanya demi nama model apabila menyebabkan pemotongan konteks yang merusak penjelasan.

LoRA menjadi kandidat awal adaptasi; QLoRA dipertimbangkan jika dukungan implementasi dan kebutuhan memori sesuai \[33\], \[34\]. Rank adapter, learning rate, batch efektif, jumlah epoch, target modul, serta kebijakan penghentian ditulis dalam log. Pemilihan checkpoint mempertimbangkan kualitas ketiga tugas pada validasi dan gejala overfitting, bukan loss pelatihan saja. Setelah protokol dibekukan, data uji hanya dijalankan untuk pelaporan akhir.

## **3.4 Analisis Dataset dan Anotasi Referensi**

### **3.4.1 Kurasi dan kecukupan data**

Korpus awal berasal dari kandidat pada studi pendahuluan, kemudian dilengkapi terutama untuk deduksi. Video harus sesuai topik, memiliki penjelasan yang cukup utuh, dapat diakses secara sah, serta memiliki bagian visual dan audio yang dapat diperiksa. Video dengan kekeliruan substantif dikeluarkan dari korpus utama atau ditempatkan sebagai kasus kesalahan sumber yang dilaporkan terpisah. Bagian di luar topik tidak dimasukkan hanya untuk menambah jumlah data.

Jumlah akhir belum ditetapkan karena 17 video unik merupakan kumpulan kandidat. Sebelum pelatihan utama, inventaris harus memuat jumlah video, jumlah kelompok sumber, durasi, segmen, distribusi topik, contoh tiap tugas, dan status hak pemrosesan. Kecukupan diperiksa berdasarkan keterwakilan subtopik, jumlah sumber independen, stabilitas validasi, dan kemampuan menyediakan data uji yang terpisah. Jika kandidat belum cukup, pengumpulan dilanjutkan; hasil kecil tidak dibungkus sebagai bukti generalisasi luas.

### **3.4.2 Pembagian data**

Pembagian direncanakan sekitar 70% latih, 15% validasi, dan 15% uji pada tingkat kelompok sumber, setelah duplikasi diperiksa. Persentase bersifat sasaran, sehingga jumlah aktual mengikuti ukuran kelompok dan keterwakilan topik. Semua segmen, versi unggahan, atau materi yang hampir sama dari satu sumber berada pada bagian yang sama. Seri kuliah dengan slide berulang dikelompokkan untuk mengurangi kebocoran.

Data pilot diambil dari bagian pengembangan dan tidak masuk uji akhir. Uji mencakup kedua domain dan variasi hubungan audio–visual sejauh korpus memungkinkan. Jika pemisahan ini tidak menghasilkan cukup sumber independen pada suatu domain, data perlu ditambah sebelum klaim antardomain dibuat. Daftar pembagian dan seed disimpan, dan tidak diubah karena hasil uji buruk.

### **3.4.3 Skema anotasi**

Anotator menonton segmen dan memeriksa keutuhan topik, konsep inti, notasi, serta urutan penalaran. ID segmen dan waktu awal–akhir dicatat dari prapemrosesan. Anotasi acuan mencakup soal, kunci, pembahasan, dan dukungan isi sumber. Jika konteks penting berada di luar batas, batas diperbaiki pada tahap kurasi sebelum keluaran uji dinilai. Pengetahuan domain digunakan untuk menilai kebenaran, sedangkan video digunakan untuk memastikan dukungan sumber.

**Tabel 3.5 Struktur anotasi referensi**

| Komponen | Informasi yang disimpan |
| :---- | :---- |
| Sumber | ID video, URL, judul, durasi, bahasa, kelompok sumber, hak akses, hash berkas bila tersedia |
| Segmen | ID, waktu global, durasi aktual, topik, konsep, alasan penyesuaian batas, status pemeriksaan |
| Konteks sumber | Konsep, istilah, notasi, dan urutan penalaran yang diperlukan dalam segmen |
| Pengayaan | Contoh atau analogi tambahan, alasan pedagogis, status benar dan relevan; tanpa klaim sumber video |
| Soal | Pokok soal, empat opsi, kunci, pembahasan, konsep yang diuji, bukti jawaban |
| Rujukan segmen | ID video dan segmen, waktu awal–akhir dari prapemrosesan, kecukupan dukungan isi; bukan interval prediksi |
| Modalitas | Didukung audio, visual, keduanya saling melengkapi, atau keduanya mengulang; alasan penetapan |
| Kendali mutu | Anotator, pemeriksa, versi, perbedaan penilaian, dan keputusan penyelesaian |

Sumber: rancangan penelitian.

### **3.4.4 Pemeriksaan anotasi**

Setidaknya dua penilai yang menguasai logika direncanakan menilai data uji secara independen. Tim mahasiswa dapat menyiapkan draf anotasi, sedangkan pengajar atau penilai domain memeriksa konsep dan kunci. Kalibrasi menggunakan data pilot dengan contoh benar, ambigu, serta salah operator. Pedoman diperbaiki sebelum anotasi uji dibekukan.

Pengajar meninjau apakah setiap batas berada pada akhir penjelasan atau pergantian subtopik yang wajar. Batas tidak boleh memisahkan premis, formula, dan langkah deduksi yang diperlukan untuk memahami kesimpulan. Durasi aktual, alasan penyesuaian batas, dan keputusan pemeriksa disimpan. Ketidaksepakatan dicatat sebelum adjudikasi. Setelah data uji dibekukan, batas tidak diubah berdasarkan baik atau buruknya keluaran model.

## **3.5 Analisis Alur Pemrosesan dan Pembangkitan**

### **3.5.1 Prapemrosesan dan masukan model**

Sistem memvalidasi sumber serta hak akses, mencatat durasi, dan mengekstrak audio serta *frame*. ASR menghasilkan transkrip bertanda waktu. OCR disiapkan untuk kondisi pembanding. Transkrip, *frame*, dan teks OCR disejajarkan dengan ID video serta waktu global yang sama. Segmentasi mengikuti kesatuan topik sebagaimana dijelaskan pada Subbab 2.3.3; target awal sekitar tiga menit merupakan pilihan rancangan yang diinformasikan oleh statistik LSDBench \[19\], bukan durasi optimal yang telah dibuktikan untuk penelitian ini.

Kandidat batas disusun pada akhir ujaran yang lengkap dengan mempertimbangkan perubahan subtopik, penanda wacana, perubahan slide, dan selesainya contoh atau pembuktian. Dari batas awal, dipilih kandidat batas semantik yang paling dekat dengan sasaran durasi. Pengajar meninjau apakah konteks sudah utuh. Jika belum, batas diperpanjang sampai penalaran selesai atau segmen digabung dengan bagian bersebelahan yang masih membahas topik sama. Bagian administratif dipisahkan dan tidak dijadikan konteks soal. Setiap penyesuaian dicatat; durasi bukan alasan memotong formula atau langkah deduksi.

Uji pendahuluan menggunakan video di luar kelompok uji utama. Kandidat sasaran dua, tiga, dan empat menit dibandingkan pada video yang sama dengan model, *prompt*, dan kebijakan *sampling frame* yang tetap. Jumlah *frame* aktual dan batas kapasitas konteks dicatat karena durasi berbeda dapat mengubah kebutuhan masukan. Setiap kandidat dinilai berdasarkan keutuhan konteks, hasil soal dan pembahasan sebelum penyuntingan, pengulangan butir, kesalahan notasi, serta waktu pemrosesan. Perbandingan diagregasi per video agar jumlah segmen yang lebih banyak tidak otomatis memberi bobot lebih besar.

Konfigurasi dipilih bersama pengajar dengan mendahulukan kelengkapan konteks dan kebenaran isi, lalu *yield* soal layak dan waktu pemrosesan sebagai pertimbangan tambahan. Bila ketiga kandidat belum memadai, aturan batas ditinjau pada data pendahuluan dan perubahan dicatat. Konfigurasi, alasan pemilihan, serta statistik durasi dibekukan sebelum evaluasi utama dan diterapkan sama pada semua kondisi model. Segmen tetap memakai identitas kelompok sumber induknya; segmentasi tidak menambah jumlah sumber independen.

Contoh pelatihan memuat instruksi QG atau AE, transkrip segmen, *frame* sesuai kondisi, serta keluaran acuan yang telah diperiksa. Metadata sumber disimpan bersama contoh. Seluruh contoh dari video atau kelompok sumber uji dilarang masuk pelatihan maupun pemilihan konfigurasi. Pengayaan yang belum diperiksa tidak digunakan sebagai target pelatihan.

### **3.5.2 Urutan pembangkitan**

Pembangkitan dilakukan dalam dua tahap. Satu pemanggilan QG per segmen menghasilkan tiga soal dengan empat opsi dan satu kunci. Validasi memeriksa format, jumlah butir, dan struktur opsi. Setiap soal yang lolos diteruskan ke satu pemanggilan AE dengan konteks segmen yang sama untuk menjelaskan alasan kunci benar dan setiap pengecoh salah. Jika tiga soal lolos, terdapat satu pemanggilan QG dan tiga pemanggilan AE, di luar percobaan perbaikan. Layanan menautkan metadata sumber, memvalidasi hasil, menyimpan draf, dan meneruskannya untuk pemeriksaan pengajar sebelum publikasi.

Layanan mengambil waktu awal–akhir dari metadata segmen dan menyajikannya dalam detik terhadap video penuh. Jika ekstraksi memakai waktu lokal, offset dikonversi satu kali. Validasi memastikan 0 ≤ waktu awal \< waktu akhir ≤ durasi video dan ID sumber sesuai. Model tidak boleh mengganti metadata tersebut. Kesalahan relasi atau waktu ditandai sebagai kegagalan data atau integrasi, sedangkan respons mentah dan hasil penguraian tetap disimpan terpisah.

**Tabel 3.6 Spesifikasi keluaran pembangkitan**

| Keluaran | Struktur minimum | Aturan |
| :---- | :---- | :---- |
| Pembahasan (AE) | Alasan kunci benar, langkah penalaran, alasan setiap pengecoh salah, ID segmen | Bahasa sederhana; istilah dijelaskan saat pertama muncul; isi didukung segmen |
| Pengayaan | Teks, jenis contoh/analogi, hubungan konsep, status pemeriksaan | Terpisah dari sumber; rentang bukti tidak diisi |
| Soal | Tiga pertanyaan, opsi A–D, satu kunci per soal, konsep, ID segmen | Dapat dijawab dari video; tidak bergantung pada pengayaan |
| Rujukan sumber | ID video, ID segmen, waktu awal–akhir | Disalin dari metadata prapemrosesan; tidak diprediksi oleh model |
| Metadata | Model, adapter, prompt, konfigurasi, waktu proses, versi | Respons mentah tetap tersimpan |

Sumber: rancangan penelitian.

Pengulangan otomatis akibat format gagal dibatasi dan dicatat jika digunakan untuk operasi sistem. Evaluasi utama menggunakan respons pertama agar tidak memilih keluaran terbaik tanpa pelaporan. Percobaan ulang operasional dianalisis sebagai biaya tambahan dan tidak mengganti rekaman utama.

## **3.6 Analisis Integrasi ke LeveLearn**

### **3.6.1 Arsitektur dan alur pemeriksaan**

Antarmuka pengajar mengirim permintaan pemrosesan ke backend LeveLearn. Backend membuat pekerjaan dan meneruskannya ke worker layanan video/model. Worker menyimpan artefak serta hasil, sementara backend mengelola status dan hak akses. Antarmuka pemeriksaan menampilkan draf berdampingan dengan sumber. Konten baru terhubung ke Material dan Assessment setelah disetujui.

![](../gambar/gambar-3-1-arsitektur-integrasi.png)

**Gambar 3.1 Rancangan arsitektur integrasi layanan video**

Sumber: rancangan penelitian.

![](../gambar/gambar-3-2-alur-draf-pemeriksaan-publikasi.png)

**Gambar 3.2 Alur draf, pemeriksaan, dan publikasi**

Sumber: rancangan penelitian.

Pengajar dapat mengoreksi, meminta pemrosesan ulang, atau menolak. Setiap tindakan membuat versi atau catatan keputusan. Ketika video atau versi materi berubah, bukti yang terkait perlu diperiksa kembali. Mahasiswa hanya mengakses versi terbit; penghapusan draf dari tampilan tidak menghapus rekaman eksperimen yang diperlukan.

### **3.6.2 Rancangan penyimpanan dan tampilan**

Entitas pada Tabel 3.7 merupakan usulan logis dan belum dinyatakan telah ada pada skema lama. Implementasi dapat menyesuaikan nama tabel sepanjang relasi dan jejak versi tetap dipertahankan. Penyimpanan URL saja tidak cukup untuk menjaga reproducibility jika video eksternal berubah; metadata serta hash salinan yang diizinkan disimpan ketika tersedia.

**Tabel 3.7 Entitas tambahan yang diusulkan**

| Entitas | Isi dan relasi utama |
| :---- | :---- |
| VideoSource / VideoSegment | Identitas sumber, durasi, kelompok, interval segmen, relasi ke chapter |
| ProcessingJob / ModelRun | Status pekerjaan, konfigurasi, versi model, prompt, respons asli, waktu dan kegagalan |
| GeneratedExplanation | Pembahasan per soal, pengayaan berlabel, versi, relasi ke segmen |
| GeneratedQuestion | Soal, opsi, kunci, pembahasan, versi, relasi ke Assessment |
| SegmentReference | Relasi soal/pembahasan ke VideoSegment; waktu diambil dari metadata |
| ReviewRecord | Pemeriksa, keputusan, perubahan, waktu, versi publikasi |

Sumber: rancangan penelitian.

Latihan menampilkan pembahasan setelah jawaban dikirim sesuai aturan kelas. Pembahasan dilengkapi tombol untuk membuka segmen sumber yang telah diperiksa. Tombol menggunakan waktu awal–akhir dari metadata dan tidak menampilkan rentang bukti hasil prediksi. Pengayaan ditampilkan dengan label terpisah. Tes penelitian menahan umpan balik sampai tes selesai.

## **3.7 Analisis Instrumen dan Prosedur Penilaian**

### **3.7.1 Instrumen materi penjelasan**

Penilai membaca keluaran mentah dengan akses ke video dan anotasi, tetapi tanpa nama kondisi model. Klaim dipilah menjadi didukung sumber, bertentangan, atau tidak cukup didukung. Kebenaran konsep dinilai lagi secara terpisah. Bagian pengayaan dikeluarkan dari penyebut kesetiaan sumber, tetapi tetap diperiksa kebenaran, relevansi, dan labelnya. Kalimat yang sebenarnya tambahan namun disamarkan sebagai isi sumber tetap dihitung sebagai kesalahan.

**Tabel 3.8 Indikator penilaian materi**

| Indikator | Cara penilaian |
| :---- | :---- |
| Dukungan sumber | Proporsi klaim berbasis sumber yang benar-benar didukung video |
| Kebenaran konsep dan simbol | Proporsi klaim benar; catat salah operator, negasi, nilai, dan aturan |
| Cakupan konsep inti | Proporsi konsep acuan yang dijelaskan secara benar |
| Kejelasan penjelasan | Skor 1–4: sulit diikuti; perlu banyak perbaikan; cukup jelas dengan perbaikan kecil; jelas dan runtut |
| Ketepatan langkah deduksi | Periksa urutan, aturan, asumsi, serta alasan perpindahan; berlaku pada segmen deduksi |
| Pengayaan | Benar, relevan, berlabel, dan tidak diklaim sebagai kutipan sumber; laporkan terpisah |

Sumber: rancangan penelitian.

Skala kejelasan tidak menggantikan ketepatan. Penjelasan dengan bahasa sangat lancar tetapi salah operator tetap dicatat salah secara konsep. Indikator yang tidak berlaku, misalnya langkah deduksi pada segmen definisi, diberi status tidak berlaku dan tidak diubah menjadi skor sempurna.

### **3.7.2 Instrumen soal dan keterlacakan segmen**

**Tabel 3.9 Rubrik kelayakan soal pilihan ganda**

| Aspek | Kriteria lulus |
| :---- | :---- |
| Keterjawaban | Semua informasi untuk menentukan kunci tersedia pada video |
| Ketepatan kunci | Tepat satu opsi benar dalam konteks yang dinyatakan |
| Pembahasan | Alasan benar, konsisten dengan kunci, dan didukung sumber |
| Relevansi | Menguji konsep dalam kisi-kisi dan segmen yang ditetapkan |
| Kejelasan | Pokok soal tidak ambigu dan notasi dapat dibaca |
| Pengecoh | Masuk akal sebagai kekeliruan, tetapi tetap salah; tidak ada opsi ekuivalen dengan kunci |

Sumber: rancangan penelitian.

Butir dinyatakan layak apabila seluruh kriteria pada Tabel 3.9 terpenuhi. Skor per aspek tetap dilaporkan agar alasan kegagalan terlihat. Keluaran yang hanya memiliki tiga opsi, dua kunci benar, atau pembahasan tidak didukung tidak diselamatkan oleh rata-rata aspek lain yang tinggi.

Penilai memeriksa apakah segmen sumber memuat informasi yang diperlukan untuk menjawab soal dan memahami pembahasan. Dukungan sumber diberi label cukup atau tidak cukup beserta alasan, terpisah dari penilaian benar atau salah secara konsep. ID dan waktu rujukan dicocokkan dengan metadata. Karena tidak ada prediksi interval, evaluasi ini tidak menghitung tIoU atau recall pelokalan waktu.

### **3.7.3 Prosedur penilaian dan uji mahasiswa**

Penilaian dimulai dengan kalibrasi pada pilot, pengacakan identitas keluaran, penilaian independen, perhitungan kesepakatan awal, lalu adjudikasi. Direncanakan dua penilai domain; perbedaan yang tidak selesai dirujuk kepada pengajar penanggung jawab. Penilai mencatat alasan untuk kesalahan kritis, bukan hanya angka. Skor model tidak diganti dengan skor versi yang sudah disunting.

Uji mahasiswa direncanakan menggunakan dua kelompok paralel: kelompok pembanding mempelajari video dan mengerjakan tes melalui Google Forms, sedangkan kelompok LeveLearn mempelajari video yang sama dengan materi pendamping yang telah diperiksa. Durasi, tujuan, dan tes disetarakan. Tes pemahaman awal diberikan sebelum pembelajaran; tes akhir menggunakan butir setara yang ditetapkan pengajar, berbeda dari latihan yang telah dibahas. Kedua kelompok mengikuti aturan akses sumber yang sama pada waktu tes.

Pembagian acak dilakukan sejauh kondisi kelas memungkinkan, dengan pemeriksaan keseimbangan skor awal. Jika pembagian mengikuti kelas yang sudah ada, rancangan dilaporkan sebagai kuasi-eksperimen dan perbedaan awal dianalisis. Kelompok, durasi, aturan umpan balik, jumlah peserta, alasan peserta tidak menyelesaikan, dan perubahan protokol dicatat. Tidak ada jawaban tes akhir yang ditampilkan sebelum tes selesai.

Selain tes pemahaman, mahasiswa menjalankan latihan dan membuka rujukan segmen sumber dari pembahasan yang telah diperiksa. Keberhasilan tugas serta kendala dicatat. Penilaian kejelasan menggunakan instrumen yang ditinjau pengajar, disertai komentar terbuka. Kemudahan membuka rujukan tidak diperlakukan sebagai bukti ketepatan pembahasan atau kemampuan pelokalan waktu model.

## **3.8 Rencana Analisis Data**

### **3.8.1 Ukuran kualitas pembahasan dan soal**

Presisi dukungan sumber dihitung sebagai jumlah klaim sumber yang didukung dibagi seluruh klaim yang disajikan sebagai isi sumber. Kebenaran konsep dihitung terhadap klaim yang dapat dinilai, sedangkan cakupan konsep menggunakan daftar konsep inti acuan. Semua penyebut dan jumlah kasus tidak dapat dinilai dilaporkan.

Dukungan sumber \= klaim sumber yang didukung / seluruh klaim sumber  (3.1)

Cakupan konsep \= konsep acuan yang dijelaskan benar / seluruh konsep inti acuan  (3.2)

*Yield* soal layak \= jumlah soal layak / jumlah soal yang diminta  (3.3)

Apabila model menghasilkan lebih dari tiga soal, hanya tiga butir pertama menurut urutan respons digunakan pada perbandingan utama dan pelanggaran jumlah dicatat. Bila kurang dari tiga, butir yang tidak dihasilkan masuk penyebut yield tetapi tidak masuk penilaian aspek butir yang tersedia. Untuk pembahasan kosong, cakupan diberi nol dan kegagalan dicatat; presisi tanpa klaim dinyatakan tidak terdefinisi, bukan dianggap sempurna. Analisis keberhasilan keluaran disertakan agar rata-rata bersyarat tidak menyembunyikan kegagalan.

### **3.8.2 Analisis segmentasi dan rujukan sumber**

Uji pendahuluan membandingkan kandidat sasaran durasi dua, tiga, dan empat menit pada kumpulan video yang sama. Durasi aktual dapat berbeda karena batas mengikuti keutuhan topik. Dilaporkan jumlah segmen, median dan rentang durasi, proporsi batas yang perlu direvisi pengajar, kecukupan konteks, *yield* soal layak, pengulangan soal, ketepatan kunci dan pembahasan, kesalahan notasi, serta waktu pemrosesan. Hasil merupakan perbandingan kebijakan segmentasi, bukan pengaruh durasi yang sepenuhnya terisolasi dari perubahan konteks.

Dukungan segmen \= jumlah soal yang didukung segmen sumber / jumlah soal yang dinilai  (3.4)

Kecocokan rujukan \= jumlah rujukan dengan ID dan waktu sesuai metadata / jumlah rujukan yang diperiksa  (3.5)

Jumlah soal atau rujukan yang tidak tersedia dan penyebut setiap ukuran dilaporkan. Tidak adanya keluaran dicatat sebagai kegagalan, bukan kecocokan sempurna. Dukungan semantik, ketepatan konsep, dan kecocokan metadata dibaca terpisah. Statistik durasi dilaporkan pada data utama, tetapi pemilihan konfigurasi tidak diulang menggunakan hasil data uji.

### **3.8.3 Pembandingan kondisi dan analisis kesalahan**

Skor segmen dirata-ratakan dalam video agar video panjang tidak mendominasi hanya karena memiliki lebih banyak soal. Bila beberapa video berasal dari kelompok sumber yang sangat terkait, analisis ketidakpastian menggunakan kelompok sumber sebagai unit resampling. Selisih utama dihitung berpasangan pada unit yang sama.

Δadaptasi \= skor(M1-V) − skor(M0-V)  (3.6)

Δvisual \= skor(M1-V) − skor(M1-T)  (3.7)

Dilaporkan skor setiap kondisi, selisih, distribusi, dan interval kepercayaan 95% melalui *bootstrap* berkelompok jika jumlah sumber memadai. Ukuran utama berfokus pada *yield* soal layak, ketepatan kunci, dan ketepatan pembahasan; kesalahan notasi serta dukungan sumber dilaporkan terpisah. Kecocokan metadata dan fungsi pemutar merupakan pemeriksaan integrasi, bukan ukuran kemampuan model melakukan pelokalan temporal.

Jika ukuran data mendukung inferensi statistik, perbandingan utama menggunakan uji berpasangan yang sesuai distribusi selisih; Wilcoxon signed-rank menjadi pilihan untuk skor yang tidak memenuhi asumsi parametrik. Koreksi Holm diterapkan pada tiga pengujian utama. Dengan sumber independen yang terlalu sedikit atau banyak ikatan skor, analisis diutamakan deskriptif dan ketidakpastian dinyatakan terbuka. Tidak signifikan tidak ditafsirkan sebagai bukti dua kondisi ekuivalen.

Kesepakatan dua penilai dihitung sebelum adjudikasi menggunakan persentase kesepakatan dan Cohen’s kappa untuk label biner; weighted kappa digunakan untuk skor ordinal. Apabila kategori tidak bervariasi sehingga kappa tidak terdefinisi, distribusi label dan kesepakatan langsung dilaporkan. Kesalahan dikodekan menjadi kesalahan ASR, pembacaan simbol, konsep, urutan deduksi, penambahan tidak didukung, soal ambigu, kunci, dan ketidakcukupan konteks segmen. Satu keluaran dapat memiliki beberapa kategori.

### **3.8.4 Analisis penggunaan dan biaya**

Hasil tes dilaporkan sebagai skor awal, akhir, serta perubahan masing-masing kelompok. Jika jumlah peserta memadai, skor akhir dibandingkan dengan penyesuaian skor awal; jika tidak, gunakan ringkasan deskriptif dan distribusi perubahan. Kehilangan peserta, perbedaan kemampuan awal, serta perbedaan antarmuka menjadi bagian penafsiran. Hasil ini mengevaluasi paket dukungan belajar yang telah diperiksa, bukan efek khusus model mentah atau satu komponennya.

Waktu pemrosesan dilaporkan per video dan per menit durasi sumber, disertai waktu prapemrosesan, inferensi, kegagalan, serta pemeriksaan pengajar. Penggunaan GPU/memori dan biaya aktual dicatat jika tersedia. Konfigurasi yang lebih baik secara kualitas tetapi jauh lebih mahal dibahas sebagai pertukaran yang perlu dipertimbangkan, tanpa menetapkan efisiensi sebelum data diukur.

## **3.9 Rencana Pengujian Perangkat Lunak**

Pengujian fungsional mengikuti alur pengguna dan konsistensi data. Uji integrasi mencakup komunikasi backend–worker, penyimpanan versi, hak akses, serta pembukaan bukti. Pengujian dilakukan pada sumber yang sah dan data percobaan, dengan hasil aktual serta status lulus/gagal dicatat saat pelaksanaan.

**Tabel 3.10 Skenario pengujian integrasi**

| Skenario | Hasil yang diharapkan |
| :---- | :---- |
| URL tidak valid atau sumber tidak tersedia | Pekerjaan ditolak/gagal dengan alasan; tidak terbentuk konten terbit |
| Worker gagal atau permintaan berulang | Status dan log tersedia; pemrosesan ulang tidak menduplikasi publikasi |
| Keluaran format salah atau waktu di luar durasi | Draf ditandai bermasalah dan tidak otomatis diterbitkan |
| Pengajar menyunting dan menyetujui | Versi baru tersimpan; respons mentah tetap utuh |
| Mahasiswa mencoba mengakses draf | Akses ditolak; hanya versi terbit ditampilkan |
| Pembahasan sumber dan pengayaan | Label sesuai jenis; pengayaan tidak diklaim sebagai isi segmen |
| Membuka rujukan segmen | ID dan waktu awal–akhir sesuai metadata; offset dihitung satu kali |
| Putar, jeda, atau geser video | Pemutar berfungsi; rujukan tetap terhubung dengan segmen yang benar |
| Kunci sebelum tes selesai | Tidak terlihat melalui tampilan maupun respons layanan yang dapat diakses peserta |
| Konten atau video berubah versi | Relasi segmen diperiksa ulang dan versi lama dapat ditelusuri |

Ketepatan *seek* diuji terhadap waktu awal segmen pada metadata, dengan toleransi teknis yang ditetapkan melalui uji pendahuluan. Toleransi pemutar tidak digunakan untuk mengubah batas semantik segmen atau membenarkan rujukan yang salah. Kesalahan simbol pada hasil model dinilai sebagai kesalahan isi, bukan kesalahan pemutar.

## **3.10 Ancaman Validitas dan Pengelolaan Data**

**Tabel 3.11 Ancaman validitas dan mitigasi**

| Ancaman | Penanganan |
| :---- | :---- |
| Data sedikit atau berat pada proposisi dasar | Lengkapi deduksi, laporkan jumlah sumber dan cakupan, batasi generalisasi |
| Kebocoran video/slide antarsplit | Kelompokkan sumber dan duplikasi sebelum pembagian data |
| Ablasi tanpa frame mengubah distribusi model | Nyatakan sebagai uji ketergantungan visual, bukan pembanding teks optimal |
| Bias penilai dan acuan | Kalibrasi, penyamaran kondisi, penilaian independen, dan adjudikasi tercatat |
| Kesalahan transkrip atau frame terlewat | Pertahankan masukan sama antarkondisi; analisis penyebab di prapemrosesan |
| Perubahan batas setelah melihat hasil uji | Bekukan segmentasi sebelum evaluasi; gunakan konteks sama; catat kasus dukungan tidak cukup |
| Hanya melaporkan keluaran berhasil | Catat respons gagal, jumlah diminta, dan yield keseluruhan |
| Perbedaan antarmuka serta kemampuan mahasiswa | Video/tes/waktu setara, ukur kemampuan awal, dan batasi klaim kausal |
| Perubahan sumber eksternal dan model | Catat versi, metadata, hash jika tersedia, dan konfigurasi eksperimen |

Sumber video dicatat beserta ketentuan pemanfaatannya. Ketersediaan publik tidak otomatis menjadi izin membagikan ulang salinan. Bila distribusi video tidak diizinkan, artefak penelitian membagikan metadata, anotasi yang diperbolehkan, dan prosedur pengolahan sesuai ketentuan sumber. Data mahasiswa menggunakan kode peserta, persetujuan partisipasi, dan akses terbatas; data identitas dipisahkan dari skor. Penggunaan penelitian tidak memengaruhi nilai mata kuliah di luar ketentuan yang disetujui pengajar.

Keluaran AI, hasil penyuntingan, serta data uji dipisahkan untuk menjaga asal informasi. Catatan perubahan protokol menyebut alasan dan waktunya. Jika perubahan dilakukan setelah melihat hasil uji, analisis terkait dinyatakan eksploratif, dan tidak dipresentasikan sebagai pengujian yang telah direncanakan sejak awal.

## **3.11 Rencana Pelaksanaan dan Pembagian Pekerjaan**

Rencana berikut menggunakan minggu relatif sejak proposal dan protokol kerja disepakati. Ini merupakan estimasi pelaksanaan, bukan catatan kegiatan yang telah berlangsung. Kurasi dan anotasi menjadi titik kendali karena memengaruhi kelayakan *fine-tuning* serta kekuatan evaluasi.

**Tabel 3.12 Rencana jadwal penelitian**

| Periode | Kegiatan | Luaran/titik kendali |
| :---- | :---- | :---- |
| Minggu 1–2 | Penyelarasan kebutuhan, pemeriksaan video, pencarian sumber deduksi | Inventaris dan cakupan yang disepakati |
| Minggu 3–4 | Anotasi pilot, kalibrasi penilai, uji komputasi | Pedoman, konfigurasi awal, dan keputusan kelayakan |
| Minggu 5–6 | Pelengkapan anotasi dan pembagian sumber | Dataset berversi dan data uji terkunci |
| Minggu 7–8 | Fine-tuning dan pemilihan pada validasi | Adapter/checkpoint dan log konfigurasi |
| Minggu 7–10 | Pengembangan layanan, review, dan antarmuka | Prototipe terintegrasi dan uji fungsional |
| Minggu 11–12 | Inferensi uji, penilaian ahli, analisis awal | Skor tiga tugas dan kategori kesalahan |
| Minggu 13 | Pemeriksaan konten publikasi dan uji mahasiswa | Data penggunaan serta tes pemahaman |
| Minggu 14–16 | Analisis akhir, dokumentasi, dan penyusunan laporan | Laporan hasil, artefak, dan batas kesimpulan |

Usulan pembagian kerja: Sefa Nathan Situmeang memimpin kurasi video, metadata, dan persiapan anotasi; Moses Romulus Simangunsong memimpin sintesis literatur, protokol eksperimen, serta analisis hasil; D. Yophanci P. Sihombing memimpin integrasi layanan dan antarmuka. Persiapan data pelatihan, *fine-tuning*, pengujian, dan penulisan dilakukan bersama melalui pemeriksaan silang. Pembagian ini adalah rencana tanggung jawab dan dapat disesuaikan dengan kemampuan serta ketersediaan anggota; bukan klaim pekerjaan tersebut telah selesai.

Apabila sumber deduksi atau komputasi belum memadai pada akhir pilot, tim terlebih dahulu melengkapi data atau menyesuaikan ukuran model. Perubahan lingkup substantif dibahas dengan pembimbing dan dicatat sebelum eksperimen utama. Jadwal uji mahasiswa mengikuti kesiapan konten yang telah diperiksa, bukan hanya selesainya antarmuka.

## **3.12 Kriteria Penyelesaian Penelitian**

Penelitian dinyatakan selesai ketika artefak dan bukti evaluasinya memenuhi kriteria berikut.

1\. Dataset, anotasi, pembagian sumber, serta cakupan topik tersedia dan dapat ditelusuri; keterbatasan jumlah data dilaporkan.

2\. Model hasil adaptasi beserta konfigurasi dapat digunakan kembali, dan empat kondisi eksperimen telah dijalankan pada data uji yang sama sesuai protokol.

3\. Kualitas soal, kunci, dan pembahasan telah dinilai, termasuk kegagalan, dukungan segmen sumber, kesepakatan penilai, serta perbandingan dengan model dasar. Konfigurasi segmentasi, durasi aktual, dan keterbatasan hasil uji pendahuluan dilaporkan.

4\. Alur URL, pemrosesan, draf, pemeriksaan, publikasi, latihan, dan bukti berjalan berdasarkan pengujian fungsional; tidak ada publikasi otomatis atas draf yang belum disetujui.

5\. Uji penggunaan terbatas telah dilaksanakan sesuai kesiapan dan persetujuan yang diperlukan, dengan jumlah peserta, hasil, serta batas penafsiran dilaporkan.

6\. Laporan menjawab rumusan masalah berdasarkan data dan membedakan keluaran model, hasil koreksi pengajar, serta hasil penggunaan mahasiswa.

Penyelesaian tidak mensyaratkan model hasil *fine-tuning* selalu mengungguli model dasar. Hasil negatif tetap dapat menjawab pertanyaan penelitian apabila protokol dilaksanakan konsisten dan penyebabnya dianalisis. Kelayakan publikasi konten ditentukan oleh pemeriksaan isi, sedangkan keberhasilan penelitian ditentukan oleh keterlacakan artefak dan kekuatan bukti yang mendukung kesimpulannya.
