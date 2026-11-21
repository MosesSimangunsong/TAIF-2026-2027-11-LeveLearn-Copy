# Format laporan waktu dan biaya operasional (LV-027)

Rujukan: proposal §3.8.5, tiket `docs/sprint/tiket/LV-027-log-waktu-biaya.md`.

## Cara mengambil
- `GET /api/videos/:id/ops-report`: JSON. Bearer JWT dosen/admin, dengan aturan akses video ADR-0017 §3.
- `GET /api/videos/:id/ops-report?format=csv`: CSV satu baris per metrik (`videoId,section,key,metric,value`), sehingga hasil beberapa video bisa langsung digabung.

## Sumber data
| Data | Asal | Dicatat oleh |
|---|---|---|
| Waktu antre dan komputasi per tahap | `ProcessingJob.stageTimings` | Backend, saat klaim, heartbeat yang mengganti tahap, `complete`, `fail`, dan *reaper* |
| Pemanggilan model, durasi, token, memori puncak, perangkat | `ModelRun` (`durationMs`, `config.device`, `config.extra.inputTokens`/`outputTokens`/`peakMemoryGiB`) | *Worker* (ADR-0017 §4) |
| Waktu pemeriksaan dosen | `ReviewRecord.reviewDurationSec` | Klien, lewat field opsional `reviewDurationSec` pada `POST /api/slots/:slotId/decision` (detik dari slot dibuka sampai keputusan; perkiraan) |

Entri `stageTimings`: `{ stage, attempt, startedAt, endedAt, endReason }`.
- `stage = QUEUED`: waktu antre, dari `queuedAt` sampai diklaim *worker* (`endReason = CLAIMED`).
- Tahap lain adalah waktu komputasi tahap itu. Entri ditutup ketika:
  - tahap berikutnya dimasuki (`NEXT_STAGE`);
  - job selesai (`DONE`) atau gagal (`FAILED`);
  - job diambil alih *reaper* (`STALE`; ditutup pada heartbeat terakhir).
- Percobaan ulang menambah entri baru dengan `attempt` berikutnya. Entri lama tidak dihapus.
- Job yang dibuat sebelum LV-027 punya `stageTimings = []`, sehingga di laporan tercatat `timingsRecorded = false`.

## Field JSON
| Field | Arti |
|---|---|
| `video` | `id`, `title`, `durationSec`, `sourceMinutes` (= durasi/60), `status`, `currentGeneration` |
| `generatedAt` | waktu laporan dibuat; entri yang masih berjalan dihitung sampai saat ini |
| `counts.activeSegments` | jumlah segmen generasi aktif |
| `counts.activeSlots` / `okSlots` | slot aktif / slot aktif berstatus `OK` |
| `counts.approvedSlots` | slot aktif `APPROVED`, yaitu **paket layak** (penyebut `perEligiblePackage`) |
| `jobs[]` | per job (unggah awal dan proses ulang): `scope`, `segmentId`, `generation`, `attempts`, `retries` (= attempts − 1), `stage`, `failedStage`, `workerId`, `queueSec`, `computeSec`, `timingsRecorded`, `stages[]` (`stage`, `kind` = `queue`/`compute`, `seconds`, `entries`, `running`) |
| `stages[]` | jumlah semua job per tahap: `QUEUED` (antre), `TRANSCRIBING` (ekstraksi audio + ASR), `SEGMENTING`, `EXTRACTING_FRAMES`, `GENERATING` (QG + AE), `VALIDATING` |
| `modelCalls[]` | per tugas (`ASR`, `SEGMENTATION`, `QG`, `AE`): `calls`, `retriedCalls` (panggilan dari percobaan job yang kemudian diulang), `modelSec` (jumlah `durationMs`), `inputTokens`, `outputTokens`, `peakMemoryGiB` (maks), `modes` |
| `retries` | `jobs`, `jobRetries`, `failedJobs`, `retriedModelCalls` |
| `resources` | `devices` (nama perangkat unik dari `ModelRun.config.device`), `peakMemoryGiB` (maks semua panggilan) |
| `review` | `decisions` (semua keputusan pada video, termasuk generasi/percobaan lama), `timedDecisions` (yang mengirim `reviewDurationSec`), `reviewSec` |
| `totals` | `queueSec`, `computeSec`, `modelSec`, `reviewSec`, `processingSec` (= antre + komputasi), `totalSec` (= antre + komputasi + review) |
| `perSourceMinute`, `perSegment`, `perEligiblePackage` | `totals` (`queueSec`, `computeSec`, `modelSec`, `reviewSec`, `totalSec`) dibagi menit sumber, segmen aktif, dan paket layak. Bernilai `null` bila penyebut 0 |

Semua waktu dalam detik dengan presisi 0,01.

## Catatan tafsir
- `computeSec` adalah waktu dinding per tahap di *worker*, termasuk unduh video, unggah *frame*, dan jaringan. `modelSec` hanya waktu pemanggilan model. Selisih keduanya adalah *overhead* non-model.
- Waktu segmentasi dilaporkan terpisah (`stages[SEGMENTING]` dan `modelCalls[SEGMENTATION]`) karena hasilnya dipakai bersama oleh semua kondisi (§3.8.5).
- `reviewSec` adalah perkiraan dari klien. Keputusan tanpa `reviewDurationSec` tidak ikut dijumlahkan (lihat `timedDecisions`).
- Hasil mode tiruan (`modes = mock`) tidak mewakili waktu perangkat atau konfigurasi utama.
