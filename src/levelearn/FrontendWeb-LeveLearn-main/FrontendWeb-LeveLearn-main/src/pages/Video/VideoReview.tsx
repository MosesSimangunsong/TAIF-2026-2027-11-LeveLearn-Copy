import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  getReview,
  getSlotHistory,
  listJobs,
  parseApiError,
  postDecision,
  reprocessVideo,
  streamUrl,
} from '../../api/videoApi';
import {
  COGNITIVE_TARGET_LABELS,
  JOB_STAGE_LABELS,
  JobHistoryItem,
  PublishResult,
  MATERIAL_GROUP_LABELS,
  OPTION_IDS,
  REVIEW_STATUS_LABELS,
  ReviewDecisionAction,
  ReviewResponse,
  ReviewSegment,
  ReviewSlot,
  SLOT_STATUS_LABELS,
  SlotHistoryResponse,
} from '../../dto/VideoDto';
import SlotEditor from './SlotEditor';
import SegmentSourcePanel, { EvidenceHighlight } from './SegmentSourcePanel';
import PublishDialog from './PublishDialog';
import {
  POLL_MS,
  PublicationHistory,
  confirmReprocessAll,
  confirmReprocessSegment,
  findActiveJob,
  jobErrorMessage,
  toast,
} from './processShared';
import {
  Chip,
  ReviewBadge,
  SlotStatusBadge,
  computeSummary,
  explanationProblems,
  formatRange,
  replaceSlot,
  shortText,
  versionLabel,
} from './reviewShared';
import { CourseCrumb, StatusBadge, cardClass, formatDateTime, videoPaths } from './shared';

const SOURCE_LABELS: Record<string, string> = {
  MODEL_RAW: 'Keluaran mentah model',
  INSTRUCTOR_EDIT: 'Suntingan dosen',
};

const DECISION_ACTION_LABEL: Record<ReviewDecisionAction, string> = {
  APPROVE: 'Setujui',
  NEEDS_REVISION: 'Perlu revisi',
  REJECT: 'Tolak',
};

// ---------------------------------------------------------------------------
// Detail slot
// ---------------------------------------------------------------------------

interface SlotDetailProps {
  slot: ReviewSlot;
  wordLimit: number;
  onSeek: (sec: number) => void;
  onEdit: () => void;
  onHistory: () => void;
  onDecided: (slot: ReviewSlot) => void;
  /** Segmen sedang dibangkitkan ulang: sunting dan keputusan dikunci. */
  locked: boolean;
  /** Buka tab Segmen & Transkrip dengan bukti soal ini disorot. */
  onShowEvidence: () => void;
  /** Server menolak karena job aktif (409 VIDEO_NOT_READY / JOB_ACTIVE). */
  onConflict: () => void;
}

