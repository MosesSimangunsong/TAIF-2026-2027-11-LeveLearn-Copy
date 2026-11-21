# Model, data, dan eksperimen

Pemisahan status sangat penting: arah Qwen-VL dengan fine-tuning berasal dari pengguna; rincian teknis berikut terutama rancangan proposal 17 Oktober, bukan konfigurasi yang sudah dijalankan. [C09, C12, D17]

## 1. Posisi Qwen-VL

Pengguna telah meminta penggunaan Qwen dengan fine-tuning. Pada 20 Oktober dosen meminta alasan pemilihan, jurnal pendukung, dan pembandingan model lain. Dengan demikian, Qwen-VL adalah arah model yang sedang dikaji dan perlu dipertanggungjawabkan; belum ada bukti bahwa model itu telah terbukti paling baik untuk tugas ini. [C20]

Nama keluarga tidak cukup untuk mereplikasi eksperimen. Varian, ukuran, versi bobot, jenis instruksi, kemampuan video, konteks, dan konfigurasi perlu ditentukan. Pembahasan sebelumnya pernah mencakup Qwen3-VL 8B/30B-A3B, API VLM seperti Gemini, dan pendekatan transkrip+OCR+LLM teks. Itu alternatif historis, bukan keputusan semua opsi akan diuji atau salah satunya final.

“Open-weight” dan “API” perlu dibedakan. Bobot yang tersedia dapat memungkinkan menjalankan/adaptasi model sesuai lisensi dan perangkat; API berarti mengakses layanan. Akses API tidak otomatis berarti pengguna bisa fine-tuning model layanan itu. Tidak ada penyedia API, anggaran, GPU, atau ukuran checkpoint final yang terbukti dipilih dalam konteks ini.

Pada rancangan utama [D17], audio diproses melalui ASR menjadi teks; model menerima transkrip bertimestamp dan frame. Jangan mengklaim Qwen yang direncanakan menerima audio mentah hanya karena sumber awalnya video.

## 2. Adaptasi model

Fine-tuning terawasi memakai contoh masukan dan target yang diperiksa untuk tugas materi, soal, dan grounding. Ini berbeda dari hanya mengubah prompt. Model dasar sudah dilatih sebelumnya; TA tidak melatih model fondasi dari nol.

LoRA dan QLoRA dibahas sebagai pilihan teknik adaptasi. Dalam rancangan, LoRA menjadi kandidat awal dan QLoRA bergantung kompatibilitas/kebutuhan memori. Belum ada keputusan final rank, learning rate, epoch, batch efektif, kuantisasi, panjang konteks, atau bobot antartugas. Tidak ada bukti proses pelatihan telah berhasil.

Satu model dapat dipanggil dengan instruksi tugas berbeda. Tiga keluaran setara tidak berarti wajib dihasilkan dalam satu respons atau satu panggilan. Rancangan memungkinkan materi/soal dibuat lalu bukti dicari melalui tahap tersendiri.

## 3. Empat kondisi pada rancangan 17 Oktober

| Kode | Keadaan model | Masukan saat inferensi |
| --- | --- | --- |
| M0-V | Checkpoint dasar sebelum adaptasi domain | Transkrip bertimestamp + frame |
| M1-V | Checkpoint dasar yang sama, setelah fine-tuning | Transkrip bertimestamp + frame |
| M0-T | Model dasar yang sama | Transkrip bertimestamp, tanpa frame |
| M1-T | Model hasil fine-tuning yang sama | Transkrip bertimestamp, tanpa frame |

`M0` bukan model acak yang belum pernah dilatih. `M1` bukan keluarga/ukuran model lain. `V` menunjukkan kondisi visual tersedia, `T` kondisi teks tanpa frame. [D17]

Perbandingan M1-V dengan M0-V menilai adaptasi. Perbandingan V dengan T pada keadaan model yang sama menilai pengaruh penghilangan visual. M1-T tetap model yang diadaptasi secara multimodal; hasilnya bukan pembuktian bahwa model itu mengalahkan atau kalah dari LLM teks terbaik yang dilatih khusus.

