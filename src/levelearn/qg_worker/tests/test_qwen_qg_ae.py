"""LV-013/LV-014: tahap QG dan AE Qwen dengan pemuat PALSU (tanpa torch), lewat jalur qg_mapping yang sama
dengan runner."""
import json

import pytest

from qg_worker.config import Config
from qg_worker.model import loader as L
from qg_worker.qg_mapping import map_ae, map_qg
from qg_worker.stages.base import Frame, JobContext, Segment
from qg_worker.stages.mock import buat_potongan
from qg_worker.stages.qwen_ae import QwenExplanationGenerator
from qg_worker.stages.qwen_qg import QwenQuestionGenerator

from fake_model import FakeLoader, jawab_ae, jawab_qg, kode_frame, soal_dari_pesan_ae
from kontrak import MODEL_RUN_KEYS


def cfg(**env):
    return Config.from_env({"WORKER_TOKEN": "x", "QG": "qwen", "AE": "qwen", "GEN_RETRY_BACKOFF_SEC": "0", **env})


@pytest.fixture
def segmen(tmp_path):
    from PIL import Image
    frames = []
    for k, t in enumerate((12.5, 27.5), start=1):
        p = tmp_path / f"F{k:03d}.jpg"
        Image.new("RGB", (64, 36), (k * 60, 20, 20)).save(p, "JPEG")
        frames.append(Frame(code=f"F{k:03d}", t_abs=t, path=p, width=64, height=36))
    chunks = buat_potongan(40, 10)
    return Segment(id=101, index=1, start_sec=0, end_sec=40, topic="t", chunks=chunks, frames=frames,
                   frame_info={"candidates": 8, "afterDedup": 4, "selected": 2})


def ctx(c, tmp_path, seg):
    return JobContext(job={"id": 1, "videoId": 7}, cfg=c, video_path=None, work_dir=tmp_path, duration_sec=40,
                      segments=[seg])


@pytest.fixture
def pasang(monkeypatch):
    def buat(c, responder=None):
        fake = FakeLoader(c, responder)
        monkeypatch.setattr(L, "get_loader", lambda _cfg: fake)
        return fake
    return buat


def petakan_qg(out, seg):
    ids = seg.evidence_ids(frames=out.model_run.get("inputMode") != "T")
    return map_qg(out.raw_text, out.model_run, ids, teks_parse=out.text)


# ------------------------------------------------------------ QG
def test_qg_mode_v_jalur_bahagia(pasang, segmen, tmp_path):
    c = cfg()
    fake = pasang(c)
    out = QwenQuestionGenerator(c, sleep=lambda s: None).generate(ctx(c, tmp_path, segmen), segmen)
    (call,) = fake.calls
    assert call["task"] == "QG" and call["use_adapter"] is None and len(call["images"]) == 2
    assert call["frames_max_side"] == 1024
    user = call["messages"][1]["content"]
    assert sum(x["type"] == "image" for x in user) == 2 and kode_frame(call["messages"]) == ["F001", "F002"]
    assert user[0]["text"].startswith("Segmen video7_s001 | waktu: detik absolut video | 0–40 dtk")
    assert "Buat 3 soal pilihan ganda" in user[-1]["text"] and "T001 [0.0–10.0]" in user[-1]["text"]
    assert out.raw_text.endswith("<|im_end|>") and not out.text.endswith("<|im_end|>")
    assert (tmp_path / "model_raw" / "qg_seg001.raw.txt").read_text(encoding="utf-8") == out.raw_text
    r = out.model_run
    assert set(r) == MODEL_RUN_KEYS and r["task"] == "QG" and r["mode"] == "model"
    assert r["promptVersion"] == "qg-0.1" and r["inputMode"] == "V" and r["frames"] == {"count": 2, "maxSide": 1024}
    assert r["generation"]["do_sample"] is False and r["generation"]["num_beams"] == 1
    ex = r["extra"]
    assert ex["inputTokens"] > 0 and ex["outputTokens"] > 0 and ex["stopReason"] == "eos" and r["durationMs"] == 1234
    assert ex["frameConfig"]["maxFrames"] == 5 and ex["frameSelection"]["afterDedup"] == 4
    assert ex["frameIds"] == ["F001", "F002"] and ex["attempts"] == 1 and ex["runtimeErrors"] == []
    m = petakan_qg(out, segmen)
    assert m.result["parseStatus"] == "parsed" and m.result["rawText"] == out.raw_text
    assert [s["status"] for s in m.result["slots"]] == ["OK"] * 3
    assert m.result["slots"][0]["question"]["evidenceIds"] == ["T001", "F001"]