const SlotDetail: React.FC<SlotDetailProps> = ({
  slot,
  wordLimit,
  onSeek,
  onEdit,
  onHistory,
  onDecided,
  locked,
  onShowEvidence,
  onConflict,
}) => {
  const [busy, setBusy] = useState<ReviewDecisionAction | null>(null);
  const [serverReasons, setServerReasons] = useState<string[] | null>(null);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  // Waktu detail slot mulai dibuka, untuk mencatat lama pemeriksaan (LV-027).
  const openedAtRef = useRef<number>(Date.now());
  useEffect(() => {
    openedAtRef.current = Date.now();
  }, [slot.id]);

  const q = slot.question;
  const e = slot.explanation;
  const hasRaw = !slot.filledManually;
  const problems = explanationProblems(q, e);
  // Keputusan cukup Tolak / Perlu revisi / Setujui; checklist kelayakan tidak dipakai (2026-11-21).
  const approveBlockers = [
    ...(!slot.reviewable ? ['Slot belum dapat diperiksa (gagal validasi dan belum diisi manual).'] : []),
    ...problems,
  ];
  const canApprove = approveBlockers.length === 0;
  const overLimit = e ? e.overLimit || e.wordCount > wordLimit : false;
  const ref = slot.reference;

  const decide = async (decision: ReviewDecisionAction) => {
    setServerReasons(null);
    setDecisionError(null);
    let reason: string | undefined;
    if (decision !== 'APPROVE') {
      const res = await Swal.fire({
        title: decision === 'REJECT' ? 'Tolak soal' : 'Minta revisi',
        input: 'textarea',
        inputLabel: 'Alasan (wajib)',
        inputPlaceholder:
          decision === 'REJECT'
            ? 'Mengapa soal ini ditolak?'
            : 'Bagian mana yang perlu direvisi?',
        showCancelButton: true,
        confirmButtonText: DECISION_ACTION_LABEL[decision],
        cancelButtonText: 'Batal',
        confirmButtonColor: decision === 'REJECT' ? '#D34053' : '#FFA70B',
        inputValidator: (v) => (!v || !v.trim() ? 'Alasan wajib diisi.' : undefined),
      });
      if (!res.isConfirmed) return;
      reason = String(res.value).trim();
    }
    setBusy(decision);
    try {
      const reviewDurationSec = Math.min(
        86400,
        Math.max(0, Math.round((Date.now() - openedAtRef.current) / 1000)),
      );
      const updated = await postDecision(slot.id, { decision, reason, reviewDurationSec });
      openedAtRef.current = Date.now();
      onDecided(updated);
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Keputusan disimpan: ${REVIEW_STATUS_LABELS[updated.reviewStatus] ?? updated.reviewStatus}`,
        showConfirmButton: false,
        timer: 2500,
      });
    } catch (err) {
      const info = parseApiError(err);
      if (info.code === 'CANNOT_APPROVE') {
        setServerReasons(info.reasons?.length ? info.reasons : [info.message]);
      } else if (info.code === 'VIDEO_NOT_READY' || info.code === 'JOB_ACTIVE') {
        setDecisionError(jobErrorMessage(info));
        onConflict();
      } else {
        setDecisionError(info.message);
      }
    } finally {
      setBusy(null);
    }
  };

  const evidence = Array.from(new Set([...(q?.evidenceIds ?? []), ...(e?.evidenceIds ?? [])]));

  const sortedSteps = [...(e?.steps ?? [])].sort((a, b) => a.order - b.order);
  const sortedDistractors = [...(e?.distractorExplanations ?? [])].sort((a, b) =>
    a.optionId.localeCompare(b.optionId),
  );

  return (
    <div className="flex flex-col gap-5">
      {locked && (
        <p className="rounded border border-warning/40 bg-warning/5 px-3 py-2 text-sm text-warning">
          Segmen ini sedang dibangkitkan ulang. Soal tidak dapat disunting atau diputuskan sampai
          prosesnya selesai.
        </p>
      )}
      {/* Chip */}
      <div className="flex flex-wrap gap-2">
        {q?.cognitiveTarget && (
          <Chip className="text-primary">
            {COGNITIVE_TARGET_LABELS[q.cognitiveTarget] ?? q.cognitiveTarget}
          </Chip>
        )}
        <SlotStatusBadge status={slot.status} filledManually={slot.filledManually} />
        <Chip title="Versi soal">{versionLabel(q, hasRaw)}</Chip>
        {e && q && (e.versionNo !== q.versionNo || e.source !== q.source) && (
          <Chip title="Versi pembahasan">Pembahasan: {versionLabel(e, hasRaw)}</Chip>
        )}
        <ReviewBadge status={slot.reviewStatus} />
      </div>

      {slot.lastDecision && (
        <p className="text-xs text-bodydark2">
          Keputusan terakhir: {REVIEW_STATUS_LABELS[slot.lastDecision.decision]} oleh{' '}
          {slot.lastDecision.reviewer?.name ?? '-'} · {formatDateTime(slot.lastDecision.createdAt)}
          {slot.lastDecision.reason && ` · "${slot.lastDecision.reason}"`}
        </p>
      )}

      {/* Soal */}
      {q ? (
        <section>
          {q.stimulus && (
            <div className="mb-3 whitespace-pre-wrap rounded border-l-4 border-primary bg-gray-2 py-2 px-3 text-sm text-black dark:bg-boxdark-2 dark:text-white">
              {q.stimulus}
            </div>
          )}
          <p className="mb-3 whitespace-pre-wrap font-medium text-black dark:text-white">{q.stem}</p>
          <ul className="flex flex-col gap-2">
            {OPTION_IDS.map((o) => {
              const isKey = q.answerKey === o;
              return (
                <li
                  key={o}
                  className={`flex items-start gap-3 rounded border py-2 px-3 text-sm ${
                    isKey
                      ? 'border-success bg-success/5 text-black dark:text-white'
                      : 'border-stroke dark:border-strokedark'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                      isKey ? 'bg-success text-white' : 'bg-stroke dark:bg-strokedark'
                    }`}
                  >
                    {o}
                  </span>
                  <span className="flex-1 whitespace-pre-wrap">{q.options?.[o]}</span>
                  {isKey && <span className="text-xs font-semibold text-success">Kunci</span>}
                </li>
              );
            })}
          </ul>
          {q.concept && (
            <p className="mt-2 text-xs text-bodydark2">
              Konsep: <span className="text-black dark:text-white">{q.concept}</span>
            </p>
          )}
        </section>
      ) : (
        <p className="text-sm">Slot ini belum memiliki soal.</p>
      )}

      {/* Pembahasan */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold uppercase tracking-wide text-bodydark2">Pembahasan</h4>
          {e && (
            <span
              className={`text-sm font-medium ${overLimit ? 'text-danger' : 'text-black dark:text-white'}`}
            >
              {e.wordCount}/{wordLimit} kata
            </span>
          )}
        </div>
        {!e ? (
          <p className="rounded border border-warning/40 bg-warning/5 px-3 py-2 text-sm text-warning">
            Pembahasan belum ada. Gunakan "Sunting" untuk menuliskannya.
          </p>
        ) : (
          <div className="flex flex-col gap-3 text-sm">
            {e.status !== 'ok' && (
              <p className="rounded border border-warning/40 bg-warning/5 px-3 py-2 text-warning">
                Status pembahasan: {e.status}
              </p>
            )}
            <div className="rounded border border-stroke p-3 dark:border-strokedark">
              <p className="mb-1 font-semibold text-black dark:text-white">Alasan kunci benar</p>
              <p className="whitespace-pre-wrap">{e.principle}</p>
              {e.conclusion && <p className="mt-2 whitespace-pre-wrap">{e.conclusion}</p>}
            </div>
            <div className="rounded border border-stroke p-3 dark:border-strokedark">
              <p className="mb-1 font-semibold text-black dark:text-white">Langkah penalaran</p>
              {sortedSteps.length ? (
                <ol className="list-decimal pl-5">
                  {sortedSteps.map((s) => (
                    <li key={s.order} className="whitespace-pre-wrap">
                      {s.statement}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-danger">Tidak ada langkah.</p>
              )}
            </div>
            <div className="rounded border border-stroke p-3 dark:border-strokedark">
              <p className="mb-1 font-semibold text-black dark:text-white">
                Alasan tiap pengecoh salah
              </p>
              {sortedDistractors.length ? (
                <ul className="flex flex-col gap-1">
                  {sortedDistractors.map((d) => (
                    <li key={d.optionId} className="whitespace-pre-wrap">
                      <span className="font-semibold">{d.optionId}.</span> {d.reason}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-danger">Tidak ada alasan pengecoh.</p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Rujukan */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-bodydark2">Rujukan:</span>
        <button
          type="button"
          onClick={() => onSeek(ref.startSec)}
          className="rounded-full border border-primary py-0.5 px-3 font-medium text-primary hover:bg-primary hover:text-white"
          title="Putar video dari awal segmen"
        >
          ▶ Segmen {ref.segmentIndex} · {formatRange(ref.startSec, ref.endSec)}
        </button>
        {evidence.length > 0 && (
          <span className="text-xs text-bodydark2">Bukti: {evidence.join(', ')}</span>
        )}
        <button
          type="button"
          onClick={onShowEvidence}
          className="text-xs font-medium text-primary hover:underline"
        >
          Lihat transkrip & frame
        </button>
      </div>

      {serverReasons && (
        <div className="rounded border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          <p className="font-medium">Server menolak persetujuan:</p>
          <ul className="list-disc pl-5">
            {serverReasons.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}
      {decisionError && (
        <div className="rounded border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          {decisionError}
        </div>
      )}

      {/* Aksi */}
      <div className="flex flex-col gap-3 border-t border-stroke pt-4 dark:border-strokedark">
        {q && !canApprove && (
          <ul className="list-disc pl-5 text-xs text-bodydark2">
            {approveBlockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onEdit}
              disabled={locked}
              className="rounded-md border border-primary py-2 px-4 text-sm font-medium text-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary"
            >
              {q ? 'Sunting' : 'Isi manual'}
            </button>
            <button
              type="button"
              onClick={onHistory}
              className="rounded-md border border-stroke py-2 px-4 text-sm font-medium hover:shadow-1 dark:border-strokedark"
            >
              Riwayat versi
            </button>
          </div>
          {q && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => decide('REJECT')}
                disabled={!!busy || locked}
                className="rounded-md border border-danger py-2 px-4 text-sm font-medium text-danger hover:bg-danger hover:text-white disabled:opacity-60"
              >
                {busy === 'REJECT' ? 'Menyimpan…' : 'Tolak'}
              </button>
              <button
                type="button"
                onClick={() => decide('NEEDS_REVISION')}
                disabled={!!busy || locked}
                className="rounded-md border border-warning py-2 px-4 text-sm font-medium text-warning hover:bg-warning hover:text-white disabled:opacity-60"
              >
                {busy === 'NEEDS_REVISION' ? 'Menyimpan…' : 'Perlu revisi'}
              </button>
              <span title={canApprove ? '' : approveBlockers.join('\n')}>
                <button
                  type="button"
                  onClick={() => decide('APPROVE')}
                  disabled={!canApprove || !!busy || locked}
                  className="rounded-md bg-success py-2 px-4 text-sm font-medium text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy === 'APPROVE' ? 'Menyimpan…' : 'Setujui'}
                </button>
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Laci riwayat versi
// ---------------------------------------------------------------------------

const RawBlock: React.FC<{ title: string; text: string | null | undefined }> = ({ title, text }) => (
  <details className="mt-2 rounded border border-stroke dark:border-strokedark">
    <summary className="cursor-pointer select-none py-1.5 px-3 text-xs font-medium">{title}</summary>
    <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all border-t border-stroke bg-gray-2 p-3 text-xs dark:border-strokedark dark:bg-boxdark-2">
      {text ?? '(tidak ada)'}
    </pre>
  </details>
);

const HistoryDrawer: React.FC<{ slotId: number; title: string; onClose: () => void }> = ({
  slotId,
  title,
  onClose,
}) => {
  const [data, setData] = useState<SlotHistoryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    getSlotHistory(slotId)
      .then((h) => alive && setData(h))
      .catch((err) => alive && setError(parseApiError(err).message));
    return () => {
      alive = false;
    };
  }, [slotId]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const qVersionNo = (id: number | null) =>
    data?.questionVersions.find((v) => v.id === id)?.versionNo;
  const eVersionNo = (id: number | null) =>
    data?.explanationVersions.find((v) => v.id === id)?.versionNo;

  return (
    <div className="fixed inset-0 z-99999 flex justify-end bg-black/40" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-xl flex-col bg-white shadow-default dark:bg-boxdark"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stroke px-5 py-4 dark:border-strokedark">
          <div>
            <h3 className="font-semibold text-black dark:text-white">Riwayat versi</h3>
            <p className="text-xs">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-stroke py-1 px-3 text-sm dark:border-strokedark"
          >
            Tutup
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 text-sm">
          {error && <p className="text-danger">Gagal memuat riwayat: {error}</p>}
          {!data && !error && <p>Memuat riwayat…</p>}
          {data && (
            <div className="flex flex-col gap-6">
              <p className="text-xs text-bodydark2">
                Versi hanya ditambah; versi 1 dan keluaran mentah model tidak pernah diubah.
              </p>

              <section>
                <h4 className="mb-2 font-semibold text-black dark:text-white">
                  Versi soal ({data.questionVersions.length})
                </h4>
                {data.questionVersions.length === 0 && <p>Belum ada versi soal.</p>}
                <ol className="flex flex-col gap-3">
                  {data.questionVersions.map((v) => (
                    <li key={v.id} className="rounded border border-stroke p-3 dark:border-strokedark">
                      <p className="font-medium text-black dark:text-white">
                        Versi {v.versionNo} · {SOURCE_LABELS[v.source] ?? v.source}
                      </p>
                      <p className="text-xs text-bodydark2">
                        {v.editedBy?.name ? `${v.editedBy.name} · ` : ''}
                        {formatDateTime(v.createdAt)}
                      </p>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-primary">Lihat isi</summary>
                        <div className="mt-2 flex flex-col gap-1">
                          {v.stimulus && <p className="whitespace-pre-wrap italic">{v.stimulus}</p>}
                          <p className="whitespace-pre-wrap">{v.stem}</p>
                          {OPTION_IDS.map((o) => (
                            <p key={o} className={v.answerKey === o ? 'font-semibold text-success' : ''}>
                              {o}. {v.options?.[o]} {v.answerKey === o && '(kunci)'}
                            </p>
                          ))}
                          <p className="text-xs text-bodydark2">
                            Konsep: {v.concept ?? '-'} · Sasaran:{' '}
                            {v.cognitiveTarget ? COGNITIVE_TARGET_LABELS[v.cognitiveTarget] : '-'}
                          </p>
                        </div>
                      </details>
                    </li>
                  ))}
                </ol>
                {data.qgRawResponse !== undefined && (
                  <RawBlock title="Keluaran mentah QG" text={data.qgRawResponse} />
                )}
              </section>

              <section>
                <h4 className="mb-2 font-semibold text-black dark:text-white">
                  Versi pembahasan ({data.explanationVersions.length})
                </h4>
                {data.explanationVersions.length === 0 && <p>Belum ada versi pembahasan.</p>}
                <ol className="flex flex-col gap-3">
                  {data.explanationVersions.map((v) => (
                    <li key={v.id} className="rounded border border-stroke p-3 dark:border-strokedark">
                      <p className="font-medium text-black dark:text-white">
                        Versi {v.versionNo} · {SOURCE_LABELS[v.source] ?? v.source} · {v.wordCount}{' '}
                        kata · status {v.status}
                      </p>
                      <p className="text-xs text-bodydark2">
                        {v.editedBy?.name ? `${v.editedBy.name} · ` : ''}
                        {formatDateTime(v.createdAt)}
                      </p>
                      <details className="mt-1">
                        <summary className="cursor-pointer text-xs text-primary">Lihat isi</summary>
                        <div className="mt-2 flex flex-col gap-1">
                          <p className="whitespace-pre-wrap">{v.principle}</p>
                          <ol className="list-decimal pl-5">
                            {[...(v.steps ?? [])]
                              .sort((a, b) => a.order - b.order)
                              .map((s) => (
                                <li key={s.order}>{s.statement}</li>
                              ))}
                          </ol>
                          <p className="whitespace-pre-wrap">{v.conclusion}</p>
                          {(v.distractorExplanations ?? []).map((d) => (
                            <p key={d.optionId}>
                              <span className="font-semibold">{d.optionId}.</span> {d.reason}
                            </p>
                          ))}
                        </div>
                      </details>
                      {v.source === 'MODEL_RAW' && (
                        <RawBlock title="Keluaran mentah AE" text={v.rawResponse} />
                      )}
                    </li>
                  ))}
                </ol>
              </section>

              <section>
                <h4 className="mb-2 font-semibold text-black dark:text-white">
                  Keputusan ({data.decisions.length})
                </h4>
                {data.decisions.length === 0 && <p>Belum ada keputusan.</p>}
                <ol className="flex flex-col gap-2">
                  {data.decisions.map((d) => (
                    <li key={d.id} className="rounded border border-stroke p-3 dark:border-strokedark">
                      <div className="flex flex-wrap items-center gap-2">
                        <ReviewBadge status={d.decision} />
                        <span className="text-xs text-bodydark2">
                          {d.reviewer?.name ?? '-'} · {formatDateTime(d.createdAt)}
                        </span>
                      </div>
                      {d.reason && <p className="mt-1 whitespace-pre-wrap">"{d.reason}"</p>}
                      <p className="mt-1 text-xs text-bodydark2">
                        Atas soal versi {qVersionNo(d.questionVersionId) ?? '-'} · pembahasan versi{' '}
                        {eVersionNo(d.explanationVersionId) ?? '-'}
                      </p>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Halaman
// ---------------------------------------------------------------------------

const VideoReview: React.FC = () => {
  const { id, courseId: routeCourseId } = useParams<{ id: string; courseId?: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<ReviewResponse | null>(null);
  // ADR-0019: halaman ini berada di dalam course. Alamat lama /videos/:id/review dialihkan.
  useEffect(() => {
    const v = data?.video;
    if (v && String(v.courseId) !== routeCourseId) {
      navigate(videoPaths.review(v.courseId, v.id), { replace: true });
    }
  }, [data, routeCourseId, navigate]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [activeSegment, setActiveSegment] = useState<number | null>(null);
  const [tab, setTab] = useState<'slots' | 'source'>('slots');
  const [sourceVisited, setSourceVisited] = useState(false);
  const [jobs, setJobs] = useState<JobHistoryItem[]>([]);
  const [reprocessBusy, setReprocessBusy] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [pubRefresh, setPubRefresh] = useState(0);
  const prevActiveJob = useRef<JobHistoryItem | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pendingSeek = useRef<number | null>(null);
  const detailRefs = useRef(new Map<number, HTMLLIElement>());

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      setData(await getReview(id));
      setError(null);
    } catch (err) {
      const info = parseApiError(err);
      if (info.status === 404) setNotFound(true);
      setError(info.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // ---------------- job proses ulang (LV-018) ----------------
  const refreshJobs = useCallback(async () => {
    if (!id) return;
    try {
      setJobs((await listJobs(id)).items);
    } catch {
      // riwayat job opsional untuk halaman ini; abaikan galat sementara
    }
  }, [id]);

  useEffect(() => {
    refreshJobs();
  }, [refreshJobs]);

  const activeJob = useMemo(() => findActiveJob(jobs), [jobs]);
  const reprocessingSegmentId =
    activeJob?.scope === 'SEGMENT' ? activeJob.segmentId ?? null : null;

  // Polling setiap 5 detik selama ada job aktif.
  useEffect(() => {
    if (!activeJob) return;
    const t = setInterval(refreshJobs, POLL_MS);
    return () => clearInterval(t);
  }, [activeJob, refreshJobs]);

  // Job selesai -> muat ulang review dan beri tahu hasilnya.
  useEffect(() => {
    const prev = prevActiveJob.current;
    prevActiveJob.current = activeJob;
    if (!prev || (activeJob && activeJob.id === prev.id)) return;
    const finished = jobs.find((j) => j.id === prev.id);
    const what = prev.scope === 'SEGMENT' ? 'Pembangkitan ulang segmen' : 'Proses ulang seluruh video';
    if (finished?.stage === 'DONE') {
      toast('success', `${what} selesai`, 'Daftar soal telah dimuat ulang.');
    } else if (finished?.stage === 'FAILED') {
      toast('error', `${what} gagal`, finished.errorMessage ?? 'Hasil sebelumnya tetap dipakai.');
    }
    setEditingId(null);
    load();
  }, [activeJob, jobs, load]);

  const segments = useMemo(
    () => [...(data?.segments ?? [])].sort((a, b) => a.index - b.index),
    [data],
  );

  // Bukti (evidenceIds) soal yang sedang dibuka, untuk disorot di tab Segmen & Transkrip.
  const highlight = useMemo<EvidenceHighlight | null>(() => {
    if (selectedId === null) return null;
    for (const seg of segments) {
      const slot = seg.slots.find((s) => s.id === selectedId);
      if (slot) {
        const codes = Array.from(
          new Set([...(slot.question?.evidenceIds ?? []), ...(slot.explanation?.evidenceIds ?? [])]),
        );
        return { segmentId: seg.id, label: `Soal ${seg.index}.${slot.slotIndex}`, codes };
      }
    }
    return null;
  }, [segments, selectedId]);

  // ---------------- pemutar ----------------
  const seek = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (v.readyState >= 1) {
      v.currentTime = sec;
      v.play().catch(() => undefined);
    } else {
      pendingSeek.current = sec;
      v.load();
    }
  };

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (v && pendingSeek.current !== null) {
      v.currentTime = pendingSeek.current;
      pendingSeek.current = null;
      v.play().catch(() => undefined);
    }
  };

  const onTimeUpdate = () => {
    const t = videoRef.current?.currentTime ?? 0;
    const seg = segments.find((s) => t >= s.startSec && t < s.endSec);
    const next = seg?.id ?? null;
    if (next !== activeSegment) setActiveSegment(next);
  };

  // ---------------- mutasi ----------------
  const applySlot = (updated: ReviewSlot) => {
    setData((d) => {
      if (!d) return d;
      const segs = replaceSlot(d.segments, updated);
      return { ...d, segments: segs, summary: computeSummary(segs) };
    });
  };

  const onEditorSlotUpdated = (updated: ReviewSlot) => {
    applySlot(updated);
  };

  const selectSlot = (slotId: number) => {
    setSelectedId((cur) => (cur === slotId ? null : slotId));
    setEditingId(null);
    requestAnimationFrame(() =>
      detailRefs.current.get(slotId)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
    );
  };

  const openEditor = (slotId: number) => {
    setSelectedId(slotId);
    setEditingId(slotId);
    requestAnimationFrame(() =>
      detailRefs.current.get(slotId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const scrollToSegment = (segId: number) => {
    setTab('slots');
    requestAnimationFrame(() =>
      document
        .getElementById(`review-seg-${segId}`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    );
  };

  const openTab = (next: 'slots' | 'source') => {
    setTab(next);
    if (next === 'source') setSourceVisited(true);
  };

  // ---------------- proses ulang ----------------
  const startReprocess = async (scope: 'ALL' | 'SEGMENT', seg?: ReviewSegment) => {
    if (!id) return;
    if (activeJob) {
      toast(
        'warning',
        'Proses lain masih berjalan',
        jobErrorMessage({ code: 'JOB_ACTIVE', message: '', canceled: false }),
      );
      return;
    }
    const ok =
      scope === 'SEGMENT' && seg
        ? await confirmReprocessSegment(seg.index)
        : await confirmReprocessAll({ published: data?.video.status === 'PUBLISHED' });
    if (!ok) return;
    setReprocessBusy(true);
    try {
      const res = await reprocessVideo(
        id,
        scope === 'SEGMENT' && seg ? { scope: 'SEGMENT', segmentId: seg.id } : { scope: 'ALL' },
      );
      const job: JobHistoryItem = {
        id: res.job.id,
        scope: res.job.scope ?? scope,
        segmentId: res.job.segmentId ?? (scope === 'SEGMENT' && seg ? seg.id : null),
        stage: res.job.stage ?? 'QUEUED',
        attempt: 1,
        failedStage: null,
        errorMessage: null,
        queuedAt: new Date().toISOString(),
        finishedAt: null,
      };
      setJobs((cur) => [job, ...cur.filter((j) => j.id !== job.id)]);
      if (scope === 'SEGMENT' && seg && seg.slots.some((sl) => sl.id === editingId)) setEditingId(null);
      toast(
        'info',
        scope === 'SEGMENT' && seg
          ? `Segmen ${seg.index} masuk antrean pembangkitan ulang`
          : 'Proses ulang seluruh video masuk antrean',
        'Status diperiksa otomatis setiap 5 detik.',
      );
    } catch (err) {
      const info = parseApiError(err);
      if (info.code === 'JOB_ACTIVE') refreshJobs();
      Swal.fire({ icon: 'error', title: 'Gagal memulai proses ulang', text: jobErrorMessage(info) });
    } finally {
      setReprocessBusy(false);
    }
  };

  // ---------------- terbitkan ----------------
  const onPublished = (result: PublishResult) => {
    setPublishOpen(false);
    setData((d) => (d ? { ...d, video: { ...d.video, status: 'PUBLISHED' } } : d));
    setPubRefresh((k) => k + 1);
    if (result.created) load();
  };

  // ---------------- tampilan ----------------
  if (loading && !data) {
    return (
      <div className="py-20 text-center">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        Memuat draf soal…
      </div>
    );
  }

  if (notFound || (!data && error)) {
    return (
      <div className={`${cardClass} mx-auto max-w-xl p-8 text-center`}>
        <p className="mb-4 font-medium text-black dark:text-white">
          {notFound ? 'Video tidak ditemukan.' : `Gagal memuat draf: ${error}`}
        </p>
        <div className="flex justify-center gap-4">
          {!notFound && (
            <button type="button" onClick={load} className="text-primary hover:underline">
              Coba lagi
            </button>
          )}
          <Link
            to={routeCourseId ? videoPaths.course(routeCourseId) : '/videos'}
            className="text-primary hover:underline"
          >
            Kembali
          </Link>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { video, summary, aeWordLimit } = data;
  const cid = video.courseId;
  const wordLimit = aeWordLimit || 300;
  const historySlot = segments.flatMap((s) => s.slots).find((s) => s.id === historyId) ?? null;
  const historySeg = segments.find((s) => s.slots.some((sl) => sl.id === historyId));

  const segCounts = (seg: ReviewSegment) => {
    const approved = seg.slots.filter((s) => s.reviewStatus === 'APPROVED').length;
    const failed = seg.slots.filter((s) => s.status !== 'OK' && !s.filledManually).length;
    return { approved, failed };
  };

  return (
    <div className="mx-auto max-w-screen-2xl">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <CourseCrumb courseId={cid} label="Review draf" />
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-title-md2 font-semibold text-black dark:text-white">
              Review Draf · {video.title}
            </h2>
            <StatusBadge status={video.status} />
          </div>
          <p className="mt-1 text-sm">
            {MATERIAL_GROUP_LABELS[video.materialGroup] ?? video.materialGroup} ·{' '}
            <span className="font-medium text-black dark:text-white">
              {summary.reviewed} dari {summary.reviewable} soal sudah diperiksa
            </span>
          </p>
          <div className="mt-2 h-2 w-full max-w-sm overflow-hidden rounded-full bg-stroke dark:bg-strokedark">
            <div
              className="h-full bg-primary transition-all"
              style={{
                width: `${summary.reviewable ? Math.min(100, (summary.reviewed / summary.reviewable) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link
            to={videoPaths.status(cid, video.id)}
            className="rounded-md border border-stroke py-2.5 px-5 font-medium hover:shadow-1 dark:border-strokedark"
          >
            Kembali ke status
          </Link>
          <button
            type="button"
            onClick={() => startReprocess('ALL')}
            disabled={!!activeJob || reprocessBusy}
            title={activeJob ? 'Masih ada proses yang berjalan' : ''}
            className="rounded-md border border-primary py-2.5 px-5 font-medium text-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-primary"
          >
            Proses ulang seluruh video
          </button>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="rounded-md bg-primary py-2.5 px-5 font-medium text-white hover:bg-opacity-90"
          >
            {video.status === 'PUBLISHED' ? 'Terbitkan ulang' : 'Terbitkan'}
          </button>
        </div>
      </div>

      {activeJob && (
        <div className="mb-6 flex items-start gap-3 rounded-md border border-warning/40 bg-warning/5 px-4 py-3 text-sm">
          <span className="mt-1 h-3 w-3 flex-shrink-0 animate-spin rounded-full border-2 border-warning border-t-transparent" />
          <div>
            {activeJob.scope === 'SEGMENT' ? (
              <p className="font-medium text-black dark:text-white">
                Segmen{' '}
                {segments.find((sg) => sg.id === activeJob.segmentId)?.index ??
                  `#${activeJob.segmentId}`}{' '}
                sedang dibangkitkan ulang ({JOB_STAGE_LABELS[activeJob.stage] ?? activeJob.stage}).
              </p>
            ) : (
              <p className="font-medium text-black dark:text-white">
                Proses ulang seluruh video sedang berjalan (
                {JOB_STAGE_LABELS[activeJob.stage] ?? activeJob.stage}).
              </p>
            )}
            <p className="text-xs">
              {activeJob.scope === 'SEGMENT'
                ? 'Soal pada segmen itu terkunci sampai selesai. Slot lama tetap tersimpan di riwayat; keputusan lama tidak dipindahkan ke slot baru.'
                : 'Hasil lama tetap aktif dan dapat diperiksa sampai proses baru selesai. Keputusan pada hasil lama tidak dipindahkan ke hasil baru.'}{' '}
              Diperiksa otomatis setiap 5 detik; halaman dimuat ulang setelah selesai.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-md border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* Kolom kiri */}
        <div className="xl:col-span-2">
          <div className="flex flex-col gap-6 xl:sticky xl:top-24">
            <div className={cardClass}>
              <video
                ref={videoRef}
                key={video.id}
                controls
                preload="metadata"
                className="aspect-video w-full rounded-t-sm bg-black"
                src={streamUrl(video.id)}
                onLoadedMetadata={onLoadedMetadata}
                onTimeUpdate={onTimeUpdate}
              >
                Peramban Anda tidak mendukung pemutar video.
              </video>
              <div className="max-h-72 overflow-y-auto">
                <ul>
                  {segments.map((seg) => {
                    const c = segCounts(seg);
                    const active = activeSegment === seg.id;
                    return (
                      <li
                        key={seg.id}
                        className={`flex items-center justify-between gap-2 border-b border-stroke px-4 py-2.5 text-sm last:border-b-0 dark:border-strokedark ${
                          active ? 'bg-primary/5' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => scrollToSegment(seg.id)}
                          className="text-left font-medium text-black hover:text-primary dark:text-white"
                        >
                          Segmen {seg.index}
                          <span className="block text-xs font-normal text-bodydark2">
                            {seg.slots.length} slot · {c.approved} disetujui
                            {c.failed > 0 && ` · ${c.failed} gagal`}
                            {reprocessingSegmentId === seg.id && (
                              <span className="text-warning"> · sedang dibangkitkan ulang</span>
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => seek(seg.startSec)}
                          title="Putar dari awal segmen"
                          className={`whitespace-nowrap rounded-full border py-0.5 px-2.5 text-xs font-medium ${
                            active
                              ? 'border-primary bg-primary text-white'
                              : 'border-primary text-primary hover:bg-primary hover:text-white'
                          }`}
                        >
                          {formatRange(seg.startSec, seg.endSec)}
                        </button>
                      </li>
                    );
                  })}
                  {segments.length === 0 && <li className="px-4 py-3 text-sm">Belum ada segmen.</li>}
                </ul>
              </div>
            </div>

            <div className={`${cardClass} p-5`}>
              <h3 className="mb-3 font-semibold text-black dark:text-white">Ringkasan pemeriksaan</h3>
              <dl className="grid grid-cols-2 gap-y-1.5 text-sm">
                <dt>Diperiksa</dt>
                <dd className="text-right font-medium text-black dark:text-white">
                  {summary.reviewed}/{summary.reviewable}
                </dd>
                <dt className="text-success">Disetujui</dt>
                <dd className="text-right font-medium text-success">{summary.approved}</dd>
                <dt className="text-warning">Perlu revisi</dt>
                <dd className="text-right font-medium text-warning">{summary.needsRevision}</dd>
                <dt className="text-danger">Ditolak</dt>
                <dd className="text-right font-medium text-danger">{summary.rejected}</dd>
                <dt>Belum diperiksa</dt>
                <dd className="text-right font-medium text-black dark:text-white">{summary.draft}</dd>
                <dt>Gagal validasi</dt>
                <dd className="text-right font-medium text-black dark:text-white">
                  {summary.failedValidation}
                </dd>
              </dl>
              <p className="mt-4 rounded bg-primary/5 px-3 py-2 text-xs text-primary">
                Hanya soal yang disetujui yang diterbitkan.
              </p>
            </div>

            <PublicationHistory
              videoId={video.id}
              courseId={video.courseId}
              refreshKey={pubRefresh}
              className={`${cardClass} p-5`}
            />
          </div>
        </div>

        {/* Kolom kanan */}
        <div className="xl:col-span-3">
          <div className={cardClass}>
            <div
              role="tablist"
              className="flex gap-6 border-b border-stroke px-5 dark:border-strokedark"
            >
              {(
                [
                  ['slots', `Soal (${summary.slotsTotal || segments.length * 3})`],
                  ['source', `Segmen & Transkrip (${segments.length})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  onClick={() => openTab(key)}
                  className={`-mb-px border-b-2 py-3 px-1 font-medium ${
                    tab === key
                      ? 'border-primary text-primary'
                      : 'border-transparent hover:text-primary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {sourceVisited && (
              <div className={tab === 'source' ? '' : 'hidden'}>
                <SegmentSourcePanel
                  videoId={video.id}
                  segments={segments}
                  onSeek={seek}
                  highlight={highlight}
                  reprocessingSegmentId={reprocessingSegmentId}
                  active={tab === 'source'}
                />
              </div>
            )}
            <div className={tab === 'slots' ? '' : 'hidden'}>
              {segments.map((seg) => {
                const segLocked = reprocessingSegmentId === seg.id;
                return (
                <section key={seg.id} id={`review-seg-${seg.id}`} className="scroll-mt-24">
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-2 px-5 py-2.5 dark:bg-boxdark-2">
                    <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-black dark:text-white">
                      Segmen {seg.index}
                      {segLocked && (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 py-0.5 px-2.5 text-xs font-medium text-warning">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
                          Sedang dibangkitkan ulang
                        </span>
                      )}
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startReprocess('SEGMENT', seg)}
                        disabled={!!activeJob || reprocessBusy}
                        title={
                          activeJob
                            ? 'Masih ada proses yang berjalan'
                            : 'Bangkitkan ulang ketiga soal segmen ini'
                        }
                        className="rounded border border-stroke py-0.5 px-2.5 text-xs font-medium hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-stroke disabled:hover:text-current dark:border-strokedark"
                      >
                        Bangkitkan ulang segmen
                      </button>
                      <button
                        type="button"
                        onClick={() => seek(seg.startSec)}
                        className="rounded-full border border-primary py-0.5 px-2.5 text-xs font-medium text-primary hover:bg-primary hover:text-white"
                      >
                        {formatRange(seg.startSec, seg.endSec)}
                      </button>
                    </span>
                  </div>
                  <ul>
                    {[...seg.slots]
                      .sort((a, b) => a.slotIndex - b.slotIndex)
                      .map((slot) => {
                        const open = selectedId === slot.id;
                        const failed = slot.status !== 'OK' && !slot.filledManually;
                        return (
                          <li
                            key={slot.id}
                            ref={(el) => {
                              if (el) detailRefs.current.set(slot.id, el);
                              else detailRefs.current.delete(slot.id);
                            }}
                            className="scroll-mt-24 border-b border-stroke last:border-b-0 dark:border-strokedark"
                          >
                            <button
                              type="button"
                              onClick={() => selectSlot(slot.id)}
                              className={`flex w-full flex-col gap-2 px-5 py-3 text-left text-sm sm:flex-row sm:items-center ${
                                open ? 'bg-primary/5' : 'hover:bg-gray-2 dark:hover:bg-boxdark-2'
                              }`}
                            >
                              <span className="w-16 flex-shrink-0 font-semibold text-black dark:text-white">
                                Soal {seg.index}.{slot.slotIndex}
                              </span>
                              <span className="flex-1">
                                {slot.question ? (
                                  shortText(slot.question.stem)
                                ) : (
                                  <em className="text-bodydark2">Belum ada soal</em>
                                )}
                              </span>
                              <span className="flex flex-shrink-0 flex-wrap gap-1.5">
                                <SlotStatusBadge status={slot.status} filledManually={slot.filledManually} />
                                {slot.question && <ReviewBadge status={slot.reviewStatus} />}
                              </span>
                            </button>

                            {failed && !open && (
                              <div className="flex flex-wrap items-center gap-2 px-5 pb-3 text-xs">
                                <span className="text-danger">
                                  {SLOT_STATUS_LABELS[slot.status]}
                                  {slot.failureReason ? `: ${slot.failureReason}` : ''}
                                </span>
                                {!slot.question && (
                                  <button
                                    type="button"
                                    onClick={() => openEditor(slot.id)}
                                    disabled={segLocked}
                                    className="rounded border border-primary py-1 px-2.5 font-medium text-primary hover:bg-primary hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                                  >
                                    Isi manual
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startReprocess('SEGMENT', seg)}
                                  disabled={!!activeJob || reprocessBusy}
                                  className="rounded border border-stroke py-1 px-2.5 font-medium hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-strokedark"
                                >
                                  Bangkitkan ulang segmen
                                </button>
                              </div>
                            )}

                            {open && (
                              <div className="border-t border-stroke px-5 py-5 dark:border-strokedark">
                                {failed && (
                                  <div className="mb-4 flex flex-wrap items-center gap-2 rounded border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">
                                    <span className="flex-1">
                                      {SLOT_STATUS_LABELS[slot.status]}
                                      {slot.failureReason ? `: ${slot.failureReason}` : ''}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => startReprocess('SEGMENT', seg)}
                                      disabled={!!activeJob || reprocessBusy}
                                      className="rounded border border-danger py-1 px-2.5 text-xs font-medium hover:bg-danger hover:text-white disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-danger"
                                    >
                                      Bangkitkan ulang segmen
                                    </button>
                                  </div>
                                )}
                                {editingId === slot.id && !segLocked ? (
                                  <SlotEditor
                                    key={slot.id}
                                    slot={slot}
                                    wordLimit={wordLimit}
                                    onSlotUpdated={onEditorSlotUpdated}
                                    onClose={() => setEditingId(null)}
                                  />
                                ) : (
                                  <SlotDetail
                                    slot={slot}
                                    wordLimit={wordLimit}
                                    onSeek={seek}
                                    onEdit={() => openEditor(slot.id)}
                                    onHistory={() => setHistoryId(slot.id)}
                                    onDecided={applySlot}
                                    locked={segLocked}
                                    onShowEvidence={() => openTab('source')}
                                    onConflict={refreshJobs}
                                  />
                                )}
                              </div>
                            )}
                          </li>
                        );
                      })}
                  </ul>
                </section>
                );
              })}
              {segments.length === 0 && (
                <p className="px-5 py-6 text-sm">Belum ada soal untuk diperiksa.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {publishOpen && (
        <PublishDialog
          videoId={video.id}
          onClose={() => setPublishOpen(false)}
          onPublished={onPublished}
        />
      )}

      {historyId !== null && (
        <HistoryDrawer
          slotId={historyId}
          title={
            historySlot && historySeg
              ? `Soal ${historySeg.index}.${historySlot.slotIndex}`
              : `Slot #${historyId}`
          }
          onClose={() => setHistoryId(null)}
        />
      )}
    </div>
  );
};

export default VideoReview;
