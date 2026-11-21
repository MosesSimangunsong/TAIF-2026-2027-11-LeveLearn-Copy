# Kondisi Awal LeveLearn untuk Proposal TA

Bahan faktual untuk subbab "Kondisi Awal LeveLearn dan Kebutuhan Pengembangan".

**Cara membaca bukti**

- Semua nomor baris merujuk ke **commit `4936719`**, bukan ke working tree. Untuk membuka versi itu: `git show 4936719:<path>`.
- Singkatan path:
  - `BE/` = `src/levelearn/Backend-LeveLearn-main/Backend-LeveLearn-main/`
  - `FE/` = `src/levelearn/FrontendWeb-LeveLearn-main/FrontendWeb-LeveLearn-main/`
  - `MB/` = `src/levelearn/Mobile-LeveLearn-main/Mobile-LeveLearn-main/`
  - `ML/` = `src/levelearn/ml_service-main/ml_service-main/`
  - `EG/` = `src/levelearn/essay_grader-main/essay_grader-main/`
- Jenis bukti:
  - **[Kode]**: dibaca langsung dari kode.
  - **[Dok]**: berasal dari dokumentasi repositori.
  - **[WT]**: hanya ada di working tree, tidak tercatat di commit.
- **Aplikasi tidak dijalankan.** Semua temuan adalah hasil analisis statis. Tidak ada klaim bahwa fitur sudah berjalan atau teruji end-to-end.

---

## A. Ringkasan kondisi awal

Sebelum pengembangan TA ini, LeveLearn adalah platform e-learning bergamifikasi. Aplikasi ini terdiri atas lima komponen:

- backend REST (Node.js/Express/Prisma/PostgreSQL);
- web untuk pengajar dan admin (React/Vite);
- aplikasi mobile untuk mahasiswa (Flutter);
- layanan ML untuk profil gamifikasi (GMM);
- layanan penilai esai (kemiripan *embedding*).

Pembelajaran disusun sebagai **Course → Chapter**. Setiap chapter berisi tiga tahap berurutan: **Material** (teks HTML), **Assessment** (kumpulan soal dalam JSON), dan **Assignment** (tugas unggah berkas).

Soal **disusun manual** oleh pengajar. Tersedia dua jenis soal: pilihan ganda (`MC`) dan esai (`EY`). Setiap soal hanya punya teks soal, opsi, dan satu kunci jawaban. **Tidak ada field pembahasan jawaban, status draf/terbit, alur persetujuan, maupun riwayat versi soal.**

Mahasiswa mengerjakan soal di aplikasi mobile. Nilai dihitung di aplikasi:

- pilihan ganda dinilai dengan mencocokkan teks jawaban dengan kunci;
- esai dinilai dengan skor kemiripan dari layanan penilai esai.

Setelah selesai, mahasiswa melihat skor, jawaban sendiri, dan kunci jawaban, tetapi tidak melihat penjelasan.

**Tidak ditemukan entitas video** pada basis data. Video hanya mungkin muncul sebagai sisipan di dalam konten HTML materi melalui plugin video editor Froala. Tidak ada transkrip, segmentasi, atau penanda waktu. Tidak ditemukan pula chatbot maupun fitur AI generatif di snapshot ini.

---

## B. Dasar pemilihan versi awal

| Butir | Isi |
| --- | --- |
| Branch yang diperiksa | `main` (lokal, sejajar dengan `origin/main`). Tidak ada branch lain maupun tag. |
| HEAD saat pemeriksaan | `4287550` ("Update README.md"), ditambah perubahan yang belum di-commit di working tree. |
| **Commit acuan kondisi awal** | **`4936719`**, "Tambah aplikasi LeveLearn dari pengembang terdahulu" (2026-11-04). |
| Alasan pemilihan | (1) Ini satu-satunya commit yang memasukkan kode `src/levelearn/`: 715 file, semuanya penambahan. (2) Semua commit sesudahnya (`2a91c96` s.d. `4287550`) **tidak menyentuh** `src/levelearn/`; isinya hanya pipeline fine-tuning, data, dan README. (3) Pesan commit menyatakan kode ini berasal dari pengembang terdahulu. (4) Seluruh pengembangan percobaan TA di sisi aplikasi masih berupa perubahan yang belum di-commit (lihat `git status`), jadi tidak tercampur dengan commit ini. |
| Mengapa bukan commit pertama | Commit `497519a` (Initial commit) belum berisi kode aplikasi. |
| Tingkat keyakinan | **Tinggi** bahwa `4936719` adalah versi paling awal aplikasi yang tersedia di repositori. **Sedang** bahwa isinya identik dengan kode asli pengembang terdahulu (lihat keterbatasan). |

