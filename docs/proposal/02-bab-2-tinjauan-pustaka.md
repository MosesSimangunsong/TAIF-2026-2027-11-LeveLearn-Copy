# **BAB II** **TINJAUAN PUSTAKA**

Bab ini membahas landasan video pembelajaran, karakteristik Logika Proposisi, pemrosesan masukan, Qwen3.5-9B, pembangkitan soal dan pembahasan, serta evaluasinya. Perbandingan penelitian terdahulu digunakan untuk merumuskan kesenjangan, kerangka konseptual, dan hipotesis. Literatur ilmiah dibedakan dari dokumentasi model serta arsip pengembangan LeveLearn. Pembahasan merupakan tinjauan terarah yang mendukung rancangan penelitian.

## **2.1 Video Pembelajaran dan Informasi Multimodal**

### **2.1.1 Video sebagai sumber pembelajaran**

Video menyediakan penjelasan lisan dan visual dalam urutan waktu. Pada logika, ujaran menjelaskan maksud suatu aturan, sedangkan layar dapat menampilkan operator, pengelompokan tanda kurung, tabel, dan perubahan baris pembuktian. Kedua saluran dapat saling melengkapi atau mengulang. Karena itu, keberadaan gambar tidak selalu berarti gambar tersebut membawa informasi tambahan yang dibutuhkan untuk menjawab soal.

Tinjauan Noetel dkk. \[4\], \[13\] mendukung perhatian pada desain penyajian, bukan anggapan bahwa semua video atau semua pendamping video mempunyai efek yang sama. Trenholm dan Marmolejo-Ramos \[14\] juga menekankan kehati-hatian menafsirkan manfaat video dalam konteks pendidikan tinggi. Implikasinya, penelitian ini memisahkan kualitas representasi materi dari dampak belajar. Kualitas yang tinggi menjadi prasyarat konten layak, tetapi belum membuktikan peningkatan hasil tes.

### **2.1.2 Karakteristik materi logika**

Logika proposisi mempelajari pernyataan yang memiliki nilai kebenaran dan hubungan yang dibentuk oleh operator. Sebagai ilustrasi konseptual, implikasi p → q bernilai salah hanya ketika p benar dan q salah. Mengganti arah panah, menghilangkan negasi, atau memindahkan tanda kurung dapat mengubah makna. Dalam sistem deduksi, urutan baris, asumsi, dan aturan yang digunakan juga merupakan bagian dari penjelasan, bukan sekadar tampilan.

Temuan Fehér dkk. \[1\] mendasari perhatian terhadap ketepatan penalaran, sedangkan tutor Hilbert dari Lodder dkk. \[15\] menunjukkan bahwa petunjuk perlu terkait dengan keadaan pembuktian. NADIA \[16\] mendukung pemeriksaan deduksi natural. Penelitian LeveLearn mengambil kebutuhan akan ketepatan penjelasan dari konteks tersebut, tetapi tidak membangun pemeriksa bukti formal sejenis. Penilaian ahli tetap dibutuhkan untuk memastikan bahwa penjelasan ulang tidak mengubah kaidah.

## **2.2 LeveLearn dan Posisi Penelitian Lanjutan**

Penelitian terdahulu menempatkan LeveLearn sebagai platform pembelajaran dengan gamifikasi yang dikembangkan untuk mendukung pengalaman belajar pengguna. Siahaan dkk. \[2\] mengintegrasikan gamifikasi adaptif dan chatbot AI, sedangkan Siallagan dkk. \[3\] menyesuaikan elemen gamifikasi berdasarkan preferensi pengguna. Kedua penelitian tersebut menjadi konteks pengembangan lanjutan LeveLearn dalam penelitian ini, yang berfokus pada pembangkitan soal pilihan ganda dan pembahasan dari video pembelajaran.

Pengembangan diusulkan sebagai layanan pemrosesan yang terhubung dengan pengelolaan materi dan asesmen. Identitas video, rentang sumber, versi model, serta status pemeriksaan perlu dipertahankan. Kesimpulan mengenai kondisi aplikasi dibatasi pada arsip yang tersedia; kesesuaian migrasi dan perilaku *runtime* harus diuji saat implementasi.

Tabel 2.1 Posisi pengembangan terhadap sistem yang ditelaah

| Aspek | LeveLearn pada arsip \[2\], \[3\] | Pengembangan yang diusulkan |
| :---- | :---- | :---- |
| Pengelolaan materi | Konten materi dan penyisipan video | Video dan rujukan segmen untuk soal serta pembahasan |
| Asesmen | Pertanyaan dan jawaban tersimpan | Soal, kunci, pembahasan, dan metadata segmen sumber |
| Kendali mutu | Penyuntingan konten tersedia | Draf mentah, revisi pengajar, dan publikasi memiliki versi berbeda |
| Fokus logika | Wadah materi dan asesmen | Ketepatan notasi dan urutan penalaran sebagai objek evaluasi |

Sumber: penelitian terdahulu tentang LeveLearn \[2\], \[3\] dan rancangan penelitian.

Berbeda dari NADIA \[16\], LeveLearn yang diusulkan membantu mengolah dan meninjau penjelasan dari video. NADIA berpusat pada validasi bentuk deduksi. Perbedaan fungsi ini tidak merupakan dasar menyatakan salah satu sistem lebih unggul; keduanya menjawab kebutuhan yang berbeda.

## **2.3 Transkripsi, OCR, dan Ekstraksi *Frame***

### **2.3.1 Transkrip ber*timestamp***

*Automatic Speech Recognition* (ASR) mengubah ucapan menjadi teks. Transkrip perlu mempertahankan waktu awal dan akhir ujaran agar dapat diselaraskan dengan tampilan. Kekeliruan seperti hilangnya kata “tidak”, salah mengenali nama operator, atau penyatuan dua ujaran dapat mengubah isi materi. Penelitian berbasis transkrip \[8\], \[17\] karena itu relevan sebagai dasar, sekaligus menunjukkan alasan memeriksa sumber visual.

Transkrip otomatis yang menjadi masukan sistem dipertahankan secara konsisten pada semua kondisi eksperimen. Koreksi manusia untuk anotasi acuan disimpan terpisah dan tidak diam-diam diberikan kepada salah satu kondisi. Bagian yang tidak terdengar diberi penanda ketidakpastian dalam catatan data. Ketepatan model perlu dibaca bersama kualitas masukan yang diterimanya.

### **2.3.2 OCR dan representasi notasi**

