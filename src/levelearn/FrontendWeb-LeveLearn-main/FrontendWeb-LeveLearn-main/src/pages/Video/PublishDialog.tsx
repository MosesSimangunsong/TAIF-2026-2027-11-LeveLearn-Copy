// Dialog konfirmasi Terbitkan (LV-025), diisi dari GET publish-preview (ADR-0017 §7.2).
// Terbit hanya membuat PublicationVersion; tidak menulis ke Assessment (ADR-0018).
import React, { useCallback, useEffect, useState } from 'react';
import { getPublishPreview, parseApiError, publishVideo } from '../../api/videoApi';
import { PublishPreviewResponse, PublishResult } from '../../dto/VideoDto';
import { jobErrorMessage, toast } from './processShared';
import { shortText } from './reviewShared';
import { formatDateTime, inputClass } from './shared';

interface Props {
  videoId: number;
  onClose: () => void;
  onPublished: (result: PublishResult) => void;
}

const PublishDialog: React.FC<Props> = ({ videoId, onClose, onPublished }) => {
  const [preview, setPreview] = useState<PublishPreviewResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string>('');
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setPreview(null);
    setLoadError(null);
    try {
      const p = await getPublishPreview(videoId);
      setPreview(p);
      const chapters = p.chapters ?? [];
      const candidates = [p.defaultChapterId, p.currentPublication?.chapterId];
      const initial = candidates.find((c) => c !== null && c !== undefined && chapters.some((ch) => ch.id === c));
      setChapterId(initial !== undefined && initial !== null ? String(initial) : '');
    } catch (err) {
      setLoadError(parseApiError(err).message);
    }
  }, [videoId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const counts = preview?.counts;
  const items = preview?.items ?? [];
  const chapters = preview?.chapters ?? [];
  const warnings = [...(preview?.warnings ?? [])];
  if (preview && chapters.length === 0 && !warnings.some((w) => w.code === 'NO_CHAPTER')) {
    warnings.push({
      code: 'NO_CHAPTER',
      message: 'Course ini belum memiliki chapter. Buat chapter terlebih dahulu sebelum menerbitkan.',
    });
  }
  const jobActive = warnings.some((w) => w.code === 'JOB_ACTIVE');
  const current = preview?.currentPublication ?? null;
  const chapterName = (id: number | null | undefined) =>
    chapters.find((c) => c.id === id)?.name ?? (id ? `Chapter #${id}` : '-');

  const blockers: string[] = [];
  if (preview && items.length === 0) blockers.push('Belum ada soal yang disetujui.');
  if (jobActive) blockers.push('Tunggu sampai proses yang sedang berjalan selesai.');
  if (preview && chapters.length === 0) blockers.push('Course belum memiliki chapter.');
  const canSubmit = !!preview && !busy && blockers.length === 0;

  const submit = async () => {
    setChapterError(null);
    setSubmitError(null);
    if (!chapterId) {
      setChapterError('Pilih chapter tujuan.');
      return;
    }
    setBusy(true);
    try {
      const result = await publishVideo(videoId, Number(chapterId));
      if (result.created) {
        toast(
          'success',
          'Soal diterbitkan',
          `${result.publication.itemCount} soal diterbitkan ke ${chapterName(result.publication.chapterId)}.`,
        );
      } else {
        toast('info', 'Tidak ada perubahan sejak publikasi terakhir', 'Publikasi yang berlaku tetap dipakai.');
      }
      onPublished(result);
    } catch (err) {
      const info = parseApiError(err);
      let msg: string;
      if (info.code === 'NOTHING_TO_PUBLISH') {
        msg = 'Tidak ada soal yang disetujui untuk diterbitkan.';
      } else if (info.code === 'VALIDATION' && info.fields?.chapterId) {
        setChapterError(info.fields.chapterId);
        msg = info.fields.chapterId;
      } else {
        msg = jobErrorMessage(info);
      }
      setSubmitError(msg);
      toast('error', 'Gagal menerbitkan', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-99999 flex items-center justify-center bg-black/50 p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="publish-dialog-title"
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-md bg-white shadow-default dark:bg-boxdark"
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="border-b border-stroke px-6 py-4 dark:border-strokedark">
          <h3 id="publish-dialog-title" className="text-lg font-semibold text-black dark:text-white">
            Terbitkan soal ke mahasiswa?
          </h3>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 text-sm">
          {!preview && !loadError && (
            <div className="py-8 text-center">
              <div className="mx-auto mb-3 h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              Memuat pratinjau…
            </div>
          )}
          {loadError && (
            <p className="text-danger">
              Gagal memuat pratinjau: {loadError}{' '}
              <button type="button" onClick={load} className="text-primary hover:underline">
                Coba lagi
              </button>
            </p>
          )}

          {preview && counts && (
            <div className="flex flex-col gap-4">
              <p className="rounded bg-gray-2 px-4 py-3 text-black dark:bg-boxdark-2 dark:text-white">
                <span className="font-semibold text-success">{counts.approved} soal disetujui</span> dari{' '}
                {counts.reviewable} yang dapat diperiksa ·{' '}
                <span className="text-warning">{counts.needsRevision} perlu revisi</span> ·{' '}
                <span className="text-danger">{counts.rejected} ditolak</span> · {counts.draft} belum
                diperiksa
              </p>

              {items.length > 0 && (
                <details className="rounded border border-stroke dark:border-strokedark">
                  <summary className="cursor-pointer select-none px-3 py-2 font-medium">
                    Soal yang akan terbit ({items.length})
                  </summary>
                  <ul className="max-h-48 overflow-y-auto border-t border-stroke px-3 py-2 dark:border-strokedark">
                    {[...items]
                      .sort((a, b) => a.segmentIndex - b.segmentIndex || a.slotIndex - b.slotIndex)
                      .map((it) => (
                        <li key={it.slotId} className="py-1">
                          <span className="font-semibold">
                            Soal {it.segmentIndex}.{it.slotIndex}
                          </span>{' '}
                          {shortText(it.stem, 110)}
                        </li>
                      ))}
                  </ul>
                </details>
              )}

              {warnings.length > 0 && (
                <ul className="flex flex-col gap-1.5 rounded border border-warning/40 bg-warning/5 px-4 py-3 text-warning">
                  {warnings.map((w, i) => (
                    <li key={`${w.code}-${i}`} className="flex gap-2">
                      <span aria-hidden>⚠</span>
                      <span>{w.message}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div>
                <label htmlFor="publish-chapter" className="mb-1.5 block font-medium text-black dark:text-white">
                  Chapter tujuan <span className="text-danger">*</span>
                </label>
                <select
                  id="publish-chapter"
                  className={inputClass}
                  value={chapterId}
                  disabled={busy || chapters.length === 0}
                  onChange={(ev) => {
                    setChapterId(ev.target.value);
                    setChapterError(null);
                  }}
                >
                  <option value="">{chapters.length ? '— Pilih chapter —' : 'Belum ada chapter'}</option>
                  {chapters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {chapterError && <p className="mt-1 text-xs text-danger">{chapterError}</p>}
              </div>

              <div className="rounded border border-stroke px-4 py-3 dark:border-strokedark">
                {current ? (
                  <>
                    <p className="text-black dark:text-white">
                      Publikasi saat ini: #{current.id} · {current.itemCount} soal ·{' '}
                      {chapterName(current.chapterId)}
                    </p>
                    <p className="text-xs text-bodydark2">
                      {current.publishedBy?.name ?? '-'} · {formatDateTime(current.publishedAt)}
                    </p>
                    <p
                      className={`mt-1 text-xs font-medium ${
                        preview.changedSinceLastPublication ? 'text-warning' : 'text-bodydark2'
                      }`}
                    >
                      {preview.changedSinceLastPublication
                        ? '● Ada perubahan sejak publikasi terakhir; terbit ulang membuat versi publikasi baru.'
                        : 'Tidak ada perubahan sejak publikasi terakhir.'}
                    </p>
                  </>
                ) : (
                  <p>Video ini belum pernah diterbitkan.</p>
                )}
              </div>

              <p className="rounded bg-primary/5 px-3 py-2 text-xs text-primary">
                Hanya soal yang disetujui yang diterbitkan. Mahasiswa melihat versi ini setelah tampilan
                mahasiswa tersedia.
              </p>

              {submitError && (
                <p className="rounded border border-danger/40 bg-danger/5 px-3 py-2 text-danger">
                  {submitError}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 border-t border-stroke px-6 py-4 dark:border-strokedark">
          {preview && blockers.length > 0 && (
            <p className="text-xs text-bodydark2">{blockers.join(' ')}</p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="rounded-md border border-stroke py-2 px-5 font-medium hover:shadow-1 disabled:opacity-60 dark:border-strokedark"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={submit}
              disabled={!canSubmit}
              className="rounded-md bg-primary py-2 px-5 font-medium text-white hover:bg-opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? 'Menerbitkan…' : 'Ya, Terbitkan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublishDialog;