Arahan 20 Oktober untuk membandingkan Qwen-VL dengan model lain menambah kebutuhan kajian/perancangan. Daftar model pembanding dan apakah pembanding akan diuji eksperimen langsung belum final. Jangan menganggap empat kondisi di atas sudah menjawab seluruh arahan pembandingan lintas model.

## 4. Kontrol eksperimen

Rancangan menjaga sumber/segmen, transkrip, instruksi, batas jawaban, parameter inferensi, serta acuan sepadan antarkondisi. Simpan versi checkpoint, adapter, pustaka, seed, kuantisasi, dan konfigurasi. Parameter inferensi direncanakan tanpa sampling jika didukung; determinisme perangkat tetap perlu dilaporkan.

Transkrip otomatis yang salah harus diperlakukan konsisten. Koreksi yang dibuat untuk menyusun acuan tidak boleh hanya diberikan kepada satu kondisi sehingga perbandingan input menjadi tidak setara.

OCR dalam rancangan 17 Oktober berfungsi sebagai bantuan kurasi/pemeriksaan, bukan faktor terpisah dalam empat kondisi utama. Eksperimen transkrip+OCR dapat menjadi kajian tambahan jika disepakati, tetapi bukan keputusan utama yang boleh disisipkan diam-diam.

## 5. Grounding terisolasi dan end-to-end

**Jalur grounding utama:** seluruh kondisi diberi pasangan pertanyaan–jawaban acuan yang sama dan diminta mencari waktu bukti. Waktu bukti acuan tidak diberikan. Ini mencegah model yang membuat pertanyaan mudah mendapatkan keuntungan dibanding model yang membuat pertanyaan sulit.

**Jalur end-to-end:** model menggunakan soal dan jawaban yang dihasilkannya sendiri, lalu mencari bukti. Jalur ini menunjukkan hubungan kesalahan antarbagian dalam penggunaan sebenarnya. Hasilnya dilaporkan terpisah. [D17]

Kunci acuan tidak diberikan kepada generator soal. Sebaliknya, jawaban acuan memang menjadi input yang sah untuk tugas grounding terisolasi karena tugasnya mencari lokasi dukungan bagi QA yang sudah ditentukan. Transkrip bertimestamp juga tidak sama dengan membocorkan timestamp jawaban emas.

## 6. Data yang sudah tercatat

Dokumen konteks 17 Oktober melaporkan hasil inventaris dua workbook. Workbook asli tidak dihitung ulang dalam pembuatan paket ini; angka berikut dipertahankan sebagai **laporan studi pendahuluan pada dokumen**, bukan hasil audit ulang. [D17]

| Workbook | Entri daftar video | Catatan berentang waktu |
| --- | ---: | ---: |
| `Catatan_Video_Pembelajaran_Login(1).xlsx` | 8 | 11 |
| `Catatan Video Pembelajaran Login(1).xlsx` | 10 | 35 |
| Total sebelum deduplikasi | 18 | 46 |
| Video unik setelah pencocokan ID | 17 | Tidak sama dengan jumlah catatan |

ID `hbeomrVgmJY` dilaporkan berulang. Pengelompokan pada dokumen: 11 kandidat proposisi/ekuivalensi/inferensi, 3 predikat/kuantor, dan 3 gerbang logika. Cakupan tableaux/Gentzen/Hilbert belum memadai secara eksplisit. Angka itu bukan jumlah final video pelatihan/validasi/uji.

Dua masalah timestamp yang dilaporkan: `qEfPDN1hXQQ` mempunyai ketidaksesuaian rentang antara kolom dan uraian; `lQj6b618zpQ` mempunyai akhir catatan 13:03 sedangkan daftar durasi 13:02. Belum ada koreksi final dalam paket ini. Putar ulang sumber sebelum menetapkan angka benar.

