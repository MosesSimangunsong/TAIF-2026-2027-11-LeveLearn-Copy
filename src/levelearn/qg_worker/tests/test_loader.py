"""LV-012: pemuat model dengan torch/transformers/peft PALSU (tanpa GPU, tanpa unduh 9B)."""
import hashlib
import subprocess
import sys
import types
from contextlib import contextmanager

import pytest

from qg_worker.config import Config
from qg_worker.model import loader as L

from conftest import PILOT_02, SRC_LEVELEARN

IM_END_ID = 99


def cfg(**env):
    return Config.from_env({"WORKER_TOKEN": "x", **env})


class DType:
    def __init__(self, nama):
        self.nama = nama

    def __str__(self):
        return f"torch.{self.nama}"


class T:
    """Tensor palsu: cukup untuk .to(), .shape, indeks [0, a:] dan .tolist()."""

    def __init__(self, data, dtype=None):
        self.data, self.dtype = data, dtype

    @property
    def shape(self):
        return (1, len(self.data))

    def to(self, x):
        return T(self.data, x if isinstance(x, DType) else self.dtype)

    def __getitem__(self, idx):
        _, sl = idx
        return T(self.data[sl])

    def tolist(self):
        return list(self.data)


def torch_palsu(cuda=True, kapabilitas=(7, 5), total_gib=14.56, bebas_gib=14.0, nama="Tesla T4"):
    t = types.ModuleType("torch")
    t.bfloat16, t.float16 = DType("bfloat16"), DType("float16")
    t.version = types.SimpleNamespace(cuda="13.0")
    t.log = []
    t.cuda = types.SimpleNamespace(
        is_available=lambda: cuda, get_device_capability=lambda i=0: kapabilitas,
        get_device_name=lambda i=0: nama,
        get_device_properties=lambda i=0: types.SimpleNamespace(total_memory=int(total_gib * 2**30)),
        mem_get_info=lambda i=0: (int(bebas_gib * 2**30), int(total_gib * 2**30)),
        reset_peak_memory_stats=lambda: t.log.append("reset_peak"), synchronize=lambda: None,
        max_memory_allocated=lambda: int(9.5 * 2**30))

    @contextmanager
    def ctx(nama):
        t.log.append(f"masuk:{nama}")
        yield
        t.log.append(f"keluar:{nama}")
    t.inference_mode = lambda: ctx("inference_mode")
    t.autocast = lambda dev, dtype=None: ctx(f"autocast:{dev}:{dtype}")
    return t


class Tok:
    pad_token_id = 0

    def convert_tokens_to_ids(self, s):
        assert s == "<|im_end|>"
        return IM_END_ID

    def decode(self, ids, skip_special_tokens):
        assert skip_special_tokens is False
        return '{"status":"ok"}' + ("<|im_end|>" if ids and ids[-1] == IM_END_ID else "")


class Proc:
    def __init__(self):
        self.tokenizer, self.calls = Tok(), []

    def apply_chat_template(self, messages, **kw):
        self.calls.append(("template", kw))
        return "PROMPT"

    def __call__(self, text, images, return_tensors):
        self.calls.append(("proc", len(images or [])))
        return {"input_ids": T(list(range(40))), "pixel_values": T([1, 2])}


class Model:
    def __init__(self, keluaran):
        self.keluaran, self.gen_kw, self.adapter_mati, self.eval_dipanggil = keluaran, None, [], False

    def eval(self):
        self.eval_dipanggil = True

    def generate(self, **kw):
        self.gen_kw = kw
        assert kw["pixel_values"].dtype is not None   # pixel_values ikut dtype model
        return T(list(range(40)) + self.keluaran)


@pytest.fixture
def palsu(monkeypatch):
    """Pasang torch/transformers/peft palsu di sys.modules. Kembalikan objek rekaman."""
    rek = types.SimpleNamespace(from_pretrained=[], seed=[], peft=[], model=None, keluaran=[5, 6, 7, IM_END_ID])
    torch = torch_palsu()
    tf = types.ModuleType("transformers")

    class BnB:
        def __init__(self, **kw):
            self.kw = kw

    class AutoProcessor:
        @staticmethod
        def from_pretrained(path, **kw):
            rek.proc = Proc()
            rek.proc_args = (path, kw)
            return rek.proc

    class AutoModel:
        @staticmethod
        def from_pretrained(path, **kw):
            rek.from_pretrained.append((path, kw))
            rek.model = Model(rek.keluaran)
            return rek.model
    tf.BitsAndBytesConfig, tf.AutoProcessor, tf.AutoModelForImageTextToText = BnB, AutoProcessor, AutoModel
    tf.set_seed = lambda s: rek.seed.append(s)
    peft = types.ModuleType("peft")

    class PeftModel:
        @staticmethod
        def from_pretrained(model, path, is_trainable):
            rek.peft.append((path, is_trainable))

            @contextmanager
            def disable_adapter():
                model.adapter_mati.append("masuk")
                yield
                model.adapter_mati.append("keluar")
            model.disable_adapter = disable_adapter
            return model
    peft.PeftModel = PeftModel
    for nama, mod in (("torch", torch), ("transformers", tf), ("peft", peft)):
        monkeypatch.setitem(sys.modules, nama, mod)
    rek.torch = torch
    return rek


