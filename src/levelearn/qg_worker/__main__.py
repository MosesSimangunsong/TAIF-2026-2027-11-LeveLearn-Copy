"""Titik masuk: `python -m qg_worker [--once]` (jalankan dari folder src/levelearn)."""
from __future__ import annotations

import argparse
import logging
import sys

from .config import Config


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="qg_worker", description="Worker QG/AE LeveLearn (ADR-0017)")
    ap.add_argument("--once", action="store_true", help="tunggu dan proses SATU pekerjaan, lalu keluar")
    ap.add_argument("--mode", choices=("mock", "model"),
                    help="timpa WORKER_MODE (bawaan semua tahap) untuk sekali jalan; env per tahap tetap berlaku")
    args = ap.parse_args(argv)

    try:
        cfg = Config.from_env()
        if args.mode:
            cfg.worker_mode = args.mode
            cfg.validasi()
    except ValueError as e:
        print(f"Konfigurasi tidak valid: {e}", file=sys.stderr)
        return 2
    logging.basicConfig(level=getattr(logging, cfg.log_level, logging.INFO),
                        format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    if not cfg.worker_token:
        logging.error("WORKER_TOKEN kosong. Isi di .env (sama dengan nilai di .env backend).")
        return 2
    logging.getLogger("qg_worker").info("Konfigurasi: %s", cfg.ringkas())

    from .runner import Runner  # impor setelah konfigurasi valid
    try:
        return Runner(cfg).run(once=args.once)
    except KeyboardInterrupt:
        # Pekerjaan yang sedang berjalan TIDAK digagalkan; reaper backend mengembalikannya ke antrean.
        logging.warning("Dihentikan pengguna.")
        return 130


if __name__ == "__main__":
    sys.exit(main())
