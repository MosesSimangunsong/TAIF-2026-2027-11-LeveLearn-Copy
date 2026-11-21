# LV-035 — Mobile: chapter video di dalam alur step

| | |
|---|---|
| Epic | J. Chapter video |
| Tipe | Mobile |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 5 |
| Bergantung pada | LV-032, LV-033 |
| Rujukan | ADR-0019 §4, §8 |

## Tujuan
Sebagai mahasiswa, saya ingin video pembelajaran berada di dalam step-nya, bukan di kartu terpisah.

## Ruang lingkup
- Model `Chapter.type`. Kartu chapter video: selalu terbuka, ikon video, tanda selesai.
- Ketuk chapter video → daftar unit video chapter itu (M1 tersaring), lalu M2–M5 seperti sebelumnya.
- Setelah latihan dikirim, tampilkan poin yang didapat; daftar step dimuat ulang.
- Hapus kartu "Video Pembelajaran" di atas daftar step.

## Kriteria penerimaan
- [ ] Chapter video tidak pernah terkunci.
- [ ] Chapter biasa tetap memakai layar dan kunci lama.
- [ ] `flutter test` lulus.
