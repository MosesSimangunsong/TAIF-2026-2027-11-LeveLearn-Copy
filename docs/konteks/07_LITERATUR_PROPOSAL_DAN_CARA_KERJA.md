# Literatur, proposal, dan cara kerja yang diinginkan

## 1. Tujuan riset literatur

Literatur dibutuhkan untuk menopang hubungan masalah–metode–evaluasi, bukan sekadar menambah daftar pustaka. Pengguna telah melakukan banyak batch pencarian dan meminta AI menghindari duplikasi serta klaim yang tidak dapat dipertanggungjawabkan. [C19, C20-L]

| Kelompok bukti | Kebutuhan proyek |
| --- | --- |
| Pembelajaran dengan video | Masalah dan manfaat yang benar-benar diukur, beserta syarat desainnya |
| Integrasi verbal–visual | Mengapa informasi lisan dan visual perlu dikaitkan dan kapan visual memberi informasi tambahan |
| Penyederhanaan/reformulasi | Cara membuat penjelasan lebih mudah tanpa merusak makna |
| Bukti pemahaman | Dampak pada kemampuan menjelaskan, menjawab, atau menerapkan konsep; bukan hanya suka/mudah dibaca |
| Video menjadi materi | Ekstraksi, ringkasan, catatan, dan penjelasan berbasis sumber |
| Question Generation | Soal pendidikan dari video, kunci, pengecoh, pembahasan, dan evaluasinya |
| Temporal grounding | Pencarian interval bukti, anotasi, dan metrik yang sesuai |
| Qwen dan model pembanding | Kemampuan, keterbatasan, adaptasi, dan perbandingan pada tugas relevan |
| Domain logika | Formula, proposisi, tableaux, deduksi, kesalahan dan bantuan belajar yang benar-benar diteliti |
| Aplikasi serupa | Perbandingan fungsi dan bukti penggunaan VLM yang dapat diverifikasi |

Tidak ada kewajiban bahwa satu artikel mencakup seluruh kebutuhan. Hindari memaksakan studi tutor formal menjadi bukti bahwa pendamping video pasti berhasil.

## 2. Permintaan 19 Oktober tentang bahasa mudah dipahami

Pengguna meminta dua kelompok penelitian: **metode mengubah penjelasan sulit menjadi mudah dipahami tanpa mengubah ketepatan makna**, serta **bukti empiris pengaruhnya pada pemahaman pembelajar**. Prioritas domain: Logika Proposisi/Sistem Deduksi Proposisi; lalu matematika/pembuktian/notasi formal; lalu konsep teknis/ilmiah umum jika bukti langsung terbatas. [C19]

Metode yang dibahas sebagai wilayah pencarian mencakup penyederhanaan kosakata/kalimat, penjelasan istilah, penguraian langkah, dan penyajian konsep yang membantu. Daftar itu bukan keputusan bahwa semua metode akan diterapkan dalam model atau bahwa satu teknik sudah terbukti paling baik untuk LeveLearn.

Penyederhanaan leksikal hanya berhubungan dengan kata/ungkapan. Ia tidak otomatis menjelaskan hubungan formula atau alasan suatu langkah pembuktian. Pengguna pernah menanyakan apakah “leksikal” adalah istilah buatan penulis artikel; AI perlu menjelaskan istilah bidang dengan bahasa biasa, bukan menganggap pengguna sudah akrab.

## 3. Sumber dan folder yang dipakai

Folder utama yang berulang kali dirujuk pengguna:

https://drive.google.com/drive/folders/1bQ8PFfc9oBEg0PJPVyjWR7Hv4xnjOjIW

Folder pendukung yang tercatat dalam konteks sebelumnya:

- https://drive.google.com/drive/folders/18X0BT6xRC7ofH_aKSzE2cWoWz7WERZM9
- https://drive.google.com/drive/folders/1Uk0YQ5xyTm8peGbxFT6TUGVxpfsD7eNn

Tautan adalah lokasi bahan yang pernah dipakai, bukan pernyataan bahwa isinya diaudit ulang dalam penyusunan paket ini. Isi folder dapat berubah. Banyak file tidak sama dengan banyak artikel unik.

Penelusuran percakapan 20 Oktober menemukan jawaban AI yang melaporkan seleksi 65 literatur dari 210 berkas. Ini **laporan jawaban terdahulu**, bukan hitungan yang diperiksa ulang sekarang. Jawaban tersebut juga menyebut belum menemukan laporan teknis keluarga Qwen dalam koleksi yang diperiksa saat itu; ini bukan klaim bahwa laporan teknis Qwen tidak ada di dunia atau folder tidak pernah berubah. [C20-L]