**Keterbatasan**

1. **Folder model mobile tidak ikut ter-commit.** Aturan `model/` pada `.gitignore` root (baris 231, dimaksudkan untuk bobot model ML) ikut mengecualikan `MB/lib/model/`. Folder ini berisi kelas data inti, misalnya `Assessment` dan `Question`. Akibatnya, kode mobile pada commit `4936719` tidak lengkap. File tersebut ada di working tree dengan tanggal modifikasi 2026-08-28, lebih awal daripada pekerjaan TA. Kemungkinan besar file ini milik aplikasi awal, tetapi statusnya ditandai **[WT]**.
2. **Kemungkinan ada penyesuaian lokal sebelum commit.** Beberapa berkas tampak sudah disesuaikan untuk menjalankan aplikasi secara lokal:
   - `src/levelearn/start-levelearn.ps1`;
   - endpoint `/health` di `ML/main.py:48-54` dan `EG/app.py:25-30`;
   - komentar CORS berbahasa Indonesia di `EG/app.py:8`.

   Arsip ZIP asli tidak ada di repositori, sehingga tidak bisa dibandingkan. Penyesuaian ini bersifat operasional dan tidak mengubah fitur pembelajaran, tetapi batasnya **belum dapat dipastikan**.
3. Belum dapat dipastikan apakah snapshot ini sama dengan versi yang di-*deploy* atau dipakai di lapangan.

---

## C. Jawaban pertanyaan 2–8

### 2. Gambaran aplikasi awal

**Tujuan.** LeveLearn adalah aplikasi e-learning bergamifikasi. Ini tertulis pada `BE/package.json:4` ("Gamified Elearning App") [Kode]. Repositori ini juga melanjutkan dua TA pendahulu: gamifikasi adaptif dan chatbot AI (`docs/konteks/06_SISTEM_LAMA_DAN_RENCANA_INTEGRASI.md:11-14`) [Dok].

**Peran yang tersedia.** Enum `Role` berisi `STUDENT`, `INSTRUCTOR`, dan `ADMIN` (`BE/prisma/schema.prisma:45-49`) [Kode]. Pembatasan peran hanya dilakukan di sisi klien:

- Web menolak login `STUDENT` (`FE/src/pages/Login.tsx:17-26`).
- Mobile hanya menerima `STUDENT` (`MB/lib/view/login_screen.dart:40-48`).
- Di backend sudah ada `authMiddleware` dan `roleMiddleware`, tetapi **tidak dipasang pada satu route pun**. Hasil pencarian tidak menemukan pemakaiannya di `BE/src/routes/`.
- Endpoint `/register` membuat akun dengan peran `ADMIN` (`BE/src/routes/AuthRoutes.js:19`).

**Fitur per peran** (semuanya [Kode], belum diuji jalan):

| Peran | Fitur |
| --- | --- |
| ADMIN (web) | Semua fitur INSTRUCTOR, ditambah menambah pengguna (`FE/src/pages/User.tsx:462`), serta mengelola Badge dan Trade/marketplace (`FE/src/App.tsx:72`, `:162`). |
| INSTRUCTOR (web) | Melihat course miliknya (`FE/src/pages/Course.tsx:44`); mengelola chapter, materi, asesmen, soal, dan tugas (`FE/src/App.tsx:81-153`); melihat respons dan nilai asesmen mahasiswa (`FE/src/pages/AssessmentResponse.tsx:35`, `FE/src/pages/DetailResponse.tsx:28-31`); menilai tugas (`BE/prisma/schema.prisma:170-171`). |
| STUDENT (mobile) | Membaca materi, mengerjakan asesmen, mengunggah tugas, serta memakai fitur gamifikasi (poin, badge, leaderboard, tantangan, streak, marketplace avatar/frame), komunitas (post, like, komentar), dan sertifikat. |

### 3. Pengelolaan materi dan video

