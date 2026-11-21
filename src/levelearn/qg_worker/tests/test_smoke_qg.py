"""Uji asap LV-012 mode --dry (tanpa model): masukan QG pilot sama dengan konfigurasi pilot_02."""
import json

import pytest

from qg_worker.tools import smoke_qg

from conftest import PILOT_DIR


@pytest.mark.skipif(not (PILOT_DIR / "segmen.json").is_file(), reason="data pilot tidak ada")
def test_smoke_dry(tmp_path, capsys):
    kode = smoke_qg.main(["--dry", "--out", str(tmp_path)])
    assert kode == 0
    m = json.loads(capsys.readouterr().out)["masukan"]
    assert m["frames"] == ["F001", "F007", "F014", "F021", "F027"]          # ADR-0016 / pilot_02
    assert m["imagePlaceholders"] == 5 and m["transcriptChunks"] == 15
    assert all(max(s) <= 1024 for s in m["imageSizes"]) and m["imageSizes"][1] == [1024, 429]
    pesan = json.loads((tmp_path / "messages.json").read_text(encoding="utf-8"))
    assert pesan[0]["role"] == "system" and "Tugas:" in pesan[1]["content"][-1]["text"]
