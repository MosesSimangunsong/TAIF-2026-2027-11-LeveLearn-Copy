# ADR-0017: Kontrak API backend–worker dan API video untuk dosen (v0.1)

- **Status:** Diterima (v0.1 Sprint 1; v0.2 Sprint 2: §5 review, §6 konfigurasi tahap; v0.3 Sprint 3: §7 proses ulang, sumber segmen, terbitkan)
- **Tanggal:** 2026-11-14
- **Tiket:** LV-001 (`docs/sprint/tiket/LV-001-kontrak-api-worker.md`)
- **Pemicu tinjau ulang:** *Worker* model nyata (LV-012–LV-014) membutuhkan field baru; review dosen (LV-019) menambah endpoint.

## Konteks
Proposal §3.6: backend LeveLearn mengelola antrean, status, hak akses, dan versi, sedangkan *worker* menjalankan transkripsi, segmentasi, ekstraksi *frame*, QG, dan AE. *Worker* berjalan di Google Colab (keputusan tim 2026-11-14), yang tidak punya alamat masuk stabil. Format QG/AE mengikuti ADR-0015. Rujukan segmen disisipkan kode (ADR-0009). Database PostgreSQL. Video disimpan di disk server (`MEDIA_ROOT`).

## Keputusan

### 1. Pola komunikasi
- *Worker* **menarik** pekerjaan dari backend lewat HTTP (*pull*), dengan header `X-Worker-Token: <WORKER_TOKEN>` (nilai dari `.env` backend). JWT pengguna tidak berlaku di `/api/worker/*`, dan token *worker* tidak berlaku di endpoint pengguna.
- Semua waktu dalam **detik absolut video** (angka desimal, presisi 0,01).
- Respons galat: `{ "message": "<bahasa Indonesia>", "code": "<KODE>" }`.

### 2. Enum
| Enum | Nilai |
|---|---|
| `VideoStatus` | `UPLOADED`, `PROCESSING`, `READY_FOR_REVIEW`, `FAILED`, `PUBLISHED` |
| `JobStage` | `QUEUED`, `TRANSCRIBING`, `SEGMENTING`, `EXTRACTING_FRAMES`, `GENERATING`, `VALIDATING`, `DONE`, `FAILED` |
| `MaterialGroup` | `FORMULA_INTERPRETASI`, `EKUIVALENSI_TABLEAUX`, `DEDUKSI_GENTZEN`, `DEDUKSI_HILBERT`, `RESOLUSI`, `BDD` |
| `SegmentStatus` | `PENDING`, `GENERATED`, `FAILED` |
| `SlotStatus` | `OK`, `GENERATION_FAILED`, `INVALID_STRUCTURE`, `INSUFFICIENT_CONTEXT`, `DUPLICATE` |
| `ReviewStatus` | `DRAFT`, `APPROVED`, `NEEDS_REVISION`, `REJECTED` |
| `VersionSource` | `MODEL_RAW`, `INSTRUCTOR_EDIT` |
| `ModelTask` | `ASR`, `SEGMENTATION`, `QG`, `AE` |

Label tampilan `MaterialGroup`: Formula dan interpretasi · Ekuivalensi dan *semantic tableaux* · Deduksi Gentzen · Deduksi Hilbert · Resolusi proposisi · *Binary Decision Diagram*.

### 3. API pengguna (dosen/admin)
Autentikasi: `Authorization: Bearer <JWT>`, dengan peran `INSTRUCTOR` atau `ADMIN`. Peran lain → `403`.

**`POST /api/videos`** (multipart)

| Field | Wajib | Keterangan |
|---|---|---|
| `video` | ya | berkas MP4 saja (`video/mp4`, ekstensi `.mp4`, codec video H.264 + audio AAC), ≤ `MAX_VIDEO_UPLOAD_MB` (default 2048). WebM dan format lain ditolak `INVALID_TYPE`; codec lain ditolak `INVALID_CODEC` |
| `title` | ya | judul unit |
| `courseId` | ya | id course |
| `chapterId` | tidak | pilihan awal chapter (chapter final dipilih saat terbit) |
| `materialGroup` | ya | `MaterialGroup` |
| `permissionConfirmed` | ya | harus `"true"` |

`201` → `{ "video": VideoSummary, "job": { "id": 1, "stage": "QUEUED" } }`

