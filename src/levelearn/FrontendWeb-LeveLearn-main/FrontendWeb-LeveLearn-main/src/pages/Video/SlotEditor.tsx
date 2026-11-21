import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Swal from 'sweetalert2';
import {
  getSlotHistory,
  parseApiError,
  updateExplanation,
  updateQuestion,
} from '../../api/videoApi';
import {
  COGNITIVE_TARGETS,
  COGNITIVE_TARGET_LABELS,
  CognitiveTarget,
  ExplanationVersionDto,
  OPTION_IDS,
  OptionId,
  OptionMap,
  QuestionVersionDto,
  ReviewSlot,
  UpdateExplanationPayload,
  UpdateQuestionPayload,
} from '../../dto/VideoDto';
import { countExplanationWords } from '../../utils/wordCount';
import { nonKeyOptions } from './reviewShared';

// ---------------------------------------------------------------------------
// Notasi logika
// ---------------------------------------------------------------------------

const LOGIC_SYMBOLS = ['¬', '∧', '∨', '→', '↔', '⊢', '⊨', '⊤', '⊥', '(', ')'];

const SYMBOL_TITLES: Record<string, string> = {
  '¬': 'Negasi',
  '∧': 'Konjungsi',
  '∨': 'Disjungsi',
  '→': 'Implikasi (ketik ->)',
  '↔': 'Biimplikasi (ketik <->)',
  '⊢': 'Dapat diturunkan (ketik |-)',
  '⊨': 'Konsekuensi semantik (ketik |=)',
  '⊤': 'Benar (top)',
  '⊥': 'Salah (bottom)',
  '(': 'Kurung buka',
  ')': 'Kurung tutup',
};

/** Pintasan ketik. Urutan penting: pola lebih panjang dulu. */
const SHORTCUTS: { pattern: string; symbol: string }[] = [
  { pattern: '<->', symbol: '↔' },
  { pattern: '->', symbol: '→' },
  { pattern: '|-', symbol: '⊢' },
  { pattern: '|=', symbol: '⊨' },
];

// ---------------------------------------------------------------------------
// Bentuk isian
// ---------------------------------------------------------------------------

interface StepItem {
  uid: number;
  statement: string;
}

interface FormState {
  stimulus: string;
  stem: string;
  options: OptionMap;
  answerKey: OptionId;
  concept: string;
  cognitiveTarget: CognitiveTarget | '';
  principle: string;
  steps: StepItem[];
  conclusion: string;
  distractors: Partial<Record<OptionId, string>>;
}

let uidCounter = 0;
const nextUid = () => {
  uidCounter += 1;
  return uidCounter;
};

const buildForm = (
  q: QuestionVersionDto | null,
  e: ExplanationVersionDto | null,
): FormState => {
  const answerKey: OptionId = q?.answerKey ?? 'A';
  const distractors: Partial<Record<OptionId, string>> = {};
  for (const o of nonKeyOptions(answerKey)) {
    distractors[o] = e?.distractorExplanations?.find((d) => d.optionId === o)?.reason ?? '';
  }
  const steps = [...(e?.steps ?? [])]
    .sort((a, b) => a.order - b.order)
    .map((s) => ({ uid: nextUid(), statement: s.statement ?? '' }));
  return {
    stimulus: q?.stimulus ?? '',
    stem: q?.stem ?? '',
    options: {
      A: q?.options?.A ?? '',
      B: q?.options?.B ?? '',
      C: q?.options?.C ?? '',
      D: q?.options?.D ?? '',
    },
    answerKey,
    concept: q?.concept ?? '',
    cognitiveTarget: q?.cognitiveTarget ?? '',
    principle: e?.principle ?? '',
    steps: steps.length ? steps : [{ uid: nextUid(), statement: '' }],
    conclusion: e?.conclusion ?? '',
    distractors,
  };
};

const toQuestionPayload = (f: FormState): UpdateQuestionPayload => ({
  stimulus: f.stimulus.trim() ? f.stimulus.trim() : null,
  stem: f.stem.trim(),
  options: {
    A: f.options.A.trim(),
    B: f.options.B.trim(),
    C: f.options.C.trim(),
    D: f.options.D.trim(),
  },
  answerKey: f.answerKey,
  concept: f.concept.trim() ? f.concept.trim() : null,
  cognitiveTarget: f.cognitiveTarget || null,
});