- **Membuat materi.** Pengajar menulis nama dan konten materi dengan editor WYSIWYG Froala (`FE/src/pages/Material.tsx:5-15`, `:196-227`). Materi disimpan lewat `POST /material` atau `PUT /material/:id` (`Material.tsx:101-103`; `BE/src/routes/MaterialRouter.js:10-12`). Konten disimpan sebagai HTML di kolom `Material.content` bertipe `Text` (`BE/prisma/schema.prisma:108-120`).
- **Satu materi per chapter dalam praktik.** Skema mengizinkan banyak materi per chapter, tetapi `getMaterialsByChapter` hanya mengembalikan elemen pertama (`BE/src/services/ChapterService.js:114`).
- **Cara video ditambahkan.**
  - Plugin video Froala dimuat (`Material.tsx:11`), sehingga menyisipkan video lewat URL atau *embed* di HTML **mungkin** dilakukan.
  - Konfigurasi editor tidak mengatur unggah video ke server LeveLearn (`Material.tsx:200-225` hanya mengatur gambar).
  - Gambar disisipkan sebagai *data URL* base64 di dalam HTML (`Material.tsx:205-223`).
  - Unggah file video ke LeveLearn **tidak ditemukan**. Apakah pengajar benar-benar menyisipkan video lewat Froala **belum dapat dipastikan**.
- **Penyimpanan video.** Tidak ada tabel atau kolom video. Jika ada, referensi video hanya tersimpan sebagai bagian HTML di `Material.content`. Middleware unggah backend hanya menerima gambar (PNG, JPG, GIF; maks. 10 MB) dan PDF (maks. 20 MB) ke disk lokal (`BE/src/middlewares/FileUpload.js:5-6`, `:27`, `:35`, `:59`).
- **Mahasiswa membuka materi.** Mobile menampilkan HTML materi dengan `HtmlWidget` dari paket `flutter_widget_from_html` (`MB/lib/view/material_screen.dart:219-223`; `MB/pubspec.yaml:13`). Paket `video_player` ada di dependensi (`MB/pubspec.yaml:41`), tetapi tidak diimpor langsung di kode tampilan. Apakah video di dalam HTML dapat diputar **belum dapat dipastikan**. Membaca materi menandai `materialDone` (`material_screen.dart:188`).
- **YouTube di luar materi.** Fitur post komunitas menerima tautan YouTube dan menampilkan thumbnail-nya (`MB/lib/view/friends_screen.dart:400-402`). Fitur ini bukan bagian materi pembelajaran.
- **Transkrip, segmentasi, penanda waktu, rujukan bagian video: tidak ditemukan** pada skema maupun kode. Hasil pencarian kata kunci `video|transcript|timestamp|youtube` hanya menemukan bagian yang disebut di atas.

### 4. Soal, asesmen, dan pembahasan

- **Pembuatan dan relasi.** `Assessment` terhubung ke `Chapter` (`schema.prisma:122-135`). Pengajar membuat asesmen per chapter (`FE/src/pages/Assessment.tsx:176-185`) lalu menambah, menyunting, atau menghapus soal (`Assessment.tsx:96-106`, `:134-150`; `FE/src/pages/EditQuestion.tsx:27`, `:50`). Seluruh daftar soal disimpan sebagai **string JSON** di kolom `Assessment.questions` (`Assessment.tsx:105`). Dalam praktik, satu chapter memakai satu asesmen saja (`ChapterService.js:138`).
- **Jenis soal.** Ada dua jenis: `MC` (pilihan ganda) dan `EY` (esai) (`FE/src/dto/AssessmentDto.ts:5`; `Assessment.tsx:414-415`).
- **Komponen soal.**

  | Komponen | Status awal | Bukti |
  | --- | --- | --- |
  | Opsi jawaban | Ada untuk MC (`options: string[]`) | `AssessmentDto.ts:3` |
  | Kunci jawaban | Ada (`answer: string`, berupa teks opsi atau jawaban acuan esai) | `AssessmentDto.ts:4`; `Assessment.tsx:462-483` |
  | Pembahasan jawaban | **Tidak ada** field | `AssessmentDto.ts:1-6`; `MB/lib/model/assessment.dart:35-42` [WT] |
  | Umpan balik asesmen | Hanya benar/salah dan kunci | `MB/lib/view/assessment_screen.dart:506-528` |
  | Umpan balik tugas | Ada, berupa teks dan skor manual dari pengajar | `schema.prisma:170-171` |
  | Kolom `Assessment.answers` | Ada di skema dan dibaca mobile, tetapi tidak diisi oleh form web; fungsinya **belum dapat dipastikan** | `schema.prisma:127`; `MB/lib/service/chapter_service.dart:65-67` |