Optical Character Recognition (OCR) mengekstraksi teks dari gambar. Pada video logika, OCR dapat membantu membaca formula atau judul, tetapi dapat salah membedakan ∧ dan ∨, menghilangkan negasi, atau mengubah susunan baris. Karena itu, OCR bukan anotasi kebenaran dan tidak otomatis menggantikan frame.

*Optical Character Recognition* (OCR) mengekstraksi teks dari gambar, tetapi dapat keliru membaca negasi, operator, tanda kurung, atau urutan baris. Inclusive Glossary \[18\] memberi contoh pemanfaatan teks visual bersama transkripsi untuk penjelasan istilah. Dalam penelitian ini, transkrip ditambah OCR tanpa *frame* merupakan kondisi pembanding wajib. Kondisi lain adalah transkrip saja dan transkrip ditambah *frame* tanpa OCR. Ketiganya memakai segmen dan kebijakan pemilihan tampilan yang sama agar perbedaan tidak berasal dari pemilihan konteks yang menguntungkan salah satu kondisi.

### **2.3.3 Pemilihan *frame* dan segmentasi berbasis topik**

*Frame* dipilih secara berurutan dan selalu membawa waktu sumber. Pengambilan periodik dapat dilengkapi pemeriksaan perubahan tampilan pada tahap *pilot*. Batas jumlah *frame* dan resolusi dipilih sesuai konteks model serta keterbacaan operator. Kebijakan yang terpilih dibekukan sebelum uji utama dan tidak disesuaikan berdasarkan benar atau salahnya keluaran pada data uji.

Segmentasi menentukan unit konteks yang dipakai untuk menghasilkan soal dan pembahasan. Cassano dkk. \[8\] membagi transkrip menurut topik sebelum mengekstraksi konsep dan membangkitkan soal. Yu dkk. \[10\] menyeleksi dan menulis ulang konteks transkrip serta bingkai kunci; ukuran konteks yang lebih besar tidak selalu meningkatkan kualitas. Ukuran jendela dalam studi tersebut dihitung sebagai unit konteks, bukan menit. Karena jawaban dan waktu sasaran tersedia sebagai masukan COSER, alurnya tidak diadopsi langsung sebagai pembangkitan soal terbuka di LeveLearn.

Qu dkk. \[19\] melaporkan bahwa segmen sasaran LSDBench memiliki durasi rata-rata sekitar tiga menit dan sebagian besar berada pada rentang dua sampai empat menit. Pada konstruksi pertanyaannya, simpul hierarki dengan durasi kurang dari lima menit dipilih. Angka tersebut merupakan karakteristik data dan rancangan tugas pemahaman video, bukan hasil eksperimen yang membuktikan tiga menit sebagai durasi terbaik. Domain tindakannya juga berbeda dari penjelasan Logika Proposisi. Karena itu, LeveLearn mengambil sekitar tiga menit sebagai titik awal uji, bukan sebagai batas baku.

Yang dkk. \[20\] melaporkan jarak rata-rata antarawal bab yang berdekatan sebesar 142 detik pada VidChapters-7M. Statistik ini memperlihatkan penggunaan unit video berskala beberapa menit, tetapi bukan rekomendasi durasi optimal untuk belajar atau membangkitkan soal. Xing dkk. \[21\] memadukan transkrip dan *frame* untuk menentukan perubahan topik. Chapter-Llama dari Ventura dkk. \[22\] menggunakan transkrip dan deskripsi *frame* bertanda waktu untuk menyusun bab semantik. Kapasitas pemrosesan video satu jam pada studi itu tidak berarti satu segmen harus berdurasi satu jam.

Freisinger dkk. \[23\] menunjukkan pentingnya struktur topik dan subtopik dalam segmentasi rekaman kuliah. Temuan tersebut mendukung pemeriksaan keutuhan konsep pada batas segmen. Sapena dan Onaindia \[24\] menggunakan fragmen dua sampai tiga puluh detik untuk klasifikasi aktivitas pengajaran. Unit aktivitas tersebut berbeda dari konteks pembangkitan soal, sehingga durasinya tidak dipindahkan langsung menjadi panjang segmen LeveLearn.

Thompson dkk. \[25\] membandingkan video empat belas menit dengan isi yang sama dalam tiga segmen berdurasi empat sampai lima menit. Studi tersebut tidak menemukan perbedaan signifikan pada ukuran pembelajaran, interaksi, dan persepsi yang diteliti. Hasil ini membatasi anggapan bahwa video lebih pendek selalu lebih baik; penelitian itu juga tidak menguji VLM atau pembangkitan soal.

Berdasarkan sintesis tersebut, segmentasi LeveLearn mengutamakan satu konsep, contoh, atau rangkaian deduksi yang lengkap. Kandidat sasaran dua, tiga, dan empat menit merupakan adaptasi rancangan yang diperiksa melalui uji pendahuluan. Batas aktual mengikuti akhir penjelasan dan perubahan topik; pergantian slide serta jeda ucapan menjadi petunjuk pendukung. Literatur yang ditelaah belum menetapkan durasi optimal untuk Qwen3.5-9B pada Logika Proposisi maupun menjamin tiga soal layak pada setiap segmen.

## **2.4 *Vision-Language Model* dan Pemahaman Video**

### **2.4.1 Representasi kontekstual dan dasar *Transformer***

*Transformer* mengolah urutan *token* melalui mekanisme perhatian yang menghubungkan suatu *token* dengan *token* lain dalam konteksnya. *Token* merupakan unit representasi masukan dan tidak selalu sama dengan satu kata. Representasi kontekstual memungkinkan arti sebuah simbol atau istilah ditentukan bersama informasi di sekitarnya. Pada pembelajaran logika, huruf p baru bermakna sebagai proposisi tertentu setelah definisinya diketahui; tanda negasi juga harus dibaca bersama formula yang dicakupnya. Buku Dive into Deep Learning menjelaskan perhatian, representasi posisi, dan blok *Transformer* sebagai dasar pemodelan urutan \[26\].

Pada perhatian *dot-product* berskala, masukan diproyeksikan menjadi *query* (Q), *key* (K), dan *value* (V). Kecocokan Q terhadap K menghasilkan bobot untuk menggabungkan V. Pembagian dengan akar dimensi *key* menjaga skala nilai sebelum normalisasi *softmax*. Persamaan (2.1) menjelaskan mekanisme perhatian, bukan rumus penilaian keluaran penelitian.

Attention(Q, K, V) \= *softmax*(QKᵀ / √dₖ)V	(2.1)