const toExplanationPayload = (f: FormState): UpdateExplanationPayload => ({
  principle: f.principle.trim(),
  steps: f.steps.map((s, i) => ({ order: i + 1, statement: s.statement.trim() })),
  conclusion: f.conclusion.trim(),
  distractorExplanations: nonKeyOptions(f.answerKey).map((o) => ({
    optionId: o,
    reason: (f.distractors[o] ?? '').trim(),
  })),
});

const questionFromDto = (q: QuestionVersionDto | null): UpdateQuestionPayload | null =>
  q ? toQuestionPayload(buildForm(q, null)) : null;

const explanationFromDto = (
  e: ExplanationVersionDto | null,
): UpdateExplanationPayload | null => {
  if (!e) return null;
  return {
    principle: (e.principle ?? '').trim(),
    steps: [...(e.steps ?? [])]
      .sort((a, b) => a.order - b.order)
      .map((s, i) => ({ order: i + 1, statement: (s.statement ?? '').trim() })),
    conclusion: (e.conclusion ?? '').trim(),
    distractorExplanations: [...(e.distractorExplanations ?? [])]
      .map((d) => ({ optionId: d.optionId, reason: (d.reason ?? '').trim() }))
      .sort((a, b) => a.optionId.localeCompare(b.optionId)),
  };
};

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const explanationEmpty = (f: FormState) =>
  !f.principle.trim() &&
  !f.conclusion.trim() &&
  f.steps.every((s) => !s.statement.trim()) &&
  Object.values(f.distractors).every((r) => !(r ?? '').trim());

type Errors = Record<string, string>;

/** "steps[0].statement" -> "steps.0", "distractorExplanations[1]" -> "distractorExplanations.1". */
const normalizeKey = (k: string) =>
  k.replace(/\[(\d+)\]/g, '.$1').replace(/\.(statement|reason)$/, '');

const KNOWN_ROOTS = [
  'stimulus',
  'stem',
  'options',
  'answerKey',
  'concept',
  'cognitiveTarget',
  'principle',
  'steps',
  'conclusion',
  'distractorExplanations',
];

// ---------------------------------------------------------------------------
// Komponen isian dengan dukungan simbol
// ---------------------------------------------------------------------------

interface UndoHint {
  name: string;
  before: string;
  caret: number;
  label: string;
}

interface LogicFieldProps {
  name: string;
  label?: React.ReactNode;
  value: string;
  multiline?: boolean;
  rows?: number;
  placeholder?: string;
  error?: string;
  /** Nilai versi mentah bila berbeda dari isian sekarang (untuk penyorotan diff). */
  rawDiff?: string | null;
  highlight?: string | null;
  undo?: UndoHint | null;
  onUndo: () => void;
  registerRef: (name: string, el: HTMLInputElement | HTMLTextAreaElement | null) => void;
  onFocusField: (name: string) => void;
  onChangeField: (name: string, value: string, caret: number | null, inputType?: string) => void;
}

const fieldBase =
  'w-full rounded border-[1.5px] bg-transparent py-2 px-3 text-sm text-black outline-none transition focus:border-primary dark:bg-form-input dark:text-white';

const LogicField: React.FC<LogicFieldProps> = ({
  name,
  label,
  value,
  multiline,
  rows = 2,
  placeholder,
  error,
  rawDiff,
  highlight,
  undo,
  onUndo,
  registerRef,
  onFocusField,
  onChangeField,
}) => {
  const border = error
    ? 'border-danger'
    : highlight
      ? 'border-warning bg-warning/5'
      : rawDiff !== undefined && rawDiff !== null
        ? 'border-meta-6 bg-meta-6/5'
        : 'border-stroke dark:border-form-strokedark';
  const common = {
    value,
    placeholder,
    className: `${fieldBase} ${border}`,
    onFocus: () => onFocusField(name),
    onChange: (
      ev: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      const native = ev.nativeEvent as InputEvent;
      onChangeField(name, ev.target.value, ev.target.selectionStart, native?.inputType);
    },
  };
  return (
    <div>
      {label && (
        <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium text-black dark:text-white">
          {label}
          {rawDiff !== undefined && rawDiff !== null && (
            <span className="rounded bg-meta-6/15 py-0.5 px-1.5 text-xs font-normal text-meta-8">
              berubah dari versi mentah
            </span>
          )}
          {highlight && (
            <span className="rounded bg-warning/15 py-0.5 px-1.5 text-xs font-normal text-warning">
              {highlight}
            </span>
          )}
        </div>
      )}
      {multiline ? (
        <textarea
          {...common}
          rows={rows}
          ref={(el) => registerRef(name, el)}
        />
      ) : (
        <input type="text" {...common} ref={(el) => registerRef(name, el)} />
      )}
      {!label && rawDiff !== undefined && rawDiff !== null && (
        <span className="mt-0.5 inline-block rounded bg-meta-6/15 py-0.5 px-1.5 text-xs text-meta-8">
          berubah dari versi mentah
        </span>
      )}
      {undo && undo.name === name && (
        <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-primary">
          <span>{undo.label}</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onUndo}
            className="font-semibold underline"
          >
            Batalkan
          </button>
        </p>
      )}
      {rawDiff !== undefined && rawDiff !== null && (
        <p className="mt-1 whitespace-pre-wrap text-xs text-bodydark2">
          Mentah: {rawDiff === '' ? <em>(kosong)</em> : rawDiff}
        </p>
      )}
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
};