def adapter_tmp(tmp_path):
    d = tmp_path / "adapter"
    d.mkdir()
    (d / "adapter_model.safetensors").write_bytes(b"bobot-lora")
    return d


SHA_LORA = hashlib.sha256(b"bobot-lora").hexdigest()


# ------------------------------------------------------------ fungsi murni
def test_kwargs_model_nf4_dan_none():
    class BnB:
        def __init__(self, **kw):
            self.kw = kw
    dt = DType("float16")
    kw = L.kwargs_model(cfg(MODEL_REVISION="abc123"), dt, BnB)
    assert kw["dtype"] is dt and kw["attn_implementation"] == "sdpa" and kw["device_map"] == {"": 0}
    assert kw["revision"] == "abc123"
    assert kw["quantization_config"].kw == {"load_in_4bit": True, "bnb_4bit_quant_type": "nf4",
                                            "bnb_4bit_use_double_quant": True, "bnb_4bit_compute_dtype": dt}
    kw2 = L.kwargs_model(cfg(MODEL_QUANT="none"), dt, BnB)
    assert "quantization_config" not in kw2 and "revision" not in kw2


def test_generasi_per_tugas():
    c = cfg(MAX_NEW_TOKENS_QG="3000", MAX_NEW_TOKENS_AE="900", MAX_NEW_TOKENS_SEGMENTATION="700")
    assert [L.kwargs_generasi(c, t)["max_new_tokens"] for t in ("QG", "AE", "SEGMENTATION")] == [3000, 900, 700]
    g = L.kwargs_generasi(c, "QG")
    assert g["do_sample"] is False and g["num_beams"] == 1 and g["enable_thinking"] is False


def test_pilih_dtype():
    assert str(L.pilih_dtype(torch_palsu(kapabilitas=(7, 5)))) == "torch.float16"    # T4
    assert str(L.pilih_dtype(torch_palsu(kapabilitas=(8, 0)))) == "torch.bfloat16"   # A100/L4
    assert L.nama_dtype(DType("bfloat16")) == "bf16"


def test_preflight_pesan_gagal():
    with pytest.raises(L.ModelError, match="CUDA tidak tersedia"):
        L.preflight(cfg(), torch_palsu(cuda=False))
    with pytest.raises(L.ModelError, match=r"Memori GPU tidak cukup: NVIDIA GeForce RTX 3060 Laptop GPU "
                                           r"bebas 5\.2 GiB < 12\.0"):
        L.preflight(cfg(), torch_palsu(total_gib=6.0, bebas_gib=5.2, nama="NVIDIA GeForce RTX 3060 Laptop GPU",
                                       kapabilitas=(8, 6)))
    with pytest.raises(L.ModelError, match=r"< 22\.0"):
        L.preflight(cfg(MODEL_QUANT="none"), torch_palsu())
    info = L.preflight(cfg(), torch_palsu())
    assert info["gpu"] == "Tesla T4" and info["vramTotalGiB"] == 14.56 and info["vramMinGiB"] == 12.0
    assert L.preflight(cfg(MODEL_MIN_VRAM_GIB="4"), torch_palsu(total_gib=6, bebas_gib=5))["vramMinGiB"] == 4.0


def test_info_adapter(tmp_path):
    assert L.info_adapter("") is None
    i = L.info_adapter(str(adapter_tmp(tmp_path)))
    assert i["source"] == "local" and i["sha256"] == SHA_LORA
    (tmp_path / "kosong").mkdir()
    with pytest.raises(L.ModelError, match="adapter_model.safetensors"):
        L.info_adapter(str(tmp_path / "kosong"))
    with pytest.raises(L.ModelError, match="tidak ditemukan"):
        L.info_adapter(str(tmp_path / "tidak_ada"))
    assert L.info_adapter("org/qwen-lora")["source"] == "hub"


@pytest.mark.skipif(not (PILOT_02 / "adapter" / "adapter_model.safetensors").is_file(),
                    reason="adapter pilot_02 tidak ada")
def test_hash_adapter_pilot02():
    assert len(L.info_adapter(str(PILOT_02 / "adapter"))["sha256"]) == 64


def test_impor_modul_tanpa_paket_berat():
    kode = ("import sys; import qg_worker.model.loader, qg_worker.tools.smoke_qg; "
            "print(any(m in sys.modules for m in ('torch', 'transformers', 'peft', 'bitsandbytes')))")
    out = subprocess.run([sys.executable, "-c", kode], capture_output=True, text=True, cwd=str(SRC_LEVELEARN))
    assert out.returncode == 0, out.stderr
    assert out.stdout.strip() == "False"


