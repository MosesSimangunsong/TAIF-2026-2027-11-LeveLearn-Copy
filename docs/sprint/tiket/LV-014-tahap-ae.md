# LV-014 — Tahap AE (pembahasan) per soal dan validasi

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | Worker |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 3 |
| Bergantung pada | LV-013 |
| Penanggung jawab (usulan) | Moses |
| Rujukan | Proposal §2.5.1, §2.5.3 (≤300 kata prosa), §3.5.2 (paragraf 4: 1 QG + 3 AE per segmen); Tabel 3.6; ADR-0015 butir 5 |

## Tujuan
Sebagai sistem, saya ingin satu pembahasan untuk setiap soal yang lolos struktur, berisi alasan kunci benar, langkah penalaran, dan alasan **tiap** pengecoh salah, supaya dosen memeriksa paket yang lengkap.

## Ruang lingkup
- Satu pemanggilan per soal yang valid. Masukan: konteks segmen (mode sama dengan QG), stem, opsi, dan kunci **hasil QG pada kondisi yang sama** (bukan soal acuan).
- Simpan respons mentah, lalu *parse* dan jalankan `validasi_ae`:
  - `question_id` cocok;
  - `principle`, `steps[]` (`order`, `statement`), `conclusion`;
  - `distractor_explanations` tepat 3 untuk opsi selain kunci;
  - `evidence_ids` valid;
  - `status` ∈ {`ok`, `insufficient_context`, `invalid_question`}.
- AE yang gagal tetap tercatat pada slot (paket tidak lengkap). Soal tetap ada, tetapi tidak bisa disetujui sampai pembahasannya dilengkapi dosen (LV-019).

## Kriteria penerimaan
- [ ] Segmen dengan 3 soal valid menghasilkan tepat 3 pemanggilan AE. Soal yang gagal struktur tidak dipanggil AE.
- [ ] Uji unit: AE valid; pengecoh kurang dari 3; pengecoh menyebut opsi kunci; `invalid_question`; JSON rusak.
- [ ] Jumlah kata dihitung oleh backend (LV-015), bukan oleh model.

## Di luar cakupan
Pengayaan "contoh tambahan di luar video" (*backlog*, belum ada di ADR-0015 v0.1).