Kode galat:
- `400 VALIDATION`: isian kosong atau tidak valid;
- `400 PERMISSION_REQUIRED`;
- `400 INVALID_TYPE`: bukan MIME `video/mp4` + ekstensi `.mp4`, atau wadah menurut `ffprobe` bukan MP4;
- `400 UNREADABLE`: `ffprobe` gagal atau durasi 0;
- `400 NO_AUDIO`;
- `400 INVALID_CODEC`: codec video bukan H.264 atau codec audio bukan AAC;
- `413 FILE_TOO_LARGE`;
- `409 DUPLICATE`: sha256 sama pada course yang sama, menyertakan `existingVideoId`.

**`GET /api/videos?courseId=&status=&materialGroup=&q=`** → `{ "items": VideoSummary[], "stats": { "total", "published", "readyForReview", "processing", "failed" } }`

**`GET /api/videos/:id`** → `VideoSummary` + `{ "job": JobInfo, "segments": SegmentInfo[] }`

**`DELETE /api/videos/:id`** → `204`. `409 ALREADY_PUBLISHED` bila sudah terbit.

**`GET /api/videos/:id/stream`**: mendukung `Range` (`206`). Karena elemen `<video>` tidak bisa mengirim header, token diterima juga lewat `?token=<JWT>` **khusus endpoint stream**.

**`GET /api/videos/:id/status`** → StatusResponse:
```json
{
  "videoId": 7,
  "videoStatus": "PROCESSING",
  "job": { "id": 3, "stage": "GENERATING", "progress": 58, "attempt": 1,
           "failedStage": null, "errorMessage": null,
           "queuedAt": "…", "startedAt": "…", "finishedAt": null, "heartbeatAt": "…" },
  "steps": [
    { "key": "RECEIVED",          "label": "Video diterima",                     "state": "done" },
    { "key": "TRANSCRIBING",      "label": "Transkripsi",                        "state": "done" },
    { "key": "SEGMENTING",        "label": "Segmentasi",                         "state": "done" },
    { "key": "EXTRACTING_FRAMES", "label": "Ekstraksi frame",                    "state": "done" },
    { "key": "GENERATING",        "label": "Pembangkitan soal & pembahasan",     "state": "running" },
    { "key": "VALIDATING",        "label": "Validasi struktur & siap diperiksa", "state": "waiting" }
  ],
  "counts": { "segments": 4, "segmentsDone": 2, "slotsTotal": 12, "slotsOk": 5, "slotsFailed": 1 },
  "segments": [ { "id": 11, "index": 1, "startSec": 0, "endSec": 327.4, "status": "GENERATED", "okSlots": 3, "failedSlots": 0 } ]
}
```
`state` ∈ `done` | `running` | `waiting` | `failed`.

**VideoSummary**
```json
{ "id": 7, "title": "Modus Ponens dalam Sistem Hilbert", "originalFileName": "logika_m4_modus_ponens.mp4",
  "materialGroup": "DEDUKSI_HILBERT", "courseId": 1, "chapterId": null,
  "durationSec": 1450.2, "sizeBytes": 432013312, "status": "READY_FOR_REVIEW",
  "segmentCount": 4, "slotCount": 12, "okSlotCount": 11, "reviewedCount": 0,
  "uploadedBy": { "id": 2, "name": "…" }, "createdAt": "…", "updatedAt": "…" }
```

### 4. API worker
Semua endpoint memakai header `X-Worker-Token`. Token salah → `401`.

| Endpoint | Body | Respons |
|---|---|---|
| `POST /api/worker/jobs/claim` | `{ "workerId": "colab-t4-01" }` | `200 { "job": { "id", "videoId", "attempt", "durationSec", "title", "materialGroup", "videoPath": "/api/worker/jobs/{id}/video" } }` atau `204` bila kosong |
| `GET /api/worker/jobs/:id/video` | — | *stream* berkas (mendukung `Range`) |
| `POST /api/worker/jobs/:id/heartbeat` | `{ "stage": JobStage, "progress": 0-100, "message": "…" }` | `200 { "ok": true }` |
| `POST /api/worker/jobs/:id/transcript` | `{ "modelRun": ModelRun, "chunks": [ { "code": "T001", "startSec", "endSec", "text" } ] }` | `200 { "count" }` |
| `POST /api/worker/jobs/:id/segments` | `{ "modelRun": ModelRun, "segments": [ { "index": 1, "startChunk": "T001", "endChunk": "T045", "topic": "…" } ] }` | `200 { "segments": [ { "id", "index", "startSec", "endSec" } ] }` · `422 INVALID_SEGMENTS` |
| `POST /api/worker/jobs/:id/segments/:segmentId/frames` | multipart: `frames` (banyak berkas JPEG), `meta` = JSON `[ { "code": "F001", "tAbsSec", "fileName", "width", "height" } ]` | `200 { "count" }` |
| `POST /api/worker/jobs/:id/segments/:segmentId/qg` | QgResult | `200 { "slots": [ { "id", "slotIndex", "status" } ] }` |
| `POST /api/worker/jobs/:id/slots/:slotId/ae` | AeResult | `200 { "explanationVersionId", "wordCount", "overLimit" }` |
| `POST /api/worker/jobs/:id/complete` | `{}` | `200 { "videoStatus" }` |
| `POST /api/worker/jobs/:id/fail` | `{ "stage": JobStage, "message": "…" }` | `200 { "videoStatus": "FAILED" }` |