- **Manual atau otomatis.** Soal sepenuhnya **manual**. Tidak ditemukan kode pembangkitan soal.
- **Mengerjakan dan menilai.**
  - Mobile mengambil soal dari `GET /chapter/:id/assessments` (`chapter_service.dart:41-63`). Setiap soal diberi batas waktu: 15 detik untuk MC dan 40 detik untuk EY (`assessment_screen.dart:83`).
  - Penilaian dihitung **di aplikasi mobile** (`assessment_screen.dart:180-239`). MC dinilai dengan mencocokkan teks jawaban tanpa membedakan huruf besar/kecil. EY dikirim ke essay grader, lalu skor proporsional dihitung dari *similarity*; soal dianggap benar jika skor ≥ 0,7.
  - Nilai dan jawaban disimpan ke `UserChapter.assessmentGrade` dan `assessmentAnswer`. Nilai juga ditambahkan ke poin pengguna (`assessment_screen.dart:241-252`; `schema.prisma:161-162`).
- **Hasil yang dilihat mahasiswa.** Skor, jumlah jawaban benar, jawaban mahasiswa, dan kunci untuk jawaban yang salah (`assessment_screen.dart:480-528`).
- **Pemeriksaan pengajar sebelum terbit, status draf/terbit, riwayat versi: tidak ditemukan.** Soal yang disimpan langsung dapat diambil oleh mobile.

### 5. Fitur AI dan gamifikasi awal

- **Chatbot atau AI generatif: tidak ditemukan** di snapshot. Pencarian `chatbot|gemini|openai|gpt|llm|groq|ollama` hanya menemukan teks materi di `seed.js`. Dokumen konteks menyebut TA pendahulu tentang chatbot AI (`docs/konteks/06_...md:14`) [Dok], tetapi kodenya tidak ada di repositori ini. Statusnya **belum dapat dipastikan**: mungkin ada di repositori lain.
- **Komponen ML yang ada:**
  - `ml_service`: Gaussian Mixture Model yang memetakan vektor aktivitas pengguna ke empat tipe pemain, yaitu Achievers, Free Spirits, Players, dan Disruptors (`ML/main.py:19-24`, `:57-73`). Layanan ini dipanggil oleh `BE/src/services/AdaptiveService.js:29-38` untuk menyimpan `UserAdaptiveProfile`.
  - `essay_grader`: menghitung *cosine similarity* SentenceTransformer `all-MiniLM-L6-v2` antara jawaban acuan dan esai (`EG/app.py:17`, `:33-41`).
  - Keduanya **tidak berhubungan dengan video** dan tidak membangkitkan soal atau pembahasan. Essay grader hanya ikut dalam penilaian soal esai.
- **Gamifikasi:**
  - poin (`schema.prisma:17`);
  - badge bertingkat per chapter (`:184-208`);
  - marketplace avatar/frame (`:225-254`);
  - tantangan harian, chapter, dan asesmen (`:257-288`);
  - streak (`:25-26`; `BE/src/services/UserService.js:82-87`);
  - leaderboard (`MB/lib/view/home_screen.dart:264`);
  - log aktivitas dan profil adaptif (`schema.prisma:290-319`);
  - komunitas post, like, dan komentar (`:321-354`);
  - sertifikat (`BE/src/routes/CertificateRouter.js:5`).
- **Posisi TA.** Gamifikasi dan profil adaptif adalah hasil penelitian sebelumnya. TA ini tidak menggantinya. TA ini menambah sumber konten soal dan pembahasan yang berasal dari video.

### 6. Arsitektur dan titik integrasi

**Teknologi** [Kode]:

| Komponen | Teknologi |
| --- | --- |
| Backend | Express 4, Prisma 6, PostgreSQL, multer, JWT, bcrypt, Supabase client (`BE/package.json:13-36`; `schema.prisma:5-8`) |
| Web | React 18, Vite 4, React Router 6, Tailwind 3, Froala, Axios (`FE/package.json:17-54`) |
| Mobile | Flutter, http, supabase_flutter, flutter_widget_from_html, file_picker (`MB/pubspec.yaml:13-42`) |
| Layanan ML | FastAPI dan scikit-learn (`ML/main.py`), FastAPI dan sentence-transformers (`EG/app.py`) |

**Modul, route, dan entitas utama.** Semua route dipasang di bawah `/api` (`BE/src/index.js:51-67`).

| Domain | Entitas (schema.prisma) | Route |
| --- | --- | --- |
| Pengguna | `User` (10-43) | `/register`, `/login` (AuthRoutes.js:8, 45); `/user` (UserRouter.js:9-25) |
| Course/Chapter | `Course` (51-65), `Chapter` (87-106) | `/course`, `/chapter`, `/chapter/:id/{materials,assessments,assignments,content,userchapter}` (ChapterRouter.js:6-24) |
| Materi | `Material` (108-120) | `/material` CRUD (MaterialRouter.js:6-14) |
| Video | **Tidak ada** | **Tidak ada** |
| Soal, opsi, kunci | Di dalam JSON `Assessment.questions` (126) | `/assessment` CRUD (AssessmentRouter.js:6-10) |
| Jawaban dan nilai | `UserChapter.assessmentAnswer`, `assessmentGrade` (161-162) | `/userchapter/...` (UserChapterRouter.js:8-20) |
| Pembahasan | **Tidak ada** | **Tidak ada** |
| Tugas | `Assignment` (137-149), `UserChapter.submission` dan feedback (164-171) | `/assignment` |