Beberapa kepala perhatian dapat menangkap hubungan yang berbeda. Informasi posisi diperlukan untuk membedakan urutan *token*; jaringan *feed-forward* mengolah representasi setiap posisi, sedangkan hubungan residual dan normalisasi membantu pembelajaran. Pada pembangkitan autoregresif, model memprediksi *token* berikutnya berdasarkan masukan dan *token* keluaran sebelumnya. Kelancaran prediksi tidak menjamin bahwa formula atau inferensi yang dihasilkan benar. Karena itu, prinsip pemodelan bahasa harus dibedakan dari validasi logika.

### **2.4.2 Pemodelan visual dan bahasa untuk video**

Vision-language model (VLM) menghubungkan representasi visual dengan representasi bahasa agar gambar dapat digunakan sebagai konteks pembangkitan teks. Citra diuraikan menjadi bagian kecil atau *patch*, diproses oleh *encoder* visual, lalu diselaraskan dengan ruang representasi model bahasa. Untuk video, urutan *frame* menyediakan informasi perubahan tampilan. Video-LLaMA \[27\] menjadi contoh penyelarasan modalitas untuk pemahaman video. Pada penelitian ini, ujaran masuk melalui ASR dan gambar melalui *frame*; model tidak diminta memproses audio mentah.

*Frame* dapat mempertahankan posisi operator, cabang tabel atau diagram, serta urutan baris pembuktian yang tidak dibaca lengkap oleh pembicara. Manfaat itu bergantung pada resolusi, pemilihan *frame*, dan kecukupan konteks. Video-MME \[28\] dan MathVista \[29\] memperlihatkan perlunya menguji pemahaman visual dan penalaran secara khusus. Skor pada *benchmark* umum tidak dapat langsung dipakai sebagai bukti ketepatan soal Logika Proposisi berbahasa Indonesia.

### **2.4.3 Qwen3.5-9B dan arsitektur yang digunakan**

Model yang dipilih adalah Qwen/Qwen3.5-9B, yaitu *checkpoint* multimodal *post-trained* berukuran sekitar sembilan miliar parameter \[30\]. Istilah model dasar dalam eksperimen berarti *checkpoint* tersebut sebelum *fine-tuning* khusus LeveLearn, bukan Qwen3.5-9B-Base. Identitas ini juga berbeda dari Qwen2.5-VL dan Qwen3-VL. Model digunakan untuk membaca konteks teks dan visual serta menghasilkan soal, kunci, dan pembahasan dalam format terstruktur. Kemampuan tersebut merupakan dasar pemilihan, sedangkan ketepatan pada domain logika menjadi objek pengujian.

Konfigurasi resmi memuat *encoder* visual dengan 27 lapisan serta model teks dengan 32 lapisan. Blok teks menggabungkan tiga lapisan *linear attention* diikuti satu lapisan *full attention* secara berulang; representasi visual diselaraskan dengan dimensi tersembunyi teks 4.096 \[31\]. *Gated Delta Networks* memberi landasan untuk komponen perhatian linear berpintu \[32\]. Dengan demikian, Qwen3.5-9B bukan salinan *Transformer* yang seluruh lapisannya memakai perhatian penuh. Gambar 2.1 menyederhanakan jalur masukan dan hubungan komponen tanpa menggambarkan semua operasi internal.

![](../gambar/gambar-2-1-arsitektur-qwen35-9b.png)

Gambar 2.1 Skema konseptual arsitektur Qwen3.5-9B

Sumber: digambar ulang dan disederhanakan berdasarkan *model card* serta konfigurasi resmi \[30\], \[31\]; bukan reproduksi diagram arsitektur Qwen3-VL.

Keterbatasan yang relevan meliputi operator kecil yang sulit dibaca, *frame* yang melewatkan langkah antara, serta pembahasan yang tampak meyakinkan meskipun inferensinya salah. Batas konteks yang besar juga tidak memastikan seluruh konteks digunakan dengan tepat. Versi *checkpoint*, pemroses, dan konfigurasi dicatat agar hasil dapat ditelusuri. Klaim kemampuan video pada dokumentasi tidak menggantikan penilaian ahli terhadap keluaran penelitian.

### **2.4.4 *Fine-tuning* terawasi dan pilihan adaptasi parameter**

*Fine-tuning* terawasi menyesuaikan parameter menggunakan pasangan masukan dan keluaran acuan. Untuk LeveLearn, pasangan tersebut dibedakan menjadi tugas QG dan AE. QG menghasilkan tiga soal, empat opsi per soal, dan satu kunci; AE menerima soal serta kunci untuk menghasilkan pembahasan dengan konteks sumber yang sama. QG dipanggil per segmen, sedangkan AE dipanggil terpisah per soal. Label tugas dan keseimbangan contoh diperlukan agar panjang teks AE tidak dengan sendirinya menentukan seluruh kontribusi pelatihan.

LoRA \[33\] membekukan bobot dasar W₀ dan mempelajari perubahan berperingkat rendah ΔW \= BA. Jika W₀ berukuran d × k, maka B berukuran d × r dan A berukuran r × k, dengan r jauh lebih kecil daripada d dan k. Jumlah parameter tambahan r(d \+ k) lebih kecil daripada dk. Persamaan (2.2) menyatakan bentuk perubahan bobot, dengan α sebagai faktor penskalaan dan r sebagai peringkat.

W \= W₀ \+ (α/r)BA	(2.2)

LoRA menjadi pilihan awal karena membatasi parameter yang dilatih. QLoRA \[34\] menggabungkan *adapter* dengan kuantisasi bobot dasar untuk menghemat memori; kuantisasi bukan bukti peningkatan ketepatan. DoRA memisahkan magnitudo dan arah bobot \[35\], sedangkan PiSSA menggunakan komponen singular utama dalam adaptasi \[36\]. Keduanya menjadi alternatif kajian apabila *pilot* LoRA menunjukkan kendala, tanpa mewajibkan seluruh teknik sebagai kondisi eksperimen utama.

Choi dkk. \[37\] mengadaptasi Qwen3.5-9B untuk tugas representasi kimia dan membandingkan bagian model yang dilatih. Hasil antar konfigurasi tidak meningkat secara seragam ketika lebih banyak komponen dibuka. Penelitian tersebut mendukung pengujian pemilihan modul, tetapi tidak membuktikan konfigurasi terbaik untuk logika atau manfaat belajar. Modul sasaran, peringkat, kuantisasi, dan anggaran pelatihan LeveLearn ditentukan pada data latih dan validasi, kemudian dibekukan sebelum pengujian.

