import sys
from pathlib import Path

import pytest

PAKET = Path(__file__).resolve().parents[1]           # .../src/levelearn/qg_worker
SRC_LEVELEARN = PAKET.parent                          # .../src/levelearn
REPO_SRC = SRC_LEVELEARN.parent                       # .../src
PILOT_02 = REPO_SRC / "finetuning-qg-ae" / "runs" / "pilot_02"
VIDEO_UJI = REPO_SRC / "finetuning-qg-ae" / "data" / "pilot" / "segmen_0410_0627.mp4"

if str(SRC_LEVELEARN) not in sys.path:
    sys.path.insert(0, str(SRC_LEVELEARN))


@pytest.fixture
def pilot02():
    if not PILOT_02.is_dir():
        pytest.skip("runs/pilot_02 tidak ada")
    return PILOT_02


PILOT_DIR = REPO_SRC / "finetuning-qg-ae" / "data" / "pilot"
SCRIPTS_RISET = REPO_SRC / "finetuning-qg-ae" / "scripts"


def pytest_configure(config):
    config.addinivalue_line("markers", "slow: uji lambat/opsional (model nyata); jalankan dengan RUN_SLOW=1")


def pytest_collection_modifyitems(config, items):
    import os
    if os.environ.get("RUN_SLOW") == "1":
        return
    lewati = pytest.mark.skip(reason="uji lambat; set RUN_SLOW=1 untuk menjalankan")
    for item in items:
        if "slow" in item.keywords:
            item.add_marker(lewati)
