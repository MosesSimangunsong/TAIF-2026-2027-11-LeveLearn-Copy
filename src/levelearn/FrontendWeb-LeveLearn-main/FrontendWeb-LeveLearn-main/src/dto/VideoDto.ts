// Tipe data API video untuk dosen/admin.
// Mengikuti kontrak ADR-0017 (docs/adr/0017-kontrak-api-backend-worker.md) v0.1, v0.2 (§5 review),
// dan v0.3 (§7 proses ulang, sumber segmen, terbitkan).

export type VideoStatus =
  | 'UPLOADED'
  | 'PROCESSING'
  | 'READY_FOR_REVIEW'
  | 'FAILED'
  | 'PUBLISHED';

export type JobStage =
  | 'QUEUED'
  | 'TRANSCRIBING'
  | 'SEGMENTING'
  | 'EXTRACTING_FRAMES'
  | 'GENERATING'
  | 'VALIDATING'
  | 'DONE'
  | 'FAILED';

export type MaterialGroup =
  | 'FORMULA_INTERPRETASI'
  | 'EKUIVALENSI_TABLEAUX'
  | 'DEDUKSI_GENTZEN'
  | 'DEDUKSI_HILBERT'
  | 'RESOLUSI'
  | 'BDD';

export type SegmentStatus = 'PENDING' | 'GENERATED' | 'FAILED';

export type StepState = 'done' | 'running' | 'waiting' | 'failed';

export const VIDEO_STATUSES: VideoStatus[] = [
  'UPLOADED',
  'PROCESSING',
  'READY_FOR_REVIEW',
  'FAILED',
  'PUBLISHED',
];

export const VIDEO_STATUS_LABELS: Record<VideoStatus, string> = {
  UPLOADED: 'Diunggah',
  PROCESSING: 'Sedang disiapkan',
  READY_FOR_REVIEW: 'Siap diperiksa',
  FAILED: 'Gagal disiapkan',
  PUBLISHED: 'Diterbitkan',
};

export const MATERIAL_GROUPS: MaterialGroup[] = [
  'FORMULA_INTERPRETASI',
  'EKUIVALENSI_TABLEAUX',
  'DEDUKSI_GENTZEN',
  'DEDUKSI_HILBERT',
  'RESOLUSI',
  'BDD',
];

export const MATERIAL_GROUP_LABELS: Record<MaterialGroup, string> = {
  FORMULA_INTERPRETASI: 'Formula dan interpretasi',
  EKUIVALENSI_TABLEAUX: 'Ekuivalensi dan semantic tableaux',
  DEDUKSI_GENTZEN: 'Deduksi Gentzen',
  DEDUKSI_HILBERT: 'Deduksi Hilbert',
  RESOLUSI: 'Resolusi proposisi',
  BDD: 'Binary Decision Diagram',
};

export const JOB_STAGE_LABELS: Record<JobStage, string> = {
  QUEUED: 'Antrean',
  TRANSCRIBING: 'Transkripsi',
  SEGMENTING: 'Segmentasi',
  EXTRACTING_FRAMES: 'Ekstraksi frame',
  GENERATING: 'Pembangkitan soal & pembahasan',
  VALIDATING: 'Validasi struktur',
  DONE: 'Selesai',
  FAILED: 'Gagal',
};

export const SEGMENT_STATUS_LABELS: Record<SegmentStatus, string> = {
  PENDING: 'Menunggu',
  GENERATED: 'Selesai',
  FAILED: 'Gagal',
};

/** Status yang masih berjalan (perlu polling). */
export const IN_PROGRESS_STATUSES: VideoStatus[] = ['UPLOADED', 'PROCESSING'];

export interface UserRef {
  id: number;
  name: string;
}

export interface VideoSummary {
  id: number;
  title: string;
  originalFileName: string;
  materialGroup: MaterialGroup;
  courseId: number;
  chapterId: number | null;
  durationSec: number | null;
  sizeBytes: number | null;
  status: VideoStatus;
  segmentCount: number;
  slotCount: number;
  okSlotCount: number;
  reviewedCount: number;
  uploadedBy: UserRef | null;
  createdAt: string;
  updatedAt: string;
}

