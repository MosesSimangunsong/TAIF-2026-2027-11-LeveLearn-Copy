# Sprint — Fitur Unggah Video, QG–AE, dan Pemeriksaan Dosen

Folder ini berisi strategi produk dan tiket kerja untuk membangun alur berikut di LeveLearn:

> **Dosen mengunggah berkas video → sistem menyiapkan transkrip, segmen, *frame*, 3 soal per segmen, dan pembahasan per soal → dosen memeriksa, mengoreksi, menyetujui atau menolak → soal yang disetujui diterbitkan.**

**Acuan:** proposal TA (`docs/proposal/S1IF_TAIF-20262027-11.md`) dan ADR di `docs/adr/`. Mockup `docs/pages/` hanya gambaran kasar. Bila ada perbedaan, ikuti proposal.

| Berkas | Isi |
|---|---|
| [00-strategi-produk.md](00-strategi-produk.md) | *Product Strategy Canvas*: visi, segmen, *trade-off*, metrik, hipotesis, eksperimen |
| [tiket/](tiket/) | 36 tiket (LV-001 s.d. LV-036) |

## Arsitektur singkat

```
FrontendWeb (React)  ──JWT──▶  Backend (Express + Prisma)  ◀──X-Worker-Token── qg_worker (Python)
  W1 daftar video                 /api/videos (unggah, status, review, terbit)      claim pekerjaan (pull)
  W2 tambah video                 /api/worker/* (klaim, hasil tiap tahap)           ASR → segmentasi → frame
  W3 status                       DB: VideoSource, ProcessingJob, Segment,          → QG → AE → validasi
  W4 review + editor              QuestionSlot, Question/ExplanationVersion,        mode: mock | model
  W5 terbitkan                    ReviewRecord, PublicationVersion                  (Colab / GPU IT Del)
```

- **Model tidak disimpan di repo.** *Worker* memuat Qwen3.5-9B dari Hugging Face atau Drive (LV-012).
- ***Worker* menarik pekerjaan (*pull*)**, sehingga bisa berjalan di Colab tanpa alamat masuk.
- **Mode `mock`** memungkinkan FE dan BE dikerjakan di laptop sebelum GPU siap (LV-008).

## Daftar tiket

