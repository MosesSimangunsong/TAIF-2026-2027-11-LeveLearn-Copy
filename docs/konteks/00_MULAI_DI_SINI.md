# Paket konteks TA LeveLearn untuk AI penerima

Versi: 21 Oktober 2026, Asia/Jakarta. Bahasa: Indonesia.

## Tujuan dan batas otoritas

Paket ini merangkum konteks, maksud pengguna, keputusan, perubahan arah, rancangan proposal, dan pekerjaan terbuka TA LeveLearn. Pengguna meminta konteks terperinci agar AI lain dapat melanjutkan pekerjaan tanpa menebak dan tanpa mengulang kesalahpahaman sebelumnya.

Paket disusun dari cuplikan percakapan yang tersedia, penelusuran kembali riwayat percakapan relevan, pembacaan dokumen konteks proposal tanggal 17 Oktober, dokumen riset empiris tanggal 6 Oktober, serta pemeriksaan terbatas berkas lampiran dan kode. Penelusuran riwayat mengembalikan bukti terpilih, bukan ekspor verbatim seluruh percakapan. Karena itu paket ini merupakan sumber konteks terkonsolidasi dengan batas bukti yang dinyatakan, bukan klaim bahwa setiap pesan sepanjang sejarah akun telah dibaca. Tidak ada hasil eksperimen baru yang dibuat.

Instruksi baru pengguna setelah tanggal paket ini dapat memperbarui keputusan. Simpan riwayat perubahannya. Jangan menganggap seluruh isi proposal sebagai keputusan yang telah disahkan dosen.

## Urutan membaca

| File | Isi dan penggunaan |
| --- | --- |
| `00_MULAI_DI_SINI.md` | Orientasi, aturan otoritas, ringkasan yang wajib dipahami |
| `01_IDENTITAS_DAN_MAKSUD_PENELITIAN.md` | Identitas, satu proyek dua kelompok, alasan pengembangan, ruang lingkup |
| `02_KEPUTUSAN_KRONOLOGI_DAN_ARAH_TERBARU.md` | Keputusan bertanggal, perubahan, arahan dosen 20 Oktober, konflik versi |
| `03_TIGA_KELUARAN_DAN_ALUR_PENGGUNA.md` | Materi, soal, grounding, review pengajar, pengalaman mahasiswa |
| `04_MODEL_DATA_DAN_EKSPERIMEN.md` | Qwen-VL, fine-tuning, empat kondisi, korpus, anotasi, pilot |
| `05_EVALUASI_HIPOTESIS_DAN_METODOLOGI.md` | Evaluasi keluaran mentah, uji pengguna, metrik, hipotesis belum final |
| `06_SISTEM_LAMA_DAN_RENCANA_INTEGRASI.md` | Arti arsip LeveLearn, komponen kode, perbedaan sistem awal dan usulan |
| `07_LITERATUR_PROPOSAL_DAN_CARA_KERJA.md` | Kebutuhan literatur, penyusunan Bab I–III, aturan sumber, preferensi pengguna |
| `08_SUMBER_KONFLIK_DAN_PEKERJAAN_TERBUKA.md` | Daftar bukti, batas pemeriksaan, konflik, pekerjaan yang belum diputuskan |
| `09_GLOSARIUM_DAN_PANDUAN_AI.md` | Istilah internal/teknis dan instruksi melanjutkan pekerjaan |

Untuk memahami proyek secara utuh, baca seluruh file. Untuk tugas khusus, tetap baca file 00, 02, dan 08 sebelum file topik terkait. File-file saling melengkapi; jangan memberi satu file metode saja kepada AI lalu menganggap AI sudah mengetahui perubahan terbaru.

## Label status

- **KEPUTUSAN PENGGUNA:** dinyatakan pengguna dalam konteks yang ditemukan. Tidak otomatis berarti sudah disahkan institusi.
- **ARAHAN DOSEN:** disampaikan pengguna sebagai catatan dari dosen; bukan hasil komunikasi langsung penyusun dengan dosen.
- **RANCANGAN PROPOSAL:** tertulis dalam dokumen konteks proposal 17 Oktober. Bisa rinci, tetapi belum tentu sudah disetujui atau dilaksanakan.
- **HISTORIS:** pernah dibahas atau dipakai; jangan otomatis diterapkan sekarang.
- **USULAN AI:** saran yang ditemukan dalam jawaban AI; penerimaan pengguna belum terbukti.
- **TEMUAN ARSIP:** diperiksa pada salinan berkas yang tersedia, bukan audit sistem produksi/live.
- **TERBUKA:** belum ada keputusan atau bukti cukup. Jangan diisi dengan asumsi.

