# ADR-0019 — Jenis chapter: Materi Biasa dan Materi Video

**Status:** Diterima (2026-11-21)
**Menggantikan sebagian:** ADR-0018 (pintu masuk "Video Pembelajaran" di tingkat course dan pemisahan latihan video dari progres)

## Konteks
Penelitian memakai course baru **Logika Informatika** dengan 6 topik (minggu 1–6). Alurnya berbeda dari course lama:

| | Course lama | Course penelitian |
|---|---|---|
| Isi step | Materi HTML → Kuis → Tugas | Video per segmen → latihan dari AI → pembahasan |
| Kunci step | Terkunci sampai step sebelumnya selesai (kecuali tipe gamifikasi tertentu) | Semua terbuka |

Sebelumnya unit video ditampilkan lewat satu kartu "Video Pembelajaran" di atas daftar step. Pengguna menilai ini membingungkan karena video tidak berada di dalam step.

## Keputusan
1. **Chapter punya jenis** `type`: `REGULAR` (Materi Biasa, bawaan) atau `VIDEO` (Materi Video). Jenis dipilih saat menambah chapter dan **tidak dapat diubah** setelah dibuat.
2. **Materi Biasa:** alur lama tidak berubah sama sekali.
3. **Materi Video:** isi chapter adalah unit video yang terbit ke chapter itu. Video hanya boleh diunggah/diterbitkan ke chapter `VIDEO`.
4. **Chapter video selalu terbuka** di aplikasi mahasiswa, apa pun tipe gamifikasi dan progresnya (keputusan pengguna: "semua terbuka").
5. **Poin dan progres tetap dihitung**, di backend (bukan di aplikasi):
   - Poin = skor **latihan pertama** (0–100) per video. Latihan ulang boleh, tetapi tidak menambah poin.
   - Chapter video **selesai** saat mahasiswa sudah mengirim latihan untuk **semua** video yang terbit di chapter itu (minimal sekali per video). Selesai tidak dibatalkan bila kemudian ada video baru.
   - Hanya akun `STUDENT` yang mendapat poin/progres; pratinjau dosen/admin tidak.
6. **Rumus progres course diganti** menjadi `round(chapter selesai / jumlah chapter × 100)`, untuk chapter biasa maupun video. Rumus lama `level / 10 × 100` menganggap setiap course punya 10 chapter. Course ditandai selesai bila semua chapter selesai.
7. `currentChapter` naik bila chapter yang selesai adalah chapter saat ini, lalu terus melompati chapter berikutnya yang sudah selesai (chapter video bisa diselesaikan tidak berurutan).
8. Kartu "Video Pembelajaran" di atas daftar step **dihapus**.

## Konsekuensi
- Uji mahasiswa (§3.7.3) tetap adil: chapter video terbuka untuk semua peserta. Tes awal/akhir tetap di luar aplikasi (LV-031).
- Poin latihan video adalah bagian gamifikasi, bukan ukuran penelitian. Data penelitian tetap diambil dari `PracticeAttempt` dan tes di luar aplikasi.
- Video yang terlanjur terbit ke chapter `REGULAR` sebelum ADR ini tidak tampil di aplikasi mahasiswa sampai diterbitkan ulang ke chapter `VIDEO`.

## Rujukan
ADR-0017, ADR-0018; proposal §1.4, §3.1.3, §3.6, §3.7.3; tiket LV-032 s.d. LV-036.