## **2.5 Pembangkitan Soal dan Pembahasan Jawaban**

### **2.5.1 Pembahasan berbasis sumber dan pengayaan**

*Answer explanation* (AE) merupakan penjelasan alasan jawaban, bukan pengulangan kunci. Studi contoh penyelesaian oleh Chen dkk. \[38\] mendukung perhatian pada urutan langkah, sedangkan Lange \[39\] membedakan pembuktian yang benar dari pembuktian yang menjelaskan mengapa hasil berlaku. Pada logika, penjelasan perlu menyatakan premis, aturan yang sah, hasil antara, dan hubungan menuju kesimpulan. Temuan kedua studi menjadi dasar pedagogis; keduanya tidak menetapkan efektivitas AE otomatis LeveLearn.

Setiap AE wajib memuat alasan kunci benar, seluruh langkah penyelesaian yang diperlukan, nama dan penggunaan aturan yang tepat, serta alasan singkat mengapa masing-masing dari tiga pengecoh salah. Untuk soal konseptual, seluruh langkah berarti penjelasan hubungan konsep yang diperlukan; untuk soal pembuktian, setiap transisi nontrivial harus dapat diperiksa. AE juga menyertakan identitas dan waktu awal–akhir segmen sumber yang telah tersedia sebagai metadata.

Isi utama harus didukung segmen video. Penjelasan ulang boleh mengeksplisitkan hubungan yang secara sah mengikuti premis dan aturan pada segmen, tetapi tidak boleh memperkenalkan premis, aturan baru, atau contoh eksternal sebagai isi video. Bila sumber keliru atau tidak lengkap, keluaran ditandai untuk pemeriksaan dan tidak dipublikasikan seolah-olah benar. Contoh tambahan disimpan terpisah sebagai pengayaan, diberi label “Tambahan AI—telah diperiksa pengajar” setelah disetujui, dan tidak menjadi dasar penentuan kunci.

### **2.5.2 Soal pilihan ganda dan tingkat kognitif**

Soal pilihan ganda terdiri atas pokok soal, satu jawaban benar, dan tiga pengecoh yang masuk akal. EduQG \[40\], Arif dkk. \[17\], dan Cassano dkk. \[8\] mendukung evaluasi keterjawaban, hubungan dengan sumber, serta kualitas opsi. QuizTools \[41\] menggabungkan pembangkitan dan penyaringan soal dengan penjelasan jawaban. Proses penyaringan banyak kandidat pada studi tersebut berbeda dari tiga slot soal per segmen dalam penelitian ini; hasilnya tidak dapat dipindahkan sebagai perkiraan *yield* LeveLearn.

Tuntutan kognitif diarahkan pada memahami konsep, menerapkan aturan, dan menganalisis langkah pembuktian. Label tersebut ditetapkan dari operasi yang diperlukan untuk menjawab soal, bukan dari kata kerja pada pokok soal saja. Scaria dkk. \[42\] menunjukkan perlunya penilaian manusia terhadap kesesuaian tingkat Bloom pada pertanyaan yang dibangkitkan. Soal yang menggunakan kata “analisis” tetap dapat hanya menguji ingatan apabila jawabannya cukup menyalin satu kalimat sumber.

Tabel 2.2 Sasaran kognitif soal LeveLearn

| Sasaran | Tuntutan yang dinilai | Contoh bentuk soal |
| :---- | :---- | :---- |
| Memahami konsep | Menafsirkan makna simbol, proposisi, atau hubungan konsep. | Memilih arti ¬(p ∧ q) berdasarkan penjelasan sumber. |
| Menerapkan aturan | Menggunakan aturan yang telah dijelaskan pada kondisi yang relevan. | Menentukan hasil modus ponens dari p dan p → q. |
| Menganalisis pembuktian | Menilai hubungan premis, aturan, dan kesimpulan pada langkah tertentu. | Menemukan langkah yang tidak sah dan memilih alasannya. |

Pengecoh dapat merepresentasikan kesalahan yang masuk akal, seperti menukar implikasi dengan biimplikasi atau menarik p dari q dan p → q. Kesalahan yang sengaja menjadi pengecoh tidak dihitung sebagai kesalahan keluaran jika memang salah, relevan, dan dijelaskan secara benar. Seluruh opsi tetap harus diperiksa agar hanya satu yang benar. Soal latihan dibedakan dari instrumen tes pemahaman sehingga peserta tidak sekadar mengingat jawaban latihan.

### **2.5.3 Bahasa sederhana dan pengendalian panjang pembahasan**

Penyederhanaan bahasa mempertahankan makna, operator, dan hubungan penalaran. North dkk. \[5\], CAST \[6\], serta Agrawal dan Carpuat \[43\] mendukung pemeriksaan makna dan pemahaman, bukan hanya panjang atau kemiripan kalimat. Istilah teknis dijelaskan singkat saat pertama kali muncul dalam setiap AE; simbol didefinisikan ketika belum jelas dari soal. Kalimat berfokus pada satu hubungan utama, sementara formula dan langkah pembuktian dapat ditulis terpisah agar mudah diikuti.

Panjang dikendalikan menurut kompleksitas penyelesaian, bukan satu batas universal. Lu dkk. \[44\] menunjukkan bahwa elaborasi lebih kompleks tidak selalu lebih membantu pada konteks pembelajaran bahasa yang mereka teliti. Temuan itu tidak membenarkan penghilangan langkah logika. Batas sekitar 500 kata dalam konteks masukan QuizTools \[41\] juga tidak digunakan sebagai batas panjang keluaran AE.

Batas panjang operasional ditetapkan melalui *pilot* sebelum evaluasi utama. Pengajar terlebih dahulu menyusun atau menyetujui AE acuan yang lengkap untuk tiga sasaran kognitif. Jumlah kata prosa dihitung terpisah dari formula, nomor langkah, dan metadata sumber. Untuk setiap kelompok, persentil ke-90 panjang AE acuan yang dinilai jelas digunakan sebagai calon batas atas dan diperiksa kembali pada contoh dengan langkah terbanyak. Bila jumlah contoh kecil, rentang dan nilai maksimum dilaporkan agar persentil tidak memberi kesan presisi berlebih. Pemilihan aturan ini merupakan rancangan penelitian, bukan standar optimal yang telah dibuktikan literatur.

