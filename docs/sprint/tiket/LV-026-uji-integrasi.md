# LV-026 — Uji integrasi skenario Tabel 3.10

| | |
|---|---|
| Epic | G. Mutu & keterlacakan |
| Tipe | BE / QA |
| Prioritas | Must |
| Estimasi | 5 SP |
| Sprint | 4 (mulai sejak sprint 1 per fitur) |
| Bergantung pada | LV-004 s.d. LV-025 |
| Penanggung jawab (usulan) | Sefa + Yophanci |
| Rujukan | Proposal §3.9, Tabel 3.10 |

## Tujuan
Sebagai tim, kami ingin bukti lulus/gagal untuk setiap skenario integrasi proposal. Bukti ini dipakai untuk menjawab RM1.

## Ruang lingkup
Siapkan *test runner* backend (misalnya Jest + Supertest dengan database uji) dan *worker* mode tiruan. Skenario minimum:

| # | Skenario | Diharapkan |
|---|---|---|
| 1 | Berkas tidak valid / akses gagal | Alasan tersimpan, tidak ada konten terbit |
| 2 | *Worker* terhenti / permintaan berulang | Status pulih, tanpa duplikasi pekerjaan atau publikasi |
| 3 | JSON terpotong, opsi kurang, jumlah soal salah | Kegagalan tercatat, respons asli tersimpan, soal valid dari 3 slot pertama lanjut ke AE |
| 4 | AE tidak lengkap / rujukan melewati durasi | Paket diblokir dari publikasi |
| 5 | Dosen revisi / tolak / setujui | Versi dan keputusan tersimpan, mentah tidak tertimpa |
| 6 | Mahasiswa mengakses draf / kunci | Ditolak di backend |
| 7 | Rujukan membuka video | ID dan waktu absolut sesuai metadata |
| 8 | Paket berubah setelah disetujui | Kembali ke pemeriksaan |
| 9 | Model / adapter dimuat ulang | Identitas konfigurasi benar (uji di *worker*) |
| 10 | Batas segmen tidak valid / transkrip panjang | Diperiksa, kegagalan tersimpan |
| 11 | Seluruh segmen diproses | Status tiap segmen tercatat, kegagalan sebagian tidak ditandai sukses penuh |

## Kriteria penerimaan
- [ ] Skrip uji dapat dijalankan dengan satu perintah dan terdokumentasi di README backend.
- [ ] Tabel hasil (lulus/gagal + bukti) disimpan di `docs/log-eksperimen/` atau `tests/`.