export interface VideoStats {
  total: number;
  published: number;
  readyForReview: number;
  processing: number;
  failed: number;
}

export interface VideoListResponse {
  items: VideoSummary[];
  stats: VideoStats;
}

export interface VideoListParams {
  courseId?: number | string;
  status?: VideoStatus | '';
  materialGroup?: MaterialGroup | '';
  q?: string;
}

export interface JobInfo {
  id: number;
  stage: JobStage;
  progress: number | null;
  attempt: number;
  failedStage: JobStage | null;
  errorMessage: string | null;
  queuedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  heartbeatAt: string | null;
  /** v0.3: cakupan job (bisa tidak dikirim oleh endpoint lama). */
  scope?: ReprocessScope;
  segmentId?: number | null;
}

export interface SegmentInfo {
  id: number;
  index: number;
  startSec: number;
  endSec: number;
  status: SegmentStatus;
  okSlots: number;
  failedSlots: number;
}

export interface VideoDetail extends VideoSummary {
  job: JobInfo | null;
  segments: SegmentInfo[];
}

export interface StatusStep {
  key: string;
  label: string;
  state: StepState;
}

export interface StatusCounts {
  segments: number;
  segmentsDone: number;
  slotsTotal: number;
  slotsOk: number;
  slotsFailed: number;
}

export interface StatusResponse {
  videoId: number;
  videoStatus: VideoStatus;
  job: JobInfo | null;
  steps: StatusStep[];
  counts: StatusCounts;
  segments: SegmentInfo[];
}

export interface UploadVideoPayload {
  video: File;
  title: string;
  courseId: number | string;
  chapterId?: number | string | null;
  materialGroup: MaterialGroup;
  permissionConfirmed: boolean;
}

export interface UploadVideoResponse {
  video: VideoSummary;
  job: { id: number; stage: JobStage };
}

/** Bentuk respons galat menurut kontrak. */
export interface ApiErrorBody {
  message?: string;
  code?: string;
  existingVideoId?: number;
  detail?: unknown;
  /** 422 VALIDATION: pesan galat per isian. */
  fields?: Record<string, string>;
  /** 422 DISTRACTOR_MISMATCH: opsi pengecoh yang diharapkan. */
  expected?: string[];
  /** 422 CANNOT_APPROVE: alasan tidak bisa disetujui. */
  reasons?: string[];
}

// ---------------------------------------------------------------------------
// Review dosen (ADR-0017 §5, v0.2 — LV-019/LV-020/LV-021)
// ---------------------------------------------------------------------------

export type SlotStatus =
  | 'OK'
  | 'GENERATION_FAILED'
  | 'INVALID_STRUCTURE'
  | 'INSUFFICIENT_CONTEXT'
  | 'DUPLICATE';

export type ReviewStatus = 'DRAFT' | 'APPROVED' | 'NEEDS_REVISION' | 'REJECTED';

export type VersionSource = 'MODEL_RAW' | 'INSTRUCTOR_EDIT';

export type CognitiveTarget = 'MEMAHAMI' | 'MENERAPKAN' | 'MENGANALISIS';

export type OptionId = 'A' | 'B' | 'C' | 'D';

export const OPTION_IDS: OptionId[] = ['A', 'B', 'C', 'D'];

/** Keputusan yang dikirim ke server. */
export type ReviewDecisionAction = 'APPROVE' | 'NEEDS_REVISION' | 'REJECT';

/** Keputusan yang tersimpan (sama dengan ReviewStatus selain DRAFT). */
export type ReviewDecisionValue = 'APPROVED' | 'NEEDS_REVISION' | 'REJECTED';

export const SLOT_STATUS_LABELS: Record<SlotStatus, string> = {
  OK: 'Lolos validasi',
  GENERATION_FAILED: 'Gagal dibangkitkan',
  INVALID_STRUCTURE: 'Struktur tidak valid',
  INSUFFICIENT_CONTEXT: 'Konteks tidak cukup',
  DUPLICATE: 'Duplikat',
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  DRAFT: 'Belum diperiksa',
  APPROVED: 'Disetujui',
  NEEDS_REVISION: 'Perlu revisi',
  REJECTED: 'Ditolak',
};