**Validasi segmen** (backend, `422 INVALID_SEGMENTS` dengan `detail`):
- semua kode potongan dikenal;
- `startChunk ≤ endChunk`;
- indeks 1..N berurutan;
- segmen ke-i+1 dimulai tepat setelah potongan akhir segmen ke-i;
- segmen pertama dimulai `T001` dan segmen terakhir berakhir di potongan terakhir (setiap potongan masuk tepat satu segmen).

Waktu segmen diturunkan backend: `startSec` = start potongan awal (segmen 1 = 0), `endSec` = end potongan akhir (segmen terakhir = `durationSec`).

**QgResult**
```json
{
  "modelRun": ModelRun,
  "rawText": "<respons mentah model apa adanya>",
  "parseStatus": "parsed",
  "slots": [
    { "slotIndex": 1, "status": "OK", "reason": null,
      "question": { "qid": "Q001", "concept": "modus ponens", "cognitiveTarget": "MENERAPKAN",
                    "stimulus": null, "stem": "Diketahui premis p → q dan p. Kesimpulan yang sah adalah …",
                    "options": { "A": "q", "B": "¬p", "C": "¬q", "D": "q → p" },
                    "answerKey": "A", "evidenceIds": ["T012", "F003"] } },
    { "slotIndex": 3, "status": "GENERATION_FAILED", "reason": "JSON terpotong", "question": null }
  ]
}
```
- `parseStatus` ∈ `parsed` | `failed`.
- `cognitiveTarget` ∈ `MEMAHAMI` | `MENERAPKAN` | `MENGANALISIS` | `null`.
- Backend **selalu** menyimpan 3 slot (1–3) per segmen. Slot yang tidak dikirim dianggap `GENERATION_FAILED`.
- Slot `OK` divalidasi ulang: stem tidak kosong, opsi A–D lengkap, tidak kosong, dan unik, serta `answerKey` ∈ A–D. Jika gagal, slot menjadi `INVALID_STRUCTURE`.
- `rawText` disimpan pada setiap slot segmen itu dan **tidak dapat diubah**.
- **Idempoten:** jika slot segmen sudah ada, kembalikan slot yang ada tanpa menulis ulang.

**AeResult**
```json
{
  "modelRun": ModelRun,
  "rawText": "<respons mentah>",
  "parseStatus": "parsed",
  "explanation": {
    "status": "ok",
    "principle": "Modus ponens: dari p → q dan p dapat disimpulkan q.",
    "steps": [ { "order": 1, "statement": "Premis 1: p → q" }, { "order": 2, "statement": "Premis 2: p" }, { "order": 3, "statement": "Dengan modus ponens diperoleh q." } ],
    "conclusion": "Jadi jawaban yang benar adalah A (q).",
    "distractorExplanations": [ { "optionId": "B", "reason": "…" }, { "optionId": "C", "reason": "…" }, { "optionId": "D", "reason": "…" } ],
    "evidenceIds": ["T012"]
  },
  "failureReason": null
}
```
- `explanation.status` ∈ `ok` | `insufficient_context` | `invalid_question`. Bila `parseStatus` = `failed`, `explanation` = `null` dan `failureReason` diisi.
- Backend menyimpan `ExplanationVersion` versi 1 (`MODEL_RAW`), menghitung `wordCount` (aturan proposal §2.5.3), dan menandai `overLimit` bila > `AE_WORD_LIMIT` (default 300).
- Idempoten: jika versi 1 sudah ada, kembalikan yang ada.

