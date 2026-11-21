# LV-015 — Penerimaan hasil QG/AE, rujukan segmen, dan hitung kata

| | |
|---|---|
| Epic | C. Antrean & worker |
| Tipe | BE |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 2 |
| Bergantung pada | LV-002, LV-007 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Proposal §2.5.3 (aturan hitung kata), §2.6, Tabel 3.6 (rujukan, catatan pemrosesan); ADR-0009 |

## Tujuan
Sebagai backend, saya ingin menyimpan hasil QG/AE sebagai **versi 1 (mentah)** yang tidak bisa diubah, menyisipkan rujukan segmen dari metadata, dan menghitung panjang pembahasan dengan satu aturan baku.

## Ruang lingkup
- Endpoint QG: buat 3 `QuestionSlot` dan `QuestionVersion` v1 (`MODEL_RAW`) untuk slot yang lolos, serta catat status slot yang gagal.
- Endpoint AE: buat `ExplanationVersion` v1.
- Validasi ulang struktur di backend (pertahanan berlapis), terpisah dari status yang dilaporkan model.
- Rujukan: `videoId`, `segmentId`, `startSec`, `endSec` diambil dari `VideoSegment`, **bukan** dari isi respons model. Validasi `0 ≤ start < end ≤ durasi`.
- **Penghitung kata** (satu modul JS, dipakai juga saat dosen menyunting) mengikuti proposal §2.5.3:
  - kata = deretan karakter dipisah spasi; angka = 1 kata; tanda baca tidak dihitung terpisah;
  - formula atau ekspresi simbolik tidak dihitung;
  - nomor langkah, label struktural, dan metadata sumber tidak dihitung;
  - nama aturan dihitung.
- Tandai pelanggaran batas (default 300 kata dari konfigurasi). Pembahasan tetap disimpan apa adanya.
- Saat semua segmen selesai: status video menjadi `READY_FOR_REVIEW` (atau `FAILED` jika semua slot gagal).

## Kriteria penerimaan
- [ ] Uji unit penghitung kata dengan kasus `¬(p ∧ q)`, "modus ponens", "Langkah 1:", dan angka.
- [ ] Mengubah versi 1 lewat *service* menghasilkan galat (diuji).
- [ ] Rujukan yang dikirim *worker* diabaikan atau ditimpa oleh metadata segmen.
