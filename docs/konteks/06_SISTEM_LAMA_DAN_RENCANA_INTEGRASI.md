# Sistem terdahulu dan rencana integrasi

## 1. Mengapa arsip lama disertakan

LeveLearn sudah memiliki aplikasi, kode, dan penelitian terdahulu. Berkas lama membantu mengenali fondasi dan posisi pengembangan baru. Berkas itu tidak otomatis menggambarkan versi produksi terkini, kontribusi kelompok sekarang, atau modul VLM yang sudah berjalan.

Pemeriksaan pada paket ini bersifat statis dan terbatas: identitas kedua PDF, daftar komponen arsip, konfigurasi paket, schema Prisma, kode layanan ML kecil, dan petunjuk penanganan video. Tidak ada server yang dijalankan, model yang dilatih, database yang diakses, atau fitur yang diuji end-to-end. [LAMA11, LAMA10, KODE]

## 2. Dua TA pendahulu

| File | Judul yang dibaca pada sampul | Penulis |
| --- | --- | --- |
| `S1IF_TAIF-20252026-11.pdf` | Pendekatan Adaptive Gamification Berdasarkan Preferensi Pengguna pada Aplikasi LeveLearn untuk Meningkatkan Pengalaman Pembelajaran Digital | Yan Rikho Siallagan; Sunanda E N Munthe; Charlos Pardomuan Purba |
| `S1IF_TAIF-20252026-10.pdf` | Gamifikasi Adaptif Berbasis Chatbot AI untuk Mendukung Pembelajaran Personal Mahasiswa pada Platform LeveLearn | Ralphael Zefanya Siahaan; Grace Alvani S. Simanullang; Kevin Aditia Armando Harianja |

Nama “kelompok Charlos” dan “kelompok Bang Ralph” dalam diskusi merujuk konteks pengembang/TA terdahulu. Jangan menyamakan nomor kelompok 2025/2026 dengan kelompok TAIF-2026/2027-11 sekarang. Paket ini tidak memindahkan hasil penelitian gamifikasi/chatbot mereka menjadi hasil penelitian multimodal pengguna.

## 3. Komponen yang tersedia dalam lampiran

| Arsip | Fakta yang diperiksa | Yang tidak boleh disimpulkan |
| --- | --- | --- |
| `FrontendWeb-LeveLearn-main(1).zip` | `package.json` memuat React, Vite, React Router, Tailwind, Froala, Axios, dan Supabase client | Seluruh halaman sudah bekerja atau modul video AI telah tersedia |
| `Mobile-LeveLearn-main(1).zip` | Aplikasi Flutter; kode `friends_screen.dart` memuat pemakaian `youtube_player_flutter` dan konversi URL YouTube dari tautan post | Pemutar itu merupakan pipeline materi/soal/grounding |
| `Backend-LeveLearn-main(1).zip` | Node.js/Express, Prisma, PostgreSQL pada schema; entitas pembelajaran dan gamifikasi | Database live menggunakan persis schema arsip atau semua endpoint sudah teruji |
| `ml_service-main(1).zip` | FastAPI; `/predict`; pemuatan `gmm_model.pkl`; Gaussian Mixture untuk empat label pengguna | Layanan ini sudah menjalankan Qwen atau memahami video |
| `essay_grader-main(1).zip` | FastAPI; `/evaluate/`; SentenceTransformer `all-MiniLM-L6-v2`; cosine similarity antara referensi dan esai | Pemeriksa formal pembuktian atau evaluasi tiga keluaran VLM |

Versi dependency yang ada di arsip adalah kondisi berkas itu, bukan rekomendasi versi terbaru. Tidak dilakukan instalasi atau audit keamanan dependency.

## 4. Struktur pembelajaran yang tampak pada schema

`Course` adalah wadah mata kuliah/kelas. `Chapter` adalah bagian dalam course. Chapter berelasi dengan `Material`, `Assessment`, dan `Assignment`.

- `Material` mempunyai nama dan `content` bertipe teks.
- `Assessment` mempunyai instruksi serta `questions` dan `answers` bertipe JSON.
- `Assignment` mempunyai instruksi dan tautan berkas.
- `UserChapter` menyimpan progres, jawaban/nilai asesmen, submission, dan umpan balik tugas.
- Peran pengguna pada schema: STUDENT, INSTRUCTOR, ADMIN.
- Schema juga memuat badge, trade, challenge, activity log, adaptive profile, post, like, dan comment.

