// Komponen dan helper bersama untuk proses ulang (LV-018) dan riwayat publikasi (LV-025).
// Mengikuti ADR-0017 §7 (v0.3).
import React, { useEffect, useState } from 'react';
import Swal from 'sweetalert2';
import { ApiErrorInfo, listChapters, listPublications, parseApiError } from '../../api/videoApi';
import {
  FINISHED_JOB_STAGES,
  JOB_STAGE_LABELS,
  JobHistoryItem,
  JobStage,
  PublicationDto,
  REPROCESS_SCOPE_LABELS,
} from '../../dto/VideoDto';
import { formatDateTime } from './shared';

export const POLL_MS = 5000;

/** Job aktif = belum DONE/FAILED (QUEUED atau sedang berjalan). */
export const isActiveJob = (job: { stage: JobStage } | null | undefined): boolean =>
  !!job && !FINISHED_JOB_STAGES.includes(job.stage);

/** Job aktif pertama (daftar dari server sudah terbaru lebih dulu). */
export const findActiveJob = (items: JobHistoryItem[]): JobHistoryItem | null =>
  items.find((j) => isActiveJob(j)) ?? null;

/** Pesan yang jelas untuk galat proses ulang / konflik job. */
export const jobErrorMessage = (info: ApiErrorInfo): string => {
  switch (info.code) {
    case 'JOB_ACTIVE':
      return 'Masih ada proses yang berjalan atau mengantre untuk video ini. Tunggu sampai selesai, lalu coba lagi.';
    case 'VIDEO_NOT_READY':
      return 'Segmen ini sedang dibangkitkan ulang. Suntingan dan keputusan ditolak sampai prosesnya selesai.';
    default:
      if (info.status === 404)
        return 'Segmen tersebut sudah tidak aktif (hasil telah diganti). Muat ulang halaman, lalu coba lagi.';
      return info.message;
  }
};

/** Konfirmasi proses ulang seluruh video. */
export const confirmReprocessAll = async (opts: { published?: boolean } = {}): Promise<boolean> => {
  const res = await Swal.fire({
    icon: 'question',
    title: 'Proses ulang seluruh video?',
    html: `<div style="text-align:left;font-size:14px;line-height:1.5">
      <p>Video akan diproses dari awal: transkripsi, segmentasi, ekstraksi frame, serta pembangkitan soal dan pembahasan.</p>
      <ul style="list-style:disc;padding-left:20px;margin-top:8px">
        <li>Hasil lama <b>tetap aktif dan terlihat</b> sampai proses baru selesai. Jika proses baru gagal, hasil lama tetap dipakai.</li>
        <li>Hasil lama tidak dihapus; tetap tersimpan sebagai catatan.</li>
        <li>Keputusan review pada hasil lama <b>tidak dipindahkan</b> ke hasil baru.</li>
        ${
          opts.published
            ? '<li>Soal yang sudah terbit tidak berubah sampai Anda menerbitkan ulang.</li>'
            : ''
        }
      </ul></div>`,
    showCancelButton: true,
    confirmButtonText: 'Ya, proses ulang',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#3C50E0',
  });
  return res.isConfirmed;
};

/** Konfirmasi bangkitkan ulang satu segmen. */
export const confirmReprocessSegment = async (segmentIndex: number): Promise<boolean> => {
  const res = await Swal.fire({
    icon: 'question',
    title: `Bangkitkan ulang Segmen ${segmentIndex}?`,
    html: `<div style="text-align:left;font-size:14px;line-height:1.5">
      <p>Ketiga soal dan pembahasan pada segmen ini akan dibangkitkan ulang dari transkrip dan frame yang sama.</p>
      <ul style="list-style:disc;padding-left:20px;margin-top:8px">
        <li>Slot lama <b>tetap tersimpan di riwayat</b>, tetapi tidak tampil lagi di daftar aktif setelah hasil baru diterima.</li>
        <li>Keputusan review dan suntingan pada slot lama <b>tidak dipindahkan</b> ke slot baru.</li>
        <li>Selama proses berjalan, soal pada segmen ini tidak dapat disunting atau diputuskan.</li>
        <li>Soal yang sudah terbit tidak berubah sampai Anda menerbitkan ulang.</li>
      </ul></div>`,
    showCancelButton: true,
    confirmButtonText: 'Ya, bangkitkan ulang',
    cancelButtonText: 'Batal',
    confirmButtonColor: '#3C50E0',
  });
  return res.isConfirmed;
};

export const toast = (icon: 'success' | 'error' | 'info' | 'warning', title: string, text?: string) =>
  Swal.fire({
    toast: true,
    position: 'top-end',
    icon,
    title,
    text,
    showConfirmButton: false,
    timer: 4000,
    timerProgressBar: true,
  });

