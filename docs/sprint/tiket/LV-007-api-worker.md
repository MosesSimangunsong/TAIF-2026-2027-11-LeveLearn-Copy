# LV-007 — API untuk worker: klaim pekerjaan, unduh sumber, lapor tahap

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 1 |
| Bergantung pada | LV-001, LV-002 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §3.6 (backend mengelola antrean, status, hak akses, versi; *worker* menjalankan pemrosesan); Tabel 3.10 baris 2 |

## Tujuan
Sebagai *worker* (di Colab atau GPU IT Del), saya ingin mengambil pekerjaan dari backend dan mengirim hasil tiap tahap, supaya pemrosesan berat terpisah dari server web.

## Ruang lingkup
Semua endpoint di bawah `/api/worker/*`, diautentikasi dengan header `X-Worker-Token` (bukan JWT pengguna):
- `POST /api/worker/jobs/claim`: mengambil satu pekerjaan `QUEUED` secara atomik (`SELECT … FOR UPDATE SKIP LOCKED` atau *update* bersyarat). Respons berisi id pekerjaan, metadata video, dan URL unduh.
- `GET /api/worker/jobs/:id/video`: *stream* berkas sumber.
- `POST /api/worker/jobs/:id/heartbeat`: memperbarui tahap, progres, dan `heartbeatAt`.
- `POST /api/worker/jobs/:id/transcript`: potongan transkrip `T…`.
- `POST /api/worker/jobs/:id/segments`: batas segmen (divalidasi di LV-010).
- `POST /api/worker/jobs/:id/segments/:segmentId/frames`: multipart *frame* + metadata `F…`.
- `POST /api/worker/jobs/:id/segments/:segmentId/qg`: hasil QG (ditangani LV-015).
- `POST /api/worker/jobs/:id/slots/:slotId/ae`: hasil AE (ditangani LV-015).
- `POST /api/worker/jobs/:id/complete` dan `POST /api/worker/jobs/:id/fail` (`tahap`, `pesan`).
- *Reaper*: pekerjaan yang *heartbeat*-nya kedaluwarsa (konfigurasi, usulan 10 menit) dikembalikan ke `QUEUED` sampai batas percobaan, lalu `FAILED`.

## Kriteria penerimaan
- [ ] Dua *worker* yang memanggil `claim` bersamaan tidak pernah mendapat pekerjaan yang sama (diuji).
- [ ] Mengirim ulang hasil yang sama (*retry* jaringan) tidak menggandakan segmen, slot, atau versi (idempoten, berdasarkan kunci alami seperti `segmentId+slotIndex`).
- [ ] Token salah → `401`. Endpoint *worker* tidak bisa dipakai dengan JWT dosen.
- [ ] *Worker* mati di tengah proses → pekerjaan dipulihkan sesuai aturan *reaper*, dan status di UI tidak macet di "Sedang disiapkan".
