// Tab "Segmen & Transkrip" (LV-022): transkrip ASR mentah dan frame per segmen, hanya-baca.
// Tidak ada isian yang dapat disunting dan tidak ada ringkasan AI (proposal §1.4 butir 8).
import React, { useEffect, useRef, useState } from 'react';
import { frameUrl, getSegmentSource, parseApiError } from '../../api/videoApi';
import { ReviewSegment, SegmentFrame, SegmentSourceResponse } from '../../dto/VideoDto';
import { formatClock, formatRange } from './reviewShared';

export interface EvidenceHighlight {
  segmentId: number;
  /** Label soal, mis. "Soal 1.2". */
  label: string;
  codes: string[];
}

type SourceState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ok'; data: SegmentSourceResponse };

interface Props {
  videoId: number;
  segments: ReviewSegment[];
  onSeek: (sec: number) => void;
  highlight: EvidenceHighlight | null;
  reprocessingSegmentId: number | null;
  /** Tab sedang terlihat (untuk menggulir ke bukti saat tab dibuka). */
  active: boolean;
}

const HL = 'bg-warning/20 ring-2 ring-warning';

const FrameLightbox: React.FC<{
  videoId: number;
  frame: SegmentFrame;
  highlighted: boolean;
  onClose: () => void;
  onSeek: (sec: number) => void;
}> = ({ videoId, frame, highlighted, onClose, onSeek }) => {
  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-99999 flex items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      <div className="flex max-h-full max-w-5xl flex-col gap-3" onClick={(ev) => ev.stopPropagation()}>
        <img
          src={frameUrl(videoId, frame.id)}
          alt={`Frame ${frame.code} pada ${formatClock(frame.tAbsSec)}`}
          className="max-h-[80vh] w-auto rounded object-contain"
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-white">
          <span>
            {frame.code} · {formatClock(frame.tAbsSec)}
            {frame.width && frame.height ? ` · ${frame.width}×${frame.height}` : ''}
            {highlighted && ' · dirujuk sebagai bukti'}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onSeek(frame.tAbsSec);
                onClose();
              }}
              className="rounded border border-white py-1 px-3 hover:bg-white hover:text-black"
            >
              ▶ Putar dari sini
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded border border-white py-1 px-3 hover:bg-white hover:text-black"
            >
              Tutup
            </button>
          </span>
        </div>
      </div>
    </div>
  );
};

