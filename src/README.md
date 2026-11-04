# Source Code LeveLearn

Folder ini berisi seluruh kode aplikasi LeveLearn yang menjadi fondasi pengembangan TA. Ada lima komponen yang saling terhubung:

| Komponen | Folder | Teknologi | Port |
| --- | --- | --- | --- |
| Backend (REST API) | `Backend-LeveLearn-main/Backend-LeveLearn-main` | Node.js, Express, Prisma, PostgreSQL | 7000 |
| ML Service (profil gamifikasi) | `ml_service-main/ml_service-main` | Python, FastAPI, scikit-learn (GMM) | 8000 |
| Essay Grader | `essay_grader-main/essay_grader-main` | Python, FastAPI, SentenceTransformer | 8081 |
| Frontend Web (pengajar/admin) | `FrontendWeb-LeveLearn-main/FrontendWeb-LeveLearn-main` | React, Vite, Tailwind | 5173 |
| Mobile (mahasiswa) | `Mobile-LeveLearn-main/Mobile-LeveLearn-main` | Flutter | dijalankan di Chrome |

Alur komunikasinya:

```
Frontend Web ─┐
              ├──► Backend (7000) ──► PostgreSQL
Mobile ───────┤         └──────────► ML Service (8000)  /predict
              └────────────────────► Essay Grader (8081) /evaluate/
```

---

## Cara cepat: satu perintah dengan `start-levelearn.ps1`

Skrip [start-levelearn.ps1](start-levelearn.ps1) menjadi satu pintu untuk menjalankan semua layanan. Skrip ini:

1. Memastikan kelima folder komponen dan virtual environment Python (`.venv`) ada.
2. Menyalakan service PostgreSQL Windows jika belum berjalan.
3. Membuka **lima jendela PowerShell terpisah**, masing-masing untuk Essay Grader, ML Service, Backend, Frontend Web, dan Mobile.

Jalankan dari folder `src`:

```powershell
cd src
powershell -ExecutionPolicy Bypass -File .\start-levelearn.ps1
```

> Menyalakan service PostgreSQL membutuhkan hak Administrator. Jika PostgreSQL belum berjalan, buka PowerShell dengan **Run as Administrator**, atau nyalakan PostgreSQL secara manual terlebih dahulu.

Skrip hanya *menjalankan* layanan. Semua persiapan pada bagian berikut harus sudah dilakukan sekali sebelumnya.

Setelah semua jendela siap, periksa:

| Layanan | URL pengecekan |
| --- | --- |
| Backend | http://127.0.0.1:7000/api/ping |
| ML Service | http://127.0.0.1:8000/health |
| Essay Grader | http://127.0.0.1:8081/health |
| Frontend Web | http://localhost:5173 |
| Mobile | terbuka otomatis di Chrome |

Untuk menghentikan, tekan `Ctrl + C` di setiap jendela lalu tutup jendelanya.

---

## Prasyarat

Pasang perangkat berikut di Windows:

