# LV-012 — Pemuat model Qwen3.5-9B (+ adapter opsional) dan pencatatan konfigurasi

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 2 |
| Bergantung pada | LV-008 |
| Penanggung jawab (usulan) | Moses |
| Rujukan | Proposal §2.4.3, §3.3.2 (konfigurasi generasi), §3.3.5 (model cadangan); ADR-0001, ADR-0007, ADR-0008 (*thinking mode* mati), ADR-0012; `src/finetuning-qg-ae/scripts/latih_pilot.py` (`muat_model`, `pilih_dtype`) |

## Tujuan
Sebagai *worker*, saya ingin memuat Qwen3.5-9B dari Hugging Face atau Drive, dengan atau tanpa adapter LoRA, sekali per proses. Konfigurasinya tercatat sehingga setiap keluaran dapat ditelusuri.

## Ruang lingkup
- Konfigurasi:
  - `MODEL_ID_OR_PATH` (default `Qwen/Qwen3.5-9B`), `MODEL_REVISION`, `ADAPTER_PATH` (kosong berarti model dasar);
  - kuantisasi 4-bit NF4 (opsional), deteksi dtype (bf16, atau fp16 di T4);
  - `max_new_tokens` per tugas, `do_sample=False`, `num_beams=1`, *thinking mode* mati.
- Model dimuat sekali dan dipakai bersama oleh segmentasi (tanpa adapter, lewat penonaktifan adapter atau instans terpisah), QG, dan AE.
- Setiap pemanggilan menghasilkan catatan `ModelRun`:
  - checkpoint, revisi, adapter dan hash-nya, versi prompt, *seed*, presisi, kuantisasi;
  - jumlah *frame* dan resolusi, token masuk dan keluar, durasi, memori puncak.
- Pemeriksaan awal (*preflight*): GPU dan VRAM tercatat; gagal cepat dengan pesan jelas bila memori tidak cukup.

## Kriteria penerimaan
- [ ] Di Colab T4, *worker* mode `model` dapat memuat model dasar 4-bit dan menjalankan satu QG pada segmen pilot.
- [ ] Mengganti `ADAPTER_PATH` ke `runs/pilot_02/adapter` tanpa mengubah kode memuat adapter, dan `ModelRun` mencatat bahwa adapter dipakai.
- [ ] Bobot model **tidak** disalin ke repo (tetap di-ignore).