**Infrastruktur pendukung pada versi awal:**

- **Penyimpanan berkas:** ada, tetapi terbatas. Multer menyimpan gambar dan PDF ke disk lokal (`FileUpload.js`). Ada folder statis `/uploads` dan `/public` (`index.js:42-43`). Tugas mahasiswa diunggah ke Supabase Storage (`MB/lib/view/assignment_screen.dart:108-119`). Tidak ada penyimpanan video.
- **Antrean pekerjaan, worker, dan status pemrosesan: tidak ditemukan.** Semua endpoint bekerja sinkron dalam satu permintaan HTTP.

**Usulan titik integrasi** (*ini usulan, bukan fitur yang sudah ada*):

1. **Backend:** menambah modul video dan pekerjaan pemrosesan dengan mengikuti pola router → controller → service yang sudah dipakai (`BE/src/routes/*`, `controllers/*`, `services/*`). Unggahan dapat memakai pola multer di `FileUpload.js` dengan filter MP4 dan batas ukuran yang baru.
2. **Basis data:** menambah entitas untuk video, pekerjaan, hasil generasi, dan catatan pemeriksaan. Entitas ini berelasi ke `Chapter` dan, setelah disetujui, dipublikasikan ke `Assessment.questions` dengan format soal MC yang sudah ada (`{question, options, answer, type}`), ditambah field pembahasan.
3. **Worker terpisah:** memproses video dan menjalankan model QG–AE di luar siklus permintaan HTTP, mirip cara backend memanggil `ml_service` lewat HTTP (`AdaptiveService.js:29`).
4. **Web pengajar:** menambah halaman unggah dan pemeriksaan di bawah route chapter (`FE/src/App.tsx:81-153`), berdampingan dengan halaman `Assessment.tsx`.
5. **Mobile:** menampilkan pembahasan pada kartu review hasil asesmen (`assessment_screen.dart:506-528`).

### 7. Alur sebelum pengembangan TA

**Alur pengajar** (web):

1. Login (bukan STUDENT).
2. Pilih course dan chapter.
3. Pada halaman Material, tulis konten HTML di Froala. Video hanya mungkin disisipkan sebagai embed di HTML; tidak ada langkah "menambahkan video" yang terpisah.
4. Pada halaman Assessment, buat asesmen dan tulis instruksi.
5. Tambahkan soal satu per satu secara manual: teks, opsi, dan kunci.
6. Soal langsung tersedia bagi mahasiswa. Tidak ada tahap pemeriksaan atau publikasi.
7. Pantau nilai dan jawaban mahasiswa di halaman respons.

**Alur mahasiswa** (mobile):

1. Login.
2. Pilih course dan chapter.
3. Baca materi. Tahap ini menandai `materialDone`.
4. Kerjakan asesmen dengan batas waktu per soal (`MB/lib/view/chapter_screen.dart:123-147`).
5. Nilai dihitung di aplikasi; poin bertambah.
6. Lihat skor, jawaban sendiri, dan kunci jawaban. **Tidak ada pembahasan.**
7. Lanjut ke tugas.

Tahap "menonton video" tidak ditemukan sebagai langkah tersendiri.

### 8. Kebutuhan pengembangan

**Kebutuhan yang ditangani QG dan AE dari video:**

- Pengajar perlu menyusun soal manual satu per satu. Belum ada cara membangkitkan soal dari video pembelajaran.
- Soal tidak memiliki pembahasan. Mahasiswa hanya melihat kunci jawaban, bukan alasan di baliknya.
- Video belum menjadi objek data, sehingga isinya tidak dapat diolah.

**Fitur awal yang dapat digunakan kembali:**

- struktur Course–Chapter–Material–Assessment;
- format soal MC dalam JSON;
- alur pengerjaan dan penilaian MC di mobile;
- penyimpanan jawaban dan nilai di `UserChapter`;
- halaman pengelolaan soal dan respons di web;
- pola route, controller, service, dan multer di backend;
- pola layanan Python terpisah yang dipanggil lewat HTTP;
- gamifikasi (poin dari asesmen tetap berlaku).