| ID | Judul | Epic | Tipe | Prioritas | SP | Sprint |
|---|---|---|---|---|---|---|
| [LV-001](tiket/LV-001-kontrak-api-worker.md) | Kontrak API backend–worker dan format data | A Fondasi | Dok | Must | 3 | 1 |
| [LV-002](tiket/LV-002-skema-database.md) | Skema database pipeline dan versi draf | A Fondasi | BE | Must | 5 | 1 |
| [LV-003](tiket/LV-003-penyimpanan-berkas.md) | Penyimpanan berkas video dan *frame* | A Fondasi | BE | Must | 2 | 1 |
| [LV-004](tiket/LV-004-api-unggah-video.md) | API unggah video (berkas) | B Unggah | BE | Must | 5 | 1 |
| [LV-005](tiket/LV-005-fe-daftar-video.md) | Halaman Daftar Video (W1) | B Unggah | FE | Must | 3 | 1 |
| [LV-006](tiket/LV-006-fe-tambah-video.md) | Halaman Tambah Video (W2) | B Unggah | FE | Must | 3 | 1 |
| [LV-007](tiket/LV-007-api-worker.md) | API *worker*: klaim, unduh, lapor tahap | C Worker | BE | Must | 5 | 1 |
| [LV-008](tiket/LV-008-kerangka-worker-mock.md) | Kerangka *worker* dan mode tiruan | C Worker | Worker | Must | 5 | 1 |
| [LV-009](tiket/LV-009-tahap-asr.md) | Tahap ASR bertanda waktu | C Worker | Worker | Must | 3 | 2 |
| [LV-010](tiket/LV-010-tahap-segmentasi.md) | Tahap segmentasi dan validasi batas | C Worker | Worker+BE | Must | 8 | 3 |
| [LV-011](tiket/LV-011-tahap-frame.md) | Tahap ekstraksi dan pemilihan *frame* | C Worker | Worker | Must | 3 | 2 |
| [LV-012](tiket/LV-012-pemuat-model.md) | Pemuat Qwen3.5-9B (+ adapter) dan `ModelRun` | C Worker | Worker | Must | 5 | 2 |
| [LV-013](tiket/LV-013-tahap-qg.md) | Tahap QG per segmen + validasi | C Worker | Worker | Must | 5 | 3 |
| [LV-014](tiket/LV-014-tahap-ae.md) | Tahap AE per soal + validasi | C Worker | Worker | Must | 5 | 3 |
| [LV-015](tiket/LV-015-penerimaan-hasil.md) | Penerimaan hasil, rujukan segmen, hitung kata | C Worker | BE | Must | 5 | 2 |
| [LV-016](tiket/LV-016-api-status.md) | API status per video dan segmen | D Status | BE | Must | 2 | 1 |
| [LV-017](tiket/LV-017-fe-status.md) | Halaman Status Penyiapan (W3) | D Status | FE | Must | 3 | 1 |
| [LV-018](tiket/LV-018-proses-ulang.md) | Proses ulang tanpa menimpa | D Status | BE+FE | Should | 3 | 3 |
| [LV-019](tiket/LV-019-api-review.md) | API review: sunting berversi dan keputusan | E Review | BE | Must | 8 | 2 |
| [LV-020](tiket/LV-020-fe-review.md) | Halaman Review Draf (W4) | E Review | FE | Must | 5 | 2 |
| [LV-021](tiket/LV-021-fe-editor-soal-ae.md) | Editor soal dan pembahasan + notasi logika | E Review | FE | Must | 5 | 2 |
| [LV-022](tiket/LV-022-fe-tab-segmen-transkrip.md) | Tab Segmen & Transkrip (hanya-baca) | E Review | FE+BE | Should | 2 | 3 |
| [LV-023](tiket/LV-023-adr-integrasi-assessment.md) | ADR integrasi ke `Assessment` | F Publikasi | Dok | Must | 1 | 2 |
| [LV-024](tiket/LV-024-api-terbitkan.md) | API terbitkan | F Publikasi | BE | Must | 3 | 3 |
| [LV-025](tiket/LV-025-fe-dialog-terbitkan.md) | Dialog Terbitkan (W5) | F Publikasi | FE | Must | 2 | 3 |
| [LV-026](tiket/LV-026-uji-integrasi.md) | Uji integrasi skenario Tabel 3.10 | G Mutu | BE/QA | Must | 5 | 4 |
| [LV-027](tiket/LV-027-log-waktu-biaya.md) | Pencatatan waktu dan biaya | G Mutu | BE+Worker | Should | 2 | 4 |
| [LV-028](tiket/LV-028-ekspor-evaluasi.md) | Ekspor keluaran mentah untuk ahli | G Mutu | BE | Could | 3 | 4 |
| [LV-029](tiket/LV-029-api-mahasiswa.md) | API mahasiswa: unit terbit, latihan, pembahasan | H Mahasiswa | BE | Must | 5 | 4 |
| [LV-030](tiket/LV-030-tampilan-mahasiswa.md) | Tampilan mahasiswa M1–M5 | H Mahasiswa | Mobile | Must | 8 | 4–5 |
| [LV-031](tiket/LV-031-skrip-uji-mahasiswa.md) | Skrip alokasi urutan tes dan analisis uji mahasiswa | I Uji mahasiswa | Skrip | Must | 3 | 5 |
| [LV-032](tiket/LV-032-jenis-chapter-backend.md) | Jenis chapter (Materi Biasa / Materi Video) di backend | J Chapter video | BE | Must | 3 | 5 |
| [LV-033](tiket/LV-033-poin-progres-chapter-video.md) | Poin dan progres chapter video | J Chapter video | BE | Must | 5 | 5 |
| [LV-034](tiket/LV-034-web-jenis-chapter.md) | Web: pilihan jenis chapter dan chapter video | J Chapter video | FE | Must | 3 | 5 |
| [LV-035](tiket/LV-035-mobile-chapter-video.md) | Mobile: chapter video di dalam alur step | J Chapter video | Mobile | Must | 3 | 5 |
| [LV-036](tiket/LV-036-data-course-logika.md) | Skrip data course Logika Informatika | J Chapter video | BE (skrip) | Should | 1 | 5 |

