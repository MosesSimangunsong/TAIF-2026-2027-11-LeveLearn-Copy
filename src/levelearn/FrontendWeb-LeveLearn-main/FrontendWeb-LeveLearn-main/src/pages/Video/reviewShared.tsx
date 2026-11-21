import React from 'react';
import {
  ExplanationVersionDto,
  OPTION_IDS,
  OptionId,
  QuestionVersionDto,
  REVIEW_STATUS_LABELS,
  ReviewChecklist,
  ReviewSegment,
  ReviewSlot,
  ReviewStatus,
  ReviewSummary,
  SLOT_STATUS_LABELS,
  SlotStatus,
} from '../../dto/VideoDto';

/** 327.4 -> "05:27", 3723 -> "1:02:03". */
export const formatClock = (sec?: number | null): string => {
  if (sec === null || sec === undefined || Number.isNaN(sec)) return '--:--';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

export const formatRange = (start: number, end: number): string =>
  `${formatClock(start)}–${formatClock(end)}`;

/** Opsi selain kunci, urut A–D. */
export const nonKeyOptions = (key: OptionId): OptionId[] => OPTION_IDS.filter((o) => o !== key);

// ---------------------------------------------------------------------------
// Ringkasan
// ---------------------------------------------------------------------------

/**
 * Hitung ulang ringkasan dari slot (rumus sama dengan ADR-0017 §5), dipakai
 * setelah mutasi agar tidak perlu memuat ulang halaman.
 */
export const computeSummary = (segments: ReviewSegment[]): ReviewSummary => {
  const s: ReviewSummary = {
    slotsTotal: 0,
    reviewable: 0,
    reviewed: 0,
    approved: 0,
    needsRevision: 0,
    rejected: 0,
    draft: 0,
    failedValidation: 0,
  };
  for (const seg of segments) {
    for (const slot of seg.slots) {
      s.slotsTotal += 1;
      if (slot.reviewable) s.reviewable += 1;
      if (slot.reviewStatus !== 'DRAFT') s.reviewed += 1;
      if (slot.reviewStatus === 'APPROVED') s.approved += 1;
      if (slot.reviewStatus === 'NEEDS_REVISION') s.needsRevision += 1;
      if (slot.reviewStatus === 'REJECTED') s.rejected += 1;
      if (slot.reviewStatus === 'DRAFT' && slot.reviewable) s.draft += 1;
      if (slot.status !== 'OK' && !slot.filledManually) s.failedValidation += 1;
    }
  }
  return s;
};

// ---------------------------------------------------------------------------
// Checklist kelayakan (Proposal Tabel 3.8)
// ---------------------------------------------------------------------------

export const CHECKLIST_ITEMS: { key: keyof ReviewChecklist; label: string; hint: string }[] = [
  { key: 'format', label: 'Format', hint: 'Satu stem, empat opsi A–D, satu kunci; notasi logika ditulis benar.' },
  { key: 'clarity', label: 'Kejelasan', hint: 'Stem dan opsi jelas, tidak ambigu, bahasa baku.' },
  {
    key: 'answerable',
    label: 'Keterjawaban & relevansi',
    hint: 'Dapat dijawab dari materi segmen dan relevan dengan konsep yang diajarkan.',
  },
  { key: 'key', label: 'Kunci', hint: 'Kunci jawaban benar dan didukung pembahasan.' },
  { key: 'distractors', label: 'Pengecoh', hint: 'Pengecoh masuk akal tetapi jelas salah, alasannya tepat.' },
  { key: 'unique', label: 'Keunikan', hint: 'Tidak menduplikasi soal lain pada video ini.' },
];

export const EMPTY_CHECKLIST: ReviewChecklist = {
  format: false,
  clarity: false,
  answerable: false,
  key: false,
  distractors: false,
  unique: false,
};

export const checklistComplete = (c: ReviewChecklist): boolean =>
  CHECKLIST_ITEMS.every((item) => c[item.key]);

// ---------------------------------------------------------------------------
// Validitas pembahasan (cermin aturan CANNOT_APPROVE di server)
// ---------------------------------------------------------------------------

export const explanationProblems = (
  question: QuestionVersionDto | null,
  explanation: ExplanationVersionDto | null,
): string[] => {
  const problems: string[] = [];
  if (!question) return ['Soal belum ada.'];
  if (!explanation) return ['Pembahasan belum ada.'];
  if (explanation.status !== 'ok') problems.push(`Status pembahasan "${explanation.status}", bukan "ok".`);
  const expected = nonKeyOptions(question.answerKey);
  const got = (explanation.distractorExplanations ?? []).map((d) => d.optionId).sort();
  if (got.length !== 3 || expected.some((o, i) => got[i] !== o)) {
    problems.push(
      `Alasan pengecoh harus untuk opsi ${expected.join(', ')} (kunci ${question.answerKey}).`,
    );
  } else if (explanation.distractorExplanations.some((d) => !d.reason?.trim())) {
    problems.push('Ada alasan pengecoh yang kosong.');
  }
  return problems;
};

// ---------------------------------------------------------------------------
// Label & chip
// ---------------------------------------------------------------------------

const REVIEW_STYLES: Record<ReviewStatus, string> = {
  DRAFT: 'bg-stroke text-body dark:bg-strokedark dark:text-bodydark',
  APPROVED: 'bg-success/10 text-success',
  NEEDS_REVISION: 'bg-warning/10 text-warning',
  REJECTED: 'bg-danger/10 text-danger',
};

export const ReviewBadge: React.FC<{ status: ReviewStatus }> = ({ status }) => (
  <span
    className={`inline-flex whitespace-nowrap rounded-full py-0.5 px-2.5 text-xs font-medium ${
      REVIEW_STYLES[status] ?? ''
    }`}
  >
    {REVIEW_STATUS_LABELS[status] ?? status}
  </span>
);

export const SlotStatusBadge: React.FC<{ status: SlotStatus; filledManually?: boolean }> = ({
  status,
  filledManually,
}) => (
  <span
    className={`inline-flex whitespace-nowrap rounded-full py-0.5 px-2.5 text-xs font-medium ${
      status === 'OK' ? 'bg-primary/10 text-primary' : 'bg-danger/10 text-danger'
    }`}
  >
    {SLOT_STATUS_LABELS[status] ?? status}
    {filledManually && ' · diisi manual'}
  </span>
);

export const Chip: React.FC<{ className?: string; children: React.ReactNode; title?: string }> = ({
  className = '',
  children,
  title,
}) => (
  <span
    title={title}
    className={`inline-flex items-center rounded-full border border-stroke py-0.5 px-2.5 text-xs font-medium dark:border-strokedark ${className}`}
  >
    {children}
  </span>
);

/** Label versi: "Versi 2 · direvisi dosen · keluaran mentah tersimpan". */
export const versionLabel = (
  v: { versionNo: number; source: string } | null,
  hasRaw: boolean,
): string => {
  if (!v) return '-';
  if (v.source === 'MODEL_RAW') return `Versi ${v.versionNo} · keluaran mentah model`;
  return hasRaw
    ? `Versi ${v.versionNo} · direvisi dosen · keluaran mentah tersimpan`
    : `Versi ${v.versionNo} · diisi manual dosen`;
};

/** Teks singkat stem untuk baris daftar. */
export const shortText = (text: string | null | undefined, max = 90): string => {
  if (!text) return '';
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** Ganti satu slot di dalam daftar segmen (imutabel). */
export const replaceSlot = (segments: ReviewSegment[], updated: ReviewSlot): ReviewSegment[] =>
  segments.map((seg) =>
    seg.slots.some((s) => s.id === updated.id)
      ? { ...seg, slots: seg.slots.map((s) => (s.id === updated.id ? updated : s)) }
      : seg,
  );