## 4. Kandidat/peran literatur yang sudah dibahas

Tabel berikut adalah peta konteks pembahasan, bukan daftar pustaka yang diverifikasi ulang. Artikel asli tetap perlu dibaca sebelum mengutip klaim, angka, DOI, atau status indeks. [D17, C20-L]

| Sumber/topik yang disebut | Peran yang dibahas | Batas transfer |
| --- | --- | --- |
| Noetel dkk. | Video dan desain multimedia: segmentasi, penanda, keterhubungan informasi | Tidak langsung menguji fitur LeveLearn |
| Mayer / multimedia learning | Kerangka integrasi informasi verbal dan visual | Bukan bukti model tertentu lebih akurat |
| Cognitive Load Theory dan pre-training | Konsep awal, glosarium/concept map, beban belajar | Perlu cek studi dan populasi, jangan mengarang besaran efek |
| North dkk., lexical simplification | Mempertahankan makna saat menyederhanakan kata | Lebih sempit daripada penjelasan formula/deduksi |
| CAST UDL / Inclusive Glossary | Dukungan istilah dan simbol | Pedoman atau studi konteks tertentu, bukan validasi semua analogi AI |
| Stamatakis dkk., VLM untuk pertanyaan video pendidikan | Pembanding dekat untuk modalitas, adaptasi, kualitas pertanyaan | Tidak otomatis semua keluaran/semua domain tercakup |
| COSER / Context Selection and Rewriting for Video-based Educational Question Generation | Seleksi/penulisan ulang konteks untuk QG | Dalam pembahasan, waktu dan jawaban merupakan input; beda dari memprediksi bukti tanpa waktu emas |
| Grounded-VideoLLM | Grounding temporal sebagai tugas tersendiri | Bukan bukti manfaat pembelajaran lokal |
| Video-MME, Video-MMMU, TempCompass, MathVista | Kandidat benchmark/rujukan kemampuan dan penalaran multimodal | Tidak menggantikan uji video domain pilihan |
| QGEval, EduQG, studi MCQ transkrip | Mutu soal, anotasi, sumber, dan evaluasi | Dataset teks/benchmark bukan korpus LeveLearn siap pakai |
| FActScore | Inspirasi pemeriksaan klaim | Adaptasi pemeriksaan manusia bukan skor resmi FActScore |
| LoRA / QLoRA | Dasar teknik adaptasi | Kelayakan komputasi tetap diuji pada model yang dipilih |
| NADIA dan tutor Hilbert | Dukungan pembuktian/deduksi sebagai pembanding fungsi | Bukan baseline langsung pengolahan video |
| Peffers / DSRM | Kerangka penelitian artefak | Referensi fondasional lama; jangan disamakan dengan artikel terbaru |

NADIA pernah dibahas melalui `https://sistemas.quixada.ufc.br/nadia/`. Dalam konteks terdahulu, ia dipakai sebagai pembanding dukungan deduksi formal. Paket ini tidak melakukan audit terkini situs. Jangan menyatakan LeveLearn menggantikan verifikasi formal NADIA atau NADIA memproses video tanpa bukti.

## 5. Standar pencarian dan sitasi

Preferensi pengguna yang harus dipertahankan sesuai tugas:

- Untuk pencarian terbaru 18–19 Oktober: publikasi 2020 hingga tanggal pencarian, judul dan DOI benar, sumber bereputasi dan dapat dipertanggungjawabkan, output efisien.
- Untuk permintaan khusus penguatan klaim 15 Oktober: batas 2021–kini dan minimal Scopus. Batas ini spesifik tugas; jangan mengubah semua pencarian menjadi satu tahun universal tanpa membaca permintaan.
- Prioritaskan artikel jurnal/prosiding peer-reviewed dengan status indeks yang dapat diverifikasi. DOI bukan bukti otomatis reputasi atau Scopus.
- Jika diminta batch baru, jangan menduplikasi satu pun artikel sebelumnya. Bandingkan judul ternormalisasi dan DOI; jangan mengklaim bebas duplikasi bila daftar sebelumnya belum tersedia.
- Jangan membuat DOI untuk laporan internal, repository, workbook, atau artikel yang tidak memiliki DOI.
- Jangan mengutip rincian peserta, efek, atau metode yang hanya ditebak dari judul/abstrak.
- Tautan DOI diminta sebagai `https://doi.org/...` ketika format keluaran itu diminta. Pengguna pernah meminta judul dan DOI berdampingan.
- Pada tugas analisis PDF, pengguna menginginkan judul PDF, kalimat yang layak ditandai, dan alasan relevansi; pernah menetapkan maksimal 10 per berkas serta menghapus tahun, DOI, dan tautan berkas dari batch berikutnya. Itu format tugas anotasi, bukan larangan metadata di semua konteks.

