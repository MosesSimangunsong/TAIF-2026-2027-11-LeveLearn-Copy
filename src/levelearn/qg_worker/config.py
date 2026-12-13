"""Konfigurasi worker dari variabel lingkungan (dan berkas .env opsional).

Urutan prioritas: variabel lingkungan proses > berkas .env > nilai default.
Berkas .env dicari di folder kerja saat ini lalu di folder paket ini.
"""
from __future__ import annotations

import os
import socket
from dataclasses import dataclass, field
from pathlib import Path

PAKET_DIR = Path(__file__).resolve().parent
MODES = ("mock", "model")

# Pilihan implementasi per tahap (ADR-0017 §6). Kunci = nama env; nilai = implementasi yang dikenal.
STAGE_CHOICES: dict[str, tuple[str, ...]] = {
    "TRANSCRIBER": ("mock", "faster_whisper"),
    "SEGMENTER": ("mock", "qwen"),
    "FRAME_EXTRACTOR": ("ffmpeg",),
    "QG": ("mock", "qwen"),
    "AE": ("mock", "qwen"),
}
# Nilai bawaan tiap tahap bila env tahap kosong: mengikuti WORKER_MODE.
STAGE_DEFAULTS: dict[str, dict[str, str]] = {
    "mock": {"TRANSCRIBER": "mock", "SEGMENTER": "mock", "FRAME_EXTRACTOR": "ffmpeg", "QG": "mock", "AE": "mock"},
    "model": {"TRANSCRIBER": "faster_whisper", "SEGMENTER": "qwen", "FRAME_EXTRACTOR": "ffmpeg", "QG": "qwen",
              "AE": "qwen"},
}
MODEL_QUANTS = ("nf4", "none")


def baca_dotenv(path: Path) -> dict[str, str]:
    """Parser .env sederhana: KUNCI=nilai, abaikan komentar/baris kosong, kutip opsional."""
    hasil: dict[str, str] = {}
    if not path.is_file():
        return hasil
    for baris in path.read_text(encoding="utf-8").splitlines():
        baris = baris.strip()
        if not baris or baris.startswith("#") or "=" not in baris:
            continue
        kunci, nilai = baris.split("=", 1)
        kunci = kunci.strip().removeprefix("export ").strip()
        nilai = nilai.strip()
        if len(nilai) >= 2 and nilai[0] == nilai[-1] and nilai[0] in "\"'":
            nilai = nilai[1:-1]
        hasil[kunci] = nilai
    return hasil


def _env_gabungan(env: dict[str, str] | None, dotenv_path: Path | None) -> dict[str, str]:
    if env is not None:  # dipakai uji: lingkungan eksplisit, tanpa .env
        return dict(env)
    gabung: dict[str, str] = {}
    kandidat = [dotenv_path] if dotenv_path else [Path.cwd() / ".env", PAKET_DIR / ".env"]
    for p in kandidat:
        if p and p.is_file():
            gabung.update(baca_dotenv(p))
            break
    gabung.update(os.environ)
    return gabung


