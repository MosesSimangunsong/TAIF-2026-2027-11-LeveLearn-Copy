"""Klien HTTP untuk API worker (ADR-0017 §4).

- Header `X-Worker-Token` di setiap permintaan.
- Percobaan ulang (backoff eksponensial) HANYA untuk galat jaringan
  (koneksi putus, timeout). Respons HTTP 4xx/5xx tidak diulang; backend
  bersifat idempoten sehingga pengulangan setelah timeout aman.
"""
from __future__ import annotations

import json
import logging
import time
from pathlib import Path
from typing import Any, Callable

import requests

log = logging.getLogger(__name__)


class ApiError(Exception):
    """Respons HTTP non-2xx dari backend (`{message, code}`)."""

    def __init__(self, status: int, message: str, code: str | None = None, body: Any = None, url: str = ""):
        super().__init__(f"HTTP {status} {code or ''} {url}: {message}".strip())
        self.status, self.message, self.code, self.body, self.url = status, message, code, body, url


class AuthError(ApiError):
    """401: token worker salah. Tidak ada gunanya melanjutkan loop."""


class WorkerClient:
    def __init__(self, base_url: str, token: str, *, timeout: float = 60.0, upload_timeout: float = 300.0,
                 max_retries: int = 5, backoff: float = 2.0, session: requests.Session | None = None,
                 sleep: Callable[[float], None] = time.sleep):
        self.base = base_url.rstrip("/")
        self.timeout, self.upload_timeout = timeout, upload_timeout
        self.max_retries, self.backoff = max_retries, backoff
        self.s = session or requests.Session()
        self.s.headers.update({"X-Worker-Token": token, "User-Agent": "levelearn-qg-worker/0.1"})
        self._sleep = sleep

    # ------------------------------------------------------------ inti
    def _url(self, path: str) -> str:
        return path if path.startswith("http") else f"{self.base}{path if path.startswith('/') else '/' + path}"

    def _request(self, method: str, path: str, *, timeout: float | None = None, files_factory=None,
                 **kw) -> requests.Response:
        url = self._url(path)
        percobaan = 0
        while True:
            try:
                if files_factory is not None:  # berkas harus dibuka ulang di tiap percobaan
                    with files_factory() as files:
                        r = self.s.request(method, url, files=files, timeout=timeout or self.timeout, **kw)
                else:
                    r = self.s.request(method, url, timeout=timeout or self.timeout, **kw)
            except (requests.ConnectionError, requests.Timeout) as e:
                percobaan += 1
                if percobaan > self.max_retries:
                    raise
                jeda = self.backoff * (2 ** (percobaan - 1))
                log.warning("Galat jaringan %s %s (%s); ulang %d/%d dalam %.1f dtk",
                            method, url, e.__class__.__name__, percobaan, self.max_retries, jeda)
                self._sleep(jeda)
                continue
            if r.status_code >= 400:
                self._raise(r, url)
            return r

    @staticmethod
    def _raise(r: requests.Response, url: str):
        try:
            body = r.json()
        except ValueError:
            body = r.text[:500]
        msg = body.get("message", "") if isinstance(body, dict) else str(body)
        code = body.get("code") if isinstance(body, dict) else None
        cls = AuthError if r.status_code == 401 else ApiError
        raise cls(r.status_code, msg, code, body, url)

    def _post_json(self, path: str, body: dict) -> dict:
        r = self._request("POST", path, json=body)
        return r.json() if r.content else {}

    # ------------------------------------------------------------ endpoint
    def claim(self, worker_id: str) -> dict | None:
        r = self._request("POST", "/api/worker/jobs/claim", json={"workerId": worker_id})
        if r.status_code == 204 or not r.content:
            return None
        return r.json().get("job")

    def download_video(self, job: dict, dest: Path, chunk: int = 1 << 20) -> Path:
        path = job.get("videoPath") or f"/api/worker/jobs/{job['id']}/video"
        return self._unduh(path, dest, "video", chunk)

    def segment_context(self, job_id: int, segment_id: int) -> dict:
        """Job SEGMENT (ADR-0017 §7.3): segmen, potongan transkrip, dan daftar frame yang sudah ada."""
        return self._request("GET", f"/api/worker/jobs/{job_id}/segments/{segment_id}/context").json()

    def download_frame(self, job_id: int, frame: dict, dest: Path) -> Path:
        """Frame JPEG job SEGMENT: `frame.path` dari context, atau /frames/:frameId bila hanya ada id."""
        path = frame.get("path") or f"/api/worker/jobs/{job_id}/frames/{frame['id']}"
        return self._unduh(path, dest, "frame")

    def _unduh(self, path: str, dest: Path, jenis: str, chunk: int = 1 << 20) -> Path:
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(dest.suffix + ".part")
        percobaan = 0
        while True:
            try:
                r = self._request("GET", path, stream=True, timeout=self.upload_timeout)
                with open(tmp, "wb") as f:
                    for blok in r.iter_content(chunk):
                        f.write(blok)
                break
            except (requests.ConnectionError, requests.Timeout, requests.exceptions.ChunkedEncodingError) as e:
                # Putus di tengah stream: unduh ulang dari awal (backoff sama).
                percobaan += 1
                if percobaan > self.max_retries:
                    raise
                log.warning("Unduhan %s terputus (%s); ulang %d/%d", jenis, e.__class__.__name__,
                            percobaan, self.max_retries)
                self._sleep(self.backoff * (2 ** (percobaan - 1)))
        tmp.replace(dest)
        return dest

    def heartbeat(self, job_id: int, stage: str, progress: int, message: str = "") -> dict:
        return self._post_json(f"/api/worker/jobs/{job_id}/heartbeat",
                               {"stage": stage, "progress": int(max(0, min(100, progress))), "message": message})

    def post_transcript(self, job_id: int, model_run: dict, chunks: list[dict]) -> dict:
        return self._post_json(f"/api/worker/jobs/{job_id}/transcript", {"modelRun": model_run, "chunks": chunks})

    def post_segments(self, job_id: int, model_run: dict, segments: list[dict]) -> list[dict]:
        r = self._post_json(f"/api/worker/jobs/{job_id}/segments", {"modelRun": model_run, "segments": segments})
        return r["segments"]

    def post_frames(self, job_id: int, segment_id: int, frames: list) -> dict:
        """frames: daftar objek dengan atribut code, t_abs, path, width, height."""
        meta = [{"code": f.code, "tAbsSec": f.t_abs, "fileName": f.path.name, "width": f.width,
                 "height": f.height} for f in frames]

        class _Berkas:
            def __enter__(self_inner):
                self_inner.fh = [open(f.path, "rb") for f in frames]
                return [("frames", (f.path.name, fh, "image/jpeg")) for f, fh in zip(frames, self_inner.fh)] + \
                    [("meta", (None, json.dumps(meta, ensure_ascii=False), "application/json"))]

            def __exit__(self_inner, *a):
                for fh in self_inner.fh:
                    fh.close()

        r = self._request("POST", f"/api/worker/jobs/{job_id}/segments/{segment_id}/frames",
                          files_factory=_Berkas, timeout=self.upload_timeout)
        return r.json() if r.content else {}

    def post_qg(self, job_id: int, segment_id: int, qg_result: dict) -> list[dict]:
        return self._post_json(f"/api/worker/jobs/{job_id}/segments/{segment_id}/qg", qg_result)["slots"]

    def post_ae(self, job_id: int, slot_id: int, ae_result: dict) -> dict:
        return self._post_json(f"/api/worker/jobs/{job_id}/slots/{slot_id}/ae", ae_result)

    def complete(self, job_id: int) -> dict:
        return self._post_json(f"/api/worker/jobs/{job_id}/complete", {})

    def fail(self, job_id: int, stage: str, message: str) -> dict:
        return self._post_json(f"/api/worker/jobs/{job_id}/fail", {"stage": stage, "message": message[:2000]})
