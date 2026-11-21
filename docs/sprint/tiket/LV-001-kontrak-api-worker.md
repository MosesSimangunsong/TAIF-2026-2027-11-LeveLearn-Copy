# LV-001 — Kontrak API backend–worker dan format data QG/AE

| | |
|---|---|
| Epic | A. Fondasi |
| Tipe | Dokumen / desain |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 1 |
| Bergantung pada | — |
| Penanggung jawab (usulan) | Yophanci + Moses |
| Rujukan | Proposal §3.5–3.6, Tabel 3.6–3.7; ADR-0009, ADR-0015; `src/finetuning-qg-ae/scripts/prompt_qg_ae.py` |

## Tujuan
Sebagai tim, kami ingin satu kontrak tertulis antara backend LeveLearn dan *worker* pemrosesan video. Dengan begitu FE, BE, dan *worker* bisa dikerjakan paralel, dan *worker* tiruan bisa diganti *worker* asli tanpa mengubah backend.

## Ruang lingkup
- Tulis `docs/adr/0017-kontrak-api-backend-worker.md` (atau `docs/api/worker.md`) yang memuat:
  - **Pola komunikasi:** *worker* **menarik** pekerjaan (*pull*) dari backend lewat HTTP dengan token *worker*. Alasan: Colab tidak punya alamat masuk yang stabil.
  - **Daftar endpoint *worker*** (diimplementasikan di LV-007), dengan contoh *request* dan *response* JSON.
  - **Tahap pekerjaan:** `QUEUED → TRANSCRIBING → SEGMENTING → EXTRACTING_FRAMES → GENERATING → VALIDATING → DONE | FAILED`.
  - **Format transkrip:** potongan ber-ID `T001…` dengan `start`/`end` dalam detik absolut.
  - **Format segmen:** `segment_id`, urutan, `start`/`end`, daftar ID potongan transkrip.
  - **Format *frame*:** `F001…`, `t_abs`, berkas.
  - **Format hasil QG dan AE:** mengikuti ADR-0015 v0.1 apa adanya (`schema_version`, `status`, `issue`, `questions[]`, `principle`, `steps[]`, `conclusion`, `distractor_explanations[]`, `evidence_ids`), ditambah `raw_text` (respons mentah) dan `parse_status`.
  - **Metadata `ModelRun`:** checkpoint, revisi, adapter (atau null), versi prompt, *seed*, presisi, kuantisasi, `max_new_tokens`, `do_sample=false`, `num_beams=1`, mode masukan (`T` atau `V`), dan waktu proses.
- Sertakan tabel pemetaan field: hasil QG/AE → entitas database (LV-002) → tampilan review (LV-020/021).

## Kriteria penerimaan
- [ ] Dokumen berisi semua endpoint dengan contoh JSON yang bisa langsung dipakai sebagai *fixture*.
- [ ] Tertulis tegas bahwa rujukan segmen (ID video, ID segmen, waktu awal–akhir) **disisipkan kode dari metadata**, bukan dibangkitkan model.
- [ ] Tertulis aturan slot: 3 slot per segmen. Slot kosong atau gagal tetap tercatat. Jika lebih dari 3 soal, hanya 3 pertama yang dipakai.
- [ ] Ditinjau dan disetujui oleh ketiga anggota tim.

## Di luar cakupan
Kondisi eksperimen O (OCR) dan C-V (Gemini). Field pengayaan (belum ada di ADR-0015 v0.1).
