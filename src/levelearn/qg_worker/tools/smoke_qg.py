"""Uji asap LV-012: muat Qwen3.5-9B (+ ADAPTER_PATH opsional) lalu jalankan SATU QG pada segmen pilot.

Jalankan di Colab T4 (dari folder src/levelearn):
    python -m qg_worker.tools.smoke_qg            # model dasar 4-bit
    ADAPTER_PATH=../finetuning-qg-ae/runs/pilot_02/adapter python -m qg_worker.tools.smoke_qg
    python -m qg_worker.tools.smoke_qg --dry      # tanpa model: hanya susun pesan + gambar (bisa di laptop)

Masukan sama dengan riset (`uji_1_batch.bangun`): manifest `data/pilot/segmen.json`, frame dipilih
`pilih_frame(frames, MAX_FRAMES_PER_SEGMENT)`, gambar dipotong pita + diperkecil ke FRAME_MAX_SIDE,
transkrip `baca_transkrip(transkrip.txt, start_seconds)`, pesan `susun_pesan("qg", ...)`.
Keluaran (folder --out): qg.raw.txt (mentah), model_run.json, qg_result.json (QgResult hasil qg_mapping),
messages.json. Kode keluar: 0 = generasi jalan dan JSON ter-parse, 3 = generasi jalan tetapi parse gagal,
2 = konfigurasi/preflight gagal.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from pathlib import Path

from .. import research
from ..config import PAKET_DIR, Config
from ..qg_mapping import map_qg
from ..stages.frames import konfigurasi_frame, muat_gambar

PILOT_DEFAULT = PAKET_DIR.parents[1] / "finetuning-qg-ae" / "data" / "pilot"
PROMPT_VERSION = research.versi_prompt("qg")


def siapkan_masukan(pilot_dir: Path, cfg: Config) -> dict:
    """Pesan + gambar QG untuk segmen pilot, tanpa model."""
    manifest = json.loads((pilot_dir / "segmen.json").read_text(encoding="utf-8"))
    n = cfg.max_frames_per_segment
    frames_m = list(research.pilih_frame(manifest["frames"], n)) if n > 1 else manifest["frames"][:1]
    frames = [{"id": f["id"], "t_abs": f["t_abs"]} for f in frames_m]
    # path di manifest "Data/Pilot/frames/frame_001.jpg" (tata letak Colab riset) -> cari di pilot_dir/frames
    paths = [pilot_dir / "frames" / Path(f["path"]).name for f in frames_m]
    hilang = [str(p) for p in paths if not p.is_file()]
    if hilang:
        raise FileNotFoundError(f"frame pilot tidak ada: {hilang}")
    images = [muat_gambar(p, cfg.frame_max_side, cfg.frame_crop_bands, cfg.frame_crop_threshold) for p in paths]
    transkrip = research.baca_transkrip(pilot_dir / "transkrip.txt", manifest["start_seconds"])
    seg = {"segment_id": manifest["segment_id"], "start": manifest["start_seconds"], "end": manifest["end_seconds"]}
    messages = research.susun_pesan("qg", seg, frames, transkrip)
    return {"messages": messages, "images": images, "frames": frames, "transkrip": transkrip, "segment": seg,
            "id_valid": {f["id"] for f in frames} | {t["id"] for t in transkrip}}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="qg_worker.tools.smoke_qg", description=__doc__.splitlines()[0])
    ap.add_argument("--pilot-dir", type=Path, default=PILOT_DEFAULT)
    ap.add_argument("--out", type=Path, default=PAKET_DIR / ".work" / "smoke_qg")
    ap.add_argument("--dry", action="store_true", help="hanya susun masukan, tanpa memuat model")
    ap.add_argument("--n-frame", type=int, default=5, help="jumlah frame (ADR-0016 pilot: 5)")
    ap.add_argument("--max-side", type=int, default=1024, help="sisi terpanjang frame (ADR-0016 pilot: 1024)")
    a = ap.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

    try:
        cfg = Config.from_env()
        cfg.max_frames_per_segment, cfg.frame_max_side = a.n_frame, a.max_side  # sama dengan pilot_02
        cfg.validasi()
    except ValueError as e:
        print(f"Konfigurasi tidak valid: {e}", file=sys.stderr)
        return 2
    m = siapkan_masukan(a.pilot_dir, cfg)
    a.out.mkdir(parents=True, exist_ok=True)
    (a.out / "messages.json").write_text(json.dumps(m["messages"], ensure_ascii=False, indent=1), encoding="utf-8")
    ringkas = {"segment": m["segment"], "frames": [f["id"] for f in m["frames"]],
               "imageSizes": [list(im.size) for im in m["images"]], "transcriptChunks": len(m["transkrip"]),
               "imagePlaceholders": sum(c.get("type") == "image" for c in m["messages"][1]["content"]),
               "frameConfig": konfigurasi_frame(cfg)}
    print(json.dumps({"masukan": ringkas}, ensure_ascii=False, indent=1))
    if a.dry:
        return 0

    from ..model.loader import ModelError, get_loader
    try:
        loader = get_loader(cfg).load()
    except ModelError as e:
        print(f"Preflight/pemuatan model gagal: {e}", file=sys.stderr)
        return 2
    h = loader.generate("QG", m["messages"], m["images"], frames_max_side=cfg.frame_max_side)
    run = loader.model_run(h, PROMPT_VERSION, extra={"smoke": True, "frameIds": ringkas["frames"],
                                                    "frameConfig": konfigurasi_frame(cfg)})
    mapping = map_qg(h.raw_text, run, m["id_valid"], teks_parse=h.text)  # rawText apa adanya, parse tanpa <|im_end|>
    (a.out / "qg.raw.txt").write_text(h.raw_text, encoding="utf-8")
    run = mapping.result["modelRun"]  # salinan + catatan qgMapping/validasiQg
    (a.out / "model_run.json").write_text(json.dumps(run, ensure_ascii=False, indent=1), encoding="utf-8")
    (a.out / "qg_result.json").write_text(json.dumps(mapping.result, ensure_ascii=False, indent=1),
                                          encoding="utf-8")
    hasil = {"parseStatus": mapping.result["parseStatus"],
             "slots": [(s["slotIndex"], s["status"], s.get("reason")) for s in mapping.result["slots"]],
             "validasiQg": run["extra"].get("validasiQg"), "catatan": mapping.catatan,
             "stopReason": h.stop_reason, "inputTokens": h.input_tokens, "outputTokens": h.output_tokens,
             "durationMs": h.duration_ms, "peakMemoryGiB": h.peak_memory_gib, "device": run["device"],
             "precision": run["precision"], "quantization": run["quantization"], "adapter": run["adapter"],
             "adapterSha256": run["extra"]["adapterSha256"], "loadMs": loader.load_ms, "out": str(a.out)}
    print(json.dumps({"hasil": hasil}, ensure_ascii=False, indent=1, default=str))
    return 0 if mapping.result["parseStatus"] == "parsed" else 3


if __name__ == "__main__":
    sys.exit(main())
