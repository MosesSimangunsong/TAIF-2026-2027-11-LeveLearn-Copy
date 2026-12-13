# ADR-0020: Batas durasi segmen oleh kode dan penurunan frame bertahap saat CUDA OOM

- **Status:** Sementara (nilai awal; angka final ditetapkan lewat uji pada video kuliah nyata)
- **Tanggal:** 2026-11-30
- **Pemicu tinjau ulang:** GPU lebih besar tersedia (IT Del); uji pada video kuliah nyata menunjukkan batas 240 dtk terlalu longgar atau terlalu ketat; adapter dilatih dengan segmen yang lebih panjang; penurunan ke mode T terbukti menurunkan mutu soal secara berarti.

## Konteks
Uji pertama *worker* model nyata di Colab T4 dengan video kuliah 20 menit 15 detik (job 88–90, 30 November 2026) menunjukkan dua masalah.

1. **Segmen tidak dibatasi.** Segmentasi (`seg-0.1`) menyerahkan batas segmen sepenuhnya kepada model dasar, dan kode hanya memvalidasi bentuknya (ADR-0017 §4). Model mengembalikan **satu segmen sepanjang 20 menit**. Bawaan `SEG_MAX_CHUNKS=0` tidak membatasi apa pun.
2. **Segmen sepanjang itu tidak muat di GPU.** QG gagal dengan `CUDA out of memory. Tried to allocate 9.67 GiB` (GPU 14,56 GiB, 3,98 GiB bebas). Percobaan ulang memakai masukan yang sama, jadi gagal lagi. Ketiga slot `GENERATION_FAILED`, tidak ada soal OK, dan video berstatus `FAILED`.

Percobaan pertama memperbaikinya lewat prompt (`SEG_MAX_CHUNKS=20`). Model **tidak mematuhi** batas itu: ia mengusulkan segmen 25 potongan, dan setelah 3 percobaan segmentasi gagal di tahap `SEGMENTING` (job 89 dan 90). Batas jumlah potongan juga bukan ukuran durasi yang baik: satu potongan adalah satu segmen ucapan Whisper, dan pada video ini sekitar 2,5–3 detik (pesan galat menyebut "jendela 1/5"), sedangkan pada segmen pilot rata-rata 10 detik.

Pengukuran acuan: pada job 87 (segmen 137 dtk, 5 frame) masukan QG 3.422 token dan puncak memori 9,8 GiB. ADR-0016 menetapkan anggaran 4.274 token sebagai ukuran terbesar yang terbukti muat di T4. Perkiraan masukan segmen 20 menit sekitar 13 ribu token (skala linear dari job 87; belum diukur langsung).

## Keputusan
### 1. Batas durasi segmen dijaga kode ("model mengusulkan, kode menjaga batas")
- Model tetap mengusulkan batas **per subtopik** (proposal §3.5.1; prompt `seg-0.1` tidak berubah). Setelah usulan disatukan, **kode membelah** setiap segmen yang lebih panjang dari `SEG_MAX_DURATION_SEC` (bawaan **240 detik**; 0 = nonaktif).
- Segmen dibagi menjadi `ceil(durasi / batas)` bagian. Titik potong dipilih di **jeda bicara terpanjang** di dekat waktu pembagian rata (toleransi 20%), supaya pemotongan jatuh di antara kalimat, bukan di tengah penjelasan. Bila pembagian rata mustahil (durasi hampir pas kelipatan batas, atau potongan panjang dibanding batas), jumlah bagian dinaikkan, lalu dipakai pengemasan serakah yang menjamin tiap bagian ≤ batas selama setiap potongan sendiri ≤ batas.
- Bagian diberi topik `"<topik asal> (bagian i/k)"`. Pembelahan dicatat di `ModelRun.extra.splitByDuration` (rentang asal, durasi, jumlah bagian, potongan awal tiap bagian baru) dan `maxDurationSec`.
- Nilai bawaan 240 dtk dipilih karena kira-kira setara 4,4 ribu token masukan QG pada kecepatan bicara segmen pilot (perkiraan: 3.422 token untuk 137 dtk, bagian transkrip diskalakan), mendekati anggaran 4.274 token (ADR-0016) dan jauh di bawah titik gagal yang teramati.