**ModelRun** (dicatat untuk setiap tugas):
```json
{ "task": "QG", "mode": "mock", "checkpoint": "Qwen/Qwen3.5-9B", "revision": null, "adapter": null,
  "promptVersion": "qg-0.1", "inputMode": "V", "seed": 42, "precision": "fp16", "quantization": "nf4",
  "generation": { "do_sample": false, "num_beams": 1, "max_new_tokens": 2048 },
  "frames": { "count": 5, "maxSide": 896 }, "device": "Tesla T4", "durationMs": 81234, "extra": {} }
```
`mode` ∈ `mock` | `model`. `inputMode` ∈ `T` | `V`.

**Pemulihan (*reaper*):** pekerjaan dengan `heartbeatAt` lebih lama dari `WORKER_HEARTBEAT_TIMEOUT_SEC` (default 600) dikembalikan ke `QUEUED` dan `attempt + 1`, sampai `WORKER_MAX_ATTEMPTS` (default 3), lalu `FAILED`. Saat pekerjaan diklaim ulang, data turunan pekerjaan sebelumnya (transkrip, segmen, *frame*, slot) yang belum direview dihapus supaya pemrosesan dimulai bersih.

**Status video:**
- `claim` → `PROCESSING`;
- `complete` → `READY_FOR_REVIEW` bila ada ≥1 slot `OK`, selain itu `FAILED` dengan pesan "Tidak ada soal yang lolos validasi";
- `fail` → `FAILED`.

### 5. API review dosen (v0.2, Sprint 2: LV-019, LV-020, LV-021)
Autentikasi sama dengan §3 (`INSTRUCTOR`/`ADMIN`, aturan akses video sama). Mahasiswa → `403`.

**`GET /api/videos/:id/review`**
```json
{
  "video": { "id": 7, "title": "…", "durationSec": 1450.2, "status": "READY_FOR_REVIEW",
             "materialGroup": "DEDUKSI_HILBERT", "courseId": 1, "chapterId": null },
  "aeWordLimit": 300,
  "summary": { "slotsTotal": 12, "reviewable": 9, "reviewed": 3, "approved": 2,
               "needsRevision": 1, "rejected": 0, "draft": 6, "failedValidation": 3 },
  "segments": [
    { "id": 11, "index": 1, "startSec": 0, "endSec": 327.4, "topic": null, "status": "GENERATED",
      "slots": [ Slot, Slot, Slot ] }
  ]
}
```

**Slot**
```json
{ "id": 31, "slotIndex": 1, "status": "OK", "failureReason": null,
  "reviewStatus": "DRAFT", "filledManually": false, "reviewable": true,
  "question": QuestionVersionDto | null,
  "explanation": ExplanationVersionDto | null,
  "reference": { "videoId": 7, "segmentId": 11, "segmentIndex": 1, "startSec": 0, "endSec": 327.4 },
  "lastDecision": { "decision": "APPROVED", "reason": null, "reviewer": { "id": 3, "name": "…" }, "createdAt": "…" } | null }
```
- `question` dan `explanation` = **versi terbaru**.
- `reviewable` = ada `question` **dan** (`status` = `OK` atau `filledManually` = true).
- `summary.reviewable` = jumlah slot dengan `reviewable` = true.
- `summary.reviewed` = slot dengan `reviewStatus` ≠ `DRAFT`.
- `summary.failedValidation` = slot dengan `status` ≠ `OK` dan `filledManually` = false.
- `reference` selalu dari metadata segmen.

**QuestionVersionDto**
```json
{ "id": 51, "versionNo": 1, "source": "MODEL_RAW", "stimulus": null, "stem": "…",
  "options": { "A": "q", "B": "¬p", "C": "¬q", "D": "q → p" }, "answerKey": "A",
  "concept": "modus ponens", "cognitiveTarget": "MENERAPKAN", "evidenceIds": ["T012"],
  "editedBy": { "id": 3, "name": "…" } | null, "createdAt": "…" }
```

**ExplanationVersionDto**
```json
{ "id": 61, "versionNo": 1, "source": "MODEL_RAW", "status": "ok",
  "principle": "…", "steps": [ { "order": 1, "statement": "…" } ], "conclusion": "…",
  "distractorExplanations": [ { "optionId": "B", "reason": "…" } ],
  "evidenceIds": ["T012"], "wordCount": 86, "overLimit": false,
  "editedBy": null, "createdAt": "…" }
```