**Total:** 140 SP (Must 129, Should 8, Could 3). Estimasi bersifat relatif dan perlu dikalibrasi setelah sprint 1.

## Status

**Sprint 1 — selesai (2026-11-14).** LV-001 (ADR-0017), 002, 003, 004, 005, 006, 007, 008, 016, 017, ditambah bagian dasar LV-015 (penerimaan hasil QG/AE dan hitung kata). Uji gabungan: unggah video pilot 137 detik lewat API, *worker* tiruan memproses, video berstatus `READY_FOR_REVIEW` dengan 4 segmen dan 12 slot (9 OK, 3 gagal disengaja), pembahasan v1 tersimpan, dan *stream* `206`.

Sisa dari Sprint 1 yang dibawa ke Sprint 2: penjaga versi 1 lewat *service* (bersama LV-019), *seed* contoh LV-002, dan uji otomatis klaim bersamaan (LV-026).

**Sprint 2 — selesai (2026-11-15), kecuali bukti GPU untuk LV-012.**

| Tiket | Hasil |
|---|---|
| LV-009 ASR | faster-whisper `small` (CPU int8) pada video pilot: 15 potongan dalam ±37 detik; 2 potongan pertama sama dengan transkrip riset |
| LV-011 *frame* | potong pita setara bit-per-bit dengan `cek_sampel`; dedup dHash; pemilihan merata termasuk *frame* pertama dan terakhir |
| LV-012 pemuat Qwen | uji unit dengan model palsu dan `smoke_qg --dry` lulus. **Belum** dijalankan di Colab T4 (langkahnya di README *worker*, "Uji LV-012 di Colab") |
| LV-015 (sisa) | versi dan `rawResponse` hanya bisa ditambah, tidak bisa diubah; dibuktikan uji integrasi DB |
| LV-019 API review | semua endpoint ADR-0017 §5; 35 uji unit + 5 uji integrasi DB lulus |
| LV-020/021 halaman review dan editor | `npm run build` lulus; ada toolbar simbol logika, sorotan perbedaan dengan versi mentah, dan riwayat versi |
| LV-023 ADR | ADR-0018 **Diterima: opsi 2** (hanya `PublicationVersion` + API/tampilan mahasiswa baru, LV-029/030) |

Uji gabungan memakai backend asli: unggah, lalu *worker* dengan **ASR asli** (QG/AE tiruan), lalu review (setujui, sunting yang mengembalikan status ke DRAFT dengan v2, riwayat). Semua sesuai kontrak.

Keputusan terbuka dari Sprint 2 (dedup *frame*) **sudah diputuskan pada 2026-11-19**: bawaan `FRAME_DEDUP_HAMMING=-1` (tanpa dedup) sampai training berikutnya, agar pemilihan *frame* sama dengan training pilot. Lihat ADR-0016.

**Sprint 3 — kode selesai (2026-11-15), menunggu uji Qwen asli di Colab.**

| Tiket | Hasil |
|---|---|
| LV-010/013/014 Qwen | tahap segmentasi (`seg-0.1`, jendela + validasi + percobaan ulang dengan umpan balik), QG, dan AE; diuji dengan model palsu (160 uji *worker* lulus). **Belum** dijalankan dengan Qwen asli |
| LV-018 proses ulang | `SEGMENT` dan `ALL` dengan generasi/percobaan; hasil lama tetap tersimpan; uji integrasi DB 8/8 |
| LV-022 sumber segmen | transkrip ASR mentah, *frame*, dan sorotan `evidenceIds` |
| LV-024/025 terbitkan | hanya `PublicationVersion` (ADR-0018); idempoten; riwayat publikasi |