### 2. CUDA OOM tidak diulang dengan masukan sama; jumlah frame diturunkan bertahap
- OOM (`OutOfMemoryError` atau pesan "out of memory") pada QG dan AE: kosongkan memori, lalu coba lagi dengan **frame lebih sedikit** menurut `GEN_OOM_FRAME_STEPS` (bawaan `3,0`): 5 → 3 frame (merata, pertama dan terakhir ikut, sama dengan `pilih_frame`, ADR-0016) → **tanpa frame (mode T)**. Pesan disusun ulang untuk tiap anak tangga.
- Di anak tangga terakhir, OOM diperlakukan seperti galat runtime lain (diulang sampai `GEN_MAX_ATTEMPTS`). `GEN_OOM_FRAME_STEPS=off` mengembalikan perilaku lama (OOM diulang dengan masukan sama).
- Galat runtime **non-OOM** tetap diulang dengan masukan yang sama (proposal §3.3.2): pengulangan untuk memperoleh respons, tidak pernah untuk memperbaiki isi.
- Jumlah frame yang terbukti muat pada QG disimpan di `Segment.frame_limit`, dan AE segmen itu mulai dari jumlah tersebut, jadi tidak mengulang kegagalan yang sama untuk tiap soal.
- Dicatat di `ModelRun.extra.oomFallback` (anak tangga yang gagal, `framesStart`, `framesUsed`, `succeeded`). `inputMode` ModelRun mengikuti kondisi **sebenarnya** (`T` bila akhirnya tanpa frame), dan `evidence_ids` divalidasi terhadap frame yang **benar-benar ditampilkan** (`extra.frameIds`).

## Alasan
- Batas memori GPU adalah batas keras yang tidak diketahui model; membatasinya lewat prompt terbukti tidak dipatuhi (job 89–90). Batas dalam **detik** lebih sesuai daripada jumlah potongan karena panjang potongan sangat bervariasi.
- Pembelahan oleh kode **mempertahankan peran model** (menentukan batas subtopik), dan hanya bertindak sebagai pengaman bila model memberi segmen yang terlalu panjang. Pemilihan di jeda bicara mengurangi risiko memotong konsep.
- Mengulang masukan yang sama setelah OOM tidak berguna karena dekode deterministik (`do_sample=False`) dan memori yang dibutuhkan sama. Menurunkan frame menukar sedikit mutu masukan dengan peluang berhasil, dan hasilnya tetap bisa dinilai karena mode masukan dicatat.

## Alternatif yang dipertimbangkan
- **Hanya prompt (`SEG_MAX_CHUNKS`)** — dicoba, model tidak patuh; ditolak sebagai satu-satunya pengaman (tetap tersedia sebagai opsi).
- **Segmentasi tetap per N menit tanpa model** — paling pasti, tetapi mengabaikan batas subtopik yang menjadi dasar keutuhan konsep (proposal §3.5.1).
- **GPU lebih besar** — membantu, tetapi bukan solusi: adapter dilatih pada konteks pendek (segmen 137 dtk), sehingga mutu pada masukan jauh lebih panjang tidak terjamin.
- **Memangkas transkrip saat melebihi anggaran token** — ditunda; pembelahan segmen sudah menjaga ukuran dan tidak membuang isi.

## Konsekuensi
- Video panjang menjadi beberapa segmen; waktu pemrosesan bertambah menurut jumlah segmen (perkiraan kasar video 20 menit: 6–8 segmen, 30–50 menit di T4; belum diukur).
- Pemotongan di jeda bicara tidak menjamin tidak memisahkan konsep yang saling bergantung. Soal pada bagian berikutnya bisa kehilangan konteks dari bagian sebelumnya. Perlu diamati pada pemeriksaan dosen dan dicatat sebagai keterbatasan.
- Hasil dengan `inputMode: T` akibat OOM tidak setara dengan hasil bermasukan frame (adapter dilatih dengan frame). Analisis hasil harus dapat menyaringnya lewat `inputMode` dan `extra.oomFallback`.
- Proposal §3.5.1 menyebut model dasar yang menentukan batas segmen; catatan "batas durasi oleh kode sebagai pengaman" perlu ditambahkan.
- **Belum diverifikasi di GPU nyata.** Perilaku diuji dengan pemuat model palsu (193 uji lulus, termasuk uji properti pembelahan pada ribuan kasus acak). Nilai 240 dtk dan `3,0` adalah nilai awal.

## Rujukan
- ADR-0016 (pemilihan frame, anggaran token), ADR-0017 §4 (validasi segmen), ADR-0015 (QG/AE); `src/levelearn/qg_worker/README.md`.
- Log job 88–90 (30 November 2026); `docs/progres/30_november.md`.