AE yang melampaui batas ditulis ulang untuk mengurangi pengulangan tanpa menghapus alasan kunci, langkah wajib, atau alasan pengecoh. Jika tetap membutuhkan ruang lebih panjang, kasus diajukan kepada pengajar sebagai pengecualian beralasan dan dicatat. Keluaran yang terpotong oleh batas *token* dinilai tidak lengkap. Angka batas kata hasil *pilot*, aturan penghitungan, dan pengecualian dibekukan dalam instrumen sebelum penilaian data uji.

## **2.6 Keterlacakan Bukti dan *Review* Pengajar**

Rujukan sumber terdiri atas ID video, ID segmen, serta waktu awal–akhir segmen hasil prapemrosesan. Model memakai metadata yang diberikan dan tidak memprediksi rentang waktu baru. Hal ini berbeda dari tugas *temporal grounding* pada Grounded-VideoLLM \[45\]. Kecocokan metadata dan kecukupan isi segmen diperiksa terpisah: waktu dapat cocok secara teknis meskipun isi segmen tidak mendukung alasan jawaban.

Pemeriksaan pengajar mencakup soal, seluruh opsi, kunci, notasi, langkah penalaran, bahasa, rujukan, dan pengayaan. Versi keluaran mentah disimpan sebelum penyuntingan; versi yang diperbaiki memiliki jejak perubahan dan keputusan publikasi. Prinsip kendali manusia UNESCO \[11\] diterapkan melalui pemeriksaan tersebut. Hasil model diukur pada versi mentah, sedangkan uji mahasiswa menggunakan versi yang telah disahkan. Banyaknya koreksi dan alasan penolakan merupakan temuan kualitatif, bukan pengganti skor keluaran mentah.

## **2.7 Dasar dan Metrik Evaluasi Kualitas**

### **2.7.1 Konstruk penilaian dan unit evaluasi**

Kualitas dibedakan menjadi kelayakan soal, ketepatan kunci, ketepatan notasi, validitas penalaran, dukungan sumber, dan kejelasan pembahasan. Moore dkk. \[46\] dan QGEval \[47\] mendukung evaluasi beberapa dimensi karena satu metrik otomatis tidak mewakili seluruh kualitas. FActScore \[48\] menginspirasi pemeriksaan klaim atomik terhadap sumber; ukuran berikut merupakan adaptasi penilaian manusia, bukan implementasi skor resmi FActScore. Klaim yang benar secara umum belum tentu didukung segmen, sedangkan klaim yang setia pada sumber belum tentu benar jika sumber keliru.

Satu butir terdiri atas pokok soal, empat opsi, kunci, dan AE. Penilai menandai bukti pada bagian tersebut menggunakan acuan ahli. Soal berada di dalam segmen, segmen di dalam video, dan beberapa video dapat berasal dari sumber yang sama. Karena itu, jumlah butir tidak disamakan dengan jumlah observasi independen. Skor dilaporkan bersama pembilang, penyebut, jumlah kegagalan, dan unit agregasinya.

Tabel 2.3 Hubungan tujuan dengan indikator evaluasi

| Tujuan | Indikator utama | Bukti pelengkap |
| :---- | :---- | :---- |
| RM1: alur terintegrasi | Keberhasilan validasi, pemeriksaan, penyimpanan versi, dan publikasi. | Uji fungsi dan jejak perubahan; bukan skor akurasi model. |
| RM2: kualitas keluaran mentah | *Yield* soal layak; akurasi kunci; SER; validitas dan kelengkapan AE. | Rubrik, dukungan sumber, kategori kesalahan, serta selisih antarkondisi. |
| RM3: keterpahaman konten diperiksa | Perubahan skor tes memahami, menerapkan, dan menganalisis. | Penilaian kejelasan dan komentar mahasiswa; bukan efek kausal model. |

### **2.7.2 Kelayakan soal dan ketepatan kunci**

*Checklist* kelayakan MCQ mensyaratkan format lengkap; pokok soal jelas dan tidak ambigu; informasi cukup untuk menjawab berdasarkan segmen; tepat satu opsi benar; kunci menunjuk opsi tersebut; tiga pengecoh masuk akal dan tidak ekuivalen dengan kunci; tidak ada petunjuk jawaban yang tidak semestinya; serta kesesuaian materi dan sasaran kognitif. Duplikasi antartiga soal dicatat dan butir berulang setelah kemunculan pertama tidak dihitung sebagai soal layak tambahan. Butir layak harus memenuhi seluruh syarat, bukan memperoleh rata-rata yang menutupi kunci salah.

Y\_Q \= n\_layak / n\_diminta × 100%	(2.3)

A\_K \= n\_benar / n\_tersedia × 100%	(2.4)

Pada Persamaan (2.3), n\_layak adalah jumlah soal yang memenuhi *checklist* dan n\_diminta adalah tiga kali jumlah segmen yang diuji. Slot kosong atau respons gagal tetap masuk penyebut Y\_Q. Pada Persamaan (2.4), n\_benar adalah jumlah butir berkunci benar dan n\_tersedia adalah jumlah butir yang tersedia. Untuk A\_K, butir tanpa kunci yang sah atau dengan lebih dari satu jawaban benar dihitung gagal; slot yang sama sekali tidak menghasilkan butir dilaporkan sebagai kegagalan pembangkitan. Jika keluaran melebihi tiga butir, tiga pertama dipakai untuk perbandingan utama dan kelebihannya dicatat. Akurasi bersyarat A\_K selalu dibaca bersama *yield* agar model yang sering gagal tidak terlihat unggul hanya dari sedikit keluaran yang tersisa.

Y\_P \= n\_paket / n\_diminta × 100%	(2.5)

Pada Persamaan (2.5), n\_paket adalah jumlah paket layak dan n\_diminta adalah jumlah soal yang diminta. Paket layak memenuhi *checklist* soal, memiliki AE yang memenuhi syarat pada Subbab 2.7.5, serta rujukan yang valid. Y\_P memisahkan kualitas lengkap soal–AE dari Y\_Q. Seluruh ukuran dihitung sebelum koreksi pengajar. Ambang mutu instrumen adalah definisi operasional penelitian yang diperiksa pada *pilot*, bukan angka yang diklaim berlaku universal.

### **2.7.3 Tingkat kesalahan simbol dan nilai kebenaran**