export const COGNITIVE_TARGETS: CognitiveTarget[] = ['MEMAHAMI', 'MENERAPKAN', 'MENGANALISIS'];

export const COGNITIVE_TARGET_LABELS: Record<CognitiveTarget, string> = {
  MEMAHAMI: 'Memahami konsep',
  MENERAPKAN: 'Menerapkan aturan',
  MENGANALISIS: 'Menganalisis pembuktian',
};

export type OptionMap = Record<OptionId, string>;

export interface QuestionVersionDto {
  id: number;
  versionNo: number;
  source: VersionSource;
  stimulus: string | null;
  stem: string;
  options: OptionMap;
  answerKey: OptionId;
  concept: string | null;
  cognitiveTarget: CognitiveTarget | null;
  evidenceIds: string[];
  editedBy: UserRef | null;
  createdAt: string;
}

export interface ExplanationStep {
  order: number;
  statement: string;
}

export interface DistractorExplanation {
  optionId: OptionId;
  reason: string;
}

export interface ExplanationVersionDto {
  id: number;
  versionNo: number;
  source: VersionSource;
  status: string;
  principle: string;
  steps: ExplanationStep[];
  conclusion: string;
  distractorExplanations: DistractorExplanation[];
  evidenceIds: string[];
  wordCount: number;
  overLimit: boolean;
  editedBy: UserRef | null;
  createdAt: string;
}

export interface SlotReference {
  videoId: number;
  segmentId: number;
  segmentIndex: number;
  startSec: number;
  endSec: number;
}

export interface SlotDecisionInfo {
  decision: ReviewDecisionValue;
  reason: string | null;
  reviewer: UserRef | null;
  createdAt: string;
}

export interface ReviewSlot {
  id: number;
  slotIndex: number;
  status: SlotStatus;
  failureReason: string | null;
  reviewStatus: ReviewStatus;
  filledManually: boolean;
  reviewable: boolean;
  question: QuestionVersionDto | null;
  explanation: ExplanationVersionDto | null;
  reference: SlotReference;
  lastDecision: SlotDecisionInfo | null;
}

export interface ReviewSegment {
  id: number;
  index: number;
  startSec: number;
  endSec: number;
  topic: string | null;
  status: SegmentStatus;
  slots: ReviewSlot[];
}

export interface ReviewSummary {
  slotsTotal: number;
  reviewable: number;
  reviewed: number;
  approved: number;
  needsRevision: number;
  rejected: number;
  draft: number;
  failedValidation: number;
}

export interface ReviewVideoInfo {
  id: number;
  title: string;
  durationSec: number | null;
  status: VideoStatus;
  materialGroup: MaterialGroup;
  courseId: number;
  chapterId: number | null;
}

export interface ReviewResponse {
  video: ReviewVideoInfo;
  aeWordLimit: number;
  summary: ReviewSummary;
  segments: ReviewSegment[];
}

export interface ExplanationVersionWithRaw extends ExplanationVersionDto {
  rawResponse: string | null;
}

export interface ReviewRecordDto {
  id: number;
  decision: ReviewDecisionValue;
  reason: string | null;
  reviewer: UserRef | null;
  questionVersionId: number | null;
  explanationVersionId: number | null;
  createdAt: string;
}

export interface SlotHistoryResponse {
  slot: ReviewSlot;
  qgRawResponse: string | null;
  questionVersions: QuestionVersionDto[];
  explanationVersions: ExplanationVersionWithRaw[];
  decisions: ReviewRecordDto[];
}

export interface UpdateQuestionPayload {
  stimulus: string | null;
  stem: string;
  options: OptionMap;
  answerKey: OptionId;
  concept: string | null;
  cognitiveTarget: CognitiveTarget | null;
}

export interface UpdateExplanationPayload {
  principle: string;
  steps: ExplanationStep[];
  conclusion: string;
  distractorExplanations: DistractorExplanation[];
}

