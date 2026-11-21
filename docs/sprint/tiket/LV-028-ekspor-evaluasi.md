# LV-028 — Ekspor keluaran mentah untuk penilaian ahli

| | |
|---|---|
| Epic | G. Mutu & keterlacakan |
| Tipe | BE (skrip) |
| Prioritas | Could |
| Estimasi | 3 SP |
| Sprint | 4 |
| Bergantung pada | LV-015 |
| Penanggung jawab (usulan) | Moses |
| Rujukan | Proposal §3.7.1 (kondisi disamarkan, urutan diacak), §3.8.1 (ukuran dari keluaran mentah) |

## Tujuan
Sebagai peneliti, saya ingin mengekspor **versi 1 (mentah)** soal dan pembahasan per slot, beserta segmen sumber, untuk lembar penilaian dua ahli.

## Ruang lingkup
- Skrip ekspor JSON/CSV: kode samaran kondisi, urutan acak ber-*seed*, slot gagal ikut (status), dan tautan ke segmen sumber.
- Tidak menyertakan versi revisi dosen maupun identitas model pada berkas untuk penilai. Tabel kunci samaran disimpan terpisah.

## Kriteria penerimaan
- [ ] Jumlah baris = 3 × jumlah segmen yang diekspor (termasuk slot gagal).
- [ ] *Seed* dan tabel kunci samaran tersimpan untuk audit.
