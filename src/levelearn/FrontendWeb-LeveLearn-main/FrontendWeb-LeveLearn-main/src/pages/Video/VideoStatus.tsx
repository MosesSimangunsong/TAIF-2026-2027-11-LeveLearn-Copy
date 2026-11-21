import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  getVideo,
  getVideoStatus,
  listJobs,
  parseApiError,
  reprocessVideo,
  streamUrl,
} from '../../api/videoApi';
import {
  JOB_STAGE_LABELS,
  JobHistoryItem,
  MATERIAL_GROUP_LABELS,
  SEGMENT_STATUS_LABELS,
  SegmentInfo,
  SegmentStatus,
  StatusResponse,
  StatusStep,
  StepState,
  VideoDetail,
  VideoStatus as VideoStatusType,
} from '../../dto/VideoDto';
import {
  CourseCrumb,
  StatusBadge,
  cardClass,
  formatBytes,
  formatDateTime,
  formatDuration,
  videoPaths,
} from './shared';
import {
  JobHistoryList,
  POLL_MS,
  PublicationHistory,
  confirmReprocessAll,
  findActiveJob,
  jobErrorMessage,
  toast,
} from './processShared';
const TERMINAL: VideoStatusType[] = ['READY_FOR_REVIEW', 'FAILED', 'PUBLISHED'];

const STEP_DOT: Record<StepState, string> = {
  done: 'bg-success text-white',
  running: 'bg-warning text-white',
  waiting: 'bg-stroke text-body dark:bg-strokedark dark:text-bodydark',
  failed: 'bg-danger text-white',
};

const STEP_STATE_LABEL: Record<StepState, string> = {
  done: 'Selesai',
  running: 'Sedang berjalan',
  waiting: 'Menunggu',
  failed: 'Gagal',
};

const SEGMENT_STYLE: Record<SegmentStatus, string> = {
  PENDING: 'bg-stroke text-body dark:bg-strokedark dark:text-bodydark',
  GENERATED: 'bg-success/10 text-success',
  FAILED: 'bg-danger/10 text-danger',
};