Ini bukti struktur fondasi aplikasi pada arsip [KODE]. Penambahan keluaran video perlu dihubungkan dengan struktur itu tanpa menganggap desain integrasi baru sudah menjadi tabel yang tersedia.

## 5. Dua layanan AI/ML lama

`ml_service` pada arsip memakai Gaussian Mixture Model. Kode `train_gmm.py` membuat data simulasi untuk empat kelompok dan melatih empat komponen; `main.py` memetakan cluster ke Achievers, Free Spirits, Players, dan Disruptors serta mengembalikan probabilitas. Tidak ada alasan menyebutnya VLM hanya karena nama folder mengandung ML.

`essay_grader` menghitung embedding referensi dan esai lalu cosine similarity. Ukuran kemiripan tersebut tidak otomatis membuktikan esai benar secara konsep, validitas deduksi formal, ketepatan soal, atau grounding temporal. Jangan menjadikannya evaluator final TA baru tanpa perancangan dan validasi.

Fakta kode bukan bukti layanan tersebut sedang berjalan di deployment. Berkas model juga tidak dieksekusi pada pemeriksaan ini.

## 6. Klaim tentang video yang perlu hati-hati

Jawaban AI lama pernah menyatakan LeveLearn tidak memiliki entitas video atau pemutar pembelajaran. Dokumen konteks 17 Oktober kemudian membedakan pengelolaan materi/penyisipan video dari pipeline AI yang diusulkan. Pemeriksaan mobile sekarang juga menemukan penanganan URL YouTube pada fitur post/friends. [D17, KODE]

Kesimpulan yang aman: **dukungan tautan/penyisipan/pemutaran video tidak identik dengan pemahaman video otomatis**. Jangan menulis “LeveLearn sama sekali tidak bisa menampilkan video”. Pada schema backend yang diperiksa tidak tampak entitas eksplisit untuk job VLM, transkrip bertimestamp, evidence span, dan review hasil generasi sebagaimana rancangan baru. Ini batas temuan schema, bukan klaim audit semua cabang/repository.

## 7. Arsitektur yang diusulkan dalam proposal

Rancangan [D17] menghubungkan antarmuka pengajar, backend, worker video/Qwen-VL, penyimpanan berversi, dan antarmuka mahasiswa. Worker menjalankan pekerjaan berat; backend mengatur permintaan, status, relasi, dan akses. Mahasiswa menerima versi yang telah disetujui.

| Entitas logis usulan | Peran |
| --- | --- |
| VideoSource / VideoSegment | Sumber video, interval, dan hubungan dengan chapter |
| ProcessingJob / ModelRun | Status pekerjaan aplikasi dan konfigurasi/percobaan model |
| GeneratedMaterial | Materi sumber, pengayaan, versi, relasi ke materi |
| GeneratedQuestion | Soal, opsi, kunci, pembahasan, relasi ke asesmen |
| EvidenceSpan | Bukti waktu untuk klaim atau QA tertentu |
| ReviewRecord | Pemeriksa, perubahan, keputusan, waktu, versi publikasi |

Nama ini **entitas logis proposal**, bukan nama tabel atau kontrak API final. Jangan membuat prompt implementasi yang berkata “ubah tabel EvidenceSpan yang sudah ada” tanpa memeriksa repository.

Respons mentah, hasil parsing, versi edit pengajar, dan versi publikasi perlu dibedakan dalam rancangan agar evaluasi dapat ditelusuri. Pemrosesan ulang menghasilkan rekaman baru; jangan menimpa bukti eksperimen lama.

## 8. Batas implementasi

Rancangan utama tidak membangun ulang gamifikasi, profil personalisasi, chatbot, model ASR dari nol, atau pemeriksa semua pembuktian formal. Tidak ada keputusan memproses live streaming. Detail API, antrean, engine ASR, storage, deployment, dan SLA belum final. [D17]

Bila AI berikutnya diminta coding, mulai dari kode terbaru yang benar-benar diberikan. Paket ini menyampaikan maksud penelitian, bukan izin menganggap arsip lama sebagai checkout terbaru atau mengklaim implementasi selesai. Perubahan integrasi perlu menjaga fungsi lama yang masih dipakai, tetapi pilihan teknis konkretnya harus mengikuti repository dan kebutuhan yang terverifikasi.