// ---------------------------------------------------------------------------
// Editor
// ---------------------------------------------------------------------------

export interface SlotEditorProps {
  slot: ReviewSlot;
  wordLimit: number;
  /** Dipanggil setiap kali satu PUT berhasil (soal atau pembahasan). */
  onSlotUpdated: (slot: ReviewSlot) => void;
  onClose: (saved: boolean) => void;
}

const SlotEditor: React.FC<SlotEditorProps> = ({ slot, wordLimit, onSlotUpdated, onClose }) => {
  const isNew = !slot.question;
  const [form, setForm] = useState<FormState>(() => buildForm(slot.question, slot.explanation));
  const [needsRewrite, setNeedsRewrite] = useState<OptionId[]>([]);
  const [errors, setErrors] = useState<Errors>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [undo, setUndo] = useState<UndoHint | null>(null);
  const [focusedName, setFocusedName] = useState<string | null>(null);
  const [showDiff, setShowDiff] = useState(true);

  // Versi mentah (v1 MODEL_RAW) untuk diff.
  const [rawQ, setRawQ] = useState<QuestionVersionDto | null>(
    slot.question?.source === 'MODEL_RAW' ? slot.question : null,
  );
  const [rawE, setRawE] = useState<ExplanationVersionDto | null>(
    slot.explanation?.source === 'MODEL_RAW' ? slot.explanation : null,
  );
  const [rawLoading, setRawLoading] = useState(false);

  useEffect(() => {
    const needQ = slot.question && slot.question.source !== 'MODEL_RAW';
    const needE = slot.explanation && slot.explanation.source !== 'MODEL_RAW';
    if (!needQ && !needE) return;
    let alive = true;
    setRawLoading(true);
    getSlotHistory(slot.id)
      .then((h) => {
        if (!alive) return;
        const q = h.questionVersions.find((v) => v.source === 'MODEL_RAW') ?? null;
        const e = h.explanationVersions.find((v) => v.source === 'MODEL_RAW') ?? null;
        setRawQ(q);
        setRawE(e);
      })
      .catch(() => undefined)
      .finally(() => alive && setRawLoading(false));
    return () => {
      alive = false;
    };
    // Hanya saat editor dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot.id]);

  // ---------------- referensi isian & penempatan kursor ----------------
  const fieldRefs = useRef(new Map<string, HTMLInputElement | HTMLTextAreaElement>());
  const pendingCaret = useRef<{ name: string; pos: number } | null>(null);

  const registerRef = (name: string, el: HTMLInputElement | HTMLTextAreaElement | null) => {
    if (el) fieldRefs.current.set(name, el);
    else fieldRefs.current.delete(name);
  };

  useLayoutEffect(() => {
    const p = pendingCaret.current;
    if (!p) return;
    pendingCaret.current = null;
    const el = fieldRefs.current.get(p.name);
    if (el) {
      el.focus();
      el.setSelectionRange(p.pos, p.pos);
    }
  });

  const getFieldValue = (f: FormState, name: string): string => {
    const [root, sub] = name.split('.');
    if (root === 'option') return f.options[sub as OptionId];
    if (root === 'step') return f.steps.find((s) => String(s.uid) === sub)?.statement ?? '';
    if (root === 'distractor') return f.distractors[sub as OptionId] ?? '';
    return (f as unknown as Record<string, string>)[root] ?? '';
  };

  const setField = (name: string, value: string) => {
    const [root, sub] = name.split('.');
    setForm((f) => {
      if (root === 'option') return { ...f, options: { ...f.options, [sub]: value } };
      if (root === 'step')
        return {
          ...f,
          steps: f.steps.map((s) => (String(s.uid) === sub ? { ...s, statement: value } : s)),
        };
      if (root === 'distractor')
        return { ...f, distractors: { ...f.distractors, [sub]: value } };
      return { ...f, [root]: value };
    });
    if (root === 'distractor' && value.trim()) {
      setNeedsRewrite((list) => list.filter((o) => o !== sub));
    }
  };

  const handleChange = (name: string, value: string, caret: number | null, inputType?: string) => {
    if (undo) setUndo(null);
    // Pintasan ketik: hanya saat mengetik satu karakter, bukan saat menempel/menghapus.
    if (caret !== null && (!inputType || inputType === 'insertText')) {
      const before = value.slice(0, caret);
      for (const sc of SHORTCUTS) {
        if (before.endsWith(sc.pattern)) {
          const start = caret - sc.pattern.length;
          const replaced = value.slice(0, start) + sc.symbol + value.slice(caret);
          setField(name, replaced);
          pendingCaret.current = { name, pos: start + sc.symbol.length };
          setUndo({
            name,
            before: value,
            caret,
            label: `"${sc.pattern}" diganti menjadi "${sc.symbol}".`,
          });
          return;
        }
      }
    }
    setField(name, value);
  };

  const handleUndo = () => {
    if (!undo) return;
    setField(undo.name, undo.before);
    pendingCaret.current = { name: undo.name, pos: undo.caret };
    setUndo(null);
  };

  const insertSymbol = (sym: string) => {
    if (!focusedName) return;
    const el = fieldRefs.current.get(focusedName);
    const current = getFieldValue(form, focusedName);
    const start = el?.selectionStart ?? current.length;
    const end = el?.selectionEnd ?? start;
    const next = current.slice(0, start) + sym + current.slice(end);
    setField(focusedName, next);
    pendingCaret.current = { name: focusedName, pos: start + sym.length };
    setUndo(null);
  };

  // ---------------- kunci jawaban & alasan pengecoh ----------------
  const changeKey = (newKey: OptionId) => {
    if (newKey === form.answerKey) return;
    const oldKey = form.answerKey;
    setForm((f) => {
      const distractors = { ...f.distractors };
      delete distractors[newKey];
      distractors[oldKey] = '';
      return { ...f, answerKey: newKey, distractors };
    });
    setNeedsRewrite((list) => [...list.filter((o) => o !== newKey), oldKey]);
  };

  // ---------------- langkah ----------------
  const addStep = () =>
    setForm((f) => ({ ...f, steps: [...f.steps, { uid: nextUid(), statement: '' }] }));
  const removeStep = (uid: number) =>
    setForm((f) => ({ ...f, steps: f.steps.filter((s) => s.uid !== uid) }));
  const moveStep = (index: number, dir: -1 | 1) =>
    setForm((f) => {
      const target = index + dir;
      if (target < 0 || target >= f.steps.length) return f;
      const steps = [...f.steps];
      [steps[index], steps[target]] = [steps[target], steps[index]];
      return { ...f, steps };
    });

  // ---------------- perubahan & diff ----------------
  const qPayload = useMemo(() => toQuestionPayload(form), [form]);
  const ePayload = useMemo(() => toExplanationPayload(form), [form]);
  const qChanged = !same(qPayload, questionFromDto(slot.question));
  const eSaved = explanationFromDto(slot.explanation);
  const eChanged = eSaved
    ? !same(ePayload, eSaved)
    : !explanationEmpty(form);

  const liveWords = countExplanationWords(ePayload);
  const overLimit = liveWords > wordLimit;

  /** Nilai mentah bila berbeda (null = sama / tidak ada pembanding). */
  const diff = (name: string): string | null => {
    if (!showDiff) return null;
    const [root, sub] = name.split('.');
    if (['stimulus', 'stem', 'concept'].includes(root) || root === 'option') {
      if (!rawQ) return null;
      const raw =
        root === 'option'
          ? rawQ.options?.[sub as OptionId] ?? ''
          : ((rawQ as unknown as Record<string, string | null>)[root] ?? '');
      const cur = getFieldValue(form, name);
      return raw.trim() === cur.trim() ? null : raw;
    }
    if (!rawE) return null;
    if (root === 'principle' || root === 'conclusion') {
      const raw = rawE[root] ?? '';
      return raw.trim() === getFieldValue(form, name).trim() ? null : raw;
    }
    if (root === 'step') {
      const idx = form.steps.findIndex((s) => String(s.uid) === sub);
      const rawSteps = [...(rawE.steps ?? [])].sort((a, b) => a.order - b.order);
      const raw = rawSteps[idx]?.statement ?? '';
      return raw.trim() === getFieldValue(form, name).trim() ? null : raw;
    }
    if (root === 'distractor') {
      const raw = rawE.distractorExplanations?.find((d) => d.optionId === sub)?.reason ?? '';
      return raw.trim() === getFieldValue(form, name).trim() ? null : raw;
    }
    return null;
  };

  const keyChangedFromRaw = showDiff && rawQ && rawQ.answerKey !== form.answerKey;
  const targetChangedFromRaw =
    showDiff && rawQ && (rawQ.cognitiveTarget ?? '') !== form.cognitiveTarget;
  const stepCountChanged =
    showDiff && rawE && (rawE.steps?.length ?? 0) !== form.steps.length;

  const diffCount = useMemo(() => {
    if (!rawQ && !rawE) return 0;
    let n = 0;
    const names = [
      'stimulus',
      'stem',
      'concept',
      ...OPTION_IDS.map((o) => `option.${o}`),
      'principle',
      'conclusion',
      ...form.steps.map((s) => `step.${s.uid}`),
      ...nonKeyOptions(form.answerKey).map((o) => `distractor.${o}`),
    ];
    for (const name of names) if (diff(name) !== null) n += 1;
    if (keyChangedFromRaw) n += 1;
    if (targetChangedFromRaw) n += 1;
    return n;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form, rawQ, rawE, showDiff]);

  // ---------------- validasi & simpan ----------------
  const validateClient = (): Errors => {
    const errs: Errors = {};
    if (qChanged || isNew) {
      if (!qPayload.stem) errs.stem = 'Stem wajib diisi.';
      const seen = new Map<string, OptionId>();
      for (const o of OPTION_IDS) {
        const v = qPayload.options[o];
        if (!v) errs[`options.${o}`] = `Opsi ${o} wajib diisi.`;
        else if (seen.has(v)) errs[`options.${o}`] = `Opsi ${o} sama dengan opsi ${seen.get(v)}.`;
        else seen.set(v, o);
      }
    }
    if (eChanged) {
      if (!ePayload.principle) errs.principle = 'Prinsip wajib diisi.';
      if (!ePayload.conclusion) errs.conclusion = 'Kesimpulan wajib diisi.';
      if (ePayload.steps.length === 0) errs.steps = 'Minimal satu langkah penalaran.';
      ePayload.steps.forEach((s, i) => {
        if (!s.statement) errs[`steps.${i}`] = `Langkah ${i + 1} wajib diisi.`;
      });
      ePayload.distractorExplanations.forEach((d) => {
        if (!d.reason) errs[`distractorExplanations.${d.optionId}`] = `Alasan opsi ${d.optionId} wajib diisi.`;
      });
    }
    return errs;
  };

  const absorbServerError = (err: unknown, part: 'question' | 'explanation'): boolean => {
    const info = parseApiError(err);
    if (info.status === 422 && info.code === 'DISTRACTOR_MISMATCH') {
      const exp = info.expected?.length ? ` Diharapkan opsi: ${info.expected.join(', ')}.` : '';
      setErrors({ distractorExplanations: `${info.message}${exp}` });
      return true;
    }
    if (info.status === 422 && info.fields && Object.keys(info.fields).length) {
      const mapped: Errors = {};
      for (const [k, v] of Object.entries(info.fields)) {
        let key = normalizeKey(k);
        // "steps.0" mengacu indeks; "distractorExplanations.0" bisa indeks → ubah ke huruf opsi.
        const m = key.match(/^distractorExplanations\.(\d+)$/);
        if (m) {
          const opt = nonKeyOptions(form.answerKey)[Number(m[1])];
          key = opt ? `distractorExplanations.${opt}` : 'distractorExplanations';
        }
        mapped[key] = v;
      }
      setErrors(mapped);
      setGeneralError(info.message || 'Isian belum valid.');
      return true;
    }
    setGeneralError(
      `${part === 'question' ? 'Gagal menyimpan soal' : 'Gagal menyimpan pembahasan'}: ${info.message}`,
    );
    return false;
  };

  const handleSave = async () => {
    setGeneralError(null);
    setNotice(null);
    if (!qChanged && !eChanged) {
      setNotice('Tidak ada perubahan untuk disimpan.');
      return;
    }
    const clientErrs = validateClient();
    setErrors(clientErrs);
    if (Object.keys(clientErrs).length) {
      setGeneralError('Masih ada isian yang belum valid. Periksa tanda merah.');
      return;
    }
    setSaving(true);
    let questionSaved = false;
    try {
      if (qChanged) {
        try {
          const updated = await updateQuestion(slot.id, qPayload);
          onSlotUpdated(updated);
          questionSaved = true;
        } catch (err) {
          absorbServerError(err, 'question');
          return;
        }
      }
      if (eChanged) {
        try {
          const updated = await updateExplanation(slot.id, ePayload);
          onSlotUpdated(updated);
        } catch (err) {
          absorbServerError(err, 'explanation');
          if (questionSaved) {
            setNotice(
              'Soal sudah tersimpan sebagai versi baru. Perbaiki pembahasan lalu simpan lagi.',
            );
          }
          return;
        }
      }
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Perubahan disimpan sebagai versi baru',
        showConfirmButton: false,
        timer: 2500,
      });
      onClose(true);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    if (qChanged || eChanged) {
      const res = await Swal.fire({
        icon: 'question',
        title: 'Batalkan suntingan?',
        text: 'Perubahan yang belum disimpan akan hilang. Tidak ada versi baru yang dibuat.',
        showCancelButton: true,
        confirmButtonText: 'Ya, batalkan',
        cancelButtonText: 'Lanjut menyunting',
      });
      if (!res.isConfirmed) return;
    }
    onClose(false);
  };

  // ---------------- tampilan ----------------
  const fieldProps = (name: string) => ({
    name,
    value: getFieldValue(form, name),
    undo,
    onUndo: handleUndo,
    registerRef,
    onFocusField: setFocusedName,
    onChangeField: handleChange,
    rawDiff: diff(name),
  });

  const unknownErrors = Object.entries(errors).filter(
    ([k]) => !KNOWN_ROOTS.includes(k.split('.')[0]),
  );

  const focusedLabel = (() => {
    if (!focusedName) return null;
    const [root, sub] = focusedName.split('.');
    if (root === 'option') return `Opsi ${sub}`;
    if (root === 'step') {
      const i = form.steps.findIndex((s) => String(s.uid) === sub);
      return `Langkah ${i + 1}`;
    }
    if (root === 'distractor') return `Alasan pengecoh ${sub}`;
    return (
      {
        stimulus: 'Stimulus',
        stem: 'Stem',
        concept: 'Konsep',
        principle: 'Prinsip',
        conclusion: 'Kesimpulan',
      } as Record<string, string>
    )[root];
  })();

  const sectionTitle = 'mb-3 text-sm font-semibold uppercase tracking-wide text-bodydark2';

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar notasi */}
      <div className="sticky top-20 z-10 rounded border border-stroke bg-gray-2 p-3 dark:border-strokedark dark:bg-boxdark-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium">Simbol logika:</span>
          {LOGIC_SYMBOLS.map((sym) => (
            <button
              key={sym}
              type="button"
              title={SYMBOL_TITLES[sym]}
              disabled={!focusedName}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => insertSymbol(sym)}
              className="h-8 min-w-[2rem] rounded border border-stroke bg-white px-2 font-mono text-base text-black hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 dark:border-strokedark dark:bg-boxdark dark:text-white"
            >
              {sym}
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-bodydark2">
          {focusedName
            ? `Disisipkan pada posisi kursor di: ${focusedLabel}.`
            : 'Klik salah satu isian dulu untuk menyisipkan simbol.'}{' '}
          Pintasan ketik: <code>-&gt;</code> → <code>→</code>, <code>&lt;-&gt;</code> →{' '}
          <code>↔</code>, <code>|-</code> → <code>⊢</code>, <code>|=</code> → <code>⊨</code>{' '}
          (bisa dibatalkan).
        </p>
      </div>

      {/* Info diff */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span>
          {isNew
            ? 'Slot ini gagal dibangkitkan; isian Anda akan menjadi versi pertama (diisi manual dosen).'
            : rawLoading
              ? 'Memuat versi mentah untuk perbandingan…'
              : rawQ || rawE
                ? `${diffCount} isian berbeda dari keluaran mentah model (versi 1).`
                : 'Tidak ada keluaran mentah model untuk dibandingkan.'}
        </span>
        {(rawQ || rawE) && (
          <label className="flex cursor-pointer items-center gap-1.5">
            <input type="checkbox" checked={showDiff} onChange={(e) => setShowDiff(e.target.checked)} />
            Sorot perbedaan dengan versi mentah
          </label>
        )}
      </div>

      {/* Soal */}
      <section>
        <h4 className={sectionTitle}>Soal</h4>
        <div className="flex flex-col gap-3">
          <LogicField
            {...fieldProps('stimulus')}
            label="Stimulus (opsional)"
            multiline
            rows={2}
            error={errors.stimulus}
          />
          <LogicField {...fieldProps('stem')} label="Stem" multiline rows={3} error={errors.stem} />
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium text-black dark:text-white">
              Opsi dan kunci jawaban
              {keyChangedFromRaw && (
                <span className="rounded bg-meta-6/15 py-0.5 px-1.5 text-xs font-normal text-meta-8">
                  kunci berubah (mentah: {rawQ?.answerKey})
                </span>
              )}
            </div>
            {errors.options && <p className="mb-1 text-xs text-danger">{errors.options}</p>}
            {errors.answerKey && <p className="mb-1 text-xs text-danger">{errors.answerKey}</p>}
            <div className="flex flex-col gap-2">
              {OPTION_IDS.map((o) => (
                <div key={o} className="flex items-start gap-3">
                  <label
                    className={`mt-1.5 flex w-20 flex-shrink-0 cursor-pointer items-center gap-1.5 text-sm font-semibold ${
                      form.answerKey === o ? 'text-success' : ''
                    }`}
                    title="Jadikan kunci"
                  >
                    <input
                      type="radio"
                      name={`key-${slot.id}`}
                      checked={form.answerKey === o}
                      onChange={() => changeKey(o)}
                    />
                    {o}
                    {form.answerKey === o && <span className="text-xs font-normal">kunci</span>}
                  </label>
                  <div className="flex-1">
                    <LogicField {...fieldProps(`option.${o}`)} error={errors[`options.${o}`]} />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <LogicField {...fieldProps('concept')} label="Konsep" error={errors.concept} />
            <div>
              <div className="mb-1 flex flex-wrap items-center gap-2 text-sm font-medium text-black dark:text-white">
                Sasaran kognitif
                {targetChangedFromRaw && (
                  <span className="rounded bg-meta-6/15 py-0.5 px-1.5 text-xs font-normal text-meta-8">
                    berubah dari versi mentah
                  </span>
                )}
              </div>
              <select
                value={form.cognitiveTarget}
                onChange={(e) =>
                  setForm((f) => ({ ...f, cognitiveTarget: e.target.value as CognitiveTarget | '' }))
                }
                className={`${fieldBase} ${
                  errors.cognitiveTarget ? 'border-danger' : 'border-stroke dark:border-form-strokedark'
                }`}
              >
                <option value="">— Belum ditentukan —</option>
                {COGNITIVE_TARGETS.map((t) => (
                  <option key={t} value={t}>
                    {COGNITIVE_TARGET_LABELS[t]}
                  </option>
                ))}
              </select>
              {errors.cognitiveTarget && (
                <p className="mt-1 text-xs text-danger">{errors.cognitiveTarget}</p>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Pembahasan */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h4 className={`${sectionTitle} mb-0`}>Pembahasan</h4>
          <span
            className={`text-sm font-medium ${overLimit ? 'text-danger' : 'text-black dark:text-white'}`}
            title="Hitungan langsung; nilai dari server menjadi acuan setelah disimpan."
          >
            {liveWords}/{wordLimit} kata
          </span>
        </div>
        <div className="flex flex-col gap-4">
          <div className="rounded border border-stroke p-3 dark:border-strokedark">
            <p className="mb-2 text-sm font-semibold text-black dark:text-white">
              Alasan kunci benar
            </p>
            <div className="flex flex-col gap-3">
              <LogicField
                {...fieldProps('principle')}
                label="Prinsip"
                multiline
                rows={2}
                error={errors.principle}
              />
              <LogicField
                {...fieldProps('conclusion')}
                label="Kesimpulan"
                multiline
                rows={2}
                error={errors.conclusion}
              />
            </div>
          </div>

          <div className="rounded border border-stroke p-3 dark:border-strokedark">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-black dark:text-white">Langkah penalaran</p>
              {stepCountChanged && (
                <span className="rounded bg-meta-6/15 py-0.5 px-1.5 text-xs text-meta-8">
                  jumlah langkah berubah (mentah: {rawE?.steps?.length ?? 0})
                </span>
              )}
            </div>
            {errors.steps && <p className="mb-2 text-xs text-danger">{errors.steps}</p>}
            <ol className="flex flex-col gap-2">
              {form.steps.map((s, i) => (
                <li key={s.uid} className="flex items-start gap-2">
                  <span className="mt-2 w-6 flex-shrink-0 text-right text-sm font-semibold">
                    {i + 1}.
                  </span>
                  <div className="flex-1">
                    <LogicField
                      {...fieldProps(`step.${s.uid}`)}
                      multiline
                      rows={2}
                      error={errors[`steps.${i}`]}
                    />
                  </div>
                  <div className="mt-1 flex flex-shrink-0 gap-1">
                    <button
                      type="button"
                      title="Naikkan"
                      disabled={i === 0}
                      onClick={() => moveStep(i, -1)}
                      className="h-7 w-7 rounded border border-stroke text-sm disabled:opacity-40 dark:border-strokedark"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      title="Turunkan"
                      disabled={i === form.steps.length - 1}
                      onClick={() => moveStep(i, 1)}
                      className="h-7 w-7 rounded border border-stroke text-sm disabled:opacity-40 dark:border-strokedark"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      title="Hapus langkah"
                      disabled={form.steps.length <= 1}
                      onClick={() => removeStep(s.uid)}
                      className="h-7 w-7 rounded border border-danger text-sm text-danger disabled:opacity-40"
                    >
                      ✕
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            <button
              type="button"
              onClick={addStep}
              className="mt-2 rounded border border-dashed border-primary py-1.5 px-3 text-sm font-medium text-primary hover:bg-primary/5"
            >
              + Tambah langkah
            </button>
          </div>

          <div className="rounded border border-stroke p-3 dark:border-strokedark">
            <p className="mb-2 text-sm font-semibold text-black dark:text-white">
              Alasan tiap pengecoh salah
            </p>
            <p className="mb-2 text-xs text-bodydark2">
              Satu alasan untuk setiap opsi selain kunci ({form.answerKey}). Daftar ini menyesuaikan
              otomatis saat kunci diganti.
            </p>
            {errors.distractorExplanations && (
              <p className="mb-2 text-xs text-danger">{errors.distractorExplanations}</p>
            )}
            <div className="flex flex-col gap-3">
              {nonKeyOptions(form.answerKey).map((o) => (
                <LogicField
                  key={o}
                  {...fieldProps(`distractor.${o}`)}
                  label={`Opsi ${o}${form.options[o] ? ` — ${form.options[o]}` : ''}`}
                  multiline
                  rows={2}
                  highlight={needsRewrite.includes(o) ? 'perlu ditulis ulang' : null}
                  error={errors[`distractorExplanations.${o}`]}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Galat & aksi */}
      {(generalError || unknownErrors.length > 0) && (
        <div className="rounded border border-danger/40 bg-danger/5 px-4 py-3 text-sm text-danger">
          {generalError && <p>{generalError}</p>}
          {unknownErrors.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {unknownErrors.map(([k, v]) => (
                <li key={k}>
                  {k}: {v}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {notice && (
        <div className="rounded border border-primary/40 bg-primary/5 px-4 py-3 text-sm text-primary">
          {notice}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stroke pt-4 dark:border-strokedark">
        <p className="text-xs text-bodydark2">
          Menyimpan membuat versi baru; keluaran mentah model tidak pernah ditimpa.
          {isNew && explanationEmpty(form) && ' Soal tanpa pembahasan belum bisa disetujui.'}
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleCancel}
            disabled={saving}
            className="rounded-md border border-stroke py-2 px-5 font-medium hover:shadow-1 disabled:opacity-60 dark:border-strokedark"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-md bg-primary py-2 px-5 font-medium text-white hover:bg-opacity-90 disabled:opacity-60"
          >
            {saving ? 'Menyimpan…' : 'Simpan versi baru'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SlotEditor;
