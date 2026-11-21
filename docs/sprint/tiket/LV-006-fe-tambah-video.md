# LV-006 — Halaman Tambah Video (unggah berkas)

| | |
|---|---|
| Epic | B. Unggah video |
| Tipe | FE |
| Prioritas | Must |
| Estimasi | 3 SP |
| Sprint | 1 |
| Bergantung pada | LV-004 |
| Penanggung jawab (usulan) | Yophanci |
| Rujukan | Mockup W2; Proposal §3.5.1, §3.10 (izin rekaman) |

## Tujuan
Sebagai dosen, saya ingin mengunggah berkas video dengan mudah dan melihat progres unggahnya, supaya tidak ragu apakah unggahan berhasil.

## Ruang lingkup
- Area *drag-and-drop* dan pemilih berkas (hanya MP4 dengan video H.264 dan audio AAC). Ini satu-satunya cara memasukkan video: tidak ada tab atau isian URL (YouTube, URL internal, atau tautan lain). Tab "URL internal" pada mockup W2 diabaikan.
- Validasi di sisi klien (tipe, ukuran), pratinjau nama, ukuran, dan durasi (dari elemen `<video>`).
- Isian: Judul unit (wajib), Kelompok materi (pilihan: formula dan interpretasi, ekuivalensi dan *semantic tableaux*, deduksi Gentzen, deduksi Hilbert, resolusi, BDD), Chapter tujuan (opsional), dan centang "Izin penggunaan rekaman sudah tercatat" (wajib).
- Bilah progres unggah (Axios `onUploadProgress`) dan tombol batal.
- Panel informasi tahapan: Transkripsi bertanda waktu → Segmentasi per subtopik → Ekstraksi *frame* → 3 soal pilihan ganda per segmen + pembahasan → Validasi struktur dan siap diperiksa.
- Setelah berhasil, arahkan ke halaman status (LV-017).

## Kriteria penerimaan
- [ ] Tombol "Proses Video" nonaktif sampai berkas, judul, kelompok, dan centang izin terisi.
- [ ] Galat dari server (duplikat, terlalu besar, berkas rusak) tampil sebagai pesan yang dapat dipahami.
- [ ] Unggah dapat dibatalkan tanpa meninggalkan entri di daftar video.
- [ ] Tidak ada teks "ringkasan materi" atau "5 soal".
- [ ] Tidak ada tab, isian, atau pesan galat yang menyebut URL sebagai sumber video.