Kode seperti [C12], [D17], dan [KODE] adalah penunjuk sumber internal paket. Daftarnya ada di file 08; bukan nomor sitasi IEEE dan bukan referensi jurnal.

## Ringkasan yang wajib dipertahankan

1. LeveLearn adalah aplikasi pembelajaran yang sudah mempunyai fondasi. TA ini mengembangkan pengolahan video sebagai pendamping belajar, bukan membangun seluruh LMS dari nol.
2. Pengguna menegaskan satu proyek LeveLearn dikerjakan dua kelompok dengan judul TA berbeda. Jangan mencampur kontribusi kelompok atau mengarang judul kelompok lain. [C08]
3. Judul kerja terakhir yang ditegaskan: **“Multimodal Video Understanding Berbasis Vision-Language Model untuk Summarization, Question Generation, dan Temporal Grounding pada LeveLearn.”** [C09, C12]
4. Tiga keluaran sama penting: materi penjelasan, soal pilihan ganda beserta kunci dan pembahasan, serta rentang waktu bukti. Materi bukan hanya ringkasan pendek. [C12]
5. Penjelasan hendak memudahkan pemahaman tanpa mengubah makna istilah, simbol, formula, dan langkah penalaran. Contoh/analogi tambahan boleh, tetapi harus dipisahkan sebagai pengayaan AI dan diperiksa. [C12, C19]
6. Alur yang berlaku: dosen/admin mengimpor berkas video MP4 (seret-lepas atau tombol pilih berkas; **bukan URL**) → sistem menghasilkan draf → pengajar memeriksa/menyunting/menyetujui → mahasiswa menggunakan konten yang telah diperiksa. [D06, C12, D17]
7. Qwen-VL dengan fine-tuning adalah arah yang telah dinyatakan; versi/ukuran checkpoint dan konfigurasi belum final. Arahan dosen terbaru meminta alasan pemilihan, bukti kelebihan, dan perbandingan dengan model lain. Ini belum membuktikan Qwen terbaik dan belum merupakan keputusan pindah model. [C09, C12, C20]
8. Fokus kerja sebelum 20 Oktober ialah Logika Proposisi dan Sistem Deduksi Proposisi. Pada 20 Oktober, dosen memberi kelonggaran bahwa video tidak harus mengikuti mata kuliah/materi LeveLearn sebelumnya. **Belum ditemukan keputusan domain pengganti.** Jangan mengunci larangan perluasan secara mutlak, tetapi jangan pula otomatis mengganti domain ke C/Python atau semua mata pelajaran. [D06, C20]
9. Evaluasi model menggunakan keluaran mentah sebelum koreksi pengajar. Manfaat belajar mahasiswa diuji terpisah menggunakan konten yang telah diperiksa. [C12]
10. Empat kondisi dasar/adaptasi × visual/tanpa visual adalah rancangan proposal. Itu berbeda dari membandingkan keluarga Qwen dengan model lain. [D17, C20]
11. Hipotesis belum final. Pengguna terakhir masih meminta penjelasan cara menyusunnya. Saran H2a/H2b/H3 dari AI bukan hipotesis yang sudah disahkan. [C20-H]
12. Angka 17 kandidat video, 20 video utama + 4 pilot, 70/15/15, tiga soal, dua penilai, dan 16 minggu memiliki status berbeda. Baca file 04–05 dan 08; tidak satu pun boleh dilaporkan sebagai hasil eksperimen selesai.

## Prioritas ketika sumber berbeda

Instruksi pengguna terbaru mengendalikan pekerjaan. Untuk keputusan penelitian, gunakan pernyataan eksplisit terbaru dan pertahankan ketidakpastian jika hanya ada izin, pertanyaan, atau usulan. Untuk isi naskah tertentu, baca versi naskah tersebut; jangan mengubahnya diam-diam karena file konteks memiliki rencana yang berbeda. Untuk kemampuan perangkat lunak, kode yang diperiksa dan pengujian runtime lebih kuat daripada nama repository atau diagram proposal. Untuk klaim ilmiah, artikel asli lebih kuat daripada ringkasan AI dan daftar judul.

Paket ini tidak menetapkan hasil positif yang harus dicapai. Fine-tuning atau visual boleh ternyata tidak membantu. Hasil tersebut tetap harus dilaporkan secara jujur.