| Perangkat | Keterangan |
| --- | --- |
| PostgreSQL | Terpasang sebagai Windows service (nama service berawalan `postgresql`, misalnya `postgresql-x64-16`) |
| Node.js 22 via [fnm](https://github.com/Schniz/fnm) | Skrip memanggil `fnm use 22`, jadi jalankan `fnm install 22` sekali |
| Python 3.10+ | Untuk ML Service dan Essay Grader |
| Flutter SDK (Dart ^3.6.1) | Beserta Google Chrome untuk target web |

Cek dengan:

```powershell
fnm --version; node --version; python --version; flutter --version
Get-Service postgresql*
```

---

## Persiapan pertama kali

Lakukan sekali saja per komputer. Semua perintah dijalankan dari folder `src`.

### 1. Database PostgreSQL

Buat database kosong untuk LeveLearn, misalnya `levelearn`:

```powershell
psql -U postgres -c "CREATE DATABASE levelearn;"
```

### 2. Backend

```powershell
cd Backend-LeveLearn-main\Backend-LeveLearn-main
fnm use 22
npm install
```

Buat file `.env` di folder backend dengan isi seperti ini (sesuaikan user, password, dan nama database):

```env
DATABASE_URL="postgresql://postgres:PASSWORD@localhost:5432/levelearn"
JWT_SECRET="isi_dengan_string_acak"
PORT=7000
HOST=0.0.0.0
ML_SERVICE_URL="http://127.0.0.1:8000"
```

Terapkan migrasi schema dan isi data awal:

```powershell
npx prisma migrate deploy
npx prisma generate
npx prisma db seed
```

> `README.md` bawaan backend masih menyebut MySQL dan `docker-compose.yaml` masih memakai MySQL. Keduanya sisa versi lama; schema Prisma yang dipakai sekarang menggunakan **PostgreSQL**.

### 3. ML Service

Folder ini belum punya `requirements.txt`, jadi paket dipasang langsung:

```powershell
cd ml_service-main\ml_service-main
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install fastapi uvicorn numpy scikit-learn pydantic
```

File `gmm_model.pkl` sudah tersedia. Jika perlu melatih ulang model:

```powershell
.\.venv\Scripts\python.exe train_gmm.py
```

### 4. Essay Grader

```powershell
cd essay_grader-main\essay_grader-main
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Saat pertama kali dijalankan, model `sentence-transformers/all-MiniLM-L6-v2` akan diunduh dari Hugging Face, jadi butuh koneksi internet dan waktu start lebih lama.

### 5. Frontend Web

```powershell
cd FrontendWeb-LeveLearn-main\FrontendWeb-LeveLearn-main
fnm use 22
npm install
Copy-Item .env.example .env.local   # lewati jika .env.local sudah ada
```

Isi `.env.local`:

```env
VITE_API_BASE_URL=http://127.0.0.1:7000/api/
```

### 6. Mobile (Flutter)

```powershell
cd Mobile-LeveLearn-main\Mobile-LeveLearn-main
flutter pub get
```

Alamat backend dan Essay Grader diatur di [lib/global_var.dart](Mobile-LeveLearn-main/Mobile-LeveLearn-main/lib/global_var.dart). Di Chrome, aplikasi otomatis memakai `127.0.0.1`, jadi tidak perlu konfigurasi tambahan.

---

## Menjalankan layanan satu per satu (manual)

Berguna saat debugging satu komponen saja. Jalankan setiap perintah di terminal terpisah, dengan urutan yang sama seperti skrip:

```powershell
# 1. Essay Grader
cd essay_grader-main\essay_grader-main
.\.venv\Scripts\python.exe -m uvicorn app:app --host 127.0.0.1 --port 8081 --reload

# 2. ML Service
cd ml_service-main\ml_service-main
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000 --reload

# 3. Backend
cd Backend-LeveLearn-main\Backend-LeveLearn-main
fnm use 22
npm run dev

# 4. Frontend Web
cd FrontendWeb-LeveLearn-main\FrontendWeb-LeveLearn-main
fnm use 22
npm run dev

# 5. Mobile
cd Mobile-LeveLearn-main\Mobile-LeveLearn-main
flutter run -d chrome
```

### Menjalankan Mobile di HP Android

Di perangkat fisik, `127.0.0.1` menunjuk ke HP itu sendiri, bukan ke laptop. Gunakan IP laptop di jaringan yang sama (lihat dengan `ipconfig`):

```powershell
flutter run --dart-define=SERVER_IP=192.168.1.10
```

Port juga bisa diganti dengan `--dart-define=BACKEND_PORT=...` dan `--dart-define=ESSAY_GRADER_PORT=...`. Perhatikan bahwa ML Service dan Essay Grader hanya mendengarkan `127.0.0.1`; untuk diakses dari HP, ganti `--host 127.0.0.1` menjadi `--host 0.0.0.0` dan izinkan port tersebut di Windows Firewall.

---

## Masalah yang sering muncul

| Pesan / gejala | Penyebab dan solusi |
| --- | --- |
| `running scripts is disabled on this system` | Jalankan dengan `powershell -ExecutionPolicy Bypass -File .\start-levelearn.ps1` |
| `Folder Python ... tidak ditemukan` | `.venv` belum dibuat. Ikuti langkah persiapan ML Service / Essay Grader |
| `Service PostgreSQL tidak ditemukan.` | PostgreSQL belum terpasang sebagai Windows service |
| Gagal `Start-Service` PostgreSQL | PowerShell tidak dijalankan sebagai Administrator |
| `fnm : The term 'fnm' is not recognized` | Pasang fnm, lalu `fnm install 22` |
| Backend error koneksi database | Periksa `DATABASE_URL` di `.env` backend dan pastikan migrasi sudah dijalankan |
| Port sudah dipakai (`EADDRINUSE` / `address already in use`) | Ada sisa proses lama. Cek dengan `netstat -ano \| findstr :7000` lalu hentikan PID-nya |
| Essay Grader lama sekali saat start | Wajar pada run pertama karena model sedang diunduh |

---

## Catatan

- File `.env` dan `.env.local` berisi kredensial lokal. Jangan di-commit ke repository.
- Folder `node_modules`, `.venv`, `build`, dan `.dart_tool` dihasilkan dari langkah instalasi dan tidak perlu di-commit.
- Kode di folder ini adalah fondasi LeveLearn dari pengembang terdahulu. Modul pemahaman video berbasis VLM yang menjadi fokus TA belum ada di sini; lihat [docs/konteks](../docs/konteks/) untuk rencana integrasinya.