*Symbol Error Rate* (SER) mengukur perubahan simbol pada bagian yang dimaksudkan benar: pokok soal, opsi kunci, dan formula dalam AE. Setiap formula keluaran dibandingkan dengan versi koreksi minimal oleh ahli yang mempertahankan maksud soal. Acuan dapat memuat lebih dari satu representasi ekuivalen; penyeragaman spasi, bentuk Unicode atau LaTeX, serta penggantian nama variabel yang konsisten dilakukan sebelum penyelarasan. Ekuivalensi logis diperiksa ahli agar bentuk yang sah tidak dihukum hanya karena berbeda penulisan.

SER \= (S \+ D \+ I) / N\_ref × 100%	(2.6)

S adalah jumlah substitusi, D penghilangan, I penambahan, dan N\_ref jumlah *token* simbol pada acuan yang diselaraskan. *Token* meliputi variabel proposisi, operator ¬, ∧, ∨, →, ↔, tanda kurung, dan konstanta kebenaran bila ada. ¬ yang hilang merupakan satu D; ∧ yang berubah menjadi ∨ merupakan satu S; tanda kurung tambahan merupakan satu I. Penghitungan menggunakan suntingan minimum setelah normalisasi yang disepakati, kemudian diverifikasi ahli. SER dapat melebihi 100% bila penambahan simbol banyak, sehingga tidak dipaksa berada pada rentang nol sampai seratus.

Jumlah formula dan *token* acuan per butir serta proporsi keluaran yang dapat dinilai dilaporkan bersama SER. Perbedaan SER tidak ditafsirkan sendiri sebagai keunggulan jika suatu kondisi menghasilkan jauh lebih sedikit formula atau lebih banyak kasus yang tidak dapat dinilai. Ketepatan opsi pengecoh dinilai melalui *checklist*, bukan dihukum karena sengaja memuat formula yang salah.

Misalnya, formula acuan ¬(p ∧ q) memiliki enam *token*, sedangkan keluaran (p ∨ q) memerlukan satu penghilangan negasi dan satu substitusi operator. SER lokalnya adalah 2/6 × 100% \= 33,3%. Contoh ini ilustrasi definisi, bukan hasil model. SER dilaporkan terpisah untuk soal, kunci, dan AE serta sebagai gabungan pembilang dan penyebut. Bila tidak ada formula yang dapat dinilai atau maksud formula tidak dapat direkonstruksi, SER diberi status tidak dapat dinilai; proporsi kasus tersebut dan *yield* tetap dilaporkan. Model tidak memperoleh nilai sempurna dari keluaran kosong.

Kesalahan nilai kebenaran pada tabel dihitung sebagai sel nilai yang salah dibagi sel nilai yang dapat dinilai. Nilai benar/salah dalam prosa dikodekan sebagai kesalahan semantik. Salah menerapkan aturan inferensi dinilai sebagai kesalahan penalaran pada Subbab 2.7.4, bukan dicampur ke penyebut simbol. Satu kasus dapat memiliki kedua label, tetapi jumlahnya tidak dijumlahkan menjadi satu SER. Pemisahan ini mempertahankan perhatian terhadap seluruh jenis kesalahan yang diteliti tanpa mencampur unit simbol, sel tabel, dan langkah deduksi.

### **2.7.4 Validitas langkah dan dukungan sumber**

MMMATH \[49\] membedakan penilaian hasil akhir dan proses penyelesaian pada penalaran matematika multimodal. Dalam logika, kesimpulan benar tidak cukup apabila diperoleh melalui langkah tidak sah. Penilai memeriksa setiap transisi menggunakan premis, keadaan pembuktian, dan aturan yang berlaku, sebagaimana pentingnya umpan balik pada keadaan bukti dalam tutor Hilbert \[15\].

E\_L \= n\_tidak\_sah / n\_langkah × 100%	(2.7)

C\_L \= n\_tercakup / n\_wajib × 100%	(2.8)

Pada Persamaan (2.7), n\_tidak\_sah adalah jumlah langkah tidak sah dan n\_langkah adalah jumlah langkah yang dinilai. Pada Persamaan (2.8), n\_tercakup adalah jumlah langkah wajib yang dijelaskan benar dan n\_wajib adalah jumlah langkah wajib menurut acuan ahli. Langkah dinilai sebagai satu penerapan aturan atau hubungan alasan yang dapat diperiksa. Acuan ahli menerima jalur pembuktian alternatif yang sah; daftar langkah wajib disesuaikan dengan jalur tersebut, bukan memaksakan satu teks jawaban. Untuk AE kosong, C\_L bernilai nol dan E\_L tidak terdefinisi. Membaca kedua ukuran bersama mencegah AE yang sangat pendek terlihat baik karena hanya menyajikan satu langkah benar tetapi menghilangkan langkah penting.

P\_S \= n\_didukung / n\_klaim × 100%	(2.9)

Pada Persamaan (2.9), n\_didukung adalah jumlah klaim sumber yang didukung dan n\_klaim adalah seluruh klaim sumber yang dinilai. Klaim sumber adalah pernyataan yang disajikan sebagai isi atau penjelasan yang mengikuti segmen. Pengayaan berlabel dinilai terpisah. Klaim salah tetapi sesuai video tetap ditandai salah secara konsep, meskipun memiliki dukungan sumber. Jika tidak ada klaim, P\_S tidak terdefinisi dan kelengkapan AE tetap diperiksa. Kecocokan ID serta waktu dihitung sebagai jumlah rujukan yang cocok dibagi jumlah rujukan tersedia; slot yang kehilangan rujukan dicatat sebagai kegagalan format dan paket.

### **2.7.5 Rubrik pembahasan jawaban dan aturan kelayakan**

Rubrik analitik menggunakan skor 0–3 pada setiap dimensi di Tabel 2.4. Penilaian dilakukan setelah *checklist* soal dan mencakup seluruh AE, bukan hanya paragraf alasan kunci. Skor per dimensi dilaporkan agar kekurangan terlihat. Rubrik merupakan sintesis kebutuhan tugas serta landasan penjelasan dan evaluasi \[15\], \[48\], \[46\], \[38\], \[47\]; belum merupakan instrumen yang telah tervalidasi pada LeveLearn.

Tabel 2.4 Rubrik analitik pembahasan jawaban

