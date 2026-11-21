# Strategi Produk — Fitur QG–AE dari Video pada LeveLearn

Dokumen ini memakai *Product Strategy Canvas* (9 bagian) untuk menetapkan arah fitur sebelum tiket dikerjakan. Acuan utama adalah proposal TA (`docs/proposal/S1IF_TAIF-20262027-11.md`), terutama Subbab 1.4, 2.5–2.7, 3.5, dan 3.6. Mockup di `docs/pages/` hanya gambaran kasar. Bila ada perbedaan, yang diikuti adalah proposal.

Konteksnya adalah fitur penelitian Tugas Akhir, bukan produk komersial. Karena itu bagian "biaya", "pertumbuhan", dan "pertahanan" ditafsirkan untuk konteks kampus dan penelitian.

---

## 1. Visi

> Dosen Logika Informatika cukup mengunggah rekaman kuliah. LeveLearn kemudian menyiapkan draf latihan pilihan ganda beserta pembahasan yang **benar secara logika, terlacak ke segmen sumber, dan diperiksa dosen** sebelum sampai ke mahasiswa.

Nilai yang dijaga:
- **Manusia memegang kendali.** Tidak ada konten AI yang terbit tanpa persetujuan dosen (prinsip UNESCO, proposal §2.6).
- **Ketepatan lebih penting daripada kelancaran bahasa.** Notasi, kunci, dan langkah penalaran harus benar.
- **Keterlacakan.** Setiap soal terhubung ke video, segmen, dan waktu awal–akhir segmen. Keluaran mentah model tidak pernah ditimpa.

## 2. Segmen pengguna (berdasarkan masalah)

| Segmen | *Job to be done* | Hasil yang diinginkan | Kendala |
|---|---|---|---|
| **Dosen pengampu Logika Informatika** (segmen pertama) | "Saat saya punya rekaman kuliah, saya ingin latihan yang terhubung ke video tanpa menulis semuanya dari nol." | Draf 3 soal per segmen dengan kunci dan pembahasan yang tinggal diperiksa dan dikoreksi. | Waktu periksa terbatas; tidak mau ada soal salah yang lolos; notasi logika harus tepat. |
| Mahasiswa Informatika (segmen berikutnya) | "Saat selesai menonton, saya ingin menguji pemahaman dan tahu kenapa jawaban saya salah." | Latihan dengan pembahasan alasan kunci dan tiap pengecoh, serta rujukan ke segmen video. | Tidak tercakup sprint ini (lihat *Trade-off*). |

**Kenapa dosen lebih dulu:** tanpa alur unggah → pembangkitan → pemeriksaan → terbit, tidak ada konten sah yang bisa dilihat mahasiswa. RM1 proposal juga menuntut alur ini terbukti berjalan.

## 3. Posisi biaya

Fokus pada **nilai unik, bukan biaya serendah mungkin**: model terbuka Qwen3.5-9B (tanpa biaya API per panggilan) dijalankan di GPU yang tersedia (Colab, lalu GPU IT Del). Biaya utama ada pada **waktu GPU dan waktu periksa dosen**, sehingga keduanya dicatat (proposal §3.8.5). Pembanding komersial (Gemini) hanya untuk eksperimen, bukan fitur.

## 4. Proposisi nilai (dosen)

- **Sebelum:** dosen menulis soal latihan manual. Video dan latihan tidak saling terhubung. Pembahasan jarang menjelaskan kenapa pengecoh salah.
- **Bagaimana:** sistem melakukan transkripsi, segmentasi per subtopik, pemilihan *frame*, QG (3 soal per segmen) dan AE (pembahasan per soal), lalu validasi struktur. Hasilnya draf yang dihimpun per video untuk diperiksa, disunting berversi, disetujui atau ditolak.
- **Sesudah:** dosen memeriksa dan mengoreksi, bukan menulis dari nol. Hanya soal yang disetujui yang terbit, dan setiap soal punya rujukan ke segmen sumber.
- **Alternatif saat ini:** menulis manual; generator soal umum berbasis teks (tidak membaca tampilan papan/slide, tidak menjelaskan tiap pengecoh, tanpa jejak sumber).

## 5. Trade-off (yang TIDAK dikerjakan sekarang)

| Tidak dikerjakan | Alasan |
|---|---|
| Sumber URL dalam bentuk apa pun (YouTube, URL internal, tautan penyimpanan awan) | Diputuskan tidak dikerjakan, bukan ditunda. Masukan video hanya impor berkas MP4 lewat seret-lepas atau tombol pilih berkas (proposal §1.4 butir 3, §3.5.1). Tidak masuk *backlog*. |
| Ringkasan/peringkasan video | Di luar ruang lingkup proposal (§1.4 butir 8). |
| *Temporal grounding* (model menebak sub-rentang waktu) | Di luar lingkup. Rujukan = waktu awal–akhir segmen dari metadata. |
| Terbit otomatis tanpa pemeriksaan | Bertentangan dengan prinsip kendali manusia. |
| Tampilan mahasiswa (mockup M1–M5) | Sprint ini fokus BE/FE dosen. Masuk *backlog* setelah publikasi siap. |
| Pengayaan "contoh tambahan di luar video" | Opsional dan tidak dievaluasi (proposal §1.4 butir 2). *Backlog*. |
| Kondisi eksperimen OCR, Gemini, penilai otomatis | Itu jalur eksperimen penelitian, bukan fitur operasional. |
| Pelatihan ulang model dari aktivitas pengguna | Bobot tidak diperbarui dari aktivitas mahasiswa (proposal §3.6). |
| Siaran langsung (*live*) | Dikecualikan dari rancangan. |