Uji gabungan backend asli + *worker* tiruan: unggah, review, terbit, terbit ulang, proses ulang segmen, dan proses ulang seluruh video. Semua lulus (laporan agen backend).

**Sprint 4 — kode selesai (2026-11-15).**

| Tiket | Hasil |
|---|---|
| LV-029 API mahasiswa | ADR-0017 §8; tabel `PracticeAttempt`/`PracticeAnswer`; konten dari publikasi saja; 6 uji integrasi DB |
| LV-030 tampilan mahasiswa | layar M1–M5 Flutter, pintu masuk "Video Pembelajaran" di detail course; 13 uji lulus. **APK belum bisa di-build**: Gradle 8.7 dan AGP 8.6 terlalu lama untuk Flutter terpasang (butuh Gradle ≥ 8.14, AGP ≥ 8.9.1) |
| LV-027 waktu dan biaya | `stageTimings`, `reviewDurationSec` (dikirim halaman review), `GET /videos/:id/ops-report` JSON/CSV |
| LV-028 ekspor penilai | `npm run export:eval` (tersamar, diacak dengan seed, tabel kunci terpisah) |
| LV-026 uji integrasi | 11/11 skenario Tabel 3.10 lulus, lihat `docs/log-eksperimen/uji-integrasi-tabel-3-10.md` |

Total uji: backend 66 unit + 19 integrasi DB + 16 E2E; *worker* 160; Flutter 13 (baru); build web lulus.

Perbaikan `.gitignore`: pola `model/` sebelumnya mengabaikan folder kode `qg_worker/model/` dan `lib/model/` aplikasi mobile. Sekarang keduanya dikecualikan.

**Pembaruan 2026-11-19 — build APK LV-030 berhasil.** Gradle 8.7 → 8.14.3, AGP 8.6.0 → 8.11.1, Kotlin 2.1.0 → 2.2.20 (minimum Flutter 3.47.2 yang terpasang). `flutter build apk --debug` menghasilkan `app-debug.apk` (±180 MB, debug). `kotlin.incremental=false` dipasang karena proyek (drive E:) dan *Pub cache* (drive C:) beda drive. Uji Flutter 13/13 untuk M1–M5 tetap lulus; `test/widget_test.dart` (uji templat penghitung dari aplikasi awal) gagal sejak awal dan tidak terkait. Flutter sudah memperingatkan bahwa dukungan Gradle < 9.1 dan AGP < 9.0.1 akan segera dihentikan.

**Pembaruan 2026-11-19 — unggah hanya MP4.** Sesuai proposal §3.5.1, WebM dihapus. Backend memeriksa MIME `video/mp4` + ekstensi `.mp4`, lalu wadah MP4 dan codec H.264/AAC lewat `ffprobe` (`src/lib/videoFormat.js`, kode galat baru `INVALID_CODEC`). FE hanya menerima `.mp4`. Uji: backend 71 unit (5 baru) dan E2E Tabel 3.10 16/16 (ditambah kasus WebM dan codec MPEG-4); build web lulus.

**Sprint 5 — LV-031 selesai (2026-11-19).** Tes awal/akhir dan kuesioner kejelasan diputuskan berjalan **di luar aplikasi** (Google Form/kertas). `src/uji-mahasiswa/`: alokasi acak A–B/B–A per kelas ber-*seed*, penskoran dengan kunci yang wajib setara, dan analisis §3.8.4 (data hilang ≠ 0, uji-t berpasangan + IK 95% bila n ≥ 10, rincian per urutan/kelas/dimensi, kejelasan per butir). Pustaka standar saja; 10 uji `unittest` lulus, termasuk nilai acuan tabel t.