| Dimensi | 0 | 1 | 2 | 3 |
| :---- | :---- | :---- | :---- | :---- |
| Kebenaran konsep dan kunci | Salah atau tidak ada. | Ada kesalahan substantif. | Benar; ada ketidakpresisian kecil tanpa mengubah makna. | Seluruh konsep dan alasan kunci tepat. |
| Validitas penalaran | Kesimpulan tidak didukung. | Ada inferensi tidak sah. | Transisi sah; alasan aturan kurang eksplisit. | Seluruh transisi sah dan aturan dijelaskan. |
| Kelengkapan langkah | Tidak ada penyelesaian. | Langkah penting hilang. | Langkah inti ada; detail pendukung belum lengkap. | Semua langkah yang diperlukan dijelaskan. |
| Penjelasan pengecoh | Tidak ada atau menyesatkan. | Sebagian besar belum dijelaskan tepat. | Satu alasan belum memadai. | Ketiga pengecoh dijelaskan tepat. |
| Ketepatan notasi | Notasi tidak dapat ditafsirkan. | Kesalahan mengubah makna. | Ketidakkonsistenan kecil tidak mengubah makna. | Simbol dan formula konsisten serta tepat. |
| Dukungan sumber | Bertentangan atau tanpa dasar. | Klaim penting di luar sumber. | Isi didukung; hubungan sumber kurang jelas. | Isi didukung dan pengayaan dipisahkan. |
| Kejelasan bahasa | Tidak dapat diikuti. | Istilah/kalimat menghambat pemahaman. | Dapat diikuti; perlu perapian kecil. | Runtut, istilah dijelaskan, tanpa pengulangan tidak perlu. |

AE dinyatakan layak apabila tidak memiliki kegagalan kritis, skor kebenaran konsep, validitas penalaran, kelengkapan langkah, penjelasan pengecoh, ketepatan notasi, serta dukungan sumber masing-masing 3, dan kejelasan bahasa sekurang-kurangnya 2\. Rujukan harus tersedia dan cocok; batas panjang mengikuti Subbab 2.5.3 atau pengecualian yang disahkan. Kegagalan kritis meliputi kunci salah, lebih dari satu jawaban benar, inferensi tidak sah, notasi yang mengubah makna, atau dasar jawaban yang tidak didukung sumber. Nilai tinggi pada bahasa tidak dapat mengompensasinya.

### **2.7.6 Keandalan penilaian dan batas metrik otomatis**

Dua penilai yang menguasai materi melakukan kalibrasi dengan contoh di luar data uji, kemudian menilai secara mandiri dengan identitas kondisi disamarkan. Ketidaksepakatan diselesaikan melalui adjudikasi setelah skor awal disimpan. Persentase kesepakatan dan *Cohen’s kappa* digunakan untuk label biner; *weighted kappa* dengan bobot linear digunakan untuk skor ordinal. Kappa \= (p\_o − p\_e)/(1 − p\_e), dengan p\_o kesepakatan teramati dan p\_e kesepakatan yang diharapkan dari distribusi label. Jika penyebut nol, kappa tidak dilaporkan sebagai angka yang valid; distribusi kategori dan kesepakatan langsung tetap disajikan.

ROUGE atau kemiripan semantik dapat menjadi indikator tambahan bila tersedia teks acuan, tetapi tidak menjadi ukuran utama kebenaran logika. F1 hanya bermakna untuk label prediksi dan acuan yang jelas, misalnya deteksi butir layak: F1 \= 2TP/(2TP \+ FP \+ FN). Karena penilaian utama penelitian ini dilakukan ahli, F1 tidak diperlakukan sebagai skor umum kualitas AE. Evaluator otomatis, bila digunakan, harus terlebih dahulu dibandingkan dengan anotasi ahli pada domain yang sama.

Analisis kualitatif mengelompokkan kesalahan ASR, OCR, pembacaan simbol, konsep, penerapan aturan, langkah hilang, pengecoh, klaim tanpa dukungan, dan bahasa. Setiap contoh menyertakan masukan, keluaran mentah, koreksi ahli, serta alasan kategorinya. Akar penyebab tidak disimpulkan hanya dari keluaran; dugaan kehilangan informasi visual diperiksa terhadap transkrip dan *frame* terkait.

### **2.7.7 Keterpahaman mahasiswa**

Keterpahaman dinilai melalui tes yang mewakili memahami konsep, menerapkan aturan, dan menganalisis pembuktian. Skor sebelum dan sesudah membaca AE yang telah diperiksa dihitung pada peserta yang sama. Perubahan individual adalah Δ\_i \= skor\_sesudah,i − skor\_sebelum,i. Penilaian kejelasan dan komentar mahasiswa dilaporkan terpisah karena merasa mudah belum tentu berarti menjawab benar. Instrumen, kesetaraan tingkat kesulitan, dan kriteria penskoran diperiksa pengajar sebelum penggunaan.

Rancangan satu kelompok sebelum–sesudah mengamati perubahan pada uji terbatas. Efek latihan tes, pengetahuan awal, serta pembelajaran lain membatasi penafsiran kausal. Hasil tidak membuktikan efek khusus *fine-tuning* atau bahwa AE mentah aman digunakan tanpa pemeriksaan. Jumlah peserta yang menyelesaikan kedua tes dan data yang hilang dilaporkan bersama distribusi perubahan serta ketidakpastiannya.

## **2.8 Penelitian Terkait**

### **2.8.1 Perbandingan penelitian terdekat**

Penelitian dibandingkan berdasarkan kesamaan masukan, keluaran, adaptasi model, dan evaluasi. Studi pembangkitan soal video menjadi pembanding utama; studi pembuktian, penjelasan, dan adaptasi model memberikan landasan komponen. Angka antarstudi tidak dibandingkan sebagai peringkat langsung karena dataset, model, bahasa, penyaring, serta penyebut berbeda.

Tabel 2.5 Perbandingan penelitian terdekat

