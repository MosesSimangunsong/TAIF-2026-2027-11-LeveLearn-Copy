import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  listAccessibleCourses,
  listChapters,
  parseApiError,
  uploadVideo,
} from '../../api/videoApi';
import { CourseDto } from '../../dto/CourseDto';
import { ChapterDto } from '../../dto/ChapterDto';
import {
  MATERIAL_GROUPS,
  MATERIAL_GROUP_LABELS,
  MaterialGroup,
} from '../../dto/VideoDto';
import {
  ACCEPTED_TYPES,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
  cardClass,
  formatBytes,
  formatDuration,
  inputClass,
  videoPaths,
} from './shared';

interface UploadError {
  message: string;
  existingVideoId?: number;
}

/** Ubah kode galat server (ADR-0017 §3) menjadi pesan yang mudah dipahami. */
const friendlyUploadError = (err: unknown): UploadError | null => {
  const info = parseApiError(err);
  if (info.canceled) return null;
  if (info.status === 413 || info.code === 'FILE_TOO_LARGE') {
    return { message: `Ukuran berkas melebihi batas ${MAX_UPLOAD_MB} MB.` };
  }
  switch (info.code) {
    case 'DUPLICATE':
      return {
        message: 'Video yang sama persis sudah pernah diunggah ke course ini.',
        existingVideoId: info.existingVideoId,
      };
    case 'INVALID_TYPE':
      return { message: 'Format berkas tidak didukung. Gunakan berkas MP4 (.mp4).' };
    case 'INVALID_CODEC':
      return {
        message:
          'Codec video tidak didukung. Gunakan MP4 dengan video H.264 dan audio AAC; ekspor ulang videonya bila perlu.',
      };
    case 'UNREADABLE':
      return {
        message:
          'Berkas video rusak atau tidak dapat dibaca (durasi tidak terbaca). Coba ekspor ulang videonya.',
      };
    case 'NO_AUDIO':
      return {
        message:
          'Video tidak memiliki suara. Transkripsi membutuhkan audio, jadi unggah video yang bersuara.',
      };
    case 'PERMISSION_REQUIRED':
      return { message: 'Centang konfirmasi izin penggunaan rekaman terlebih dahulu.' };
    case 'VALIDATION':
      return {
        message: `Isian belum lengkap atau tidak valid${info.message ? `: ${info.message}` : '.'}`,
      };
    default:
      return { message: info.message };
  }
};

const PIPELINE_STEPS = [
  'Transkripsi bertanda waktu',
  'Segmentasi per subtopik',
  'Ekstraksi frame',
  '3 soal pilihan ganda per segmen + pembahasan',
  'Validasi struktur dan siap diperiksa',
];

