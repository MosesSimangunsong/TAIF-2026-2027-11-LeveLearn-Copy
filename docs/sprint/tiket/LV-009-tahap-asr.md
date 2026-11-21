# LV-009 — Tahap transkripsi ASR bertanda waktu

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 2 |
| Bergantung pada | LV-008 |
| Penanggung jawab (usulan) | Sefa |
| Rujukan | Proposal §2.3.1, §3.3.3 (pemilihan ukuran *faster-whisper* lewat WER), §3.5.1; Tabel 3.2 (pilot: *small*, CPU INT8, VAD aktif); ADR-0013; `src/finetuning-qg-ae/scripts/transkrip.py` |

## Tujuan
Sebagai sistem, saya perlu transkrip berbahasa Indonesia dengan waktu awal–akhir tiap ujaran, sebagai dasar segmentasi dan masukan QG/AE.

## Ruang lingkup
- Ekstraksi audio dengan FFmpeg (mono 16 kHz).
- *faster-whisper*: ukuran model, perangkat, `compute_type`, VAD, dan bahasa `id` dari konfigurasi.
- Potongan diberi ID berurutan `T001…` dengan `start`/`end` absolut (detik, presisi 0,01).
- Kirim ke `POST …/transcript`. Simpan sebagai versi `ASR_RAW` (tidak dikoreksi manual, proposal §3.3.2).
- Catat ukuran model, versi paket, dan durasi proses di `ModelRun`/log.

## Kriteria penerimaan
- [ ] Video 24 menit menghasilkan transkrip berurutan tanpa tumpang tindih waktu, dengan `0 ≤ start < end ≤ durasi`.
- [ ] Bagian tanpa ucapan tidak menimbulkan potongan kosong.
- [ ] Video tanpa ucapan yang terdeteksi gagal di tahap ini dengan pesan jelas, bukan menghasilkan segmen kosong.

## Di luar cakupan
Pemilihan ukuran model final lewat WER. Itu tugas eksperimen (proposal §3.3.3); di sini cukup konfigurasinya.