Pengguna pernah meminta memeriksa seluruh skill riset yang tersedia dan memakai yang relevan secara efisien, menghindari pekerjaan berulang serta layanan yang tidak dapat diakses. Ini preferensi proses pencarian, bukan bukti semua skill atau provider telah berhasil digunakan.

## 6. Proposal dan instruksi pengeditan

File yang relevan dalam riwayat mencakup:

- `LeveLearn_Bab_1_1_Latar_Belakang(1).docx`: sumber latar belakang yang diminta dipertahankan pada penyusunan sebelumnya.
- `Bab_I_Proposal_LeveLearn_Revisi_Seminar(2).docx`: dasar revisi proposal.
- `Proposal_TA_LeveLearn_Bab_I-III(1).pdf`: contoh struktur; isi yang dibaca masih pemrograman/Python, bukan arah terbaru.
- `Konteks_Lengkap_Proposal_LeveLearn_Bab_I-III.md`: penjelasan dan transkripsi proposal versi 17 Oktober; dibaca untuk paket ini.
- `Konteks_Riset_Empiris_Bab_1_LeveLearn.md`: konteks riset domain tanggal 6 Oktober; dibaca untuk paket ini.

Dokumen konteks 17 Oktober mengidentifikasi naskah sumber `Proposal_Final_LeveLearn_Bab_I-III.docx` dengan 54 halaman render, 29 referensi, dan delapan paragraf latar belakang yang dipertahankan. Angka tersebut **laporan versi dokumen**, bukan pemeriksaan render DOCX ulang dalam paket ini. [D17]

Instruksi menjaga latar belakang apa adanya berlaku pada tugas penyusunan versi tersebut. AI selanjutnya perlu mempertahankannya ketika melanjutkan naskah itu kecuali ada instruksi revisi baru; jangan menafsirkan sebagai larangan permanen memperbaiki latar belakang jika pengguna meminta.

## 7. Arah argumentasi Bab I–III

Bab I menjelaskan masalah, kebutuhan dukungan, posisi penelitian, pertanyaan, tujuan, batas, dan luaran. Bab II menjelaskan video, multimodal, reformulasi, QG, grounding, model/adaptasi, dan penelitian terkait. Bab III pada versi yang dijelaskan bernama **Analisis**, tetapi mencakup rancangan eksperimen, data, anotasi, integrasi, rubrik, analisis, validitas, dan jadwal. [D17]

Catatan review yang perlu dijaga: jangan melompat dari “pembuktian sulit” langsung ke “VLM diperlukan”; jelaskan informasi video dan celah yang hendak diuji. Gap tidak cukup berupa “belum ada di kampus/aplikasi ini”. Perbandingan dengan proof assistant tidak boleh menjadi oposisi palsu karena fungsi tugasnya berbeda. Klaim manfaat belajar membutuhkan evaluasi sendiri.

Review AI 10 Oktober pernah memberi nilai 78/100 pada Bab I dan meminta perbaikan gap, kontribusi, data, adaptasi, dan evaluasi. Itu penilaian AI terhadap versi tertentu, bukan nilai dosen, bukan nilai proposal terbaru, dan bukan hasil pengesahan. [C10]

## 8. Gaya bantuan yang diinginkan

Pengguna ingin penjelasan detail tetapi mudah dipahami, istilah internal dijelaskan dulu, dan jawaban faktual tanpa asumsi. Untuk review naskah pengguna pernah meminta format “kalimat lama → kalimat baru”, pemeriksaan apakah sitasi benar ada dan mendukung klaim, serta kritik tegas sebagai pembimbing pendamping.

Untuk pencarian, pengguna menginginkan efisiensi token dan sedikit keluaran yang tidak diminta. Untuk paket konteks ini, pengguna secara eksplisit mengutamakan kelengkapan/rincian, sehingga preferensi ringkas dari prompt pencarian tidak boleh menghilangkan konteks penting.

Saat membuat laporan aktivitas, tulis kegiatan yang benar-benar dilakukan. Jangan mengubah rencana anotasi/fine-tuning menjadi capaian yang sudah selesai atau mengatribusikan pekerjaan kepada anggota tertentu tanpa bukti.