const VideoUpload: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Dibuka dari chapter Materi Video: /course/:courseId/chapter/:chapterId/video/new (course & chapter terkunci).
  const routeParams = useParams<{ courseId?: string; chapterId?: string }>();
  const scoped = !!(routeParams.courseId && routeParams.chapterId);
  const initialCourseId = routeParams.courseId ?? searchParams.get('courseId') ?? '';
  const initialChapterId = routeParams.chapterId ?? searchParams.get('chapterId') ?? '';
  const backTo = scoped ? `/course/${initialCourseId}` : '/videos';

  const [courses, setCourses] = useState<CourseDto[]>([]);
  const [chapters, setChapters] = useState<ChapterDto[]>([]);

  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [durationFailed, setDurationFailed] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState<string>(initialCourseId);
  const [materialGroup, setMaterialGroup] = useState<MaterialGroup | ''>('');
  const [chapterId, setChapterId] = useState<string>(initialChapterId);
  // chapterId awal (dari alamat) dipakai sekali saat daftar chapter pertama kali dimuat.
  const presetChapterRef = useRef<string>(initialChapterId);
  const [permission, setPermission] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<UploadError | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    listAccessibleCourses()
      .then((list) => {
        setCourses(list);
        // Bila hanya satu course (mis. dosen pengampu), pilih otomatis.
        if (list.length === 1) setCourseId((prev) => prev || String(list[0].id));
      })
      .catch(() => setCourses([]));
  }, []);

  useEffect(() => {
    setChapterId('');
    if (!courseId) {
      setChapters([]);
      return;
    }
    let active = true;
    listChapters(courseId).then((list) => {
      if (!active) return;
      // ADR-0019: video hanya untuk chapter berjenis Materi Video.
      const videoChapters = list.filter((ch) => ch.type === 'VIDEO');
      setChapters(videoChapters);
      const preset = presetChapterRef.current;
      presetChapterRef.current = '';
      if (preset && videoChapters.some((ch) => String(ch.id) === preset)) setChapterId(preset);
      else if (videoChapters.length === 1) setChapterId(String(videoChapters[0].id));
    });
    return () => {
      active = false;
    };
  }, [courseId]);

  // Batalkan unggahan bila pengguna meninggalkan halaman.
  useEffect(() => () => abortRef.current?.abort(), []);

  // Baca durasi lewat elemen <video> tersembunyi.
  useEffect(() => {
    setDuration(null);
    setDurationFailed(false);
    if (!file) return;
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) setDuration(video.duration);
      else setDurationFailed(true);
      URL.revokeObjectURL(url);
    };
    video.onerror = () => {
      setDurationFailed(true);
      URL.revokeObjectURL(url);
    };
    video.src = url;
    return () => {
      video.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const pickFile = (f: File | undefined | null) => {
    setUploadError(null);
    if (!f) return;
    const ext = f.name.toLowerCase().split('.').pop();
    const typeOk = ext === 'mp4' && (f.type === '' || ACCEPTED_TYPES.includes(f.type));
    if (!typeOk) {
      setFile(null);
      setFileError('Format berkas tidak didukung. Pilih berkas MP4 (.mp4).');
      return;
    }
    if (f.size > MAX_UPLOAD_BYTES) {
      setFile(null);
      setFileError(
        `Ukuran berkas ${formatBytes(f.size)} melebihi batas ${MAX_UPLOAD_MB} MB.`,
      );
      return;
    }
    if (f.size === 0) {
      setFile(null);
      setFileError('Berkas kosong. Pilih berkas video lain.');
      return;
    }
    setFileError(null);
    setFile(f);
    if (!title.trim()) setTitle(f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (uploading) return;
    pickFile(e.dataTransfer.files?.[0]);
  };

  const clearFile = () => {
    setFile(null);
    setFileError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const canSubmit =
    !!file && !!title.trim() && !!courseId && !!materialGroup && permission && !uploading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !file || !materialGroup) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setUploading(true);
    setProgress(0);
    setUploadError(null);
    try {
      const res = await uploadVideo(
        {
          video: file,
          title: title.trim(),
          courseId,
          chapterId: chapterId || null,
          materialGroup,
          permissionConfirmed: permission,
        },
        { signal: controller.signal, onProgress: (p) => setProgress(p) },
      );
      // ADR-0019: status video berada di dalam course.
      navigate(videoPaths.status(res.video.courseId ?? courseId, res.video.id));
    } catch (err) {
      const friendly = friendlyUploadError(err);
      if (friendly) setUploadError(friendly);
      else setUploadError({ message: 'Unggahan dibatalkan. Video tidak disimpan.' });
    } finally {
      abortRef.current = null;
      setUploading(false);
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  return (
    <div className="mx-auto max-w-screen-2xl">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-title-md2 font-semibold text-black dark:text-white">
            Tambah Video
          </h2>
          <p className="mt-1 text-sm">
            Unggah rekaman kuliah. Sistem akan menyiapkan draf soal dan pembahasan
            untuk Anda periksa.
          </p>
        </div>
        <nav>
          {scoped ? (
            <ol className="flex flex-wrap items-center gap-2 text-sm">
              <li>
                <Link className="font-medium" to="/course">
                  Course /
                </Link>
              </li>
              <li>
                <Link className="font-medium" to={backTo}>
                  {courses.find((c) => String(c.id) === courseId)?.name ?? 'Course'} /
                </Link>
              </li>
              <li className="font-medium">
                {chapters.find((ch) => String(ch.id) === chapterId)?.name ?? 'Chapter'} /
              </li>
              <li className="font-medium text-primary">Tambah Video</li>
            </ol>
          ) : (
            <ol className="flex items-center gap-2 text-sm">
              <li>
                <Link className="font-medium" to="/videos">
                  Video Pembelajaran /
                </Link>
              </li>
              <li className="font-medium text-primary">Tambah Video</li>
            </ol>
          )}
        </nav>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="flex flex-col gap-6 xl:col-span-2">
          {/* Berkas */}
          <div className={`${cardClass} p-6`}>
            <h3 className="mb-4 font-semibold text-black dark:text-white">Berkas video</h3>
            {!file ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={onDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition ${
                  dragOver
                    ? 'border-primary bg-primary/5'
                    : 'border-stroke hover:border-primary dark:border-strokedark'
                }`}
              >
                <svg
                  className="mb-3 text-primary"
                  width="40"
                  height="40"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 16V4M12 4l-4 4M12 4l4 4" />
                  <path d="M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" />
                </svg>
                <p className="font-medium text-black dark:text-white">
                  Seret dan lepas berkas video di sini, atau{' '}
                  <span className="text-primary underline">pilih berkas</span>
                </p>
                <p className="mt-1 text-sm">
                  Format MP4 (video H.264, audio AAC), maksimal {MAX_UPLOAD_MB} MB.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-lg border border-stroke p-4 dark:border-strokedark sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="break-all font-medium text-black dark:text-white">{file.name}</p>
                  <p className="mt-1 text-sm">
                    {formatBytes(file.size)} ·{' '}
                    {duration !== null
                      ? `durasi ${formatDuration(duration)}`
                      : durationFailed
                        ? 'durasi tidak terbaca di peramban (akan diperiksa server)'
                        : 'membaca durasi…'}
                  </p>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={clearFile}
                    className="rounded border border-stroke py-1.5 px-4 text-sm font-medium hover:border-danger hover:text-danger dark:border-strokedark"
                  >
                    Ganti berkas
                  </button>
                )}
              </div>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,.mp4"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />
            {fileError && <p className="mt-3 text-sm text-danger">{fileError}</p>}
          </div>

          {/* Isian */}
          <div className={`${cardClass} p-6`}>
            <h3 className="mb-4 font-semibold text-black dark:text-white">Informasi unit</h3>
            <div className="flex flex-col gap-5">
              <div>
                <label htmlFor="title" className="mb-2 block text-black dark:text-white">
                  Judul unit <span className="text-danger">*</span>
                </label>
                <input
                  id="title"
                  type="text"
                  className={inputClass}
                  placeholder="Contoh: Modus Ponens dalam Sistem Hilbert"
                  value={title}
                  disabled={uploading}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                <div>
                  <label htmlFor="course" className="mb-2 block text-black dark:text-white">
                    Course <span className="text-danger">*</span>
                  </label>
                  <select
                    id="course"
                    className={inputClass}
                    value={courseId}
                    disabled={uploading || scoped}
                    onChange={(e) => setCourseId(e.target.value)}
                  >
                    <option value="">Pilih course</option>
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="group" className="mb-2 block text-black dark:text-white">
                    Kelompok materi <span className="text-danger">*</span>
                  </label>
                  <select
                    id="group"
                    className={inputClass}
                    value={materialGroup}
                    disabled={uploading}
                    onChange={(e) => setMaterialGroup(e.target.value as MaterialGroup | '')}
                  >
                    <option value="">Pilih kelompok materi</option>
                    {MATERIAL_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {MATERIAL_GROUP_LABELS[g]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="chapter" className="mb-2 block text-black dark:text-white">
                  Chapter tujuan <span className="text-sm text-bodydark2">(Materi Video)</span>
                </label>
                <select
                  id="chapter"
                  className={inputClass}
                  value={chapterId}
                  disabled={uploading || scoped || !courseId || chapters.length === 0}
                  onChange={(e) => setChapterId(e.target.value)}
                >
                  <option value="">
                    {!courseId
                      ? 'Pilih course terlebih dahulu'
                      : chapters.length === 0
                        ? 'Belum ada chapter Materi Video pada course ini'
                        : 'Belum ditentukan'}
                  </option>
                  {chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.name}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-bodydark2">
                  Hanya chapter berjenis Materi Video yang dapat dipilih. Chapter final dipilih saat soal diterbitkan.
                </p>
              </div>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-primary"
                  checked={permission}
                  disabled={uploading}
                  onChange={(e) => setPermission(e.target.checked)}
                />
                <span className="text-black dark:text-white">
                  Izin penggunaan rekaman sudah tercatat <span className="text-danger">*</span>
                  <span className="mt-0.5 block text-sm text-body dark:text-bodydark">
                    Saya memastikan izin dari pemilik/pengisi rekaman untuk penggunaan video ini
                    sudah tercatat.
                  </span>
                </span>
              </label>
            </div>
          </div>

          {/* Progres & aksi */}
          <div className={`${cardClass} p-6`}>
            {uploading && (
              <div className="mb-5">
                <div className="mb-2 flex justify-between text-sm">
                  <span className="font-medium text-black dark:text-white">
                    {progress < 100 ? 'Mengunggah…' : 'Menunggu konfirmasi server…'}
                  </span>
                  <span>{progress}%</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-stroke dark:bg-strokedark">
                  <div
                    className="h-2.5 rounded-full bg-primary transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}
            {uploadError && (
              <div className="mb-5 rounded-md border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
                {uploadError.message}
                {uploadError.existingVideoId && (
                  <>
                    {' '}
                    <Link
                      to={videoPaths.status(courseId, uploadError.existingVideoId)}
                      className="font-medium underline"
                    >
                      Lihat video yang sudah ada
                    </Link>
                  </>
                )}
              </div>
            )}
            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              {uploading ? (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="rounded-md border border-danger py-3 px-6 font-medium text-danger hover:bg-danger hover:text-white"
                >
                  Batalkan unggahan
                </button>
              ) : (
                <Link
                  to={backTo}
                  className="rounded-md border border-stroke py-3 px-6 text-center font-medium hover:shadow-1 dark:border-strokedark"
                >
                  Batal
                </Link>
              )}
              <button
                type="submit"
                disabled={!canSubmit}
                className="rounded-md bg-primary py-3 px-6 font-medium text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {uploading ? 'Memproses…' : 'Proses Video'}
              </button>
            </div>
            {!canSubmit && !uploading && (
              <p className="mt-3 text-right text-xs text-bodydark2">
                Lengkapi berkas, judul, course, kelompok materi, dan centang izin untuk
                melanjutkan.
              </p>
            )}
          </div>
        </div>

        {/* Panel informasi tahapan */}
        <div className="xl:col-span-1">
          <div className={`${cardClass} p-6`}>
            <h3 className="mb-1 font-semibold text-black dark:text-white">
              Yang terjadi setelah diunggah
            </h3>
            <p className="mb-4 text-sm">
              Video diproses otomatis di latar belakang. Anda boleh meninggalkan halaman
              status kapan saja.
            </p>
            <ol className="flex flex-col gap-3">
              {PIPELINE_STEPS.map((s, i) => (
                <li key={s} className="flex items-start gap-3">
                  <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {i + 1}
                  </span>
                  <span className="text-sm text-black dark:text-white">{s}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs text-bodydark2">
              Semua soal dan pembahasan berstatus draf sampai Anda periksa dan setujui.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
};

export default VideoUpload;