**`GET /api/slots/:slotId/history`** → `{ "slot": Slot, "qgRawResponse": "…", "questionVersions": QuestionVersionDto[], "explanationVersions": (ExplanationVersionDto & { "rawResponse": "…" | null })[], "decisions": [ { "id", "decision", "reason", "reviewer", "questionVersionId", "explanationVersionId", "createdAt" } ] }`, diurutkan dari versi lama ke baru.

**`PUT /api/slots/:slotId/question`**
- Body: `{ "stimulus", "stem", "options": {A,B,C,D}, "answerKey", "concept", "cognitiveTarget" }`.
- Selalu **membuat versi baru** (`INSTRUCTOR_EDIT`, `versionNo` = terakhir + 1, `editedById` = pengguna).
- Validasi: stem tidak kosong; A–D lengkap, tidak kosong, unik (setelah trim); `answerKey` ∈ A–D; `cognitiveTarget` ∈ `MEMAHAMI`|`MENERAPKAN`|`MENGANALISIS`|null.
- Galat → `422 VALIDATION` dengan `fields: { "<nama>": "<pesan>" }`.
- Jika slot gagal (bukan `OK`) dan belum punya soal: versi pertama dibuat sebagai `INSTRUCTOR_EDIT` dan `filledManually` = true. Status slot asli tetap tersimpan untuk evaluasi.
- Jika `reviewStatus` = `APPROVED` → kembali ke `DRAFT`.
- Respons: `Slot`.

**`PUT /api/slots/:slotId/explanation`**
- Body: `{ "principle", "steps": [ {order, statement} ], "conclusion", "distractorExplanations": [ {optionId, reason} ] }`.
- Membuat versi baru (`INSTRUCTOR_EDIT`, `status` = `ok`), lalu menghitung ulang `wordCount`.
- Validasi:
  - `principle` dan `conclusion` tidak kosong;
  - ≥ 1 langkah, dan semua `statement` tidak kosong;
  - `distractorExplanations` **tepat** 3, `optionId` = tiga opsi selain `answerKey` pada **versi soal terbaru**, dan semua `reason` tidak kosong. Jika tidak cocok → `422 DISTRACTOR_MISMATCH`, dengan `expected: ["B","C","D"]`.
- Butuh soal ada (jika belum ada → `409 NO_QUESTION`).
- Jika `APPROVED` → `DRAFT`.
- Respons: `Slot`.

**`POST /api/slots/:slotId/decision`**
- Body: `{ "decision": "APPROVE" | "NEEDS_REVISION" | "REJECT", "reason": "…", "checklist"?: { "format", "clarity", "answerable", "key", "distractors", "unique" } }`. `checklist` opsional sejak 2026-11-21.
- `REJECT`/`NEEDS_REVISION` → `reason` wajib (`422 VALIDATION`).
- `APPROVE` → `422 CANNOT_APPROVE` dengan `reasons: string[]` bila salah satu tidak terpenuhi:
  - slot `reviewable`;
  - ~~semua 6 checklist bernilai `true`~~ (dihapus 2026-11-21: dosen cukup memilih Tolak / Perlu revisi / Setujui; checklist Tabel 3.8 adalah instrumen penilaian dua ahli §3.7.2, bukan syarat di aplikasi);
  - pembahasan ada, `status` = `ok`, dan 3 alasan pengecoh cocok dengan kunci soal terbaru.

  Status validasi struktur yang lolos **tidak** cukup untuk menyetujui.
- Menyimpan `ReviewRecord` (mencatat id versi soal dan pembahasan terbaru + checklist) dan mengubah `reviewStatus` (`APPROVE` → `APPROVED`, dst.).
- Respons: `Slot`.

**Aturan umum:**
- Versi 1 (`MODEL_RAW`) dan `rawResponse` **tidak pernah diubah atau dihapus** lewat API mana pun. Versi hanya ditambah.
- `VideoSummary.reviewedCount` = slot dengan `reviewStatus` ≠ `DRAFT`.
- `GET /api/videos/:id/frames/:frameId` juga menerima `?token=` (agar bisa dipakai `<img>`). Endpoint lain tetap hanya Bearer.

### 6. Konfigurasi tahap worker (v0.2)
*Worker* memilih implementasi **per tahap** lewat env, supaya tahap nyata bisa dicoba satu per satu. Contohnya ASR nyata di laptop, sementara QG masih tiruan.
- `TRANSCRIBER=mock|faster_whisper`
- `SEGMENTER=mock|qwen`
- `FRAME_EXTRACTOR=ffmpeg`
- `QG=mock|qwen`
- `AE=mock|qwen`

