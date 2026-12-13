"""Loop worker: preflight -> claim -> tahap berurutan (heartbeat tiap tahap) -> complete / fail.

Urutan panggilan job `scope=ALL` (ADR-0017 §4, §7.3):
  claim, heartbeat(TRANSCRIBING), GET video, POST transcript,
  heartbeat(SEGMENTING), POST segments,
  heartbeat(EXTRACTING_FRAMES), [POST frames per segmen],
  heartbeat(GENERATING), [POST qg per segmen, lalu POST ae per slot OK],
  heartbeat(VALIDATING), POST complete.
Job `scope=SEGMENT` (§7.3): tanpa ASR, segmentasi, maupun ekstraksi frame:
  claim, heartbeat(GENERATING), GET segments/:segmentId/context, GET frames/:frameId (per frame),
  POST qg segmen itu, POST ae per slot OK, heartbeat(VALIDATING), POST complete.
Galat di tahap mana pun -> POST fail {stage, message}, lalu lanjut ke pekerjaan berikutnya.
Preflight tahap (mis. qwen butuh CUDA) dijalankan SEBELUM klaim; gagal -> kode keluar 2 tanpa klaim.
"""
from __future__ import annotations

import json
import logging
import shutil
import threading
import time
import traceback
from pathlib import Path

import requests

from . import media
from .client import ApiError, AuthError, WorkerClient
from .config import Config
from .qg_mapping import map_ae, map_qg
from .stages import Frame, JobContext, Segment, Stages, build_stages

log = logging.getLogger(__name__)

# Rentang progres (0–100) per tahap.
PROGRES = {"TRANSCRIBING": (0, 15), "SEGMENTING": (15, 20), "EXTRACTING_FRAMES": (20, 40),
           "GENERATING": (40, 95), "VALIDATING": (95, 99)}


class _Heartbeat:
    """Heartbeat terkini + pengulang di latar (agar tahap panjang tidak dianggap mati oleh reaper)."""

    def __init__(self, client: WorkerClient, cfg: Config, job_id: int):
        self.client, self.cfg, self.job_id = client, cfg, job_id
        self.stage, self.progress, self.message = "TRANSCRIBING", 0, ""
        self._stop = threading.Event()
        self._lock = threading.Lock()
        self._thread = None
        if cfg.heartbeat_interval_sec > 0:
            # Klien terpisah: requests.Session tidak dijamin aman dipakai lintas thread.
            self._bg_client = WorkerClient(cfg.backend_url, cfg.worker_token, timeout=cfg.request_timeout_sec,
                                           max_retries=1, backoff=cfg.retry_backoff_sec)
            self._thread = threading.Thread(target=self._loop, daemon=True, name=f"heartbeat-{job_id}")
            self._thread.start()

    def kirim(self, stage: str, progress: float, message: str = ""):
        with self._lock:
            self.stage, self.progress, self.message = stage, int(progress), message
        log.info("[job %s] %s %d%% %s", self.job_id, stage, int(progress), message)
        self.client.heartbeat(self.job_id, stage, int(progress), message)

    def _loop(self):
        while not self._stop.wait(self.cfg.heartbeat_interval_sec):
            with self._lock:
                s, p, m = self.stage, self.progress, self.message
            try:
                self._bg_client.heartbeat(self.job_id, s, p, m)
            except Exception as e:  # heartbeat latar tidak boleh menjatuhkan pekerjaan
                log.warning("heartbeat latar gagal: %s", e)

    def stop(self):
        self._stop.set()
        if self._thread:
            self._thread.join(timeout=5)


def _progres(stage: str, frac: float) -> int:
    a, b = PROGRES[stage]
    return round(a + (b - a) * max(0.0, min(1.0, frac)))