**Sprint 5 — LV-032 s.d. LV-036 selesai (2026-11-21), ADR-0019.** Chapter punya jenis **Materi Biasa** (alur lama, tidak berubah) atau **Materi Video** (video + latihan AI). Chapter video selalu terbuka; latihan pertama per video menambah poin sebesar skornya; chapter video selesai bila semua videonya sudah dikerjakan; progres course = chapter selesai / jumlah chapter (juga memperbaiki rumus lama `level / 10`). Video hanya bisa diunggah/diterbitkan ke chapter Materi Video. Kartu "Video Pembelajaran" di atas daftar step dihapus. Course **Logika Informatika** (6 chapter video) dibuat lewat `npm run seed:logika`. Uji: backend 75 unit + integrasi (mahasiswa 6, review 5, terbit 8) + Tabel 3.10 16/16; Flutter 17 (4 baru); build web lulus.

Sisa sebelum uji mahasiswa: (1) pasang APK di HP lalu coba M1–M5 terhadap backend, (2) uji Qwen asli di Colab (Sprint 3), (3) susun 24 butir tes A/B dan kisi-kisinya bersama pengajar, lalu pilot instrumen (§3.7.3); skrip pendukungnya sudah ada (LV-031).

## Rencana sprint (2 minggu per sprint)

| Sprint | Tujuan sprint | Tiket | SP |
|---|---|---|---|
| **1 — Kerangka berjalan** | Dosen mengunggah berkas, *worker* tiruan memproses, status tampil sampai "Siap diperiksa". | LV-001, 002, 003, 004, 005, 006, 007, 008, 016, 017 | 36 |
| **2 — Review dosen + tahap nyata awal** | Dosen dapat memeriksa, menyunting berversi, dan memutuskan draf (data tiruan). ASR, *frame*, dan pemuat model nyata berjalan. | LV-009, 011, 012, 015, 019, 020, 021, 023 | 35 |
| **3 — Pipeline model penuh + publikasi** | Segmentasi, QG, dan AE memakai Qwen nyata. Soal yang disetujui dapat diterbitkan. | LV-010, 013, 014, 018, 022, 024, 025 | 28 |
| **4 — Mahasiswa + pengerasan** | Mahasiswa dapat menonton per segmen, mengerjakan latihan, dan membaca pembahasan (ADR-0018 opsi 2). Skenario Tabel 3.10 lulus, waktu dan biaya tercatat. | LV-029, 030, 026, 027, 028 + perbaikan *bug* | 23 (LV-030 boleh berlanjut ke sprint 5) |

Kaitan dengan jadwal proposal (Tabel 3.12): sprint 1–2 dapat berjalan sebelum atau bersamaan dengan minggu 3–6 (pilot dan kecukupan data). Sprint 3–4 sejalan dengan minggu 7–10 (integrasi *worker*, pemeriksaan, versi, publikasi, uji fungsi).

**Pembagian peran (usulan, mengikuti proposal §3.11):**
- Yophanci: BE dan FE.
- Moses: model, QG/AE, dan evaluasi.
- Sefa: ASR, segmentasi, *frame*, dan penyimpanan.

## Urutan ketergantungan

```mermaid
flowchart LR
  L001[LV-001 Kontrak] --> L002[LV-002 Skema]
  L002 --> L004[LV-004 Unggah API] --> L006[LV-006 FE Tambah]
  L003[LV-003 Penyimpanan] --> L004
  L004 --> L005[LV-005 FE Daftar]
  L002 --> L007[LV-007 API Worker] --> L008[LV-008 Worker mock]
  L007 --> L016[LV-016 API Status] --> L017[LV-017 FE Status]
  L008 --> L009[LV-009 ASR] --> L010[LV-010 Segmentasi]
  L008 --> L011[LV-011 Frame] --> L013[LV-013 QG]
  L008 --> L012[LV-012 Pemuat model] --> L010
  L012 --> L013 --> L014[LV-014 AE]
  L007 --> L015[LV-015 Terima hasil] --> L019[LV-019 API Review]
  L019 --> L020[LV-020 FE Review] --> L021[LV-021 Editor]
  L020 --> L022[LV-022 Tab Transkrip]
  L019 --> L018[LV-018 Proses ulang]
  L002 --> L023[LV-023 ADR Assessment] --> L024[LV-024 API Terbit] --> L025[LV-025 FE Terbit]
  L019 --> L024
```

