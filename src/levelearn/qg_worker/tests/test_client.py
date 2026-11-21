import socket
from pathlib import Path

import pytest
import requests

from qg_worker.client import ApiError, WorkerClient
from qg_worker.stages.mock import muat_pool

from fake_backend import FakeBackend


def port_kosong() -> int:
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def test_ulang_hanya_galat_jaringan():
    jeda = []
    c = WorkerClient(f"http://127.0.0.1:{port_kosong()}", "t", timeout=2, max_retries=2, backoff=0.5,
                     sleep=jeda.append)
    with pytest.raises(requests.ConnectionError):
        c.heartbeat(1, "TRANSCRIBING", 1)
    assert jeda == [0.5, 1.0]


def test_galat_http_tidak_diulang():
    with FakeBackend(Path("tidak-dipakai.mp4"), "t") as fb:
        jeda = []
        c = WorkerClient(fb.url, "t", max_retries=3, sleep=jeda.append)
        with pytest.raises(ApiError) as e:
            c._post_json("/api/worker/tidak-ada", {})
        assert e.value.status == 404 and e.value.code == "NOT_FOUND"
        assert len(fb.calls) == 1 and jeda == []
        assert fb.calls[0]["token"] == "t"
        assert c.claim("w") is not None and c.claim("w") is None   # 200 lalu 204


def test_pool_unik_per_stimulus_stem():
    kunci = [(b["qg"]["stimulus"], b["qg"]["stem"]) for b in muat_pool()]
    assert len(kunci) == len(set(kunci)) and len(kunci) >= 3