`WORKER_MODE` tetap ada sebagai nilai bawaan untuk semua tahap. `ModelRun.mode` per tugas = implementasi yang benar-benar dipakai.

### 7. Proses ulang, sumber segmen, dan terbitkan (v0.3, Sprint 3: LV-018, LV-022, LV-024, LV-025)

#### 7.1 Generasi dan percobaan (penanda hasil lama tanpa menghapus)
- `VideoSource.currentGeneration` (mulai 1). `VideoSegment.generation` = generasi saat segmen dibuat. Hanya segmen dengan `generation = currentGeneration` yang **aktif**.
- `QuestionSlot.attemptNo` (mulai 1) dan `QuestionSlot.superseded` (bool). Unik pada (`segmentId`, `slotIndex`, `attemptNo`). Hanya slot `superseded = false` yang **aktif**.
- Semua endpoint pengguna (§3, §5) **hanya menampilkan data aktif**. Data lama tetap tersimpan beserta `ModelRun`-nya.
- `ProcessingJob` mendapat `scope` (`ALL` | `SEGMENT`) dan `segmentId` (untuk `SEGMENT`). Satu video hanya boleh punya **satu** job aktif (`QUEUED` atau sedang berjalan).
- *Reaper* dan klaim ulang hanya membersihkan data turunan milik **job itu sendiri**: generasi baru untuk `ALL`, slot percobaan baru untuk `SEGMENT`. Data generasi atau percobaan sebelumnya tidak tersentuh.

#### 7.2 API pengguna
**`POST /api/videos/:id/reprocess`**
- Body: `{ "scope": "ALL" }` atau `{ "scope": "SEGMENT", "segmentId": 17 }`.
- Hasil: `202 { "job": { "id", "stage": "QUEUED", "scope", "segmentId" } }`.
- Galat:
  - `409 JOB_ACTIVE`: masih ada job aktif;
  - `409 ALREADY_PUBLISHED_LOCKED`: tidak dipakai, proses ulang **tetap boleh** walau sudah terbit; publikasi lama tidak berubah sampai terbit ulang;
  - `404`: segmen bukan segmen aktif video itu.
- `ALL`: `currentGeneration` naik 1 **saat job selesai** (`complete`). Sampai saat itu, data generasi lama tetap aktif dan terlihat. Jika job gagal, generasi lama tetap aktif.
- `SEGMENT`: transkrip, segmen, dan *frame* lama dipakai ulang. Slot baru dibuat dengan `attemptNo` = maks + 1, lalu slot aktif lama ditandai `superseded = true` **saat hasil QG segmen itu diterima**.
- Selama job berjalan, status video untuk `ALL` = `PROCESSING` (kecuali video sudah `PUBLISHED`, statusnya tetap). Untuk `SEGMENT`, status video tidak berubah, tetapi PUT dan *decision* pada slot segmen itu ditolak (`409 VIDEO_NOT_READY`).

**`GET /api/videos/:id/jobs`** → `{ "items": [ { "id", "scope", "segmentId", "stage", "attempt", "failedStage", "errorMessage", "queuedAt", "finishedAt" } ] }`, terbaru lebih dulu.

**`GET /api/videos/:id/segments/:segmentId/source`** (LV-022)
```json
{ "segment": { "id": 17, "index": 1, "startSec": 0, "endSec": 39, "generation": 1 },
  "chunks": [ { "code": "T001", "startSec": 0, "endSec": 10, "text": "…" } ],
  "frames": [ { "id": 91, "code": "F001", "tAbsSec": 2.5, "width": 1024, "height": 576 } ] }
```
- Teks transkrip = ASR mentah. URL gambar `GET /api/videos/:id/frames/:frameId` (§5).

**`GET /api/videos/:id/publish-preview`** (LV-024)
```json
{ "counts": { "reviewable": 9, "approved": 7, "needsRevision": 1, "rejected": 1, "draft": 0 },
  "items": [ { "slotId": 31, "segmentIndex": 1, "slotIndex": 1, "stem": "…", "questionVersionId": 52, "explanationVersionId": 63 } ],
  "warnings": [ { "code": "UNREVIEWED", "message": "1 soal belum diperiksa dan tidak akan terbit" } ],
  "chapters": [ { "id": 4, "name": "Bab 1 …" } ],
  "defaultChapterId": null,
  "currentPublication": { "id": 2, "chapterId": 4, "itemCount": 6, "publishedAt": "…", "publishedBy": { "id", "name" } } | null,
  "changedSinceLastPublication": true }
```
- `items` = slot aktif yang `APPROVED`.
- Kode `warnings`:
  - `UNREVIEWED`: ada slot `DRAFT` yang reviewable;
  - `NEEDS_REVISION`;
  - `OVER_WORD_LIMIT`: pembahasan yang disetujui melebihi batas;
  - `JOB_ACTIVE`;
  - `NO_CHAPTER`.