/** Checklist kelayakan (Proposal Tabel 3.8). */
export interface ReviewChecklist {
  format: boolean;
  clarity: boolean;
  answerable: boolean;
  key: boolean;
  distractors: boolean;
  unique: boolean;
}

export interface DecisionPayload {
  decision: ReviewDecisionAction;
  reason?: string;
  /** Opsional; tampilan review tidak lagi memakai checklist (2026-11-21). */
  checklist?: ReviewChecklist;
  /** Lama pemeriksaan slot (detik), sejak detail dibuka sampai keputusan (ADR-0017 §9). */
  reviewDurationSec?: number;
}

// ---------------------------------------------------------------------------
// Proses ulang, sumber segmen, dan terbitkan (ADR-0017 §7, v0.3 — LV-018/LV-022/LV-024/LV-025)
// ---------------------------------------------------------------------------

export type ReprocessScope = 'ALL' | 'SEGMENT';

export interface ReprocessPayload {
  scope: ReprocessScope;
  /** Wajib bila scope = SEGMENT. */
  segmentId?: number;
}

export interface ReprocessResponse {
  job: { id: number; stage: JobStage; scope: ReprocessScope; segmentId: number | null };
}

/** Tahap job yang sudah berakhir (bukan job aktif). */
export const FINISHED_JOB_STAGES: JobStage[] = ['DONE', 'FAILED'];

export const REPROCESS_SCOPE_LABELS: Record<ReprocessScope, string> = {
  ALL: 'Seluruh video',
  SEGMENT: 'Satu segmen',
};

export interface JobHistoryItem {
  id: number;
  scope: ReprocessScope;
  segmentId: number | null;
  stage: JobStage;
  attempt: number;
  failedStage: JobStage | null;
  errorMessage: string | null;
  queuedAt: string | null;
  finishedAt: string | null;
}

export interface JobListResponse {
  items: JobHistoryItem[];
}

export interface TranscriptChunk {
  code: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SegmentFrame {
  id: number;
  code: string;
  tAbsSec: number;
  width: number | null;
  height: number | null;
}

export interface SegmentSourceResponse {
  segment: { id: number; index: number; startSec: number; endSec: number; generation: number };
  chunks: TranscriptChunk[];
  frames: SegmentFrame[];
}

export type PublishWarningCode =
  | 'UNREVIEWED'
  | 'NEEDS_REVISION'
  | 'OVER_WORD_LIMIT'
  | 'JOB_ACTIVE'
  | 'NO_CHAPTER';

export interface PublishWarning {
  code: PublishWarningCode | string;
  message: string;
}

export interface PublishPreviewItem {
  slotId: number;
  segmentIndex: number;
  slotIndex: number;
  stem: string;
  questionVersionId: number;
  explanationVersionId: number | null;
}

export interface PublishPreviewCounts {
  reviewable: number;
  approved: number;
  needsRevision: number;
  rejected: number;
  draft: number;
}

export interface CurrentPublicationInfo {
  id: number;
  chapterId: number;
  itemCount: number;
  publishedAt: string;
  publishedBy: UserRef | null;
}

export interface PublishPreviewResponse {
  counts: PublishPreviewCounts;
  items: PublishPreviewItem[];
  warnings: PublishWarning[];
  chapters: { id: number; name: string }[];
  defaultChapterId: number | null;
  currentPublication: CurrentPublicationInfo | null;
  changedSinceLastPublication: boolean;
}

export interface PublicationItemDto {
  slotId: number;
  segmentId: number;
  segmentIndex: number;
  slotIndex: number;
  questionVersionId: number;
  explanationVersionId: number | null;
}

export interface PublicationDto {
  id: number;
  videoId: number;
  chapterId: number;
  itemCount: number;
  items: PublicationItemDto[];
  publishedBy: UserRef | null;
  publishedAt: string;
}

export interface PublishResult {
  publication: PublicationDto;
  /** true bila server mengembalikan 201 (publikasi baru); false untuk 200 (idempoten). */
  created: boolean;
}

export interface PublicationListResponse {
  items: PublicationDto[];
}