@dataclass
class Config:
    backend_url: str = "http://127.0.0.1:7000"
    worker_token: str = ""
    worker_id: str = field(default_factory=lambda: f"worker-{socket.gethostname()}")
    worker_mode: str = "mock"
    # Pilihan per tahap (ADR-0017 §6). Kosong = ikut WORKER_MODE (lihat `pilihan_tahap`).
    transcriber: str = ""
    segmenter: str = ""
    frame_extractor: str = ""
    qg: str = ""
    ae: str = ""
    poll_interval_sec: float = 10.0
    heartbeat_interval_sec: float = 60.0  # heartbeat ulang di latar selama tahap panjang; 0 = mati
    request_timeout_sec: float = 60.0
    upload_timeout_sec: float = 300.0
    max_retries: int = 5                  # hanya untuk galat jaringan
    retry_backoff_sec: float = 2.0
    # Frame (LV-011, ADR-0016: pilot 1024 px / 5 frame, potong pita ambang 30)
    frame_interval_sec: float = 5.0       # jarak frame kandidat; pilot memakai fps=1/5
    max_frames_per_segment: int = 5
    frame_max_side: int = 1024
    frame_crop_bands: bool = True
    frame_crop_threshold: int = 30
    frame_dedup_hamming: int = -1         # < 0 = dedup mati (bawaan, selaras training pilot_02); 0 = hanya hash identik; jarak Hamming dHash 64-bit
    # ASR faster-whisper (LV-009; pilot Tabel 3.2: small, CPU INT8, VAD aktif)
    asr_model: str = "small"
    asr_device: str = "cpu"
    asr_compute_type: str = "int8"
    asr_vad: bool = True
    asr_language: str = "id"
    asr_beam_size: int = 5
    # Model Qwen (LV-012)
    model_id_or_path: str = "Qwen/Qwen3.5-9B"
    model_revision: str = ""
    adapter_path: str = ""                # kosong = model dasar
    model_quant: str = "nf4"
    model_seed: int = 42
    max_new_tokens_qg: int = 2048
    max_new_tokens_ae: int = 1024
    max_new_tokens_segmentation: int = 1024
    model_min_vram_gib: float = 0.0       # 0 = otomatis (nf4: 12 GiB, none: 22 GiB)
    model_preload: bool = True            # muat model saat preflight (sebelum klaim) supaya galat muat tidak menggagalkan job
    # Segmentasi Qwen (LV-010): jendela bertumpang tindih bila transkrip panjang
    seg_window_chunks: int = 120          # potongan transkrip per jendela (pemanggilan model)
    seg_window_overlap: int = 20          # potongan yang tumpang tindih antarjendela
    seg_max_attempts: int = 3             # percobaan per jendela bila usulan tidak valid (termasuk yang pertama)
    seg_min_chunks: int = 1               # minimum potongan per segmen (1 = tanpa batas)
    seg_max_chunks: int = 0               # maksimum potongan per segmen di dalam jendela (0 = tanpa batas)
    # Batas durasi segmen (ADR-0020): segmen hasil usulan model yang lebih panjang dibelah KODE di jeda bicara.
    # 240 dtk ≈ 4,4 ribu token masukan QG pada kecepatan bicara segmen pilot (perkiraan; anggaran ADR-0016: 4.274).
    # 0 = tanpa batas.
    seg_max_duration_sec: float = 240.0
    # QG/AE Qwen (LV-013/014)
    qg_input_mode: str = "V"              # V = transkrip + frame, T = transkrip saja (berlaku untuk QG dan AE)
    gen_max_attempts: int = 2             # percobaan per pemanggilan QG/AE, HANYA untuk galat runtime non-OOM
    gen_retry_backoff_sec: float = 5.0
    # Penurunan bertahap saat CUDA OOM (ADR-0020): jumlah frame yang dicoba berikutnya, menurun, dipisah koma.
    # "3,0" = coba 3 frame lalu tanpa frame (mode T). "off" = OOM tidak diturunkan (hanya diulang seperti galat lain).
    gen_oom_frame_steps: str = "3,0"
    work_dir: Path = field(default_factory=lambda: PAKET_DIR / ".work")
    keep_work_files: bool = False
    # Khusus mode tiruan
    mock_chunk_sec: float = 15.0
    mock_max_segments: int = 4
    mock_fail_segment: int = 3            # segmen (1-based) yang sengaja gagal; 0 = tidak ada
    log_level: str = "INFO"

    @classmethod
    def from_env(cls, env: dict[str, str] | None = None, dotenv_path: Path | None = None) -> "Config":
        e = _env_gabungan(env, dotenv_path)
        d = cls()

        def s(k, default):
            v = e.get(k)
            return v if v not in (None, "") else default

        def f(k, default):
            return float(s(k, default))

        def i(k, default):
            return int(s(k, default))

        def b(k, default):
            return str(s(k, default)).strip().lower() in ("1", "true", "yes", "ya")

        cfg = cls(
            backend_url=str(s("BACKEND_URL", d.backend_url)).rstrip("/"),
            worker_token=str(s("WORKER_TOKEN", "")),
            worker_id=str(s("WORKER_ID", d.worker_id)),
            worker_mode=str(s("WORKER_MODE", d.worker_mode)).strip().lower(),
            transcriber=str(s("TRANSCRIBER", "")).strip().lower(),
            segmenter=str(s("SEGMENTER", "")).strip().lower(),
            frame_extractor=str(s("FRAME_EXTRACTOR", "")).strip().lower(),
            qg=str(s("QG", "")).strip().lower(),
            ae=str(s("AE", "")).strip().lower(),
            poll_interval_sec=f("POLL_INTERVAL_SEC", d.poll_interval_sec),
            heartbeat_interval_sec=f("HEARTBEAT_INTERVAL_SEC", d.heartbeat_interval_sec),
            request_timeout_sec=f("REQUEST_TIMEOUT_SEC", d.request_timeout_sec),
            upload_timeout_sec=f("UPLOAD_TIMEOUT_SEC", d.upload_timeout_sec),
            max_retries=i("MAX_RETRIES", d.max_retries),
            retry_backoff_sec=f("RETRY_BACKOFF_SEC", d.retry_backoff_sec),
            frame_interval_sec=f("FRAME_INTERVAL_SEC", d.frame_interval_sec),
            max_frames_per_segment=i("MAX_FRAMES_PER_SEGMENT", d.max_frames_per_segment),
            frame_max_side=i("FRAME_MAX_SIDE", d.frame_max_side),
            frame_crop_bands=b("FRAME_CROP_BANDS", "true"),
            frame_crop_threshold=i("FRAME_CROP_THRESHOLD", d.frame_crop_threshold),
            frame_dedup_hamming=i("FRAME_DEDUP_HAMMING", d.frame_dedup_hamming),
            asr_model=str(s("ASR_MODEL", d.asr_model)).strip(),
            asr_device=str(s("ASR_DEVICE", d.asr_device)).strip().lower(),
            asr_compute_type=str(s("ASR_COMPUTE_TYPE", d.asr_compute_type)).strip().lower(),
            asr_vad=b("ASR_VAD", "true"),
            asr_language=str(s("ASR_LANGUAGE", d.asr_language)).strip().lower(),
            asr_beam_size=i("ASR_BEAM_SIZE", d.asr_beam_size),
            model_id_or_path=str(s("MODEL_ID_OR_PATH", d.model_id_or_path)).strip(),
            model_revision=str(s("MODEL_REVISION", "")).strip(),
            adapter_path=str(s("ADAPTER_PATH", "")).strip(),
            model_quant=str(s("MODEL_QUANT", d.model_quant)).strip().lower(),
            model_seed=i("MODEL_SEED", d.model_seed),
            max_new_tokens_qg=i("MAX_NEW_TOKENS_QG", d.max_new_tokens_qg),
            max_new_tokens_ae=i("MAX_NEW_TOKENS_AE", d.max_new_tokens_ae),
            max_new_tokens_segmentation=i("MAX_NEW_TOKENS_SEGMENTATION", d.max_new_tokens_segmentation),
            model_min_vram_gib=f("MODEL_MIN_VRAM_GIB", d.model_min_vram_gib),
            model_preload=b("MODEL_PRELOAD", "true"),
            seg_window_chunks=i("SEG_WINDOW_CHUNKS", d.seg_window_chunks),
            seg_window_overlap=i("SEG_WINDOW_OVERLAP", d.seg_window_overlap),
            seg_max_attempts=i("SEG_MAX_ATTEMPTS", d.seg_max_attempts),
            seg_min_chunks=i("SEG_MIN_CHUNKS", d.seg_min_chunks),
            seg_max_chunks=i("SEG_MAX_CHUNKS", d.seg_max_chunks),
            seg_max_duration_sec=f("SEG_MAX_DURATION_SEC", d.seg_max_duration_sec),
            qg_input_mode=str(s("QG_INPUT_MODE", d.qg_input_mode)).strip().upper(),
            gen_max_attempts=i("GEN_MAX_ATTEMPTS", d.gen_max_attempts),
            gen_retry_backoff_sec=f("GEN_RETRY_BACKOFF_SEC", d.gen_retry_backoff_sec),
            gen_oom_frame_steps=str(s("GEN_OOM_FRAME_STEPS", d.gen_oom_frame_steps)).strip().lower(),
            work_dir=Path(s("WORK_DIR", d.work_dir)),
            keep_work_files=b("KEEP_WORK_FILES", "false"),
            mock_chunk_sec=f("MOCK_CHUNK_SEC", d.mock_chunk_sec),
            mock_max_segments=i("MOCK_MAX_SEGMENTS", d.mock_max_segments),
            mock_fail_segment=i("MOCK_FAIL_SEGMENT", d.mock_fail_segment),
            log_level=str(s("LOG_LEVEL", d.log_level)).upper(),
        )
        if not cfg.work_dir.is_absolute():  # relatif terhadap folder paket (di-ignore oleh .gitignore lokal)
            cfg.work_dir = PAKET_DIR / cfg.work_dir
        cfg.validasi()
        return cfg

    def validasi(self) -> None:
        if self.worker_mode not in MODES:
            raise ValueError(f"WORKER_MODE harus salah satu dari {MODES}, bukan {self.worker_mode!r}")
        for kunci, nilai in self.pilihan_tahap().items():
            if nilai not in STAGE_CHOICES[kunci]:
                raise ValueError(f"{kunci} harus salah satu dari {STAGE_CHOICES[kunci]}, bukan {nilai!r}")
        if self.frame_interval_sec <= 0 or self.max_frames_per_segment < 1 or self.frame_max_side < 16:
            raise ValueError("FRAME_INTERVAL_SEC > 0, MAX_FRAMES_PER_SEGMENT >= 1, FRAME_MAX_SIDE >= 16")
        if not 0 <= self.frame_crop_threshold <= 254:
            raise ValueError("FRAME_CROP_THRESHOLD harus 0..254")
        if self.frame_dedup_hamming > 64:
            raise ValueError("FRAME_DEDUP_HAMMING harus <= 64 (dHash 64 bit); < 0 = dedup mati")
        if self.asr_beam_size < 1:
            raise ValueError("ASR_BEAM_SIZE >= 1")
        if self.model_quant not in MODEL_QUANTS:
            raise ValueError(f"MODEL_QUANT harus salah satu dari {MODEL_QUANTS}, bukan {self.model_quant!r}")
        if min(self.max_new_tokens_qg, self.max_new_tokens_ae, self.max_new_tokens_segmentation) < 1:
            raise ValueError("MAX_NEW_TOKENS_* >= 1")
        if self.seg_window_chunks < 2 or not 0 <= self.seg_window_overlap < self.seg_window_chunks:
            raise ValueError("SEG_WINDOW_CHUNKS >= 2 dan 0 <= SEG_WINDOW_OVERLAP < SEG_WINDOW_CHUNKS")
        if self.seg_max_attempts < 1 or self.gen_max_attempts < 1:
            raise ValueError("SEG_MAX_ATTEMPTS >= 1 dan GEN_MAX_ATTEMPTS >= 1")
        if self.seg_min_chunks < 1 or (self.seg_max_chunks and self.seg_max_chunks < self.seg_min_chunks):
            raise ValueError("SEG_MIN_CHUNKS >= 1 dan SEG_MAX_CHUNKS = 0 atau >= SEG_MIN_CHUNKS")
        if self.seg_max_duration_sec < 0:
            raise ValueError("SEG_MAX_DURATION_SEC >= 0 (0 = tanpa batas)")
        self.oom_frame_steps()  # memvalidasi GEN_OOM_FRAME_STEPS
        if self.qg_input_mode not in ("T", "V"):
            raise ValueError(f"QG_INPUT_MODE harus T atau V, bukan {self.qg_input_mode!r}")
        if self.mock_chunk_sec <= 0 or self.mock_max_segments < 1:
            raise ValueError("MOCK_CHUNK_SEC > 0 dan MOCK_MAX_SEGMENTS >= 1")

    def oom_frame_steps(self) -> list[int]:
        """Jumlah frame untuk percobaan berikutnya setelah CUDA OOM (menurun ketat). Kosong = tanpa penurunan."""
        teks = (self.gen_oom_frame_steps or "").strip().lower()
        if teks in ("", "off", "none", "-"):
            return []
        try:
            langkah = [int(x) for x in teks.split(",")]
        except ValueError:
            raise ValueError(f"GEN_OOM_FRAME_STEPS harus bilangan dipisah koma atau 'off', bukan {teks!r}") from None
        if any(n < 0 for n in langkah) or any(a <= b for a, b in zip(langkah, langkah[1:])):
            raise ValueError(f"GEN_OOM_FRAME_STEPS harus menurun ketat dan tidak negatif, bukan {teks!r}")
        return langkah

    def pilihan_tahap(self) -> dict[str, str]:
        """Implementasi per tahap: env tahap bila diisi, selain itu bawaan dari WORKER_MODE (ADR-0017 §6)."""
        bawaan = STAGE_DEFAULTS.get(self.worker_mode, STAGE_DEFAULTS["mock"])
        eksplisit = {"TRANSCRIBER": self.transcriber, "SEGMENTER": self.segmenter,
                     "FRAME_EXTRACTOR": self.frame_extractor, "QG": self.qg, "AE": self.ae}
        return {k: (v or bawaan[k]) for k, v in eksplisit.items()}

    def ringkas(self) -> dict:
        """Untuk log: token disamarkan."""
        d = {k: (str(v) if isinstance(v, Path) else v) for k, v in self.__dict__.items()}
        d["worker_token"] = "***" if self.worker_token else "(kosong)"
        d["tahap"] = self.pilihan_tahap()
        return d
