# Hasil uji integrasi skenario Tabel 3.10 (LV-026)

- **Tanggal:** 2026-11-15
- **Tiket:** LV-026 (`docs/sprint/tiket/LV-026-uji-integrasi.md`)
- **Rujukan:** Proposal §3.9 Tabel 3.10; kontrak API ADR-0017 §1–§9; ADR-0018
- **Berkas uji:** `src/levelearn/Backend-LeveLearn-main/Backend-LeveLearn-main/tests/integration/table310.e2e.test.js` (+ `helpers.js`)
- **Ringkasan:** 11 dari 11 skenario **lulus** (16 uji `node --test`, 0 gagal). Tidak ditemukan bug aplikasi, jadi tidak ada kode aplikasi yang diubah.

## Lingkungan

| Komponen | Versi / keterangan |
|---|---|
| OS | Windows 11 Home 10.0.26200 |
| Node.js | v24.20.0 (npm 11.8.0), runner `node:test` bawaan, HTTP lewat `fetch` global |
| Prisma | 6.4.1 |
| PostgreSQL | 18.0 (database dev lokal dari `.env` backend) |
| FFmpeg / ffprobe | 9.0.2 (gyan.dev full build) |
| Python (worker) | 3.11.9, venv `src/levelearn/qg_worker/.venv`, pytest 9.2.0 |
| Worker | `qg_worker` **mode tiruan** (`WORKER_MODE=mock`; ASR/segmentasi/QG/AE tiruan, ekstraksi *frame* FFmpeg nyata), `MOCK_FAIL_SEGMENT=3` (segmen 3 memakai respons QG terpotong nyata pilot_02) |
| Video uji | `src/finetuning-qg-ae/data/pilot/segmen_0410_0627.mp4` (137 dtk, 3,4 MB) |
| Akun | INSTRUCTOR `rafael`, STUDENT `benhard` (terdaftar sementara pada course uji), satu STUDENT lain yang tidak terdaftar |

## Cara menjalankan

Dari folder backend (`src/levelearn/Backend-LeveLearn-main/Backend-LeveLearn-main`):

```powershell
npm run test:e2e-310
```

Yang dilakukan uji:
1. Menolak berjalan bila ada job `QUEUED` milik video lain, supaya worker tidak mengambil pekerjaan orang lain.
2. Membuat course, chapter, dan keikutsertaan mahasiswa uji lewat Prisma.
3. Menjalankan server backend asli (`node src/index.js`) sebagai proses anak di port 7031 (atau port bebas) dengan `.env` backend, lalu menunggu `/api/ping`.
4. Menandatangani JWT di proses uji dengan `JWT_SECRET`. Rahasia tidak pernah dicetak.
5. Video A diunggah lewat `POST /api/videos` dan diproses **worker Python asli** (`qg_worker\.venv\Scripts\python -m qg_worker --once`, `BACKEND_URL` mengarah ke server uji, `WORKER_TOKEN` dibaca dari `.env` backend).
6. Video B–G diunggah dari salinan video pilot yang diberi byte ekor unik (sha256 berbeda). Panggilan worker-nya disimulasikan lewat HTTP karena butuh payload rekayasa.
7. Di akhir, semua data dihapus berurutan: percobaan latihan → publikasi → video (cascade job, transkrip, segmen, *frame*, slot, versi, review) → folder media → course (cascade chapter dan keikutsertaan). Uji terakhir memastikan database bersih dan video 4 dan 5 tidak berubah.

Heartbeat basi untuk *reaper* dibuat dengan memundurkan `heartbeatAt` job uji sejauh `WORKER_HEARTBEAT_TIMEOUT_SEC + 120` detik. Klaim berikutnya menjalankan *reaper* asli, sehingga nilai `.env` tidak perlu diubah.

## Hasil per skenario

