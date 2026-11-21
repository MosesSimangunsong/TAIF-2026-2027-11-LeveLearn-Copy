import axios, { AxiosError, AxiosProgressEvent } from 'axios';
import Swal from 'sweetalert2';
import api, { API_BASE_URL } from './api';
import { CourseDto } from '../dto/CourseDto';
import { ChapterDto } from '../dto/ChapterDto';
import { UserDto } from '../dto/UserDto';
import {
  ApiErrorBody,
  DecisionPayload,
  JobListResponse,
  PublicationListResponse,
  PublishPreviewResponse,
  PublishResult,
  PublicationDto,
  ReprocessPayload,
  ReprocessResponse,
  SegmentSourceResponse,
  ReviewResponse,
  ReviewSlot,
  SlotHistoryResponse,
  StatusResponse,
  UpdateExplanationPayload,
  UpdateQuestionPayload,
  UploadVideoPayload,
  UploadVideoResponse,
  VideoDetail,
  VideoListParams,
  VideoListResponse,
} from '../dto/VideoDto';

/** Base URL yang selalu diakhiri "/". */
const BASE_URL = API_BASE_URL.endsWith('/') ? API_BASE_URL : `${API_BASE_URL}/`;

const getToken = (): string | null => localStorage.getItem('token');

/**
 * Instance axios khusus endpoint video. Endpoint ini mewajibkan
 * `Authorization: Bearer <JWT>` (ADR-0017 §3).
 */
const videoHttp = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  headers: { Accept: 'application/json' },
});

videoHttp.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let sessionAlertShown = false;

/** Tampilkan pesan sesi berakhir sekali saja, lalu arahkan ke halaman masuk. */
export const handleSessionExpired = () => {
  if (sessionAlertShown) return;
  sessionAlertShown = true;
  Swal.fire({
    icon: 'warning',
    title: 'Sesi berakhir',
    text: 'Sesi Anda sudah berakhir atau token tidak valid. Silakan masuk kembali.',
    confirmButtonText: 'Masuk kembali',
    allowOutsideClick: false,
  }).then(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionAlertShown = false;
    window.location.href = '/login';
  });
};

videoHttp.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      handleSessionExpired();
    }
    return Promise.reject(error);
  },
);

// ---------------------------------------------------------------------------
// Endpoint video (ADR-0017 §3)
// ---------------------------------------------------------------------------

export const listVideos = async (
  params: VideoListParams = {},
): Promise<VideoListResponse> => {
  const query: Record<string, string> = {};
  if (params.courseId !== undefined && params.courseId !== '')
    query.courseId = String(params.courseId);
  if (params.status) query.status = params.status;
  if (params.materialGroup) query.materialGroup = params.materialGroup;
  if (params.q && params.q.trim()) query.q = params.q.trim();
  const res = await videoHttp.get<VideoListResponse>('videos', { params: query });
  return res.data;
};

export const getVideo = async (id: number | string): Promise<VideoDetail> => {
  const res = await videoHttp.get<VideoDetail>(`videos/${id}`);
  return res.data;
};

export const getVideoStatus = async (
  id: number | string,
): Promise<StatusResponse> => {
  const res = await videoHttp.get<StatusResponse>(`videos/${id}/status`);
  return res.data;
};

export const deleteVideo = async (id: number | string): Promise<void> => {
  await videoHttp.delete(`videos/${id}`);
};

export interface UploadOptions {
  onProgress?: (percent: number, loaded: number, total?: number) => void;
  signal?: AbortSignal;
}

export const uploadVideo = async (
  payload: UploadVideoPayload,
  options: UploadOptions = {},
): Promise<UploadVideoResponse> => {
  const form = new FormData();
  form.append('video', payload.video);
  form.append('title', payload.title);
  form.append('courseId', String(payload.courseId));
  if (payload.chapterId !== undefined && payload.chapterId !== null && payload.chapterId !== '')
    form.append('chapterId', String(payload.chapterId));
  form.append('materialGroup', payload.materialGroup);
  form.append('permissionConfirmed', payload.permissionConfirmed ? 'true' : 'false');

  const res = await videoHttp.post<UploadVideoResponse>('videos', form, {
    timeout: 0, // berkas besar: jangan batasi waktu unggah
    signal: options.signal,
    onUploadProgress: (e: AxiosProgressEvent) => {
      if (!options.onProgress) return;
      const total = e.total ?? payload.video.size;
      const percent = total ? Math.min(100, Math.round((e.loaded / total) * 100)) : 0;
      options.onProgress(percent, e.loaded, total);
    },
  });
  return res.data;
};