| Studi | Masukan dan metode | Temuan dan batas | Implikasi bagi penelitian |
| :---- | :---- | :---- | :---- |
| Cassano dkk. \[8\], 2026 | Transkrip video; segmentasi topik dan *checklist* kualitas soal. | Tujuh pengajar menilai 257 MCQ; masalah relevansi dan generalisasi masih muncul. | Dasar *checklist*; tambahan *frame* dan ketepatan pembuktian perlu diuji. |
| Arif dkk. \[17\], 2024 | LLM menghasilkan MCQ dari transkrip; penilaian manusia dan otomatis. | Pengecoh serta penilaian kualitas tetap bermasalah; hasil penilai tidak selalu sejalan. | Penilaian ahli diperlukan, termasuk setiap opsi. |
| Stamatakis dkk. \[9\], 2025 | Pembangkitan pertanyaan video dengan VLM dan adaptasi. | Adaptasi dapat membantu; pembanding teks dapat lebih baik daripada VLM yang diuji. | Dasar ablasi modalitas dan pengujian hipotesis yang dapat gagal. |
| Yu dkk. \[10\], 2026 | COSER menyeleksi/menulis ulang transkrip dan *keyframe*. | Konteks lebih besar tidak selalu lebih baik; jawaban dan waktu sasaran tersedia. | Dasar pemilihan konteks; tidak disalin sebagai QG terbuka. |
| QuizTools \[41\], 2026 | Konteks teks, banyak kandidat, penyaringan, dan penjelasan opsi. | Dekat dengan MCQ serta alasan jawaban; penyaringan berbeda dari tiga slot LeveLearn. | Dasar penjelasan kunci dan pengecoh; *yield* perlu penyebut sendiri. |
| Lodder dkk. \[15\], 2021 | Tutor pembuktian Hilbert dengan petunjuk dan umpan balik. | Berorientasi keadaan pembuktian; bukan pembangkitan soal dari video. | Dasar pemeriksaan aturan dan langkah. |
| Choi dkk. \[37\], 2026 | Adaptasi Qwen3.5-9B untuk representasi kimia. | Pilihan modul memengaruhi hasil; domain dan tugas berbeda. | Dasar *pilot* modul adaptasi, bukan bukti akurasi logika. |
| Chen dkk. \[38\]; Lange \[39\] | Contoh penyelesaian; kajian pembuktian yang menjelaskan. | Mendukung kelengkapan dan alasan; tidak menetapkan panjang AE universal. | Dasar rubrik AE lengkap dan kalibrasi panjang. |

### **2.8.2 Sintesis kesenjangan dan posisi kontribusi**

Penelitian video berbasis transkrip memberi bukti mengenai kelayakan MCQ, sedangkan penelitian multimodal memberi alasan menguji kontribusi tampilan visual. Literatur tersebut belum cukup untuk menyimpulkan bahwa Qwen3.5-9B yang diadaptasi pada video Logika Proposisi dapat menghasilkan paket soal dan pembahasan lengkap dengan notasi serta inferensi yang benar. Literatur penjelasan juga tidak menentukan batas kata optimal untuk kebutuhan tersebut. Kesenjangan ini dirumuskan sebagai kebutuhan bukti pada kombinasi domain, masukan, keluaran, dan evaluasi yang diteliti; bukan klaim bahwa belum pernah ada sistem video menjadi kuis.

Kontribusi penelitian meliputi alur pembangkitan dan pemeriksaan pada LeveLearn, perbandingan kontribusi *frame* serta *fine-tuning* pada data uji yang sama, dan evaluasi AE yang memisahkan simbol, langkah, dukungan sumber, serta keterpahaman. Penelitian LeveLearn terdahulu \[2\], \[3\] memberi konteks integrasi dan pengalaman penggunaan. Ukuran chatbot atau gamifikasi pada kedua penelitian tidak dipakai sebagai ambang ketepatan deduksi atau kualitas MCQ karena konstruk yang diukur berbeda.

## **2.9 Kerangka Konseptual**

Kualitas masukan menentukan informasi yang tersedia bagi model. Segmentasi mempertahankan konsep atau rangkaian penalaran utuh; transkrip menyampaikan ujaran, OCR mengubah teks layar menjadi teks, dan *frame* mempertahankan tampilan visual. *Fine-tuning* diharapkan menyesuaikan keluaran dengan tugas dan domain. Hubungan ini diuji melalui keluaran mentah, kemudian pengajar memeriksa konten sebelum uji keterpahaman mahasiswa.

![](../gambar/gambar-2-2-kerangka-konseptual.png)

Gambar 2.2 Kerangka konseptual penelitian

Sumber: sintesis dan rancangan penelitian. T berarti transkrip.

## **2.10 Hipotesis Penelitian**

Hipotesis diarahkan pada RM2. H1 didasarkan pada kemungkinan informasi simbol pada layar melengkapi ujaran \[8\]–\[10\], sedangkan H2 didasarkan pada potensi adaptasi model terhadap format dan domain \[9\], \[37\]. Temuan pembanding yang tidak selalu menguntungkan VLM menjadi alasan menguji arah tersebut, bukan menganggapnya pasti benar.

H1: pada *checkpoint* dan aturan pembangkitan yang sama, kondisi transkrip ditambah *frame* menghasilkan SER yang lebih rendah daripada kondisi transkrip saja. Hipotesis nol menyatakan SER kondisi *frame* tidak lebih rendah. Kontras utama menggunakan model hasil *fine-tuning*; kontras pada model dasar dilaporkan untuk menilai konsistensi. Perbandingan dengan transkrip ditambah OCR menjawab apakah *frame* memberi manfaat di luar teks layar, tanpa mengasumsikan *frame* pasti unggul.

H2: pada kondisi transkrip ditambah *frame* dan aturan pembangkitan yang sama, model hasil *fine-tuning* menghasilkan Y\_Q yang lebih tinggi daripada model dasar. Hipotesis nol menyatakan Y\_Q hasil *fine-tuning* tidak lebih tinggi. Y\_P, akurasi kunci, serta rubrik AE dilaporkan sebagai ukuran pendamping agar peningkatan soal tidak menutupi penurunan pembahasan.

Untuk H1, selisih didefinisikan Δ\_SER \= SER\_*frame* − SER\_transkrip; arah dukungan adalah negatif. Untuk H2, Δ\_Y \= Y\_Q,*fine-tuning* − Y\_Q,dasar; arah dukungan adalah positif. Perbandingan memakai video dan pembagian sumber yang sama, serta konfigurasi inferensi sepadan. Karena keluaran soal dapat berbeda antarkondisi, hasil utama menunjukkan kualitas paket yang dibangkitkan pada konteks sama, bukan perubahan pada teks soal identik. Analisis tambahan menurut sasaran kognitif dan kebutuhan visual membantu memeriksa perbedaan komposisi soal.

Besar selisih, interval kepercayaan, distribusi, dan kegagalan dilaporkan dengan memperhatikan pengelompokan video/sumber. Data uji tidak digunakan untuk memilih konfigurasi terbaik. Bukti yang belum meyakinkan tidak diartikan sebagai kesetaraan; hasil berlawanan arah tetap menjawab RM2 dan dibahas bersama kategori kesalahan. Bila *fine-tuning* tidak dapat dilaksanakan, H2 tidak dinyatakan telah diuji melalui perbandingan *zero-shot* atau *few-shot*. RM1 berfokus pada artefak, sedangkan RM3 bersifat evaluasi keterpahaman terbatas tanpa hipotesis kausal model.
