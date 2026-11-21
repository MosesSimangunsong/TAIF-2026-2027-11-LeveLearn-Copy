# LV-013 — Tahap QG per segmen dan validasi struktur

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 3 |
| Bergantung pada | LV-011, LV-012 |
| Penanggung jawab (usulan) | Moses |
| Rujukan | Proposal §1.4 butir 3, §3.5.2 (paragraf 1, 3), §3.3.2 (kebijakan kegagalan); ADR-0015 butir 1–4, 7; `prompt_qg_ae.py` (`susun_pesan`, `validasi_qg`) |

## Tujuan
Sebagai sistem, saya ingin satu pemanggilan QG per segmen yang menargetkan 3 soal pilihan ganda (4 opsi A–D, 1 kunci, konsep, sasaran kognitif), lalu menyaring yang lolos struktur untuk diteruskan ke AE.

## Ruang lingkup
- Susun pesan dengan `susun_pesan` untuk tugas QG: metadata, *frame* berlabel ID dan waktu, transkrip berlabel ID dan waktu, lalu instruksi (Layout A, ADR-0015). Mode masukan `V` (transkrip + *frame*) atau `T` (transkrip saja) dari konfigurasi.
- Simpan **respons mentah apa adanya** sebelum *parsing*.
- *Parsing* ketat dan `validasi_qg`:
  - JSON utuh;
  - tiap soal punya `id`, `concept`, `stem`, opsi A–D, satu `answer_key` A–D yang menunjuk opsi ada, dan `evidence_ids` yang ada di segmen;
  - `status` ∈ {`ok`, `insufficient_context`}.
- Aturan slot:
  - hanya 3 soal pertama dipakai dan kelebihannya dicatat;
  - kurang dari 3 → slot sisa `GENERATION_FAILED`;
  - JSON terpotong atau rusak → ketiga slot gagal;
  - soal yang mengulang soal sebelumnya → `DUPLICATE`.
- Kirim ke backend (LV-015). Soal yang lolos struktur masuk antrean AE.
- Percobaan ulang **hanya** untuk gangguan pengiriman atau *runtime*, bukan untuk memperbaiki isi (proposal §3.3.2).

## Kriteria penerimaan
- [ ] Uji unit dengan *fixture*: JSON valid 3 soal; 5 soal (dipotong ke 3); 2 soal; JSON terpotong (kasus nyata `pilot_02/after_qg.raw.txt`); `insufficient_context`; kunci menunjuk opsi yang tidak ada.
- [ ] Setiap segmen selalu menghasilkan tepat 3 baris `QuestionSlot` (lolos atau gagal).
- [ ] Respons mentah tersimpan bahkan bila *parsing* gagal.