/**
 * URL stream untuk elemen <video>. Elemen <video> tidak bisa mengirim header,
 * sehingga token dikirim lewat query `?token=` (khusus endpoint stream).
 */
export const streamUrl = (id: number | string): string => {
  const token = getToken() ?? '';
  return `${BASE_URL}videos/${id}/stream?token=${encodeURIComponent(token)}`;
};

// ---------------------------------------------------------------------------
// Review dosen (ADR-0017 §5, v0.2)
// ---------------------------------------------------------------------------

export const getReview = async (videoId: number | string): Promise<ReviewResponse> => {
  const res = await videoHttp.get<ReviewResponse>(`videos/${videoId}/review`);
  return res.data;
};

export const getSlotHistory = async (
  slotId: number | string,
): Promise<SlotHistoryResponse> => {
  const res = await videoHttp.get<SlotHistoryResponse>(`slots/${slotId}/history`);
  return res.data;
};

/** Selalu membuat versi soal baru (INSTRUCTOR_EDIT). Respons: Slot terbaru. */
export const updateQuestion = async (
  slotId: number | string,
  payload: UpdateQuestionPayload,
): Promise<ReviewSlot> => {
  const res = await videoHttp.put<ReviewSlot>(`slots/${slotId}/question`, payload);
  return res.data;
};

/** Selalu membuat versi pembahasan baru (INSTRUCTOR_EDIT). Respons: Slot terbaru. */
export const updateExplanation = async (
  slotId: number | string,
  payload: UpdateExplanationPayload,
): Promise<ReviewSlot> => {
  const res = await videoHttp.put<ReviewSlot>(`slots/${slotId}/explanation`, payload);
  return res.data;
};

export const postDecision = async (
  slotId: number | string,
  payload: DecisionPayload,
): Promise<ReviewSlot> => {
  const res = await videoHttp.post<ReviewSlot>(`slots/${slotId}/decision`, payload);
  return res.data;
};

/** URL frame untuk <img> (token lewat `?token=`, ADR-0017 §5). */
export const frameUrl = (videoId: number | string, frameId: number | string): string => {
  const token = getToken() ?? '';
  return `${BASE_URL}videos/${videoId}/frames/${frameId}?token=${encodeURIComponent(token)}`;
};

// ---------------------------------------------------------------------------
// Proses ulang, sumber segmen, terbitkan (ADR-0017 §7, v0.3)
// ---------------------------------------------------------------------------

/** `202` → job baru. Galat: `409 JOB_ACTIVE`, `404` (segmen tidak aktif). */
export const reprocessVideo = async (
  videoId: number | string,
  payload: ReprocessPayload,
): Promise<ReprocessResponse> => {
  const body =
    payload.scope === 'SEGMENT'
      ? { scope: 'SEGMENT', segmentId: payload.segmentId }
      : { scope: 'ALL' };
  const res = await videoHttp.post<ReprocessResponse>(`videos/${videoId}/reprocess`, body);
  return res.data;
};

/** Riwayat job video, terbaru lebih dulu. */
export const listJobs = async (videoId: number | string): Promise<JobListResponse> => {
  const res = await videoHttp.get<JobListResponse>(`videos/${videoId}/jobs`);
  return { items: Array.isArray(res.data?.items) ? res.data.items : [] };
};

/** Transkrip ASR mentah dan frame satu segmen aktif (LV-022). */
export const getSegmentSource = async (
  videoId: number | string,
  segmentId: number | string,
): Promise<SegmentSourceResponse> => {
  const res = await videoHttp.get<SegmentSourceResponse>(
    `videos/${videoId}/segments/${segmentId}/source`,
  );
  return res.data;
};