- `chapters` = chapter milik course video. `defaultChapterId` = `VideoSource.chapterId`.

**`POST /api/videos/:id/publish`**
- Body: `{ "chapterId": 4 }` (wajib, harus milik course video).
- Membuat `PublicationVersion` dengan `chapterId` dan `items` (= `items` pratinjau). Status video menjadi `PUBLISHED`. Hasil: `201 { "publication": PublicationDto }`.
- **Idempoten:** jika publikasi terbaru punya `chapterId` dan himpunan (slotId, questionVersionId, explanationVersionId) yang sama → `200` dengan publikasi yang ada, tanpa membuat baru.
- Galat:
  - `422 NOTHING_TO_PUBLISH`: tidak ada slot `APPROVED`;
  - `422 VALIDATION` (`fields.chapterId`);
  - `409 JOB_ACTIVE`.
- Tidak menulis ke `Assessment` (ADR-0018).

**PublicationDto**
```json
{ "id": 3, "videoId": 7, "chapterId": 4, "itemCount": 7,
  "items": [ { "slotId": 31, "segmentId": 17, "segmentIndex": 1, "slotIndex": 1, "questionVersionId": 52, "explanationVersionId": 63 } ],
  "publishedBy": { "id": 3, "name": "…" }, "publishedAt": "…" }
```

**`GET /api/videos/:id/publications`** → `{ "items": PublicationDto[] }`, terbaru lebih dulu.

**`DELETE /api/videos/:id`** tetap `409 ALREADY_PUBLISHED` bila ada publikasi.

#### 7.3 API worker
- Respons `claim` ditambah `"scope"` dan `"segmentId"`.
- Untuk `SEGMENT`, *worker* **tidak** menjalankan ASR, segmentasi, maupun ekstraksi *frame*. Datanya diambil dari:
  - `GET /api/worker/jobs/:id/segments/:segmentId/context` → `{ "segment": { "id", "index", "startSec", "endSec" }, "chunks": [...], "frames": [ { "code", "tAbsSec", "width", "height", "path": "/api/worker/jobs/{id}/frames/{frameId}" } ] }`
  - `GET /api/worker/jobs/:id/frames/:frameId` → berkas JPEG.
- `POST …/segments/:segmentId/qg` pada job `SEGMENT` membuat slot `attemptNo` baru (idempoten per job). Endpoint AE tetap sama (`slotId` baru).
- Untuk `ALL`, alurnya sama dengan §4. Segmen, transkrip, dan *frame* dibuat sebagai generasi baru.

### 8. API mahasiswa (v0.4, Sprint 4: LV-029, LV-030)
- **Autentikasi:** `Authorization: Bearer <JWT>`.
- **Peran:** `STUDENT` hanya untuk course yang ia ikuti (`UserCourse`). `INSTRUCTOR`/`ADMIN` boleh memanggil endpoint ini untuk pratinjau, dengan aturan akses video §3.
- **Sumber data:** konten **selalu** diambil dari `PublicationVersion` **terbaru** video itu, beserta versi soal dan pembahasan yang tercatat di sana. Tidak pernah dari draf, versi lain, atau `rawResponse`. Video tanpa publikasi → `404 NOT_PUBLISHED`.

**`GET /api/student/courses/:courseId/units`**
```json
{ "items": [ { "videoId": 7, "title": "…", "materialGroup": "DEDUKSI_HILBERT", "durationSec": 1450.2,
               "segmentCount": 4, "questionCount": 11, "chapter": { "id": 4, "name": "…" },
               "publicationId": 3, "publishedAt": "…",
               "lastAttempt": { "id": 9, "score": 82, "correct": 9, "total": 11, "submittedAt": "…" } | null } ] }
```

