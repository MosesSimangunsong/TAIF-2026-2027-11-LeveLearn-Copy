"""Backend palsu (stdlib http.server) yang meniru API worker ADR-0017 §4 dan §7.3 untuk uji ujung-ke-ujung.

scope="ALL" (bawaan): alur lengkap dari video. scope="SEGMENT": claim mengembalikan segmentId, worker
mengambil `GET …/segments/:segmentId/context` dan `GET …/frames/:frameId`; `konteks` berisi
{"segment": {...}, "chunks": [...], "frames": [{"id", "code", "tAbsSec", "width", "height", "bytes"}]}.
"""
from __future__ import annotations

import json
import re
import threading
from email import policy
from email.parser import BytesParser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from kontrak import galat_segmen, slot_ok_valid, waktu_segmen


class FakeBackend:
    def __init__(self, video: Path | None, token: str = "rahasia-uji", duration: float = 137.0,
                 segments_422: bool = False, scope: str = "ALL", konteks: dict | None = None):
        self.video, self.token, self.duration = video, token, duration
        self.segments_422 = segments_422
        self.scope, self.konteks = scope, konteks
        self.calls: list[dict] = []
        self.job_given = False
        self.chunks: list[dict] = []
        self.segments: dict[int, dict] = {}     # segmentId -> {index, startSec, endSec}
        self.slots: dict[int, dict] = {}        # slotId -> slot
        self.segment_id = None
        if scope == "SEGMENT":
            seg = konteks["segment"]
            self.segment_id = seg["id"]
            self.segments[seg["id"]] = {"index": seg["index"], "startSec": seg["startSec"], "endSec": seg["endSec"]}
            self.chunks = list(konteks["chunks"])
        self._lock = threading.Lock()
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), self._handler())
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    @property
    def url(self) -> str:
        return f"http://127.0.0.1:{self.httpd.server_address[1]}"

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *a):
        self.httpd.shutdown()
        self.httpd.server_close()

    # ------------------------------------------------------------ routing
    def handle(self, method: str, path: str, headers, body: bytes):
        rec = {"method": method, "path": path, "token": headers.get("X-Worker-Token"),
               "contentType": headers.get("Content-Type", "")}
        if rec["contentType"].startswith("application/json") and body:
            rec["json"] = json.loads(body)
        elif rec["contentType"].startswith("multipart/form-data"):
            rec["multipart"] = _parse_multipart(rec["contentType"], body)
        with self._lock:
            self.calls.append(rec)
        if rec["token"] != self.token:
            return 401, {"message": "Token worker tidak valid", "code": "UNAUTHORIZED"}

        if method == "POST" and path == "/api/worker/jobs/claim":
            if self.job_given:
                return 204, None
            self.job_given = True
            return 200, {"job": {"id": 1, "videoId": 7, "attempt": 1, "durationSec": self.duration,
                                 "title": "Video uji", "materialGroup": "BDD",
                                 "videoPath": "/api/worker/jobs/1/video", "scope": self.scope,
                                 "segmentId": self.segment_id}}
        if method == "GET" and path == "/api/worker/jobs/1/video":
            if self.scope == "SEGMENT":
                return 409, {"message": "job SEGMENT tidak mengunduh video", "code": "UJI"}
            return 200, self.video.read_bytes()
        m = re.fullmatch(r"/api/worker/jobs/1/segments/(\d+)/context", path)
        if method == "GET" and m:
            if self.scope != "SEGMENT" or int(m.group(1)) != self.segment_id:
                return 404, {"message": "segmen bukan milik job ini", "code": "NOT_FOUND"}
            k = self.konteks
            return 200, {"segment": k["segment"], "chunks": k["chunks"],
                         "frames": [{"code": f["code"], "tAbsSec": f["tAbsSec"], "width": f["width"],
                                     "height": f["height"], "path": f"/api/worker/jobs/1/frames/{f['id']}"}
                                    for f in k["frames"]]}
        m = re.fullmatch(r"/api/worker/jobs/1/frames/(\d+)", path)
        if method == "GET" and m:
            f = next((f for f in (self.konteks or {}).get("frames", []) if f["id"] == int(m.group(1))), None)
            if f is None:
                return 404, {"message": "frame tidak ada", "code": "NOT_FOUND"}
            return 200, (f["bytes"], "image/jpeg")
        m = re.fullmatch(r"/api/worker/jobs/1/(\w+)", path)
        if method == "POST" and m:
            aksi, j = m.group(1), rec.get("json") or {}
            if aksi == "heartbeat":
                return 200, {"ok": True}
            if aksi == "transcript":
                self.chunks = j["chunks"]
                return 200, {"count": len(self.chunks)}
            if aksi == "segments":
                err = galat_segmen(self.chunks, j["segments"])
                if self.segments_422 or err:
                    return 422, {"message": "Segmen tidak valid", "code": "INVALID_SEGMENTS",
                                 "detail": err or ["dipaksa uji"]}
                hasil = []
                for s, (a, b) in zip(j["segments"], waktu_segmen(self.chunks, j["segments"], self.duration)):
                    sid = 100 + s["index"]
                    self.segments[sid] = {"index": s["index"], "startSec": a, "endSec": b}
                    hasil.append({"id": sid, "index": s["index"], "startSec": a, "endSec": b})
                return 200, {"segments": hasil}
            if aksi == "complete":
                ok = any(s["status"] == "OK" for s in self.slots.values())
                return 200, {"videoStatus": "READY_FOR_REVIEW" if ok else "FAILED"}
            if aksi == "fail":
                return 200, {"videoStatus": "FAILED"}
        m = re.fullmatch(r"/api/worker/jobs/1/segments/(\d+)/(frames|qg)", path)
        if method == "POST" and m:
            sid = int(m.group(1))
            if sid not in self.segments:
                return 404, {"message": "segmen tidak ada", "code": "NOT_FOUND"}
            if m.group(2) == "frames":
                return 200, {"count": len(rec["multipart"]["frames"])}
            dikirim = {s["slotIndex"]: s for s in rec["json"]["slots"]}
            hasil = []
            for idx in (1, 2, 3):
                s = dikirim.get(idx, {"status": "GENERATION_FAILED"})
                status = s["status"]
                if status == "OK" and not slot_ok_valid(s.get("question")):
                    status = "INVALID_STRUCTURE"
                slot_id = sid * 10 + idx
                self.slots[slot_id] = {"segmentId": sid, "slotIndex": idx, "status": status,
                                       "question": s.get("question")}
                hasil.append({"id": slot_id, "slotIndex": idx, "status": status})
            return 200, {"slots": hasil}
        m = re.fullmatch(r"/api/worker/jobs/1/slots/(\d+)/ae", path)
        if method == "POST" and m:
            if int(m.group(1)) not in self.slots:
                return 404, {"message": "slot tidak ada", "code": "NOT_FOUND"}
            return 200, {"explanationVersionId": int(m.group(1)) * 10, "wordCount": 42, "overLimit": False}
        return 404, {"message": f"tidak dikenal: {method} {path}", "code": "NOT_FOUND"}

    def _handler(self):
        backend = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _do(self, method):
                n = int(self.headers.get("Content-Length") or 0)
                body = self.rfile.read(n) if n else b""
                status, payload = backend.handle(method, self.path, self.headers, body)
                self.send_response(status)
                if payload is None:
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                if isinstance(payload, tuple):
                    data, ct = payload
                elif isinstance(payload, bytes):
                    data, ct = payload, "video/mp4"
                else:
                    data, ct = json.dumps(payload).encode(), "application/json"
                self.send_header("Content-Type", ct)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                self._do("GET")

            def do_POST(self):
                self._do("POST")

        return H


def _parse_multipart(content_type: str, body: bytes) -> dict:
    msg = BytesParser(policy=policy.default).parsebytes(
        b"Content-Type: " + content_type.encode() + b"\r\nMIME-Version: 1.0\r\n\r\n" + body)
    hasil: dict = {"frames": [], "meta": None}
    for part in msg.iter_parts():
        nama = part.get_param("name", header="content-disposition")
        data = part.get_payload(decode=True)
        if nama == "frames":
            hasil["frames"].append({"fileName": part.get_filename(), "contentType": part.get_content_type(),
                                    "bytes": data})
        elif nama == "meta":
            hasil["meta"] = json.loads(data.decode("utf-8"))
    return hasil