**Komponen yang perlu ditambahkan atau disesuaikan:**

- unggah MP4 (video H.264, audio AAC) melalui seret-lepas atau tombol pilih file di web pengajar;
- validasi format dan penyimpanan video;
- entitas video dan pekerjaan pemrosesan beserta statusnya;
- worker pengolahan video dan model QG–AE;
- penyimpanan hasil generasi yang terpisah dari soal terbit;
- antarmuka pemeriksaan pengajar (sunting, setujui, tolak) sebelum publikasi;
- field pembahasan pada soal;
- tampilan pembahasan di mobile;
- penerapan otorisasi peran di backend untuk endpoint baru, karena middleware yang ada belum dipasang.

Aplikasi **tidak perlu dibangun ulang**. Pengembangan berupa penambahan modul yang terhubung ke struktur yang sudah ada.

---

## D. Tabel bukti

Kolom "Commit acuan" bernilai `4936719` kecuali bertanda **[WT]**.

| Aspek/fitur | Kondisi awal | Bukti path dan baris | Commit acuan | Status kepastian |
| --- | --- | --- | --- | --- |
| Peran pengguna | STUDENT, INSTRUCTOR, ADMIN | `BE/prisma/schema.prisma:45-49` | 4936719 | Terbukti [Kode] |
| Pembatasan peran | Hanya di klien; middleware backend tidak dipasang | `FE/src/pages/Login.tsx:17-26`; `MB/lib/view/login_screen.dart:40`; `BE/src/middlewares/AuthMiddleware.js:3-16` (tidak dipakai di routes) | 4936719 | Terbukti [Kode] |
| Struktur pembelajaran | Course → Chapter → Material/Assessment/Assignment | `schema.prisma:51-149` | 4936719 | Terbukti [Kode] |
| Materi | HTML di `Material.content`, disunting dengan Froala | `schema.prisma:108-120`; `FE/src/pages/Material.tsx:93-103`, `196-227` | 4936719 | Terbukti [Kode] |
| Video di materi | Hanya mungkin lewat embed di HTML (plugin Froala); tidak ada unggah video | `Material.tsx:11`, `200-225` | 4936719 | Belum dapat dipastikan dipakai/berjalan |
| Entitas video, transkrip, timestamp | Tidak ditemukan | `schema.prisma` (seluruh berkas) | 4936719 | Tidak ditemukan pada pencarian |
| Tampilan materi di mobile | `HtmlWidget` | `MB/lib/view/material_screen.dart:219-223` | 4936719 | Terbukti [Kode]; pemutaran video belum dapat dipastikan |
| YouTube | Hanya pada post komunitas | `MB/lib/view/friends_screen.dart:400-402` | 4936719 | Terbukti [Kode] |
| Penyimpanan berkas | Gambar/PDF ke disk lokal; tugas ke Supabase | `BE/src/middlewares/FileUpload.js:5-6`, `27`, `35`, `59`; `MB/lib/view/assignment_screen.dart:108-119` | 4936719 | Terbukti [Kode] |
| Jenis soal | MC dan EY | `FE/src/dto/AssessmentDto.ts:1-6`; `FE/src/pages/Assessment.tsx:414-415` | 4936719 | Terbukti [Kode] |
| Penyimpanan soal | String JSON di `Assessment.questions` | `schema.prisma:126`; `Assessment.tsx:104-106` | 4936719 | Terbukti [Kode] |
| Opsi dan kunci | Ada | `AssessmentDto.ts:3-4` | 4936719 | Terbukti [Kode] |
| Pembahasan jawaban | Tidak ada field | `AssessmentDto.ts:1-6`; `MB/lib/model/assessment.dart:35-42` | 4936719 + **[WT]** | Tidak ditemukan |
| Pembuatan soal | Manual | `Assessment.tsx:96-132`; `FE/src/pages/EditQuestion.tsx:50` | 4936719 | Terbukti [Kode] |
| Penilaian | Di mobile; MC dicocokkan dengan kunci, EY lewat similarity ≥ 0,7 | `MB/lib/view/assessment_screen.dart:180-239` | 4936719 | Terbukti [Kode]; belum diuji jalan |
| Hasil untuk mahasiswa | Skor, jawaban, kunci; tanpa pembahasan | `assessment_screen.dart:480-528` | 4936719 | Terbukti [Kode] |
| Review/draf/versi soal | Tidak ada | `schema.prisma:122-135` | 4936719 | Tidak ditemukan |
| Respons untuk pengajar | Nilai dan jawaban per mahasiswa | `FE/src/pages/AssessmentResponse.tsx:35`; `FE/src/pages/DetailResponse.tsx:28-31` | 4936719 | Terbukti [Kode] |
| Chatbot/AI generatif | Tidak ditemukan di snapshot | pencarian kata kunci; `docs/konteks/06_SISTEM_LAMA_DAN_RENCANA_INTEGRASI.md:14` | 4936719 / de2c73e | Belum dapat dipastikan (mungkin di repositori lain) |
| ML profil gamifikasi | GMM untuk empat tipe pemain | `ML/main.py:19-24`, `57-73`; `BE/src/services/AdaptiveService.js:29-38` | 4936719 | Terbukti [Kode] |
| Essay grader | Cosine similarity MiniLM | `EG/app.py:17`, `33-41` | 4936719 | Terbukti [Kode] |
| Gamifikasi | Poin, badge, trade, challenge, streak, leaderboard, post | `schema.prisma:17`, `25`, `184-354`; `MB/lib/view/home_screen.dart:264` | 4936719 | Terbukti [Kode] |
| Antrean/worker/status job | Tidak ada | `BE/src/index.js:51-67` (semua route sinkron) | 4936719 | Tidak ditemukan |
| Kelengkapan commit mobile | `lib/model/` tidak ter-commit karena aturan `.gitignore` | `.gitignore:231` | 4287550 | Terbukti |
| Data contoh | Course IMK, UI/UX, RPL; tidak ada Logika Proposisi | `BE/prisma/seed.js:325-345` | 4936719 | Terbukti [Kode] |