def _id_sah(seg: Segment, run: dict) -> set[str]:
    """ID yang sah untuk evidence_ids: potongan transkrip + frame yang BENAR-BENAR ditampilkan ke model.
    Mode T: hanya transkrip. ModelRun tanpa daftar frame (tahap tiruan): semua frame segmen."""
    if run.get("inputMode") == "T":
        return seg.evidence_ids(frames=False)
    tampil = (run.get("extra") or {}).get("frameIds")
    if tampil is None:
        return seg.evidence_ids()
    return seg.evidence_ids(frames=False) | {str(i) for i in tampil}


def _simpan_json(work: Path, nama: str, obj) -> None:
    """Jejak lokal (folder kerja/model_runs) untuk dikirim balik bila ada masalah; dihapus bersama folder
    kerja kecuali KEEP_WORK_FILES=true."""
    try:
        p = work / "model_runs" / nama
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    except OSError as e:
        log.warning("gagal menyimpan %s: %s", nama, e)


def _potongan_segmen(chunks: list[dict], seg_def: dict) -> list[dict]:
    kode = [c["code"] for c in chunks]
    i, j = kode.index(seg_def["startChunk"]), kode.index(seg_def["endChunk"])
    return chunks[i:j + 1]


class Runner:
    def __init__(self, cfg: Config, client: WorkerClient | None = None, stages: Stages | None = None,
                 sleep=time.sleep):
        self.cfg = cfg
        self.client = client or WorkerClient(cfg.backend_url, cfg.worker_token, timeout=cfg.request_timeout_sec,
                                             upload_timeout=cfg.upload_timeout_sec, max_retries=cfg.max_retries,
                                             backoff=cfg.retry_backoff_sec)
        self.stages = stages or build_stages(cfg)
        self._sleep = sleep

    # ------------------------------------------------------------ loop
    def run(self, once: bool = False) -> int:
        """Kembalikan kode keluar: 0 sukses, 1 pekerjaan terakhir gagal (mode --once), 2 konfigurasi/token."""
        masalah = self.stages.preflight()
        if masalah:
            log.error("Pemeriksaan awal tahap gagal (pekerjaan TIDAK diklaim): %s. Di mesin tanpa GPU pakai "
                      "SEGMENTER/QG/AE=mock (ADR-0017 §6).", "; ".join(masalah))
            return 2
        log.info("Worker %s mode=%s tahap=%s backend=%s", self.cfg.worker_id, self.cfg.worker_mode,
                 self.cfg.pilihan_tahap(), self.cfg.backend_url)
        while True:
            try:
                job = self.client.claim(self.cfg.worker_id)
            except AuthError as e:
                log.error("Token worker ditolak (401): %s. Periksa WORKER_TOKEN.", e.message)
                return 2
            except (requests.ConnectionError, requests.Timeout, ApiError) as e:
                log.warning("claim gagal: %s; coba lagi dalam %.0f dtk", e, self.cfg.poll_interval_sec)
                self._sleep(self.cfg.poll_interval_sec)
                continue
            if job is None:
                log.debug("antrean kosong")
                self._sleep(self.cfg.poll_interval_sec)
                continue
            try:
                ok = self.process(job)
            except AuthError as e:
                log.error("Token worker ditolak (401) di tengah pekerjaan: %s", e.message)
                return 2
            if once:
                return 0 if ok else 1

    # ------------------------------------------------------------ satu pekerjaan
    def process(self, job: dict) -> bool:
        job_id = job["id"]
        log.info("[job %s] diklaim: video %s '%s' (attempt %s, scope %s%s)", job_id, job.get("videoId"),
                 job.get("title"), job.get("attempt"), job.get("scope") or "ALL",
                 f", segmen {job.get('segmentId')}" if job.get("segmentId") else "")
        work = Path(self.cfg.work_dir) / f"job_{job_id}_a{job.get('attempt', 1)}"
        hb = _Heartbeat(self.client, self.cfg, job_id)
        try:
            if (job.get("scope") or "ALL") == "SEGMENT":
                self._jalankan_segmen(job, work, hb)
            else:
                self._jalankan(job, work, hb)
            return True
        except AuthError:
            raise
        except Exception as e:
            pesan = f"{type(e).__name__}: {e}"
            if isinstance(e, ApiError) and isinstance(e.body, dict) and e.body.get("detail"):
                pesan += f" | detail: {e.body['detail']}"
            log.error("[job %s] gagal di tahap %s: %s\n%s", job_id, hb.stage, pesan, traceback.format_exc())
            try:
                self.client.fail(job_id, hb.stage, pesan)
            except Exception as e2:
                log.error("[job %s] laporan fail juga gagal: %s (reaper backend akan memulihkan)", job_id, e2)
            return False
        finally:
            hb.stop()
            if not self.cfg.keep_work_files:
                shutil.rmtree(work, ignore_errors=True)

    def _jalankan(self, job: dict, work: Path, hb: _Heartbeat):
        c, st, job_id = self.client, self.stages, job["id"]

        # 1. Transkripsi (termasuk unduh video)
        hb.kirim("TRANSCRIBING", 1, "Mengunduh video")
        video = c.download_video(job, work / "source.mp4")
        try:
            durasi = media.durasi_video(video)
        except media.MediaError as e:
            if not job.get("durationSec"):
                raise
            log.warning("ffprobe gagal (%s); memakai durationSec dari backend", e)
            durasi = float(job["durationSec"])
        ctx = JobContext(job=job, cfg=self.cfg, video_path=video, work_dir=work, duration_sec=round(durasi, 2),
                         report=lambda p, m="": hb.kirim(hb.stage, p, m))
        hb.kirim("TRANSCRIBING", 5, "Transkripsi")
        tr = st.transcriber.transcribe(ctx)
        if not tr.chunks:
            raise RuntimeError("Transkrip kosong: tidak ada ucapan yang terdeteksi")
        c.post_transcript(job_id, tr.model_run, tr.chunks)

        # 2. Segmentasi
        hb.kirim("SEGMENTING", _progres("SEGMENTING", 0), f"{len(tr.chunks)} potongan transkrip")
        sg = st.segmenter.segment(ctx, tr.chunks)
        _simpan_json(work, "segmentation.json", {"modelRun": sg.model_run, "segments": sg.segments})
        diterima = c.post_segments(job_id, sg.model_run, sg.segments)
        per_index = {d["index"]: d for d in sg.segments}
        segments = []
        for s in sorted(diterima, key=lambda x: x["index"]):
            d = per_index[s["index"]]
            segments.append(Segment(id=s["id"], index=s["index"], start_sec=float(s["startSec"]),
                                    end_sec=float(s["endSec"]), topic=d.get("topic", ""),
                                    chunks=_potongan_segmen(tr.chunks, d)))
        if len(segments) != len(sg.segments):
            raise RuntimeError(f"backend mengembalikan {len(segments)} segmen, dikirim {len(sg.segments)}")
        ctx.segments = segments
        n = len(segments)

        # 3. Frame
        hb.kirim("EXTRACTING_FRAMES", _progres("EXTRACTING_FRAMES", 0), f"{n} segmen")
        for i, seg in enumerate(segments):
            seg.frames = st.frame_extractor.extract(ctx, seg)
            if seg.frames:
                c.post_frames(job_id, seg.id, seg.frames)
            hb.kirim("EXTRACTING_FRAMES", _progres("EXTRACTING_FRAMES", (i + 1) / n),
                     f"Segmen {seg.index}: {len(seg.frames)} frame")

        # 4. QG + AE
        self._generasi(ctx, segments, hb)

        # 5. Selesai
        self._selesai(job_id, hb)

    def _jalankan_segmen(self, job: dict, work: Path, hb: _Heartbeat):
        """Job SEGMENT (ADR-0017 §7.3): konteks segmen + frame dari backend, lalu QG/AE segmen itu saja."""
        c, job_id = self.client, job["id"]
        segment_id = job.get("segmentId")
        if not segment_id:
            raise RuntimeError("job SEGMENT tanpa segmentId")
        hb.kirim("GENERATING", _progres("GENERATING", 0), f"Mengambil konteks segmen {segment_id}")
        k = c.segment_context(job_id, segment_id)
        s = k["segment"]
        if int(s["id"]) != int(segment_id):
            raise RuntimeError(f"context mengembalikan segmen {s['id']}, diminta {segment_id}")
        chunks = [{"code": x["code"], "startSec": float(x["startSec"]), "endSec": float(x["endSec"]),
                   "text": x["text"]} for x in k.get("chunks") or []]
        if not chunks:
            raise RuntimeError(f"segmen {segment_id} tanpa potongan transkrip")
        seg = Segment(id=int(s["id"]), index=int(s["index"]), start_sec=float(s["startSec"]),
                      end_sec=float(s["endSec"]), topic=s.get("topic") or "", chunks=chunks)
        folder = work / "frames" / f"seg{seg.index:02d}"
        for f in k.get("frames") or []:
            dest = c.download_frame(job_id, f, folder / f"{f['code']}.jpg")
            seg.frames.append(Frame(code=f["code"], t_abs=float(f["tAbsSec"]), path=dest,
                                    width=int(f.get("width") or 0), height=int(f.get("height") or 0)))
        seg.frames.sort(key=lambda fr: fr.code)
        seg.frame_info = {"source": "backend (job SEGMENT, frame yang sudah ada dipakai ulang)",
                          "selected": len(seg.frames), "selectedTimes": [fr.t_abs for fr in seg.frames]}
        durasi = float(job.get("durationSec") or seg.end_sec)
        ctx = JobContext(job=job, cfg=self.cfg, video_path=None, work_dir=work, duration_sec=round(durasi, 2),
                         report=lambda p, m="": hb.kirim(hb.stage, p, m), segments=[seg])
        log.info("[job %s] SEGMENT: segmen %d (%d potongan, %d frame)", job_id, seg.index, len(chunks),
                 len(seg.frames))
        self._generasi(ctx, [seg], hb)
        self._selesai(job_id, hb)

    def _generasi(self, ctx: JobContext, segments: list[Segment], hb: _Heartbeat):
        """QG per segmen lalu AE per slot OK (sama untuk job ALL dan SEGMENT, mock dan qwen)."""
        c, st, job_id, n = self.client, self.stages, ctx.job_id, len(segments)
        hb.kirim("GENERATING", _progres("GENERATING", 0), "Pembangkitan soal")
        for i, seg in enumerate(segments):
            out = st.question_generator.generate(ctx, seg)
            ids = _id_sah(seg, out.model_run)
            mapping = map_qg(out.raw_text, out.model_run, ids, teks_parse=out.text)
            _simpan_json(ctx.work_dir, f"qg_seg{seg.index:03d}.json", mapping.result)
            slots = c.post_qg(job_id, seg.id, mapping.result)
            ok_backend = [s for s in slots if s.get("status") == "OK" and s.get("slotIndex") in mapping.ok_questions]
            log.info("[job %s] segmen %d: slot %s", job_id, seg.index,
                     [(s["slotIndex"], s["status"]) for s in slots])
            for s in ok_backend:
                soal = mapping.ok_questions[s["slotIndex"]]
                ae_out = st.explanation_generator.explain(ctx, seg, soal)
                ids_ae = _id_sah(seg, ae_out.model_run)
                ae_res = map_ae(ae_out.raw_text, ae_out.model_run, soal, ids_ae, teks_parse=ae_out.text)
                _simpan_json(ctx.work_dir, f"ae_seg{seg.index:03d}_slot{s['slotIndex']}.json", ae_res)
                c.post_ae(job_id, s["id"], ae_res)
            hb.kirim("GENERATING", _progres("GENERATING", (i + 1) / n),
                     f"Segmen {seg.index}/{n}: {len(ok_backend)} soal OK")

    def _selesai(self, job_id: int, hb: _Heartbeat):
        hb.kirim("VALIDATING", _progres("VALIDATING", 0), "Menyelesaikan")
        hasil = self.client.complete(job_id)
        log.info("[job %s] selesai: videoStatus=%s", job_id, hasil.get("videoStatus"))