**`GET /api/student/units/:videoId`**
```json
{ "unit": { "videoId": 7, "title": "…", "materialGroup": "…", "durationSec": 1450.2, "courseId": 1,
            "chapter": { "id": 4, "name": "…" }, "publicationId": 3, "publishedAt": "…" },
  "segments": [ { "segmentId": 17, "index": 1, "startSec": 0, "endSec": 327.4, "questionCount": 3 } ],
  "streamPath": "/api/videos/7/stream" }
```
- `segments` = segmen yang direferensikan item publikasi terbaru (urut `index`). Segmen tanpa soal terbit tetap ditampilkan bila segmen itu satu generasi dengan item publikasi, dengan `questionCount` 0.
- *Stream* untuk mahasiswa: `GET /api/videos/:id/stream?token=` juga menerima `STUDENT`, **hanya** bila video punya publikasi dan mahasiswa mengikuti course-nya.

**`GET /api/student/units/:videoId/practice`**
```json
{ "publicationId": 3,
  "items": [ { "slotId": 31, "number": 1, "segmentIndex": 1, "startSec": 0, "endSec": 327.4,
               "stimulus": null, "stem": "…", "options": { "A": "…", "B": "…", "C": "…", "D": "…" } } ] }
```
- **Tanpa** `answerKey` dan pembahasan.
- Urutan item mengikuti segmen, lalu slot. `number` dimulai dari 1.

**`POST /api/student/units/:videoId/practice/attempts`**
- Body: `{ "publicationId": 3, "answers": [ { "slotId": 31, "choice": "A" | "B" | "C" | "D" | null } ] }`.
- `publicationId` harus publikasi milik video itu (boleh bukan yang terbaru bila mahasiswa mulai sebelum terbit ulang). Penilaian memakai versi di publikasi tersebut.
- Item yang tidak dijawab dianggap salah. `slotId` yang bukan bagian publikasi → `422 VALIDATION`.
- Respons `201 { "attempt": AttemptDto }`.

**`GET /api/student/units/:videoId/practice/attempts/latest`** → `{ "attempt": AttemptDto }` atau `404`.

**AttemptDto**
```json
{ "id": 9, "publicationId": 3, "score": 82, "correct": 9, "total": 11, "submittedAt": "…",
  "items": [ { "slotId": 31, "number": 1, "choice": "A", "answerKey": "A", "correct": true,
               "stimulus": null, "stem": "…", "options": { "A": "…", "B": "…", "C": "…", "D": "…" },
               "explanation": { "principle": "…", "steps": [ { "order": 1, "statement": "…" } ], "conclusion": "…",
                                "distractorExplanations": [ { "optionId": "B", "reason": "…" } ] },
               "segmentRef": { "segmentIndex": 1, "startSec": 0, "endSec": 327.4 } } ] }
```
- `score` = `round(correct / total × 100)`.
- Jawaban disimpan di tabel baru (`PracticeAttempt`, `PracticeAnswer`), mencatat id publikasi dan id versi soal yang dinilai. Tidak memakai `UserChapter`.

### 9. Waktu dan biaya operasional (v0.4, Sprint 4: LV-027)
- **`POST /api/slots/:slotId/decision`** menerima field opsional `"reviewDurationSec": number` (0–86400). Isinya lama dosen memeriksa slot itu, dihitung dari detail slot dibuka sampai keputusan dikirim. Nilai tidak valid → `422 VALIDATION` (`fields.reviewDurationSec`).
- **`GET /api/videos/:id/ops-report`** (dosen/admin) berisi ringkasan JSON per video: waktu antre dan waktu komputasi per tahap, jumlah panggilan model per tugas, percobaan ulang, perangkat, memori puncak, total waktu review, serta nilai per menit sumber, per segmen, dan per paket layak (slot aktif `APPROVED`).
- **`?format=csv`** menghasilkan tabel datar. Definisi field ada di `docs/log-eksperimen/format-ops-report.md`.
- **`ProcessingJob.stageTimings`** berisi `[{ stage, startedAt, endedAt }]`, diisi backend saat klaim, saat *heartbeat* berganti tahap, `complete`, `fail`, dan *reaper*.

## Konsekuensi
- FE, BE, dan *worker* dapat dikerjakan paralel terhadap kontrak ini.
- *Worker* mode tiruan (LV-008) harus mengirim data dengan format yang sama persis dengan mode model.
- Data aktif selalu berarti generasi terbaru dan slot yang tidak `superseded`. Evaluasi penelitian dapat membaca semua generasi atau percobaan lewat `ModelRun`.

## Rujukan
Proposal §2.5.3, §3.5–3.6, Tabel 3.6–3.7, 3.10; ADR-0009, ADR-0012, ADR-0015; tiket LV-001 s.d. LV-017.
