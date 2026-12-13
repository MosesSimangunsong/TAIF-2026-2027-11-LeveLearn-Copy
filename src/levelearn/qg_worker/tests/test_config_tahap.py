"""Pilihan implementasi per tahap (ADR-0017 §6)."""
import pytest

from qg_worker.config import Config
from qg_worker.stages import build_stages
from qg_worker.stages.asr import FasterWhisperTranscriber
from qg_worker.stages.frames import FfmpegFrameExtractor
from qg_worker.stages.mock import MockExplanationGenerator, MockQuestionGenerator, MockSegmenter, MockTranscriber
from qg_worker.stages.qwen_ae import QwenExplanationGenerator
from qg_worker.stages.qwen_qg import QwenQuestionGenerator
from qg_worker.stages.qwen_segmenter import QwenSegmenter

DASAR = {"WORKER_TOKEN": "x"}


def cfg(**env):
    return Config.from_env({**DASAR, **env})


def test_bawaan_mock():
    c = cfg()
    assert c.pilihan_tahap() == {"TRANSCRIBER": "mock", "SEGMENTER": "mock", "FRAME_EXTRACTOR": "ffmpeg",
                                 "QG": "mock", "AE": "mock"}
    st = build_stages(c)
    assert isinstance(st.transcriber, MockTranscriber) and isinstance(st.segmenter, MockSegmenter)
    assert isinstance(st.frame_extractor, FfmpegFrameExtractor)
    assert isinstance(st.question_generator, MockQuestionGenerator)
    assert isinstance(st.explanation_generator, MockExplanationGenerator)
    assert st.preflight() == []


def test_bawaan_model_memakai_tahap_qwen():
    c = cfg(WORKER_MODE="model")
    assert c.pilihan_tahap() == {"TRANSCRIBER": "faster_whisper", "SEGMENTER": "qwen", "FRAME_EXTRACTOR": "ffmpeg",
                                 "QG": "qwen", "AE": "qwen"}
    st = build_stages(c)
    assert isinstance(st.transcriber, FasterWhisperTranscriber)
    assert isinstance(st.segmenter, QwenSegmenter) and isinstance(st.question_generator, QwenQuestionGenerator)
    assert isinstance(st.explanation_generator, QwenExplanationGenerator)
    assert st.segmenter.cfg is c and not hasattr(st, "belum_siap")   # tidak ada lagi penolakan 'kerangka'


def test_asr_nyata_dengan_qg_tiruan_boleh_klaim():
    st = build_stages(cfg(TRANSCRIBER="faster_whisper"))
    assert isinstance(st.transcriber, FasterWhisperTranscriber)
    assert isinstance(st.question_generator, MockQuestionGenerator)


def test_mode_model_dengan_override_tiruan():
    c = cfg(WORKER_MODE="model", SEGMENTER="mock", QG="mock", AE="MOCK")
    assert c.pilihan_tahap()["TRANSCRIBER"] == "faster_whisper"
    st = build_stages(c)
    assert isinstance(st.segmenter, MockSegmenter) and isinstance(st.explanation_generator, MockExplanationGenerator)


def test_qg_qwen_tanpa_cuda_gagal_preflight(monkeypatch):
    """Tahap qwen tidak lagi ditolak sebagai kerangka; tanpa paket model/CUDA, preflight (sebelum klaim) gagal."""
    from qg_worker.model import loader as L
    monkeypatch.setattr(L, "_loader", None)
    monkeypatch.setattr(L, "versi_paket", lambda: {p: None for p in L.PAKET})
    masalah = build_stages(cfg(QG="qwen")).preflight()
    assert len(masalah) == 1 and masalah[0].startswith("QwenQuestionGenerator") and "paket model" in masalah[0]