| No | Skenario (proposal) | Harapan | Test | Hasil | Bukti singkat |
|---|---|---|---|---|---|
| 1 | Berkas tidak valid / akses gagal | Alasan tersimpan, tidak ada konten terbit | `No.1a`, `No.1b` | **Lulus** | Teks berekstensi .mp4 → `400 UNREADABLE`; `text/plain` → `400 INVALID_TYPE`; video tanpa audio → `400 NO_AUDIO`; tanpa izin → `400 PERMISSION_REQUIRED`; tanpa berkas → `400 VALIDATION`. Semuanya membawa `message`, tidak ada baris video baru, dan tidak ada berkas yatim di `MEDIA_ROOT/tmp`. Token worker salah atau JWT di API worker → `401`. Worker melapor `fail` (TRANSCRIBING): video `FAILED`, `errorMessage` tersimpan apa adanya, langkah TRANSCRIBING `failed`, `publish` → `422 NOTHING_TO_PUBLISH`, mahasiswa → `404 NOT_PUBLISHED`. |
| 2 | *Worker* terhenti / permintaan berulang | Status pulih, tanpa duplikasi pekerjaan atau publikasi | `No.2a`, `No.2b`, `No.2c` | **Lulus** | Heartbeat basi → *reaper* mengembalikan job ke antrean (`attempt` 2, tetap 1 job). Segmen dan transkrip percobaan 1 dihapus, ModelRun-nya tetap tercatat. Setiap kiriman transkrip, segmen, QG, dan AE dikirim 2×: id sama, ModelRun percobaan 2 tepat ASR 1, SEGMENTATION 1, QG 2, AE 6. `complete` ganda → `409 JOB_NOT_ACTIVE`, lalu klaim → `204`. Unggah ganda → `409 DUPLICATE` (+`existingVideoId`). Terbit ganda → `201` lalu `200` dengan id sama (1 publikasi). Proses ulang ganda → `202` lalu `409 JOB_ACTIVE`. Job proses ulang yang gagal tidak mengubah status `PUBLISHED`, generasi, maupun publikasi. Worker mati terus → setelah `WORKER_MAX_ATTEMPTS` (3) job `FAILED` "…tidak merespons…", dan video `FAILED`. |
| 3 | JSON terpotong, opsi kurang, jumlah soal salah | Kegagalan tercatat, respons asli tersimpan, soal valid dari 3 slot pertama lanjut ke AE | `No.3` | **Lulus** | JSON terpotong (`parseStatus=failed`) → 3 slot `GENERATION_FAILED`, `rawResponse` = teks terpotong di setiap slot dan terlihat di `history.qgRawResponse`. Kiriman 5 soal → tepat 3 slot (soal 1–3) `OK`. Opsi D hilang → `INVALID_STRUCTURE` ("opsi D…"). Slot tidak dikirim → `GENERATION_FAILED` ("…tidak dikirim worker"). AE untuk slot `OK` diterima (`200`); untuk slot gagal → `409 SLOT_NOT_OK`. AE `parseStatus=failed` disimpan dengan `failureReason` dan respons mentahnya. |
| 4 | AE tidak lengkap / rujukan melewati durasi | Paket diblokir dari publikasi | `No.4` | **Lulus** | Transkrip dengan `startSec` > durasi → `400` ("melebihi durasi"). Metadata segmen dengan `endSec` > durasi → QG `409 INVALID_SEGMENT_REF` tanpa slot; segmen itu `FAILED` saat `complete`. AE gagal parse, `insufficient_context`, 2 pengecoh, dan slot `INVALID_STRUCTURE` → `APPROVE` ditolak `422 CANNOT_APPROVE` walau checklist lengkap. Pratinjau `items=[]`, `publish` → `422 NOTHING_TO_PUBLISH`. Setelah satu slot lengkap disetujui, publikasi dan latihan mahasiswa hanya memuat slot itu. |
| 5 | Dosen revisi / tolak / setujui | Versi dan keputusan tersimpan, mentah tidak tertimpa | `No.5` | **Lulus** | Data video A dari worker asli. Revisi soal → versi 2 `INSTRUCTOR_EDIT` (`editedBy` = dosen). Pengecoh tidak cocok → `422 DISTRACTOR_MISMATCH`. `NEEDS_REVISION` tanpa alasan → `422`. Hasil keputusan: `NEEDS_REVISION`, `REJECTED`, `APPROVED`; checklist tidak lengkap → `422 CANNOT_APPROVE` dan tidak disimpan. Riwayat: versi 1 `MODEL_RAW` identik dengan sebelum revisi, `qgRawResponse` dan `rawResponse` AE tidak berubah, keputusan mencatat id versi soal dan pembahasan terbaru. Prisma langsung `update` versi 1 atau `rawResponse` → `IMMUTABLE_VERSION`. |
| 6 | Mahasiswa mengakses draf / kunci | Ditolak di backend | `No.6` | **Lulus** | Sebelum terbit, unit, latihan, dan *stream* → `404 NOT_PUBLISHED`. Mahasiswa ke detail video, review, history, publish-preview, sumber segmen, PUT soal, keputusan, dan publish → `403 FORBIDDEN`; *frame* → `403`; JWT sebagai token worker → `401`; JWT palsu → `401`. Setelah terbit, latihan hanya memuat slot `APPROVED`, tanpa `answerKey`, pembahasan, atau respons mentah. Jawaban untuk slot `REJECTED` → `422`. Mahasiswa yang tidak terdaftar → `403` (unit, latihan, daftar unit, *stream*). |
| 7 | Rujukan membuka video | ID dan waktu absolut sesuai metadata | `No.7` | **Lulus** | `Slot.reference`, segmen unit mahasiswa, `startSec`/`endSec` item latihan, dan `segmentRef` hasil percobaan sama persis dengan metadata `VideoSegment` video A, dengan 0 ≤ start < end ≤ durasi. `streamPath` = `/api/videos/{A}/stream`. *Stream* `?token=` mahasiswa + `Range: bytes=0-1023` → `206`, `Content-Range bytes 0-1023/3581129`, dan byte identik dengan berkas sumber. |
| 8 | Paket berubah setelah disetujui | Kembali ke pemeriksaan | `No.8` | **Lulus** | Suntingan soal atau pembahasan pada slot `APPROVED` → `DRAFT`. Pratinjau: `changedSinceLastPublication=true`, `items=[]`, peringatan `UNREVIEWED`. Mahasiswa tetap melihat stem publikasi 1. Setelah disetujui ulang dan terbit ulang, publikasi 2 dibuat, mahasiswa melihat stem baru, dan percobaan lama tetap terikat publikasi 1. |
| 9 | Model / adapter dimuat ulang | Identitas konfigurasi benar (uji di *worker*) | `No.9` (menjalankan `pytest qg_worker/tests -k loader`) | **Lulus** | pytest loader: **13 passed** (model dimuat sekali per proses, adapter + sha256 dicatat, model dasar tanpa adapter, segmentasi mematikan adapter, *preflight* gagal sebelum memuat 9B, *singleton* `get_loader`). ModelRun video A: ASR 1, SEGMENTATION 1, QG 4, AE 9, semuanya `mode=mock`, dengan field identitas lengkap (`checkpoint`, `revision`, `adapter`, `promptVersion` qg-0.1/ae-0.1, `seed`, `precision`, `quantization`). |
| 10 | Batas segmen tidak valid / transkrip panjang | Diperiksa, kegagalan tersimpan | `No.10` | **Lulus** | Transkrip panjang 1.200 potongan (>150 KB) diterima utuh. Tujuh usulan segmen tidak valid ditolak `422 INVALID_SEGMENTS` dengan `detail`: kode tidak dikenal, tidak mulai T001, tidak berakhir di potongan terakhir, celah, tumpang tindih, indeks tidak berurutan, start > end. Tidak ada segmen tersimpan. `fail` SEGMENTING → video `FAILED`, `failedStage=SEGMENTING`, `errorMessage` tersimpan. Sisi worker (segmentasi berjendela, usulan tidak valid diulang lalu gagal): `test_qwen_segmenter.py` **23 passed**. |
| 11 | Seluruh segmen diproses | Status tiap segmen tercatat, kegagalan sebagian tidak ditandai sukses penuh | `No.11` | **Lulus** | Video A (worker asli): job `DONE`, 4/4 segmen berstatus akhir `GENERATED, GENERATED, FAILED, GENERATED`, slot 12 = 9 OK + 3 gagal. Segmen 3 punya `failureReason`, dan slotnya `GENERATION_FAILED` dengan `rawResponse` tersimpan serta tidak *reviewable*. `okSlotCount < slotCount`. Video E: segmen tanpa hasil QG ditandai `FAILED` ("Hasil QG tidak diterima…"), `summary.failedValidation=5`. |

