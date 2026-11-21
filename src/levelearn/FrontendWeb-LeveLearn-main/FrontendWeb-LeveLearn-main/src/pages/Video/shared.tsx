import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/api';
import { VIDEO_STATUS_LABELS, VideoStatus } from '../../dto/VideoDto';

export const MAX_UPLOAD_MB = 2048;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;
/** Hanya MP4 (video H.264 + audio AAC, proposal §3.5.1). Codec diperiksa server. */
export const ACCEPTED_TYPES = ['video/mp4'];

/** 1450.2 -> "24:10", 3723 -> "1:02:03". */
export const formatDuration = (sec?: number | null): string => {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '-';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
};

export const formatBytes = (bytes?: number | null): string => {
  if (bytes === null || bytes === undefined) return '-';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  return `${value.toLocaleString('id-ID', { maximumFractionDigits: 1 })} ${units[i]}`;
};

export const formatDateTime = (iso?: string | null): string => {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const STATUS_STYLES: Record<VideoStatus, string> = {
  UPLOADED: 'bg-meta-5/10 text-meta-5',
  PROCESSING: 'bg-warning/10 text-warning',
  READY_FOR_REVIEW: 'bg-primary/10 text-primary',
  FAILED: 'bg-danger/10 text-danger',
  PUBLISHED: 'bg-success/10 text-success',
};

export const StatusBadge: React.FC<{ status: VideoStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full py-1 px-3 text-sm font-medium ${
      STATUS_STYLES[status] ?? 'bg-gray text-black'
    }`}
  >
    {(status === 'PROCESSING' || status === 'UPLOADED') && (
      <span className="h-2 w-2 animate-pulse rounded-full bg-current" />
    )}
    {VIDEO_STATUS_LABELS[status] ?? status}
  </span>
);

export const inputClass =
  'w-full rounded-lg border-[1.5px] border-stroke bg-transparent py-3 px-5 text-black outline-none transition focus:border-primary active:border-primary disabled:cursor-default disabled:bg-whiter dark:border-form-strokedark dark:bg-form-input dark:text-white dark:focus:border-primary';

export const cardClass =
  'rounded-sm border border-stroke bg-white shadow-default dark:border-strokedark dark:bg-boxdark';

/** Alamat halaman video di dalam konteks course (ADR-0019). */
export const videoPaths = {
  course: (courseId: number | string) => `/course/${courseId}`,
  status: (courseId: number | string, videoId: number | string) =>
    `/course/${courseId}/video/${videoId}/status`,
  review: (courseId: number | string, videoId: number | string) =>
    `/course/${courseId}/video/${videoId}/review`,
  upload: (courseId: number | string, chapterId?: number | string | null) =>
    chapterId
      ? `/course/${courseId}/chapter/${chapterId}/video/new`
      : `/videos/new?courseId=${courseId}`,
};

/** Nama course untuk breadcrumb; null selama memuat atau bila gagal. */
export const useCourseName = (courseId?: number | string | null): string | null => {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    if (!courseId) return;
    let active = true;
    api
      .get(`/course/${courseId}`)
      .then((r) => active && setName(r.data?.name ?? null))
      .catch(() => active && setName(null));
    return () => {
      active = false;
    };
  }, [courseId]);
  return name;
};

/** Breadcrumb: Course / <nama course> / <label>. */
export const CourseCrumb: React.FC<{ courseId?: number | string | null; label: string }> = ({
  courseId,
  label,
}) => {
  const name = useCourseName(courseId);
  return (
    <ol className="mb-2 flex flex-wrap items-center gap-2 text-sm">
      <li>
        <Link className="font-medium" to="/course">
          Course /
        </Link>
      </li>
      {courseId && (
        <li>
          <Link className="font-medium" to={videoPaths.course(courseId)}>
            {name ?? 'Course'} /
          </Link>
        </li>
      )}
      <li className="font-medium text-primary">{label}</li>
    </ol>
  );
};