def test_qg_mode_t_tanpa_gambar(pasang, segmen, tmp_path):
    c = cfg(QG_INPUT_MODE="T")
    fake = pasang(c)
    out = QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    (call,) = fake.calls
    assert call["images"] is None and kode_frame(call["messages"]) == []
    assert not any(x["type"] == "image" for x in call["messages"][1]["content"])
    assert out.model_run["inputMode"] == "T" and out.model_run["frames"]["count"] == 0
    assert out.model_run["extra"]["inputModeConfig"] == "T"
    # di mode T frame tidak ditampilkan, jadi bukti F001 tidak sah
    soal = json.loads(out.text)
    soal["questions"][0]["evidence_ids"] = ["T001", "F001"]
    m = map_qg(json.dumps(soal), out.model_run, segmen.evidence_ids(frames=False))
    assert [s["status"] for s in m.result["slots"]] == ["INVALID_STRUCTURE", "OK", "OK"]


def test_qg_5_soal_dipotong_ke_3(pasang, segmen, tmp_path):
    c = cfg()
    pasang(c, lambda t, m, i: jawab_qg(m, n=5))
    out = QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    m = petakan_qg(out, segmen)
    assert [s["status"] for s in m.result["slots"]] == ["OK"] * 3
    assert m.result["modelRun"]["extra"]["droppedQuestions"] == 2


def test_qg_terpotong_nyata_pilot02(pasang, segmen, tmp_path, pilot02):
    c = cfg()
    raw = (pilot02 / "after_qg.raw.txt").read_text(encoding="utf-8")
    fake = pasang(c, lambda t, m, i: ("mentah", raw))
    out = QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    assert len(fake.calls) == 1                       # isi rusak TIDAK diulang
    assert out.model_run["extra"]["stopReason"] == "batas_max_new_tokens"
    m = petakan_qg(out, segmen)
    assert m.result["parseStatus"] == "failed" and m.result["rawText"] == raw
    assert [s["status"] for s in m.result["slots"]] == ["GENERATION_FAILED"] * 3
    assert "terpotong" in m.result["slots"][0]["reason"]


def test_qg_insufficient_context_pilot02(pasang, segmen, tmp_path, pilot02):
    c = cfg()
    obj = json.loads((pilot02 / "baseline_qg.parsed.json").read_text(encoding="utf-8"))["objek"]
    pasang(c, lambda t, m, i: json.dumps(obj, ensure_ascii=False))
    out = QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    m = petakan_qg(out, segmen)
    assert m.result["parseStatus"] == "parsed"
    assert [s["status"] for s in m.result["slots"]] == ["INSUFFICIENT_CONTEXT"] * 3
    assert m.result["slots"][0]["reason"] == obj["issue"]


def test_qg_galat_runtime_diulang_lalu_berhasil(pasang, segmen, tmp_path):
    c = cfg(GEN_MAX_ATTEMPTS="3", GEN_RETRY_BACKOFF_SEC="7")
    hasil = iter([RuntimeError("CUDA out of memory"), None])
    fake = pasang(c, lambda t, m, i: next(hasil) or jawab_qg(m))
    jeda = []
    out = QwenQuestionGenerator(c, sleep=jeda.append).generate(ctx(c, tmp_path, segmen), segmen)
    assert len(fake.calls) == 2 and fake.calls[0]["messages"] == fake.calls[1]["messages"] and jeda == [7.0]
    assert out.model_run["extra"]["attempts"] == 2 and "CUDA out of memory" in out.model_run["extra"]["runtimeErrors"][0]
    assert [s["status"] for s in petakan_qg(out, segmen).result["slots"]] == ["OK"] * 3


def test_qg_galat_runtime_habis_tiga_slot_gagal(pasang, segmen, tmp_path):
    c = cfg(GEN_MAX_ATTEMPTS="2")
    fake = pasang(c, lambda t, m, i: RuntimeError("device-side assert"))
    out = QwenQuestionGenerator(c, sleep=lambda s: None).generate(ctx(c, tmp_path, segmen), segmen)
    assert len(fake.calls) == 2 and out.raw_text == ""
    r = out.model_run
    assert set(r) == MODEL_RUN_KEYS and r["mode"] == "model" and r["promptVersion"] == "qg-0.1"
    assert r["extra"]["attempts"] == 2 and "device-side assert" in r["extra"]["generationError"]
    m = petakan_qg(out, segmen)
    assert m.result["parseStatus"] == "failed"
    assert [s["status"] for s in m.result["slots"]] == ["GENERATION_FAILED"] * 3
    assert "galat runtime" in m.result["slots"][0]["reason"]