Pengamatan tim mengidentifikasi momen yang perlu dijelaskan, istilah kurang familiar, formula/ucapan yang tidak terhubung jelas, dan bagian penting yang dapat terlewat. Pengamatan tersebut tidak membuktikan tingkat kesulitan mahasiswa maupun keunggulan VLM. Untuk menilai urgensi visual, perlu mengetahui apa yang diucapkan, apa yang terlihat, dan informasi apa yang tidak tercakup oleh transkrip.

## 7. Jumlah dan pembagian data

Angka 20 video utama + 4 pilot berasal dari rancangan lama. Jangan menyebutnya 24 video final. Proposal 17 Oktober membiarkan jumlah final mengikuti kurasi dan kelayakan pilot. [D17]

Rancangan split sekitar 70% latih, 15% validasi, 15% uji berlaku pada video/kelompok sumber. Ini target rancangan, bukan daftar split yang sudah tersedia. Seluruh segmen dari video yang sama, unggahan ulang, dan sumber hampir identik perlu tetap pada split yang sama. Data pilot termasuk pengembangan dan tidak dimasukkan ke uji akhir.

Kecukupan data tidak bisa disimpulkan dari jumlah URL. Perlu jumlah sumber independen, durasi, unit segmen, cakupan topik, dan contoh untuk setiap tugas. Banyak soal dari sedikit video tidak membuat jumlah sumber independennya bertambah.

## 8. Kurasi dan anotasi yang direncanakan

| Kelompok informasi | Isi |
| --- | --- |
| Sumber | ID/URL, judul, bahasa, durasi, kelompok sumber, akses, hash bila tersedia |
| Segmen | Waktu global, topik, konsep, kualitas audio dan keterbacaan visual |
| Materi | Ringkasan inti, penjelasan istilah/notasi/langkah, klaim sumber dan bukti |
| Pengayaan | Contoh/analogi baru, relevansi dan kebenaran, tanpa atribusi video palsu |
| Soal | Pokok, opsi, kunci, pembahasan, konsep, dukungan jawaban |
| Grounding | QA acuan, interval wajib, alternatif bukti yang cukup |
| Modalitas | Audio saja, visual saja, saling melengkapi, atau redundan, beserta alasan |
| Mutu | Penilai, versi, pemeriksaan, perbedaan, penyelesaian perbedaan |

Target acuan perlu diperiksa dari sumber; respons AI yang disalin tanpa verifikasi tidak otomatis menjadi ground truth. Setidaknya dua penilai domain untuk data uji adalah rancangan proposal, belum daftar orang yang sudah menyatakan kesediaan.

## 9. Prapemrosesan dan keluaran

Urutan rancangan: validasi berkas unggahan/metadata → transkripsi → segmentasi penjelasan utuh → sampling frame dengan waktu → susun input tugas → inferensi → simpan respons mentah → parsing/validasi → evaluasi dan review.

Kesalahan frame sampling berbeda dari kesalahan model. Jika formula penting tidak pernah masuk frame yang diberikan, model tidak dapat dinilai seolah melihatnya. Kesalahan ASR, simbol/OCR, segmentasi, dan penalaran perlu dibedakan saat analisis.

Waktu lokal segmen harus dikonversi sekali ke waktu global video. **Ilustrasi:** offset 120 detik dan interval lokal 10–20 menghasilkan global 130–140. Jangan menambah offset dua kali. Validasi struktur memeriksa `awal ≥ 0`, `akhir > awal`, `akhir ≤ durasi`; validasi itu belum menjamin bukti relevan.

Respons asli disimpan sebelum parser/perbaikan. Retry dicatat. Rancangan evaluasi utama memakai respons pertama agar hasil tidak berasal dari pemilihan respons terbaik tanpa pelaporan.

## 10. Yang belum ditentukan

Varian/ukuran Qwen; model pembanding; perangkat; ASR; kebijakan koreksi; sampling/resolusi frame; panjang segmen; jumlah video final; format anotasi final; hiperparameter; bobot antartugas; daftar prompt; kelayakan LoRA/QLoRA; lisensi/akses sumber; biaya dan latensi aktual. Semua tetap terbuka sampai ada bukti penetapan berikutnya.