## Seluruh *suite* (dijalankan 2026-11-15)

| Perintah | Hasil |
|---|---|
| `npm run test:pipeline` | 66 lulus, 0 gagal |
| `npm run test:review-db` | 5 lulus, 0 gagal |
| `npm run test:reprocess-db` | 8 lulus, 0 gagal |
| `npm run test:student-db` | 6 lulus, 0 gagal |
| `npm run test:e2e-310` | 16 lulus, 0 gagal (±20 dtk) |
| `qg_worker\.venv\Scripts\python -m pytest qg_worker/tests` (dari `src/levelearn`) | 160 lulus, 2 dilewati, 0 gagal |

## Kebersihan database setelah uji

Diperiksa setelah semua *suite*:
- tidak ada course, video, job, publikasi, atau percobaan latihan uji yang tersisa;
- semua job berstatus `DONE` (2, milik video 4 dan 5), tidak ada `QUEUED`;
- `media/videos` hanya berisi `4` dan `5`, dan `media/tmp` kosong;
- sidik jari video 4 dan 5 (status, `updatedAt`, generasi, job, jumlah segmen, slot, versi, review, publikasi) sama dengan sebelum uji.

## Catatan dan batasan

- Worker yang dipakai **mode tiruan**. Identitas model nyata (Qwen + adapter) hanya diuji lewat uji unit pemuat dengan model palsu (skenario 9), bukan pemuatan GPU sungguhan.
- Skenario 4 (rujukan melewati durasi pada segmen) mensimulasikan metadata rusak dengan mengubah `endSec` langsung lewat Prisma, karena API tidak bisa menghasilkan segmen seperti itu: validator segmen menjepit waktu ke durasi. Metadata dipulihkan sebelum `complete`.
- *Reaper* diuji dengan memundurkan `heartbeatAt` (bukan menunggu `WORKER_HEARTBEAT_TIMEOUT_SEC` sungguhan). Logika yang berjalan tetap `reapStaleJobs` asli yang dipanggil saat klaim.