---

## E. Komponen awal dan kebutuhan pengembangan TA

| Komponen awal | Kebutuhan pengembangan TA | Alasan |
| --- | --- | --- |
| `Material` (konten HTML) | Tambah entitas video yang terhubung ke chapter | Video belum menjadi data yang bisa diolah |
| Middleware multer (gambar/PDF) | Endpoint unggah MP4 (H.264/AAC), seret-lepas atau pilih file, beserta validasi | Belum ada unggah video |
| Penyimpanan disk lokal/Supabase | Penyimpanan berkas video dan artefak pemrosesan | Belum ada penyimpanan video |
| Endpoint sinkron | Worker terpisah dan status pekerjaan | Pemrosesan video dan model tidak cocok dijalankan dalam satu permintaan HTTP |
| Pembuatan soal manual (`Assessment.tsx`) | Pembangkitan soal MC dari video (QG) | Mengurangi beban penyusunan soal manual |
| Format soal `{question, options, answer, type}` | Tambah field pembahasan (AE) | Pembahasan belum ada |
| Simpan soal langsung terbit | Draf hasil generasi, pemeriksaan pengajar, publikasi setelah disetujui | Tidak ada mekanisme review atau versi |
| Kartu review hasil di mobile | Tampilkan pembahasan per soal | Mahasiswa hanya melihat kunci |
| `authMiddleware`/`roleMiddleware` yang tidak dipakai | Terapkan otorisasi pada endpoint baru | Endpoint review/publikasi perlu dibatasi untuk pengajar |
| Penilaian MC di mobile, `UserChapter`, poin | Dipakai kembali tanpa perubahan besar | Soal terbit tetap berformat MC yang kompatibel |
| Gamifikasi, ML profil, essay grader | Tidak diubah | Di luar ruang lingkup TA |

---

## F. Draf subbab "Kondisi Awal LeveLearn dan Kebutuhan Pengembangan"

LeveLearn merupakan platform pembelajaran daring bergamifikasi yang dikembangkan pada penelitian sebelumnya. Platform ini terdiri atas layanan *backend* berbasis Node.js, Express, dan Prisma dengan basis data PostgreSQL; aplikasi web untuk pengajar dan admin berbasis React; aplikasi *mobile* untuk mahasiswa berbasis Flutter; serta dua layanan Python pendukung, yaitu layanan profil gamifikasi berbasis Gaussian Mixture Model dan layanan penilai esai berbasis kemiripan *embedding* kalimat. Materi disusun dalam hierarki *course* dan *chapter*. Setiap *chapter* memuat materi berupa konten HTML, asesmen berupa kumpulan soal, dan tugas berupa unggahan berkas. Aplikasi juga menyediakan fitur gamifikasi berupa poin, *badge*, tantangan, *streak*, papan peringkat, dan profil pemain adaptif.