# ------------------------------------------------------------ dengan modul palsu
def test_muat_sekali_dan_generate_qg_dengan_adapter(palsu, tmp_path):
    d = adapter_tmp(tmp_path)
    ld = L.QwenLoader(cfg(ADAPTER_PATH=str(d), MODEL_REVISION="r1", MODEL_SEED="7"))
    ld.load()
    ld.load()                                             # sekali per proses: tidak memuat ulang
    assert len(palsu.from_pretrained) == 1 and palsu.peft == [(str(d), False)]
    path, kw = palsu.from_pretrained[0]
    assert path == "Qwen/Qwen3.5-9B" and kw["revision"] == "r1" and str(kw["dtype"]) == "torch.float16"
    assert palsu.proc_args == ("Qwen/Qwen3.5-9B", {"revision": "r1"}) and palsu.model.eval_dipanggil

    h = ld.generate("QG", [{"role": "user", "content": []}], images=["img"] * 5, frames_max_side=1024)
    assert ("template", {"tokenize": False, "add_generation_prompt": True, "enable_thinking": False}) \
        in palsu.proc.calls
    g = palsu.model.gen_kw
    assert g["do_sample"] is False and g["num_beams"] == 1 and g["max_new_tokens"] == 2048
    assert g["eos_token_id"] == [IM_END_ID] and g["use_cache"] is True
    assert palsu.model.adapter_mati == []                # QG memakai adapter
    assert palsu.seed == [7] and "masuk:inference_mode" in palsu.torch.log
    assert h.raw_text.endswith("<|im_end|>") and h.text == '{"status":"ok"}'
    assert (h.input_tokens, h.output_tokens, h.stop_reason) == (40, 4, "eos")
    assert h.adapter_used and h.peak_memory_gib == 9.5 and h.frames_count == 5

    r = ld.model_run(h, "qg-0.1")
    assert r["task"] == "QG" and r["mode"] == "model" and r["checkpoint"] == "Qwen/Qwen3.5-9B"
    assert r["revision"] == "r1" and r["adapter"] == str(d) and r["seed"] == 7
    assert r["precision"] == "fp16" and r["quantization"] == "nf4" and r["inputMode"] == "V"
    assert r["frames"] == {"count": 5, "maxSide": 1024} and r["device"] == "Tesla T4"
    assert r["generation"]["max_new_tokens"] == 2048 and r["generation"]["enable_thinking"] is False
    e = r["extra"]
    assert e["adapterUsed"] is True and e["adapterSha256"] == SHA_LORA
    assert (e["inputTokens"], e["outputTokens"], e["peakMemoryGiB"]) == (40, 4, 9.5)
    assert e["implementation"] == "qwen" and "transformers" in e["packageVersions"]


def test_segmentasi_mematikan_adapter_dan_batas_token(palsu, tmp_path):
    palsu.keluaran = [1] * 700                            # tanpa EOS, tepat batas
    ld = L.QwenLoader(cfg(ADAPTER_PATH=str(adapter_tmp(tmp_path)), MAX_NEW_TOKENS_SEGMENTATION="700"))
    h = ld.generate("SEGMENTATION", [], images=None)
    assert palsu.model.adapter_mati == ["masuk", "keluar"]
    assert h.stop_reason == "batas_max_new_tokens" and not h.adapter_used and h.frames_count == 0
    r = ld.model_run(h, "seg-0.1")
    assert r["adapter"] is None and r["extra"]["adapterUsed"] is False and r["inputMode"] == "T"
    assert r["extra"]["adapterLoaded"] is not None      # adapter termuat, tetapi tidak dipakai


def test_model_dasar_tanpa_adapter(palsu):
    ld = L.QwenLoader(cfg())
    h = ld.generate("AE", [], images=["x"])
    assert palsu.peft == [] and not h.adapter_used
    r = ld.model_run(h, "ae-0.1")
    assert r["adapter"] is None and r["extra"]["adapterSha256"] is None
    assert r["generation"]["max_new_tokens"] == 1024


def test_preflight_gagal_sebelum_memuat(palsu, monkeypatch):
    monkeypatch.setitem(sys.modules, "torch", torch_palsu(cuda=False))
    with pytest.raises(L.ModelError, match="CUDA"):
        L.QwenLoader(cfg()).load()
    assert palsu.from_pretrained == []


def test_adapter_hilang_gagal_sebelum_memuat_9b(palsu, tmp_path):
    with pytest.raises(L.ModelError):
        L.QwenLoader(cfg(ADAPTER_PATH=str(tmp_path / "tidak_ada"))).load()
    assert palsu.from_pretrained == []


def test_get_loader_singleton(monkeypatch):
    monkeypatch.setattr(L, "_loader", None)
    a = L.get_loader(cfg())
    assert L.get_loader(cfg()) is a