## *Definition of Done* (berlaku untuk semua tiket)

- Kriteria penerimaan tiket terpenuhi dan diperiksa anggota lain.
- Tidak ada perubahan yang melanggar proposal: 3 soal per segmen; pembahasan memuat alasan kunci dan tiap pengecoh; rujukan = waktu segmen dari metadata; tanpa ringkasan video; tanpa terbit tanpa persetujuan.
- Keluaran mentah model tidak pernah ditimpa.
- Endpoint baru memeriksa peran (mahasiswa tidak bisa mengakses draf atau kunci).
- Tidak ada bobot model, video, atau rahasia (`.env`, token) yang masuk repo.
- Commit dilakukan oleh anggota tim sendiri (ADR-0014).

## *Backlog* (belum dijadikan tiket)

| Item | Catatan |
|---|---|
| Pengayaan "Contoh tambahan di luar video" | Opsional; perlu perluasan kontrak ADR-0015. |
| Pratinjau tampilan mahasiswa dari halaman review | Bagus untuk dosen, bukan syarat alur. |
| Kondisi eksperimen O (OCR), C-V (Gemini), penilai otomatis | Jalur eksperimen penelitian, di luar fitur operasional. |
| Notifikasi (email/in-app) saat video siap diperiksa | Polling status sudah cukup untuk sekarang. |

## Keputusan yang sudah diambil

| Topik | Keputusan | Alasan |
|---|---|---|
| Database | **PostgreSQL** (via Prisma) | Sesuai `.env` (`DATABASE_URL=postgresql…`) dan `migration_lock.toml`. `docker-compose.yaml` (MySQL) adalah sisa lama dan tidak dipakai. |
| Penyimpanan video dan *frame* | **Disk server backend** (`MEDIA_ROOT`) untuk saat ini | Gratis, tanpa batas kuota, cukup untuk pengembangan dan demo TA. Diakses lewat satu helper penyimpanan (LV-003) agar bisa dipindah ke Supabase Storage nanti tanpa mengubah bagian lain. |
| Lokasi *worker* | **Google Colab** untuk saat ini | GPU IT Del belum dapat diakses (ADR-0012). *Worker* menarik pekerjaan lewat terowongan (ngrok/cloudflared) ke backend. Pindah ke GPU IT Del nanti tanpa mengubah kode. |
| Batas ukuran unggah | **2 GB** (`MAX_VIDEO_UPLOAD_MB=2048`, dapat diubah di `.env`) | Perkiraan rata-rata: rekaman kuliah 90–100 menit beresolusi 1080p dengan bitrate rekaman layar umum (±2–2,5 Mbps) berukuran sekitar 1,4–1,9 GB, sedangkan 720p jauh lebih kecil. Ditinjau ulang setelah melihat ukuran rekaman asli. |
| Hubungan video–chapter | **Chapter dipilih saat menerbitkan** (chapter saat unggah tetap opsional) | Dosen dapat mengunggah dan memeriksa dulu tanpa harus menentukan letak soal di kurikulum. |
| Tempat soal terbit (ADR-0018) | **Hanya `PublicationVersion`**, tidak disalin ke `Assessment` lama; mahasiswa memakai API dan tampilan baru (LV-029/030) | Satu sumber kebenaran; aplikasi lama tidak bisa menampilkan pembahasan dan rujukan segmen yang dibutuhkan uji mahasiswa (RM3). |

Belum ada pertanyaan terbuka yang tersisa. Keputusan baru dicatat di tabel ini.