Pada kondisi awal, soal asesmen disusun secara manual oleh pengajar melalui aplikasi web. LeveLearn mendukung dua jenis soal, yaitu pilihan ganda dan esai. Setiap soal hanya memuat teks soal, opsi jawaban, dan satu kunci jawaban. Mahasiswa mengerjakan asesmen melalui aplikasi *mobile*: jawaban pilihan ganda dinilai dengan mencocokkan jawaban terhadap kunci, sedangkan jawaban esai dinilai berdasarkan skor kemiripan dengan jawaban acuan. Setelah asesmen selesai, mahasiswa memperoleh skor dan dapat melihat kunci untuk jawaban yang salah, tetapi tidak memperoleh pembahasan yang menjelaskan alasan suatu jawaban benar atau salah. Soal yang disimpan pengajar juga langsung tersedia bagi mahasiswa tanpa status draf, tahap pemeriksaan, atau riwayat versi.

LeveLearn juga belum memperlakukan video pembelajaran sebagai data yang dikelola sistem. Tidak terdapat entitas video, mekanisme unggah video, transkrip, segmentasi, maupun penanda waktu. Video hanya dapat disisipkan sebagai bagian konten HTML materi melalui editor teks. Seluruh layanan *backend* juga bekerja secara sinkron, tanpa antrean pekerjaan atau pemantauan status pemrosesan. Akibatnya, isi video belum dapat dimanfaatkan sebagai sumber penyusunan soal dan pembahasan.

Berdasarkan kondisi tersebut, penelitian ini tidak membangun ulang LeveLearn, tetapi menambahkan modul yang terhubung dengan struktur yang sudah ada. Kebutuhan pengembangan meliputi: (1) unggah video berformat MP4 dengan kodek video H.264 dan audio AAC melalui seret-lepas atau tombol pilih berkas pada antarmuka pengajar; (2) pemrosesan video dan pembangkitan soal pilihan ganda beserta pembahasannya oleh layanan terpisah yang berjalan di latar belakang dengan status pekerjaan yang dapat dipantau; (3) antarmuka pemeriksaan agar pengajar dapat menyunting, menyetujui, atau menolak hasil generasi sebelum publikasi; serta (4) penambahan pembahasan pada format soal dan tampilannya di aplikasi mahasiswa. Struktur *course–chapter–assessment*, format soal pilihan ganda, alur pengerjaan dan penilaian, serta fitur gamifikasi yang sudah ada tetap digunakan.

---

## G. Informasi yang belum dapat dipastikan dan pertanyaan untuk tim

| No. | Hal yang belum pasti | Pertanyaan |
| --- | --- | --- |
| 1 | Keaslian isi commit `4936719` | Apakah commit `4936719` merupakan salinan apa adanya dari arsip ZIP pengembang terdahulu? Atau sudah ada penyesuaian sebelum commit, misalnya `start-levelearn.ps1`, endpoint `/health` di `ml_service` dan `essay_grader`, serta CORS localhost? Jika arsip ZIP asli masih ada, bolehkah dijadikan pembanding? |
| 2 | Folder `MB/lib/model/` tidak ter-commit | Apakah 17 file di `lib/model/` (bertanggal 2026-08-28) berasal dari arsip asli? Jika ya, perlu diputuskan apakah aturan `.gitignore:231` diperbaiki agar folder ini ikut tercatat. Saya tidak mengubah apa pun. |
| 3 | Kode chatbot TA pendahulu | Apakah kode chatbot AI (TA pendahulu kelompok -10) ada di repositori lain? Apakah chatbot perlu disebut sebagai bagian kondisi awal walaupun kodenya tidak ada di repositori ini? |
| 4 | Versi produksi | Apakah snapshot ini sama dengan versi yang di-*deploy* atau dipakai mahasiswa? Repositori memuat `Dockerfile` dan `vercel.json`, tetapi status deployment tidak dapat dipastikan dari repositori. |
| 5 | Pemakaian video di materi | Apakah pengajar pernah menyisipkan video (misalnya embed YouTube) ke materi lewat Froala? Apakah video tersebut dapat diputar di aplikasi mobile? |
| 6 | Kolom `Assessment.answers` | Apa fungsi kolom ini? Kolom ini dibaca oleh mobile, tetapi tidak diisi oleh form web. |
| 7 | Hasil menjalankan aplikasi | Apakah tim pernah menjalankan versi `4936719` dan mencatat fitur yang benar-benar berjalan? Laporan ini murni analisis statis. Tanpa uji jalan, proposal sebaiknya memakai frasa "berdasarkan kode" untuk klaim fungsional. |
| 8 | Lingkup Assignment | Apakah tugas (Assignment) perlu disebut dalam subbab? Saat ini tugas dicantumkan sebagai konteks dan tidak termasuk objek pengembangan. |
