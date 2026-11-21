# LV-002 — Skema database pipeline video dan versi draf

| | |
|---|---|
| Epic | A. Fondasi |
| Tipe | BE (Prisma) |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 1 |
| Bergantung pada | LV-001 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal Tabel 3.5, 3.7; ADR-0009; `Backend-LeveLearn-main/prisma/schema.prisma` |

## Tujuan
Sebagai pengembang, saya ingin tabel yang menyimpan video, segmen, transkrip, *frame*, pekerjaan, keluaran mentah model, versi soal/pembahasan, dan keputusan review. Alurnya harus bisa ditelusuri dan keluaran mentah tidak pernah tertimpa.

## Ruang lingkup
Tambahkan model Prisma (nama boleh disesuaikan) beserta migrasinya:

| Model | Isi minimum |
|---|---|
| `VideoSource` | id, courseId, chapterId (opsional), judul, kelompokMateri, berkas (path), mime, ukuran, sha256, durasiDetik, izinTercatat (bool), status, uploadedById, timestamps |
| `ProcessingJob` | id, videoSourceId, tahap (enum), status, progres (0–100), pesanGalat, tahapGagal, percobaanKe, workerId, heartbeatAt, mulai/selesai |
| `ModelRun` | id, jobId, tugas (`SEGMENTATION`/`QG`/`AE`), konfigurasi (JSON, lihat LV-001), durasiMs, timestamps |
| `TranscriptChunk` | id, videoSourceId, kode (`T001`), startSec, endSec, teks, versi (`ASR_RAW`) |
| `VideoSegment` | id, videoSourceId, nomor, startSec, endSec, topik (opsional), chunkStart/chunkEnd, status (`PENDING`/`GENERATED`/`FAILED`), alasanGagal |
| `SegmentFrame` | id, segmentId, kode (`F001`), tAbsSec, path, lebar, tinggi |
| `QuestionSlot` | id, segmentId, slotIndex (1–3), modelRunId (QG), status (`OK`/`GENERATION_FAILED`/`INVALID_STRUCTURE`/`INSUFFICIENT_CONTEXT`/`DUPLICATE`), rawResponse (teks, **immutable**), reviewStatus (`DRAFT`/`APPROVED`/`NEEDS_REVISION`/`REJECTED`) |
| `QuestionVersion` | id, slotId, versiKe, sumber (`MODEL_RAW`/`INSTRUCTOR_EDIT`), stimulus, stem, options (JSON A–D), answerKey (A–D), concept, cognitiveTarget, evidenceIds, editedById, createdAt |
| `ExplanationVersion` | id, slotId, versiKe, sumber, modelRunId (AE, untuk versi 1), rawResponse (versi 1), principle, steps (JSON), conclusion, distractorExplanations (JSON), evidenceIds, wordCount, status (`ok`/`insufficient_context`/`invalid_question`), editedById |
| `ReviewRecord` | id, slotId, reviewerId, keputusan, alasan, questionVersionId, explanationVersionId, createdAt |
| `PublicationVersion` | id, videoSourceId, assessmentId (opsional), daftar slot dan versi yang terbit (JSON), publishedById, publishedAt |

## Kriteria penerimaan
- [ ] `prisma migrate dev` berjalan pada database bersih dan pada database dengan data lama tanpa merusak tabel lama.
- [ ] Versi 1 (`MODEL_RAW`) tidak bisa diubah lewat *service* (dijaga di lapisan *service* dan diuji di LV-026). Suntingan selalu membuat `versiKe` baru.
- [ ] Penghapusan `VideoSource` tidak menghapus `PublicationVersion` yang sudah terbit (atau penghapusan diblokir bila sudah terbit).
- [ ] Indeks pada kolom yang sering difilter (videoSourceId, segmentId, status).
- [ ] Seed contoh: 1 video dengan 4 segmen dan 12 slot (data tiruan dari *fixture* LV-001).

## Catatan teknis
- **Database: PostgreSQL** (keputusan tim, 2026-11-14). `docker-compose.yaml` yang memakai MySQL adalah sisa lama; jangan dijadikan acuan. Gunakan tipe khusus PostgreSQL bila perlu (misalnya `Json`, `@db.Text`).
- Simpan `rawResponse` sebagai `@db.Text`. Jangan menyimpan hasil *parsing* menggantikan teks mentah.