// ---------------------------------------------------------------------------
// Riwayat job
// ---------------------------------------------------------------------------

const stageStyle = (stage: JobStage): string =>
  stage === 'DONE'
    ? 'bg-success/10 text-success'
    : stage === 'FAILED'
      ? 'bg-danger/10 text-danger'
      : 'bg-warning/10 text-warning';

export const JobHistoryList: React.FC<{
  items: JobHistoryItem[];
  /** id segmen → nomor segmen, untuk label job SEGMENT. */
  segmentIndexById?: Record<number, number>;
  error?: string | null;
}> = ({ items, segmentIndexById = {}, error }) => {
  if (error) return <p className="px-6 py-4 text-sm text-danger">Gagal memuat riwayat: {error}</p>;
  if (!items.length) return <p className="px-6 py-4 text-sm">Belum ada riwayat pemrosesan.</p>;
  return (
    <ul>
      {items.map((j) => {
        const segIdx = j.segmentId !== null ? segmentIndexById[j.segmentId] : undefined;
        const scopeLabel =
          j.scope === 'SEGMENT'
            ? `Segmen ${segIdx ?? `#${j.segmentId ?? '-'}`}`
            : REPROCESS_SCOPE_LABELS[j.scope] ?? j.scope;
        return (
          <li
            key={j.id}
            className="flex flex-col gap-1 border-b border-stroke px-6 py-3 text-sm last:border-b-0 dark:border-strokedark"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-black dark:text-white">
                Job #{j.id} · {scopeLabel}
                {j.attempt > 1 && (
                  <span className="font-normal text-bodydark2"> · percobaan ke-{j.attempt}</span>
                )}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full py-0.5 px-2.5 text-xs font-medium ${stageStyle(
                  j.stage,
                )}`}
              >
                {isActiveJob(j) && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />}
                {JOB_STAGE_LABELS[j.stage] ?? j.stage}
              </span>
            </div>
            <span className="text-xs text-bodydark2">
              Masuk antrean {formatDateTime(j.queuedAt)}
              {j.finishedAt && ` · selesai ${formatDateTime(j.finishedAt)}`}
            </span>
            {j.stage === 'FAILED' && (j.failedStage || j.errorMessage) && (
              <span className="text-xs text-danger">
                {j.failedStage ? `Gagal pada ${JOB_STAGE_LABELS[j.failedStage] ?? j.failedStage}` : 'Gagal'}
                {j.errorMessage ? `: ${j.errorMessage}` : ''}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
};

// ---------------------------------------------------------------------------
// Riwayat publikasi
// ---------------------------------------------------------------------------

export const PublicationHistory: React.FC<{
  videoId: number | string;
  courseId?: number | null;
  /** Ubah nilai ini untuk memuat ulang (mis. setelah terbit). */
  refreshKey?: number;
  className?: string;
}> = ({ videoId, courseId, refreshKey = 0, className = '' }) => {
  const [items, setItems] = useState<PublicationDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chapterNames, setChapterNames] = useState<Record<number, string>>({});

  useEffect(() => {
    let alive = true;
    setError(null);
    listPublications(videoId)
      .then((r) => alive && setItems(r.items))
      .catch((err) => {
        if (!alive) return;
        setItems([]);
        setError(parseApiError(err).message);
      });
    return () => {
      alive = false;
    };
  }, [videoId, refreshKey]);

  useEffect(() => {
    if (!courseId) return;
    let alive = true;
    listChapters(courseId).then((chs) => {
      if (alive) setChapterNames(Object.fromEntries(chs.map((c) => [c.id, c.name])));
    });
    return () => {
      alive = false;
    };
  }, [courseId]);

  return (
    <div className={className}>
      <h3 className="mb-3 font-semibold text-black dark:text-white">Riwayat publikasi</h3>
      {items === null && !error && <p className="text-sm">Memuat…</p>}
      {error && <p className="text-sm text-danger">Gagal memuat riwayat publikasi: {error}</p>}
      {items && !error && items.length === 0 && (
        <p className="text-sm">Video ini belum pernah diterbitkan.</p>
      )}
      {items && items.length > 0 && (
        <ol className="flex flex-col gap-2">
          {items.map((p, i) => (
            <li
              key={p.id}
              className="rounded border border-stroke px-3 py-2 text-sm dark:border-strokedark"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-black dark:text-white">
                  Publikasi #{p.id} · {p.itemCount} soal
                </span>
                {i === 0 && (
                  <span className="rounded-full bg-success/10 py-0.5 px-2 text-xs font-medium text-success">
                    Berlaku
                  </span>
                )}
              </div>
              <p className="text-xs text-bodydark2">
                {chapterNames[p.chapterId] ?? `Chapter #${p.chapterId}`} ·{' '}
                {p.publishedBy?.name ?? '-'} · {formatDateTime(p.publishedAt)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
};
