import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  deleteVideo,
  listAccessibleCourses,
  listVideos,
  parseApiError,
} from '../../api/videoApi';
import { CourseDto } from '../../dto/CourseDto';
import {
  IN_PROGRESS_STATUSES,
  MATERIAL_GROUPS,
  MATERIAL_GROUP_LABELS,
  MaterialGroup,
  VIDEO_STATUSES,
  VIDEO_STATUS_LABELS,
  VideoStats,
  VideoStatus,
  VideoSummary,
} from '../../dto/VideoDto';
import {
  StatusBadge,
  cardClass,
  formatDateTime,
  formatDuration,
  inputClass,
  videoPaths,
} from './shared';

const POLL_MS = 8000; // ≤ 10 detik (LV-005)

const EMPTY_STATS: VideoStats = {
  total: 0,
  published: 0,
  readyForReview: 0,
  processing: 0,
  failed: 0,
};

const StatCard: React.FC<{ label: string; value: number; accent: string }> = ({
  label,
  value,
  accent,
}) => (
  <div className={`${cardClass} py-5 px-6`}>
    <span className="text-sm font-medium">{label}</span>
    <h4 className={`mt-2 text-title-md font-bold ${accent}`}>{value}</h4>
  </div>
);

const VideoList: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [courseId, setCourseId] = useState<string>(searchParams.get('courseId') ?? '');
  const [status, setStatus] = useState<VideoStatus | ''>('');
  const [materialGroup, setMaterialGroup] = useState<MaterialGroup | ''>('');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const [items, setItems] = useState<VideoSummary[]>([]);
  const [stats, setStats] = useState<VideoStats>(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    listAccessibleCourses()
      .then(setCourses)
      .catch(() => setCourses([]));
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const fetchVideos = useCallback(
    async (silent = false) => {
      const seq = ++requestSeq.current;
      if (!silent) setLoading(true);
      try {
        const data = await listVideos({
          courseId,
          status,
          materialGroup,
          q: debouncedSearch,
        });
        if (seq !== requestSeq.current) return; // respons usang
        setItems(data.items ?? []);
        setStats(data.stats ?? EMPTY_STATS);
        setError(null);
      } catch (err) {
        if (seq !== requestSeq.current) return;
        const info = parseApiError(err);
        // Saat polling diam-diam, jangan hapus data yang sudah tampil.
        if (!silent) {
          setItems([]);
          setStats(EMPTY_STATS);
        }
        setError(info.message);
      } finally {
        if (seq === requestSeq.current && !silent) setLoading(false);
      }
    },
    [courseId, status, materialGroup, debouncedSearch],
  );

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  // Polling selama ada video yang masih diunggah/disiapkan.
  const hasInProgress = items.some((v) => IN_PROGRESS_STATUSES.includes(v.status));
  useEffect(() => {
    if (!hasInProgress) return;
    const t = setInterval(() => fetchVideos(true), POLL_MS);
    return () => clearInterval(t);
  }, [hasInProgress, fetchVideos]);

  const courseName = (id: number) => courses.find((c) => c.id === id)?.name;

  const handleDelete = async (video: VideoSummary) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Hapus video?',
      html: `Video <b>${escapeHtml(video.title)}</b> beserta hasil penyiapannya akan dihapus. Tindakan ini tidak dapat dibatalkan.`,
      showCancelButton: true,
      confirmButtonText: 'Ya, hapus',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#D34053',
    });
    if (!result.isConfirmed) return;
    try {
      await deleteVideo(video.id);
      Swal.fire({
        icon: 'success',
        title: 'Terhapus',
        text: 'Video berhasil dihapus.',
        timer: 1500,
        showConfirmButton: false,
      });
      fetchVideos(true);
    } catch (err) {
      const info = parseApiError(err);
      if (info.status === 401) return; // ditangani interceptor
      const text =
        info.code === 'ALREADY_PUBLISHED'
          ? 'Video yang sudah diterbitkan tidak dapat dihapus.'
          : info.message;
      Swal.fire({ icon: 'error', title: 'Gagal menghapus', text });
    }
  };

  const resetFilters = () => {
    setCourseId('');
    setStatus('');
    setMaterialGroup('');
    setSearch('');
  };
  const filtersActive = !!(courseId || status || materialGroup || search);

  return (
    <div className="mx-auto max-w-screen-2xl">
      {/* Judul */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-title-md2 font-semibold text-black dark:text-white">
            Video Pembelajaran
          </h2>
          <p className="mt-1 text-sm">
            Unggah video kuliah, pantau penyiapan soal otomatis, lalu periksa
            hasilnya sebelum diterbitkan.
          </p>
        </div>
        <Link
          to={courseId ? `/videos/new?courseId=${courseId}` : '/videos/new'}
          className="inline-flex items-center justify-center gap-2 rounded-md bg-primary py-3 px-6 font-medium text-white hover:bg-opacity-90"
        >
          <span className="text-lg leading-none">+</span> Tambah Video
        </Link>
      </div>

      {/* Statistik */}
      <div className="mb-6 grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total video" value={stats.total} accent="text-black dark:text-white" />
        <StatCard label="Diterbitkan" value={stats.published} accent="text-success" />
        <StatCard label="Perlu diperiksa" value={stats.readyForReview} accent="text-primary" />
        <StatCard label="Sedang diproses" value={stats.processing} accent="text-warning" />
      </div>

      {/* Filter */}
      <div className={`${cardClass} mb-6 p-5`}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Course
            </label>
            <select
              className={inputClass}
              value={courseId}
              onChange={(e) => setCourseId(e.target.value)}
            >
              <option value="">Semua course</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Status
            </label>
            <select
              className={inputClass}
              value={status}
              onChange={(e) => setStatus(e.target.value as VideoStatus | '')}
            >
              <option value="">Semua status</option>
              {VIDEO_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {VIDEO_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Kelompok materi
            </label>
            <select
              className={inputClass}
              value={materialGroup}
              onChange={(e) => setMaterialGroup(e.target.value as MaterialGroup | '')}
            >
              <option value="">Semua kelompok</option>
              {MATERIAL_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {MATERIAL_GROUP_LABELS[g]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-black dark:text-white">
              Cari judul
            </label>
            <input
              type="search"
              className={inputClass}
              placeholder="Ketik judul video…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        {filtersActive && (
          <button
            type="button"
            onClick={resetFilters}
            className="mt-3 text-sm font-medium text-primary hover:underline"
          >
            Hapus semua filter
          </button>
        )}
      </div>

      {/* Tabel */}
      <div className={cardClass}>
        {error && (
          <div className="flex flex-col gap-3 border-b border-stroke bg-danger/5 px-5 py-4 text-danger dark:border-strokedark sm:flex-row sm:items-center sm:justify-between">
            <span>Gagal memuat daftar video: {error}</span>
            <button
              type="button"
              onClick={() => fetchVideos()}
              className="rounded border border-danger px-4 py-1.5 text-sm font-medium hover:bg-danger hover:text-white"
            >
              Coba lagi
            </button>
          </div>
        )}
        <div className="max-w-full overflow-x-auto">
          <table className="w-full table-auto">
            <thead>
              <tr className="bg-gray-2 text-left text-sm dark:bg-meta-4">
                <th className="min-w-[260px] py-4 px-4 font-medium text-black dark:text-white xl:pl-6">
                  Judul
                </th>
                <th className="min-w-[170px] py-4 px-4 font-medium text-black dark:text-white">
                  Kelompok materi
                </th>
                <th className="py-4 px-4 font-medium text-black dark:text-white">Durasi</th>
                <th className="min-w-[140px] py-4 px-4 font-medium text-black dark:text-white">
                  Segmen · Soal
                </th>
                <th className="min-w-[150px] py-4 px-4 font-medium text-black dark:text-white">
                  Status
                </th>
                <th className="min-w-[120px] py-4 px-4 font-medium text-black dark:text-white">
                  Pemeriksaan
                </th>
                <th className="min-w-[150px] py-4 px-4 font-medium text-black dark:text-white">
                  Terakhir diubah
                </th>
                <th className="min-w-[230px] py-4 px-4 font-medium text-black dark:text-white">
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    Memuat daftar video…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    {error ? (
                      'Data tidak dapat ditampilkan.'
                    ) : filtersActive ? (
                      'Tidak ada video yang cocok dengan filter.'
                    ) : (
                      <>
                        <p className="mb-3 font-medium text-black dark:text-white">
                          Belum ada video pembelajaran.
                        </p>
                        <Link
                          to="/videos/new"
                          className="inline-flex rounded-md bg-primary py-2 px-5 text-sm font-medium text-white hover:bg-opacity-90"
                        >
                          Unggah video pertama
                        </Link>
                      </>
                    )}
                  </td>
                </tr>
              ) : (
                items.map((v) => {
                  const canReview = v.status === 'READY_FOR_REVIEW' || v.status === 'PUBLISHED';
                  const course = courseName(v.courseId);
                  return (
                    <tr key={v.id} className="border-b border-stroke text-sm dark:border-strokedark">
                      <td className="py-4 px-4 xl:pl-6">
                        <Link
                          to={videoPaths.status(v.courseId, v.id)}
                          className="font-medium text-black hover:text-primary dark:text-white"
                        >
                          {v.title}
                        </Link>
                        <p className="mt-0.5 break-all text-xs">{v.originalFileName}</p>
                        {course && <p className="mt-0.5 text-xs text-bodydark2">{course}</p>}
                      </td>
                      <td className="py-4 px-4">
                        {MATERIAL_GROUP_LABELS[v.materialGroup] ?? v.materialGroup}
                      </td>
                      <td className="py-4 px-4">{formatDuration(v.durationSec)}</td>
                      <td className="py-4 px-4">
                        {v.segmentCount ?? 0} segmen · {v.okSlotCount ?? 0} soal
                      </td>
                      <td className="py-4 px-4">
                        <StatusBadge status={v.status} />
                      </td>
                      <td className="py-4 px-4">
                        {v.okSlotCount > 0
                          ? `${v.reviewedCount ?? 0}/${v.okSlotCount} diperiksa`
                          : '-'}
                      </td>
                      <td className="py-4 px-4">{formatDateTime(v.updatedAt)}</td>
                      <td className="py-4 px-4">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            to={videoPaths.status(v.courseId, v.id)}
                            className="rounded border border-stroke py-1.5 px-3 font-medium hover:border-primary hover:text-primary dark:border-strokedark"
                          >
                            Lihat status
                          </Link>
                          {canReview ? (
                            <Link
                              to={videoPaths.review(v.courseId, v.id)}
                              className="rounded bg-primary py-1.5 px-3 font-medium text-white hover:bg-opacity-90"
                            >
                              Periksa
                            </Link>
                          ) : (
                            <span title="Draf belum siap diperiksa">
                              <button
                                type="button"
                                disabled
                                className="cursor-not-allowed rounded border border-stroke py-1.5 px-3 font-medium opacity-50 dark:border-strokedark"
                              >
                                Periksa
                              </button>
                            </span>
                          )}
                          {v.status !== 'PUBLISHED' && (
                            <button
                              type="button"
                              onClick={() => handleDelete(v)}
                              className="rounded border border-danger py-1.5 px-3 font-medium text-danger hover:bg-danger hover:text-white"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {hasInProgress && !loading && (
          <p className="px-5 py-3 text-xs text-bodydark2">
            Status video yang sedang disiapkan diperbarui otomatis setiap{' '}
            {POLL_MS / 1000} detik.
          </p>
        )}
      </div>
    </div>
  );
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string,
  );

export default VideoList;