const StepIcon: React.FC<{ state: StepState; index: number }> = ({ state, index }) => (
  <span
    className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-semibold ${STEP_DOT[state]}`}
  >
    {state === 'done' ? '✓' : state === 'failed' ? '!' : state === 'running' ? (
      <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
    ) : (
      index + 1
    )}
  </span>
);

const VideoStatusPage: React.FC = () => {
  const { id, courseId: routeCourseId } = useParams<{ id: string; courseId?: string }>();
  const navigate = useNavigate();
  const [video, setVideo] = useState<VideoDetail | null>(null);
  // ADR-0019: halaman ini berada di dalam course. Alamat lama /videos/:id/status dialihkan.
  useEffect(() => {
    if (video && id && String(video.courseId) !== routeCourseId) {
      navigate(videoPaths.status(video.courseId, id), { replace: true });
    }
  }, [video, id, routeCourseId, navigate]);
  const cid = video?.courseId ?? routeCourseId;
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const lastVideoStatus = useRef<VideoStatusType | null>(null);
  const [jobs, setJobs] = useState<JobHistoryItem[]>([]);
  const [jobsError, setJobsError] = useState<string | null>(null);
  const [reprocessing, setReprocessing] = useState(false);
  const [pubRefresh, setPubRefresh] = useState(0);

  const fetchVideo = useCallback(async () => {
    if (!id) return;
    try {
      setVideo(await getVideo(id));
    } catch (err) {
      const info = parseApiError(err);
      if (info.status === 404) setNotFound(true);
    }
  }, [id]);

  const fetchStatus = useCallback(async () => {
    if (!id) return;
    try {
      const s = await getVideoStatus(id);
      setStatus(s);
      setError(null);
      setLastUpdated(new Date());
      // Muat ulang metadata video bila status berubah (mis. durasi/segmen terisi).
      if (lastVideoStatus.current && lastVideoStatus.current !== s.videoStatus) fetchVideo();
      lastVideoStatus.current = s.videoStatus;
    } catch (err) {
      const info = parseApiError(err);
      if (info.status === 404) setNotFound(true);
      setError(info.message);
    }
  }, [id, fetchVideo]);

  const fetchJobs = useCallback(async () => {
    if (!id) return;
    try {
      setJobs((await listJobs(id)).items);
      setJobsError(null);
    } catch (err) {
      setJobsError(parseApiError(err).message);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    Promise.all([fetchVideo(), fetchStatus(), fetchJobs()]).finally(() => setLoading(false));
  }, [fetchVideo, fetchStatus, fetchJobs]);

  const currentStatus = status?.videoStatus ?? video?.status;
  const isTerminal = !!currentStatus && TERMINAL.includes(currentStatus);
  const activeJob = useMemo(() => findActiveJob(jobs), [jobs]);

  // Polling sampai siap diperiksa / gagal / terbit, dan selama masih ada job aktif
  // (job proses ulang yang masih antre belum mengubah status video).
  const shouldPoll = !isTerminal || !!activeJob;
  useEffect(() => {
    if (loading || notFound || !shouldPoll) return;
    const t = setInterval(() => {
      fetchStatus();
      fetchJobs();
    }, POLL_MS);
    return () => clearInterval(t);
  }, [loading, notFound, shouldPoll, fetchStatus, fetchJobs]);

  // Job aktif selesai -> segarkan metadata video.
  const prevActiveJobId = useRef<number | null>(null);
  useEffect(() => {
    const prev = prevActiveJobId.current;
    prevActiveJobId.current = activeJob?.id ?? null;
    if (prev !== null && prev !== activeJob?.id) {
      fetchVideo();
      fetchStatus();
      setPubRefresh((k) => k + 1);
    }
  }, [activeJob, fetchVideo, fetchStatus]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([fetchStatus(), fetchVideo(), fetchJobs()]);
    setRefreshing(false);
  };

  const handleReprocess = async () => {
    if (!id) return;
    if (!(await confirmReprocessAll({ published: currentStatus === 'PUBLISHED' }))) return;
    setReprocessing(true);
    try {
      await reprocessVideo(id, { scope: 'ALL' });
      toast('info', 'Proses ulang masuk antrean', 'Status diperbarui otomatis setiap 5 detik.');
      await Promise.all([fetchJobs(), fetchStatus()]);
    } catch (err) {
      const info = parseApiError(err);
      if (info.code === 'JOB_ACTIVE') fetchJobs();
      Swal.fire({ icon: 'error', title: 'Gagal memulai proses ulang', text: jobErrorMessage(info) });
    } finally {
      setReprocessing(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 text-center">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        Memuat status video…
      </div>
    );
  }

  if (notFound) {
    return (
      <div className={`${cardClass} mx-auto max-w-xl p-8 text-center`}>
        <p className="mb-4 font-medium text-black dark:text-white">Video tidak ditemukan.</p>
        <Link to={cid ? videoPaths.course(cid) : '/videos'} className="text-primary hover:underline">
          Kembali
        </Link>
      </div>
    );
  }

  const counts = status?.counts;
  const segmentsN = counts?.segments ?? 0;
  const job = status?.job ?? video?.job ?? null;
  const segments: SegmentInfo[] = status?.segments ?? video?.segments ?? [];

  const stepDetail = (step: StatusStep): string | null => {
    if (!counts) return null;
    if (step.key === 'SEGMENTING' && segmentsN > 0) return `${segmentsN} segmen`;
    if (step.key === 'GENERATING' && segmentsN > 0) {
      const failed = counts.slotsFailed ? ` · ${counts.slotsFailed} gagal` : '';
      return `Segmen ${counts.segmentsDone} dari ${segmentsN} · ${counts.slotsOk} dari ${
        segmentsN * 3
      } soal${failed}`;
    }
    return null;
  };

  return (
    <div className="mx-auto max-w-screen-2xl">
      {/* Judul */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CourseCrumb courseId={cid} label="Status video" />
          <h2 className="text-title-md2 font-semibold text-black dark:text-white">
            Status Penyiapan Video
          </h2>
          <p className="mt-1 text-sm">
            {lastUpdated
              ? `Terakhir diperbarui ${lastUpdated.toLocaleTimeString('id-ID')}`
              : 'Status belum dimuat.'}
            {shouldPoll && ' · diperbarui otomatis setiap 5 detik'}
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to={cid ? videoPaths.course(cid) : '/videos'}
            className="rounded-md border border-stroke py-2.5 px-5 font-medium hover:shadow-1 dark:border-strokedark"
          >
            Kembali ke course
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="rounded-md bg-primary py-2.5 px-5 font-medium text-white hover:bg-opacity-90 disabled:opacity-60"
          >
            {refreshing ? 'Menyegarkan…' : 'Segarkan status'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-md border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          Gagal memuat status: {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* Kartu sumber */}
        <div className="xl:col-span-2">
          <div className={cardClass}>
            {id && (
              <video
                key={id}
                controls
                preload="metadata"
                className="aspect-video w-full rounded-t-sm bg-black"
                src={streamUrl(id)}
              >
                Peramban Anda tidak mendukung pemutar video.
              </video>
            )}
            <div className="p-5">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <h3 className="text-lg font-semibold text-black dark:text-white">
                  {video?.title ?? `Video #${id}`}
                </h3>
                {currentStatus && <StatusBadge status={currentStatus} />}
              </div>
              <dl className="grid grid-cols-3 gap-y-2 text-sm">
                <dt className="text-bodydark2">Kelompok</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {video ? MATERIAL_GROUP_LABELS[video.materialGroup] ?? video.materialGroup : '-'}
                </dd>
                <dt className="text-bodydark2">Berkas</dt>
                <dd className="col-span-2 break-all text-black dark:text-white">
                  {video?.originalFileName ?? '-'}
                </dd>
                <dt className="text-bodydark2">Durasi · ukuran</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {formatDuration(video?.durationSec)} · {formatBytes(video?.sizeBytes)}
                </dd>
                <dt className="text-bodydark2">Pengunggah</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {video?.uploadedBy?.name ?? '-'}
                </dd>
                <dt className="text-bodydark2">Waktu unggah</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {formatDateTime(video?.createdAt)}
                </dd>
                {job && job.attempt > 1 && (
                  <>
                    <dt className="text-bodydark2">Percobaan</dt>
                    <dd className="col-span-2 text-black dark:text-white">ke-{job.attempt}</dd>
                  </>
                )}
              </dl>
            </div>
          </div>
        </div>

        {/* Langkah & segmen */}
        <div className="flex flex-col gap-6 xl:col-span-3">
          {/* Panel gagal */}
          {currentStatus === 'FAILED' && (
            <div className="rounded-sm border border-danger/40 bg-danger/5 p-5">
              <h3 className="mb-2 font-semibold text-danger">Penyiapan video gagal</h3>
              {activeJob && (
                <p className="mb-3 text-sm text-black dark:text-white">
                  Proses ulang (Job #{activeJob.id}) sedang{' '}
                  {activeJob.stage === 'QUEUED' ? 'mengantre' : 'berjalan'}. Rincian di bawah
                  adalah kegagalan sebelumnya.
                </p>
              )}
              <dl className="grid grid-cols-3 gap-y-1.5 text-sm">
                <dt className="text-bodydark2">Tahap gagal</dt>
                <dd className="col-span-2 font-medium text-black dark:text-white">
                  {job?.failedStage ? JOB_STAGE_LABELS[job.failedStage] ?? job.failedStage : '-'}
                </dd>
                <dt className="text-bodydark2">Pesan</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {job?.errorMessage || '-'}
                </dd>
                <dt className="text-bodydark2">Waktu</dt>
                <dd className="col-span-2 text-black dark:text-white">
                  {formatDateTime(job?.finishedAt ?? job?.heartbeatAt)}
                </dd>
              </dl>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleReprocess}
                  disabled={reprocessing || !!activeJob}
                  className="rounded-md bg-danger py-2 px-4 text-sm font-medium text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {activeJob
                    ? 'Proses ulang dalam antrean…'
                    : reprocessing
                      ? 'Memulai…'
                      : 'Proses ulang'}
                </button>
                <Link
                  to={video ? videoPaths.upload(video.courseId, video.chapterId) : '/videos/new'}
                  className="rounded-md border border-danger py-2 px-4 text-sm font-medium text-danger hover:bg-danger hover:text-white"
                >
                  Ganti berkas
                </Link>
              </div>
            </div>
          )}

          {/* Siap diperiksa */}
          {currentStatus === 'READY_FOR_REVIEW' && (
            <div className="flex flex-col gap-3 rounded-sm border border-primary/40 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold text-primary">Draf siap diperiksa</h3>
                <p className="text-sm">
                  {counts ? `${counts.slotsOk} soal lolos validasi struktur.` : ''} Periksa dan
                  setujui sebelum diterbitkan.
                </p>
              </div>
              <Link
                to={cid && id ? videoPaths.review(cid, id) : `/videos/${id}/review`}
                className="rounded-md bg-primary py-2.5 px-5 text-center font-medium text-white hover:bg-opacity-90"
              >
                Periksa draf
              </Link>
            </div>
          )}

          {currentStatus === 'PUBLISHED' && (
            <div className="flex flex-col gap-3 rounded-sm border border-success/40 bg-success/5 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-semibold text-success">Soal sudah diterbitkan</h3>
                <p className="text-sm">Hasil pemeriksaan tetap bisa dilihat kembali.</p>
              </div>
              <Link
                to={cid && id ? videoPaths.review(cid, id) : `/videos/${id}/review`}
                className="rounded-md border border-success py-2.5 px-5 text-center font-medium text-success hover:bg-success hover:text-white"
              >
                Periksa draf
              </Link>
            </div>
          )}

          {/* Langkah */}
          <div className={`${cardClass} p-6`}>
            <h3 className="mb-5 font-semibold text-black dark:text-white">Langkah penyiapan</h3>
            {status?.steps?.length ? (
              <ol className="flex flex-col">
                {status.steps.map((step, i) => {
                  const detail = stepDetail(step);
                  const last = i === status.steps.length - 1;
                  return (
                    <li key={step.key} className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <StepIcon state={step.state} index={i} />
                        {!last && (
                          <span
                            className={`my-1 w-0.5 flex-1 ${
                              step.state === 'done' ? 'bg-success' : 'bg-stroke dark:bg-strokedark'
                            }`}
                          />
                        )}
                      </div>
                      <div className={last ? 'pb-0' : 'pb-5'}>
                        <p
                          className={`font-medium ${
                            step.state === 'waiting'
                              ? 'text-body dark:text-bodydark'
                              : step.state === 'failed'
                                ? 'text-danger'
                                : 'text-black dark:text-white'
                          }`}
                        >
                          {step.label}
                        </p>
                        <p className="text-sm">
                          {STEP_STATE_LABEL[step.state] ?? step.state}
                          {detail && ` · ${detail}`}
                          {step.state === 'running' &&
                            typeof job?.progress === 'number' &&
                            ` · ${job.progress}%`}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-sm">Informasi langkah belum tersedia.</p>
            )}
          </div>

          {/* Segmen */}
          <div className={cardClass}>
            <div className="border-b border-stroke px-6 py-4 dark:border-strokedark">
              <h3 className="font-semibold text-black dark:text-white">
                Segmen {segmentsN > 0 && <span className="font-normal">({segmentsN})</span>}
              </h3>
            </div>
            {segments.length === 0 ? (
              <p className="px-6 py-5 text-sm">
                Segmen akan muncul setelah tahap segmentasi selesai.
              </p>
            ) : (
              <ul>
                {[...segments]
                  .sort((a, b) => a.index - b.index)
                  .map((seg) => (
                    <li
                      key={seg.id}
                      className="flex flex-col gap-2 border-b border-stroke px-6 py-3 text-sm last:border-b-0 dark:border-strokedark sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <span className="font-medium text-black dark:text-white">
                          Segmen {seg.index}
                        </span>
                        <span className="ml-2">
                          {formatDuration(seg.startSec)}–{formatDuration(seg.endSec)}
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span>
                          {seg.okSlots} soal lolos
                          {seg.failedSlots > 0 && ` · ${seg.failedSlots} gagal`}
                        </span>
                        <span
                          className={`rounded-full py-0.5 px-2.5 text-xs font-medium ${
                            SEGMENT_STYLE[seg.status] ?? ''
                          }`}
                        >
                          {SEGMENT_STATUS_LABELS[seg.status] ?? seg.status}
                        </span>
                      </div>
                    </li>
                  ))}
              </ul>
            )}
          </div>

          {/* Riwayat pemrosesan (LV-018) */}
          <div className={cardClass}>
            <div className="border-b border-stroke px-6 py-4 dark:border-strokedark">
              <h3 className="font-semibold text-black dark:text-white">Riwayat pemrosesan</h3>
              <p className="text-xs text-bodydark2">
                Hasil proses sebelumnya tidak dihapus; tetap tersimpan sebagai catatan.
              </p>
            </div>
            <JobHistoryList
              items={jobs}
              error={jobsError}
              segmentIndexById={Object.fromEntries(segments.map((sg) => [sg.id, sg.index]))}
            />
          </div>

          {/* Riwayat publikasi (LV-025) */}
          {id && (
            <PublicationHistory
              videoId={id}
              courseId={video?.courseId}
              refreshKey={pubRefresh}
              className={`${cardClass} p-6`}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export default VideoStatusPage;