## 6. Metrik

- **North Star:** *Paket layak terbit per video*, yaitu jumlah soal + pembahasan yang disetujui dosen (siap terbit atau dengan revisi kecil) dibagi jumlah slot yang diminta (3 × jumlah segmen). Ini versi operasional dari Y_P pada proposal §2.7.2.
- **OMTM sprint ini:** *Tingkat penyelesaian alur ujung-ke-ujung*, yaitu persentase video unggahan yang mencapai status "Siap diperiksa" tanpa intervensi manual (target awal ≥ 80% pada video data pengembangan).
- **Metrik pendamping:** waktu proses per menit video, persentase slot gagal validasi struktur, rata-rata menit periksa dosen per paket, dan jumlah revisi per soal.

## 7. Pertumbuhan (adopsi)

Adopsi dipimpin dosen pengampu dan pembimbing (*instructor-led*), bukan pemasaran. Alurnya: satu mata kuliah (Logika Informatika, minggu 1–6), lalu uji 55 mahasiswa (proposal §3.7.3), lalu kemungkinan perluasan ke mata kuliah lain setelah penelitian. Skala teknis bergantung pada antrean pekerjaan dan GPU. Rancangan *worker* menarik pekerjaan (*pull*) supaya bisa berjalan di Colab maupun GPU IT Del tanpa mengubah backend.

## 8. Kapabilitas

| Kapabilitas | Bangun / pakai |
|---|---|
| Unggah berkas besar, antrean, status, versi, hak akses | Bangun di backend Express + Prisma yang ada |
| Antarmuka dosen (daftar, unggah, status, review, terbit) | Bangun di FrontendWeb React yang ada (TailAdmin) |
| ASR bertanda waktu | Pakai *faster-whisper* |
| Ekstraksi *frame* | Pakai FFmpeg |
| Segmentasi, QG, AE | Pakai Qwen3.5-9B (+ adapter LoRA bila lolos, proposal §3.3.5) |
| Prompt dan validator QG/AE | Pakai ulang `src/finetuning-qg-ae/scripts/prompt_qg_ae.py` (ADR-0015) |
| GPU | Colab (sekarang), GPU IT Del (nanti) — ADR-0012 |

## 9. Hal yang sulit ditiru

- **Data dan acuan domain:** korpus video Logika Informatika IT Del beserta anotasi soal dan pembahasan yang diperiksa ahli.
- **Adapter khusus domain** (jika lolos) dan protokol evaluasi (SER, Y_Q, Y_P, rubrik AE) yang menilai ketepatan notasi dan penalaran, bukan hanya kelancaran bahasa.
- **Integrasi alur kerja dosen di LeveLearn** dengan versi mentah dan versi revisi yang terpisah. Bukti penelitian bisa ditelusuri, dan ini jarang dimiliki generator soal umum.

---

## Hipotesis kritis (harus benar agar strategi berhasil)

| # | Hipotesis | Risiko bila salah |
|---|---|---|
| H-a | Qwen3.5-9B dapat dijalankan di GPU yang tersedia dengan waktu proses yang wajar untuk video ±25 menit. | Antrean menumpuk, alur tidak bisa didemonstrasikan. |
| H-b | Segmentasi berbantuan model menghasilkan batas yang valid (menutup seluruh transkrip, berurutan) pada sebagian besar video. | Banyak pekerjaan gagal di tahap awal. |
| H-c | Model menghasilkan JSON QG/AE yang lolos validasi struktur pada cukup banyak slot. Pilot `pilot_02` menunjukkan JSON terpotong dan soal berulang setelah pelatihan. | Draf kosong, sehingga dosen tidak punya yang bisa diperiksa. |
| H-d | Memeriksa dan mengoreksi draf lebih cepat bagi dosen daripada menulis dari nol. | Fitur tidak dipakai walaupun teknisnya berjalan. |

## Eksperimen murah untuk menguji

1. **H-a:** jalankan inferensi QG + 3 AE pada satu segmen pilot di Colab T4, lalu catat detik per panggilan dan memori puncak (sejalan dengan *pilot* komputasi minggu 3–4).
2. **H-b:** jalankan prompt segmentasi pada 3 video data pengembangan, lalu hitung berapa yang lolos validator batas tanpa percobaan ulang.
3. **H-c:** gunakan model dasar *zero-shot* pada 5 segmen, lalu hitung persentase slot yang lolos `validasi_qg` dan `validasi_ae`.
4. **H-d:** minta satu dosen memeriksa 6 draf di halaman review (bisa memakai data tiruan dari *worker* mode tiruan), catat menit per paket, lalu tanyakan perbandingannya dengan menulis manual.

Strategi ini ditinjau ulang pada keputusan pelatihan akhir minggu keenam (proposal §3.3.5).