const SegmentSourcePanel: React.FC<Props> = ({
  videoId,
  segments,
  onSeek,
  highlight,
  reprocessingSegmentId,
  active,
}) => {
  const [sources, setSources] = useState<Record<number, SourceState>>({});
  const [expanded, setExpanded] = useState<Set<number>>(() =>
    new Set(segments.length ? [segments[0].id] : []),
  );
  const [lightbox, setLightbox] = useState<{ frame: SegmentFrame; highlighted: boolean } | null>(
    null,
  );
  const requested = useRef(new Set<number>());
  const firstHlRef = useRef<HTMLElement | null>(null);

  const load = (segId: number, force = false) => {
    if (requested.current.has(segId) && !force) return;
    requested.current.add(segId);
    setSources((s) => ({ ...s, [segId]: { status: 'loading' } }));
    getSegmentSource(videoId, segId)
      .then((data) => setSources((s) => ({ ...s, [segId]: { status: 'ok', data } })))
      .catch((err) =>
        setSources((s) => ({
          ...s,
          [segId]: { status: 'error', message: parseApiError(err).message },
        })),
      );
  };

  // Buka otomatis segmen milik soal yang sedang dibuka.
  useEffect(() => {
    if (!highlight) return;
    setExpanded((cur) => (cur.has(highlight.segmentId) ? cur : new Set(cur).add(highlight.segmentId)));
  }, [highlight]);

  // Bila daftar segmen berganti (proses ulang seluruh video), pastikan ada yang terbuka.
  useEffect(() => {
    setExpanded((cur) => {
      const valid = new Set([...cur].filter((id) => segments.some((s) => s.id === id)));
      if (valid.size === 0 && segments.length) valid.add(segments[0].id);
      return valid;
    });
  }, [segments]);

  useEffect(() => {
    expanded.forEach((id) => load(id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded, videoId]);

  // Gulir ke bukti pertama setelah data segmen yang disorot termuat.
  const hlState = highlight ? sources[highlight.segmentId] : undefined;
  useEffect(() => {
    if (active && highlight && hlState?.status === 'ok') {
      requestAnimationFrame(() =>
        firstHlRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }),
      );
    }
  }, [active, highlight, hlState?.status]);

  const toggle = (segId: number) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (next.has(segId)) next.delete(segId);
      else next.add(segId);
      return next;
    });

  if (!segments.length) return <p className="px-5 py-6 text-sm">Belum ada segmen.</p>;

  firstHlRef.current = null;

  return (
    <div>
      <p className="border-b border-stroke px-5 py-3 text-xs text-bodydark2 dark:border-strokedark">
        Sumber pemeriksaan, hanya-baca. Teks adalah transkrip ASR mentah yang dipakai model. Klik baris
        transkrip atau waktu untuk memutar video dari titik itu.
      </p>

      {highlight && (
        <div className="border-b border-stroke bg-warning/5 px-5 py-2.5 text-sm dark:border-strokedark">
          Menyorot bukti untuk <span className="font-semibold">{highlight.label}</span>:{' '}
          {highlight.codes.length ? highlight.codes.join(', ') : 'soal ini tidak mencantumkan bukti'}
        </div>
      )}

      {segments.map((seg) => {
        const open = expanded.has(seg.id);
        const st = sources[seg.id];
        const codes = highlight && highlight.segmentId === seg.id ? new Set(highlight.codes) : null;
        let firstAssigned = false;
        const hlRef = (el: HTMLElement | null) => {
          if (el && !firstAssigned) {
            firstAssigned = true;
            firstHlRef.current = el;
          }
        };
        const missing =
          codes && st?.status === 'ok'
            ? [...codes].filter(
                (c) =>
                  !st.data.chunks.some((ch) => ch.code === c) &&
                  !st.data.frames.some((f) => f.code === c),
              )
            : [];

        return (
          <section key={seg.id} className="border-b border-stroke last:border-b-0 dark:border-strokedark">
            <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-2 px-5 py-2.5 dark:bg-boxdark-2">
              <button
                type="button"
                onClick={() => toggle(seg.id)}
                className="flex items-center gap-2 text-sm font-semibold text-black dark:text-white"
                aria-expanded={open}
              >
                <span className="inline-block w-3 text-xs">{open ? '▾' : '▸'}</span>
                Segmen {seg.index}
                {seg.topic && <span className="font-normal text-bodydark2">· {seg.topic}</span>}
                {codes && (
                  <span className="rounded-full bg-warning/20 py-0.5 px-2 text-xs font-medium text-warning">
                    bukti {highlight?.label}
                  </span>
                )}
                {reprocessingSegmentId === seg.id && (
                  <span className="rounded-full bg-warning/10 py-0.5 px-2 text-xs font-medium text-warning">
                    Sedang dibangkitkan ulang
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onSeek(seg.startSec)}
                className="rounded-full border border-primary py-0.5 px-2.5 text-xs font-medium text-primary hover:bg-primary hover:text-white"
                title="Putar dari awal segmen"
              >
                {formatRange(seg.startSec, seg.endSec)}
              </button>
            </div>

            {open && (
              <div className="px-5 py-4">
                {(!st || st.status === 'loading') && <p className="text-sm">Memuat transkrip dan frame…</p>}
                {st?.status === 'error' && (
                  <p className="text-sm text-danger">
                    Gagal memuat sumber segmen: {st.message}{' '}
                    <button
                      type="button"
                      onClick={() => load(seg.id, true)}
                      className="text-primary hover:underline"
                    >
                      Coba lagi
                    </button>
                  </p>
                )}
                {st?.status === 'ok' && (
                  <div className="flex flex-col gap-5">
                    {missing.length > 0 && (
                      <p className="text-xs text-bodydark2">
                        Kode bukti tidak ditemukan pada segmen ini: {missing.join(', ')}
                      </p>
                    )}

                    <div>
                      <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-bodydark2">
                        Transkrip ({st.data.chunks.length})
                      </h4>
                      {st.data.chunks.length === 0 ? (
                        <p className="text-sm">Tidak ada potongan transkrip.</p>
                      ) : (
                        <ol className="flex max-h-96 flex-col gap-1 overflow-y-auto pr-1">
                          {[...st.data.chunks]
                            .sort((a, b) => a.startSec - b.startSec)
                            .map((ch) => {
                              const hl = !!codes?.has(ch.code);
                              return (
                                <li key={ch.code} ref={hl ? hlRef : undefined}>
                                  <button
                                    type="button"
                                    onClick={() => onSeek(ch.startSec)}
                                    title={`Putar dari ${formatClock(ch.startSec)}`}
                                    className={`flex w-full gap-3 rounded px-2 py-1.5 text-left text-sm hover:bg-gray-2 dark:hover:bg-boxdark-2 ${
                                      hl ? HL : ''
                                    }`}
                                  >
                                    <span className="w-24 flex-shrink-0 font-mono text-xs leading-5 text-primary">
                                      {formatClock(ch.startSec)} · {ch.code}
                                    </span>
                                    <span className="flex-1 whitespace-pre-wrap">{ch.text}</span>
                                  </button>
                                </li>
                              );
                            })}
                        </ol>
                      )}
                    </div>

                    <div>
                      <h4 className="mb-2 text-sm font-semibold uppercase tracking-wide text-bodydark2">
                        Frame ({st.data.frames.length})
                      </h4>
                      {st.data.frames.length === 0 ? (
                        <p className="text-sm">Tidak ada frame.</p>
                      ) : (
                        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                          {[...st.data.frames]
                            .sort((a, b) => a.tAbsSec - b.tAbsSec)
                            .map((f) => {
                              const hl = !!codes?.has(f.code);
                              return (
                                <li key={f.id} ref={hl ? hlRef : undefined}>
                                  <button
                                    type="button"
                                    onClick={() => setLightbox({ frame: f, highlighted: hl })}
                                    title="Perbesar"
                                    className={`block w-full overflow-hidden rounded border border-stroke text-left dark:border-strokedark ${
                                      hl ? HL : ''
                                    }`}
                                  >
                                    <img
                                      src={frameUrl(videoId, f.id)}
                                      alt={`Frame ${f.code}`}
                                      loading="lazy"
                                      className="aspect-video w-full bg-black object-contain"
                                    />
                                    <span className="block px-2 py-1 font-mono text-xs">
                                      {f.code} · {formatClock(f.tAbsSec)}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        );
      })}

      {lightbox && (
        <FrameLightbox
          videoId={videoId}
          frame={lightbox.frame}
          highlighted={lightbox.highlighted}
          onClose={() => setLightbox(null)}
          onSeek={onSeek}
        />
      )}
    </div>
  );
};

export default SegmentSourcePanel;