@pytest.mark.parametrize("env", [{"TRANSCRIBER": "whisperx"}, {"SEGMENTER": "faster_whisper"},
                                 {"FRAME_EXTRACTOR": "opencv"}, {"QG": "gpt"}, {"AE": "qwen3"},
                                 {"MODEL_QUANT": "int8"}, {"FRAME_DEDUP_HAMMING": "65"},
                                 {"FRAME_CROP_THRESHOLD": "300"}, {"ASR_BEAM_SIZE": "0"},
                                 {"QG_INPUT_MODE": "O"}, {"SEG_WINDOW_CHUNKS": "1"},
                                 {"SEG_WINDOW_CHUNKS": "10", "SEG_WINDOW_OVERLAP": "10"}, {"SEG_MAX_ATTEMPTS": "0"},
                                 {"SEG_MIN_CHUNKS": "3", "SEG_MAX_CHUNKS": "2"}, {"GEN_MAX_ATTEMPTS": "0"}])
def test_nilai_tidak_dikenal_ditolak(env):
    with pytest.raises(ValueError):
        cfg(**env)


def test_ganti_worker_mode_setelah_muat_ikut_berubah():
    """`--mode` di CLI mengubah worker_mode setelah from_env; tahap tanpa env eksplisit ikut berubah."""
    c = cfg(TRANSCRIBER="mock")
    c.worker_mode = "model"
    p = c.pilihan_tahap()
    assert p["TRANSCRIBER"] == "mock" and p["QG"] == "qwen"


def test_bawaan_frame_asr_model():
    c = cfg()
    assert (c.frame_max_side, c.max_frames_per_segment, c.frame_crop_threshold, c.frame_crop_bands) == (1024, 5, 30, True)
    assert (c.asr_model, c.asr_device, c.asr_compute_type, c.asr_vad, c.asr_language) == ("small", "cpu", "int8",
                                                                                          True, "id")
    assert (c.model_id_or_path, c.model_quant, c.adapter_path) == ("Qwen/Qwen3.5-9B", "nf4", "")
    assert cfg(FRAME_CROP_BANDS="false", ASR_VAD="0").frame_crop_bands is False
    assert c.ringkas()["tahap"]["QG"] == "mock"


def test_preflight_tahap_melaporkan_masalah():
    class Rusak:
        def preflight(self):
            raise RuntimeError("paket x belum dipasang")
    st = build_stages(cfg())
    st.transcriber = Rusak()
    assert st.preflight() == ["Rusak: paket x belum dipasang"]


def test_bawaan_segmentasi_dan_qg():
    c = cfg()
    assert (c.seg_window_chunks, c.seg_window_overlap, c.seg_max_attempts, c.seg_min_chunks, c.seg_max_chunks) ==         (120, 20, 3, 1, 0)
    assert (c.qg_input_mode, c.gen_max_attempts, c.model_preload) == ("V", 2, True)
    assert cfg(QG_INPUT_MODE="t").qg_input_mode == "T"


def test_batas_durasi_segmen_dan_langkah_oom_bawaan_dan_validasi():
    c = cfg()
    assert c.seg_max_duration_sec == 240.0 and c.oom_frame_steps() == [3, 0]
    assert cfg(SEG_MAX_DURATION_SEC="0").seg_max_duration_sec == 0
    assert cfg(SEG_MAX_DURATION_SEC="300.5").seg_max_duration_sec == 300.5
    assert cfg(GEN_OOM_FRAME_STEPS="4, 2,0").oom_frame_steps() == [4, 2, 0]
    for mati in ("off", "none", "-"):
        assert cfg(GEN_OOM_FRAME_STEPS=mati).oom_frame_steps() == []
    with pytest.raises(ValueError, match="SEG_MAX_DURATION_SEC"):
        cfg(SEG_MAX_DURATION_SEC="-1")
    for buruk in ("3,3", "0,3", "a,b", "-1"):
        with pytest.raises(ValueError, match="GEN_OOM_FRAME_STEPS"):
            cfg(GEN_OOM_FRAME_STEPS=buruk)