def test_qg_model_error_diteruskan(pasang, segmen, tmp_path):
    c = cfg()
    fake = pasang(c, lambda t, m, i: L.ModelError("CUDA tidak tersedia"))
    with pytest.raises(L.ModelError):
        QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    assert len(fake.calls) == 1


# ------------------------------------------------------------ AE
def _soal_ok(c, fake, segmen, tmp_path):
    out = QwenQuestionGenerator(c).generate(ctx(c, tmp_path, segmen), segmen)
    m = petakan_qg(out, segmen)
    fake.calls.clear()
    return m.ok_questions


def test_ae_satu_per_soal_dengan_soal_hasil_qg(pasang, segmen, tmp_path):
    c = cfg()
    fake = pasang(c)
    ok = _soal_ok(c, fake, segmen, tmp_path)
    gen = QwenExplanationGenerator(c)
    hasil = []
    for idx in sorted(ok):
        out = gen.explain(ctx(c, tmp_path, segmen), segmen, ok[idx])
        hasil.append(map_ae(out.raw_text, out.model_run, ok[idx], segmen.evidence_ids(), teks_parse=out.text))
    assert len(fake.per_task("AE")) == 3
    for call, idx in zip(fake.calls, sorted(ok)):
        assert len(call["images"]) == 2 and soal_dari_pesan_ae(call["messages"]) == ok[idx]
        assert "Periksa soal, opsi dan kunci" in call["messages"][1]["content"][-1]["text"]
    for r, idx in zip(hasil, sorted(ok)):
        assert r["parseStatus"] == "parsed" and r["failureReason"] is None
        kunci = ok[idx]["answer_key"]
        assert sorted(d["optionId"] for d in r["explanation"]["distractorExplanations"]) == \
            sorted(set("ABCD") - {kunci})
        mr = r["modelRun"]
        assert mr["task"] == "AE" and mr["promptVersion"] == "ae-0.1" and mr["inputMode"] == "V"
        assert mr["extra"]["questionId"] == ok[idx]["id"] and mr["extra"]["answerKey"] == kunci
    assert (tmp_path / "model_raw" / "ae_seg001_Q001.raw.txt").is_file()


def test_ae_pengecoh_kurang_dan_json_rusak(pasang, segmen, tmp_path):
    c = cfg()

    def responder(task, messages, images):
        if task == "QG":
            return jawab_qg(messages)
        obj = json.loads(jawab_ae(messages))
        if soal_dari_pesan_ae(messages)["id"] == "Q001":
            obj["distractor_explanations"] = obj["distractor_explanations"][:2]
            return json.dumps(obj)
        return '{"schema_version": "ae-0.1", "status": "ok", '          # JSON rusak/terpotong
    fake = pasang(c, responder)
    ok = _soal_ok(c, fake, segmen, tmp_path)
    gen = QwenExplanationGenerator(c)
    out = gen.explain(ctx(c, tmp_path, segmen), segmen, ok[1])
    r1 = map_ae(out.raw_text, out.model_run, ok[1], segmen.evidence_ids(), teks_parse=out.text)
    assert r1["parseStatus"] == "parsed" and "pengecoh" in r1["failureReason"]
    out = gen.explain(ctx(c, tmp_path, segmen), segmen, ok[2])
    r2 = map_ae(out.raw_text, out.model_run, ok[2], segmen.evidence_ids(), teks_parse=out.text)
    assert r2["parseStatus"] == "failed" and r2["explanation"] is None and r2["rawText"] == out.raw_text
    assert len(fake.per_task("AE")) == 2          # isi gagal tidak diulang


def test_ae_galat_runtime_habis(pasang, segmen, tmp_path):
    c = cfg(GEN_MAX_ATTEMPTS="2")
    fake = pasang(c)
    ok = _soal_ok(c, fake, segmen, tmp_path)
    fake.responder = lambda t, m, i: RuntimeError("CUDA error: an illegal memory access")
    out = QwenExplanationGenerator(c, sleep=lambda s: None).explain(ctx(c, tmp_path, segmen), segmen, ok[1])
    assert len(fake.calls) == 2 and out.raw_text == ""
    r = map_ae(out.raw_text, out.model_run, ok[1], segmen.evidence_ids(), teks_parse=out.text)
    assert r["parseStatus"] == "failed" and "galat runtime" in r["failureReason"]
    assert r["modelRun"]["task"] == "AE" and r["modelRun"]["extra"]["questionId"] == "Q001"
