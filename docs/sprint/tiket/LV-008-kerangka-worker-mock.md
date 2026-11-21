# LV-008 — Kerangka worker dan mode tiruan

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker (Python) |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 1 |
| Bergantung pada | LV-001, LV-007 |
| Penanggung jawab (usulan) | Moses |
| Rujukan | ADR-0012 (laptop 6 GB tidak cukup untuk 9B); `src/finetuning-qg-ae/runs/pilot_02/` (contoh keluaran nyata) |

## Tujuan
Sebagai tim, kami ingin *worker* yang bisa berjalan **tanpa GPU** (mode tiruan) dan dengan GPU (mode model) lewat kode yang sama. Dengan begitu alur ujung-ke-ujung dan halaman review bisa dikembangkan di laptop sebelum model siap.

## Ruang lingkup
- Folder baru, usulan `src/levelearn/qg_worker/`, berisi `requirements.txt`, `config.yaml`/`.env`, dan README cara menjalankan di laptop dan di Colab.
- *Loop*: `claim` → jalankan tahap berurutan → `heartbeat` di setiap tahap → `complete`/`fail`. Galat di satu tahap mencatat `tahapGagal` dan pesan.
- Antarmuka tahap yang bisa ditukar: `Transcriber`, `Segmenter`, `FrameExtractor`, `QuestionGenerator`, `ExplanationGenerator`.
- **Mode `mock`:**
  - transkrip, segmen, QG, dan AE diambil dari *fixture* JSON (format LV-001);
  - minimal satu segmen sengaja menghasilkan slot gagal (JSON terpotong, `insufficient_context`) supaya jalur kegagalan teruji;
  - tetap mengekstrak *frame* sungguhan dengan FFmpeg bila tersedia.
- Pakai ulang `prompt_qg_ae.py` (`susun_pesan`, `validasi_qg`, `validasi_ae`) sebagai modul, jangan disalin dan diubah diam-diam.

## Kriteria penerimaan
- [ ] Di laptop: unggah video lewat UI (LV-006), lalu *worker* mode tiruan berjalan, dan video berstatus "Siap diperiksa" dengan 4 segmen dan 12 slot (termasuk ≥1 slot gagal).
- [ ] Mode dipilih dari konfigurasi (`WORKER_MODE=mock|model`) tanpa mengubah kode.
- [ ] **Colab adalah lingkungan *worker* untuk saat ini** (keputusan tim). README menjelaskan langkah menjalankan *worker* di Colab yang terhubung ke backend lokal lewat terowongan (misalnya `cloudflared`/`ngrok`), termasuk peringatan keamanan token.