export const getPublishPreview = async (
  videoId: number | string,
): Promise<PublishPreviewResponse> => {
  const res = await videoHttp.get<PublishPreviewResponse>(`videos/${videoId}/publish-preview`);
  return res.data;
};

/**
 * `201` → publikasi baru; `200` → idempoten (tidak ada perubahan sejak publikasi terakhir).
 * Galat: `422 NOTHING_TO_PUBLISH`, `422 VALIDATION` (fields.chapterId), `409 JOB_ACTIVE`.
 */
export const publishVideo = async (
  videoId: number | string,
  chapterId: number,
): Promise<PublishResult> => {
  const res = await videoHttp.post<{ publication: PublicationDto }>(`videos/${videoId}/publish`, {
    chapterId,
  });
  return { publication: res.data.publication, created: res.status === 201 };
};

/** Riwayat publikasi, terbaru lebih dulu. */
export const listPublications = async (
  videoId: number | string,
): Promise<PublicationListResponse> => {
  const res = await videoHttp.get<PublicationListResponse>(`videos/${videoId}/publications`);
  return { items: Array.isArray(res.data?.items) ? res.data.items : [] };
};

// ---------------------------------------------------------------------------
// Data pendukung (endpoint lama LeveLearn)
// ---------------------------------------------------------------------------

/**
 * Daftar course yang boleh dipakai pengguna. Logika sama dengan halaman Course:
 * dosen hanya melihat course yang ia ampu (`instructorCourses`).
 */
export const listAccessibleCourses = async (): Promise<CourseDto[]> => {
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const res = await api.get<CourseDto[]>('course');
  let courses = res.data ?? [];
  if (user?.role === 'INSTRUCTOR' && user?.id) {
    try {
      const userRes = await api.get<UserDto>(`/user/${user.id}`);
      const owned = userRes.data?.instructorCourses;
      if (owned) courses = courses.filter((c) => c.id === owned);
    } catch {
      // biarkan daftar penuh bila data pengguna gagal dimuat
    }
  }
  return courses;
};

/** Chapter milik course. Mengembalikan [] bila tidak ada atau gagal dimuat. */
export const listChapters = async (
  courseId: number | string,
): Promise<ChapterDto[]> => {
  try {
    const res = await api.get<ChapterDto[]>(`course/${courseId}/chapters`);
    return Array.isArray(res.data) ? res.data : [];
  } catch {
    return [];
  }
};

// ---------------------------------------------------------------------------
// Penanganan galat
// ---------------------------------------------------------------------------

export interface ApiErrorInfo {
  status?: number;
  code?: string;
  message: string;
  existingVideoId?: number;
  /** 422 VALIDATION: pesan per isian. */
  fields?: Record<string, string>;
  /** 422 DISTRACTOR_MISMATCH: opsi pengecoh yang diharapkan. */
  expected?: string[];
  /** 422 CANNOT_APPROVE: alasan. */
  reasons?: string[];
  canceled: boolean;
}

export const parseApiError = (err: unknown): ApiErrorInfo => {
  if (axios.isCancel(err) || (err as AxiosError)?.code === 'ERR_CANCELED') {
    return { canceled: true, message: 'Dibatalkan.' };
  }
  if (axios.isAxiosError(err)) {
    const status = err.response?.status;
    const body = (err.response?.data ?? {}) as ApiErrorBody;
    if (!err.response) {
      return {
        canceled: false,
        message: 'Tidak dapat terhubung ke server. Periksa koneksi atau coba lagi nanti.',
      };
    }
    if (status === 401) {
      return {
        status,
        code: body.code,
        canceled: false,
        message: 'Sesi Anda sudah berakhir. Silakan masuk kembali.',
      };
    }
    if (status === 403) {
      return {
        status,
        code: body.code,
        canceled: false,
        message: 'Anda tidak memiliki akses. Fitur ini hanya untuk dosen dan admin.',
      };
    }
    return {
      status,
      code: body.code,
      existingVideoId: body.existingVideoId,
      fields: body.fields,
      expected: body.expected,
      reasons: body.reasons,
      canceled: false,
      message: body.message || `Terjadi kesalahan pada server (${status}).`,
    };
  }
  return { canceled: false, message: 'Terjadi kesalahan yang tidak diketahui.' };
};
