"""Tahap transkripsi ASR nyata (LV-009, `TRANSCRIBER=faster_whisper`).

Alur: FFmpeg -> WAV mono 16 kHz -> faster-whisper (bahasa, VAD, beam dari konfigurasi)
-> potongan `T001…` dengan waktu absolut (detik, 0,01), berurutan dan tanpa tumpang tindih.

Pola pemanggilan mengikuti `src/finetuning-qg-ae/scripts/transkrip.py` (WhisperModel(...,
compute_type=...), transcribe(..., vad_filter=True), teks di-strip, waktu dibulatkan 0,01).
Bedanya: video di sini sudah utuh (tanpa offset), bahasa dipaksa `id`, dan ada perapian
potongan (klip tumpang tindih, buang teks kosong).

`faster_whisper` diimpor di dalam fungsi supaya mode tiruan tetap jalan tanpa paket itu.
Model Whisper dimuat sekali per proses (kunci: ukuran, perangkat, compute_type).
"""
from __future__ import annotations

import importlib.metadata as md
import logging
import time
from typing import Iterable

from .. import media
from ..modelrun import model_run
from .base import JobContext, TahapError, Transcriber, TranscriptOutput

log = logging.getLogger(__name__)

PESAN_TANPA_UCAPAN = ("Tidak ada ucapan yang terdeteksi pada video (ASR faster-whisper dengan VAD). "
                      "Periksa apakah video memiliki suara penjelasan dosen.")

_model_cache: dict[tuple, object] = {}


def versi_paket(nama: str) -> str | None:
    try:
        return md.version(nama)
    except md.PackageNotFoundError:
        return None


def muat_whisper(ukuran: str, device: str, compute_type: str):
    """WhisperModel sekali per proses untuk kombinasi (ukuran, perangkat, compute_type)."""
    kunci = (ukuran, device, compute_type)
    if kunci not in _model_cache:
        from faster_whisper import WhisperModel  # impor berat, hanya saat dipakai
        log.info("Memuat faster-whisper %s (%s, %s)…", ukuran, device, compute_type)
        _model_cache[kunci] = WhisperModel(ukuran, device=device, compute_type=compute_type)
    return _model_cache[kunci]


def rapikan_potongan(segmen: Iterable, durasi: float | None = None) -> list[dict]:
    """Ubah segmen Whisper (objek ber-atribut start/end/text, atau tuple) menjadi potongan kontrak.

    Aturan:
    - teks di-strip; segmen berteks kosong dibuang (bagian tanpa ucapan tidak jadi potongan);
    - waktu dijepit ke [0, durasi] lalu dibulatkan 0,01; diurutkan menurut start;
    - tumpang tindih diklip: start = max(start, end potongan sebelumnya);
    - bila setelah diklip panjangnya <= 0, teksnya digabung ke potongan sebelumnya (ucapan tidak hilang);
    - kode `T001…` diberikan setelah perapian.
    """
    mentah = []
    for s in segmen:
        if isinstance(s, (tuple, list)):
            a, b, teks = s
        else:
            a, b, teks = s.start, s.end, s.text
        teks = (teks or "").strip()
        if not teks:
            continue
        a, b = float(a), float(b)
        if durasi is not None:
            a, b = min(max(a, 0.0), durasi), min(max(b, 0.0), durasi)
        mentah.append((round(a, 2), round(b, 2), teks))
    mentah.sort(key=lambda x: (x[0], x[1]))

    hasil: list[dict] = []
    for a, b, teks in mentah:
        if hasil:
            a = max(a, hasil[-1]["endSec"])
        if b <= a:
            if hasil:
                hasil[-1]["text"] = f"{hasil[-1]['text']} {teks}"
                hasil[-1]["endSec"] = max(hasil[-1]["endSec"], b)
            continue  # potongan pertama dengan panjang 0: tidak ada rentang waktu yang bisa dipakai
        hasil.append({"code": "", "startSec": a, "endSec": b, "text": teks})
    for i, c in enumerate(hasil, start=1):
        c["code"] = f"T{i:03d}"
    return hasil


class FasterWhisperTranscriber(Transcriber):
    IMPLEMENTASI = "faster_whisper"

    def preflight(self) -> None:
        if versi_paket("faster-whisper") is None:
            raise RuntimeError("paket faster-whisper belum dipasang (pip install -r requirements.txt)")
        if not media.ada_ffmpeg():
            raise RuntimeError("ffmpeg tidak ditemukan di PATH (dibutuhkan untuk ekstraksi audio)")

    def transcribe(self, ctx: JobContext) -> TranscriptOutput:
        cfg = ctx.cfg
        t0 = time.perf_counter()
        wav = media.ekstrak_audio(ctx.video_path, ctx.work_dir / "audio_16k.wav")
        t_audio = time.perf_counter()
        model = muat_whisper(cfg.asr_model, cfg.asr_device, cfg.asr_compute_type)
        t_muat = time.perf_counter()
        segmen_iter, info = model.transcribe(str(wav), language=cfg.asr_language or None,
                                             vad_filter=cfg.asr_vad, beam_size=cfg.asr_beam_size)
        mentah, terakhir = [], 0.0
        durasi = ctx.duration_sec or float(getattr(info, "duration", 0) or 0) or None
        for s in segmen_iter:  # generator: transkripsi berjalan sambil diiterasi
            mentah.append((s.start, s.end, s.text))
            if durasi and s.end - terakhir >= 60:  # laporan progres tiap ±1 menit audio
                terakhir = s.end
                ctx.report(5 + round(10 * min(1.0, s.end / durasi)), f"ASR {s.end:.0f}/{durasi:.0f} dtk")
        chunks = rapikan_potongan(mentah, durasi)
        if not chunks:
            raise TahapError(PESAN_TANPA_UCAPAN)
        selesai = time.perf_counter()
        run = model_run(
            "ASR", "model", checkpoint=f"faster-whisper-{cfg.asr_model}", precision=cfg.asr_compute_type,
            generation={"language": cfg.asr_language or None, "beam_size": cfg.asr_beam_size,
                        "vad_filter": cfg.asr_vad},
            device=cfg.asr_device, duration_ms=int((selesai - t0) * 1000),
            extra={"implementation": self.IMPLEMENTASI, "modelSize": cfg.asr_model,
                   "computeType": cfg.asr_compute_type,
                   "packageVersions": {"faster-whisper": versi_paket("faster-whisper"),
                                       "ctranslate2": versi_paket("ctranslate2")},
                   "detectedLanguage": getattr(info, "language", None),
                   "languageProbability": round(float(getattr(info, "language_probability", 0) or 0), 4),
                   "audioDurationSec": round(float(getattr(info, "duration", 0) or 0), 2),
                   "speechDurationSec": (round(float(info.duration_after_vad), 2)
                                         if getattr(info, "duration_after_vad", None) is not None else None),
                   "rawSegments": len(mentah), "chunks": len(chunks),
                   "audioExtractMs": int((t_audio - t0) * 1000),
                   "loadMs": int((t_muat - t_audio) * 1000), "transcribeMs": int((selesai - t_muat) * 1000)})
        log.info("ASR: %d potongan dari %d segmen Whisper dalam %.1f dtk", len(chunks), len(mentah), selesai - t0)
        return TranscriptOutput(chunks, run)
