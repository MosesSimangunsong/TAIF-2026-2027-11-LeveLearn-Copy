# Multimodal Video Understanding Berbasis Vision-Language Model untuk Question Generation dan Answer Explanation pada LeveLearn

Tugas Akhir Program Studi Sarjana Informatika, Fakultas Informatika dan Teknik Elektro, Institut Teknologi Del.

Penelitian ini membangkitkan soal pilihan ganda (*Question Generation*, QG) beserta pembahasan jawabannya (*Answer Explanation*, AE) dari segmen video pembelajaran Logika Proposisi. Masukan model berupa *frame* video terurut, transkrip ucapan, dan instruksi tugas. Model `Qwen/Qwen3.5-9B` diadaptasi dengan *fine-tuning* QLoRA, lalu hasilnya diintegrasikan ke aplikasi LeveLearn.

## Profil kelompok

**Kelompok TAIF-2026/2027-11**

| NIM | Nama |
| --- | --- |
| 11S23003 | Sefa Nathan Situmeang |
| 11S23011 | Moses Romulus Simangunsong |
| 11S23020 | D. Yophanci P. Sihombing |

| Peran | Nama |
| --- | --- |
| Pembimbing | Ranty Deviana Siahaan, S.Kom., M.Eng. |
| Pembimbing | Romasi Gohanna Sibarani, S.Kom., M.Eng. |

## Struktur repositori

```
├── bimbingan/              Catatan masukan dosen pembimbing
├── data/                   Keterangan data
├── docs/
│   ├── adr/                Catatan keputusan penelitian dan teknis (ADR)
│   ├── gambar/             Gambar untuk dokumen
│   ├── konteks/            Paket konteks penelitian
│   ├── laporan/            Proposal lengkap (.docx, .pdf)
│   ├── log-eksperimen/     Catatan eksperimen
│   └── proposal/           Proposal per bab (Markdown)
├── src/
│   ├── finetuning-qg-ae/   Skrip, data pilot, notebook, dan hasil run fine-tuning
│   ├── levelearn/          Aplikasi LeveLearn (Backend, Frontend Web, Mobile, ML Service, Essay Grader)
│   └── uji-mahasiswa/      Skrip alokasi urutan tes, penskoran, dan analisis uji mahasiswa
└── tests/
```

## Menjalankan aplikasi LeveLearn

LeveLearn terdiri atas lima layanan:

| Komponen | Teknologi | Port |
| --- | --- | --- |
| Backend (REST API) | Node.js, Express, Prisma, PostgreSQL | 7000 |
| ML Service | Python, FastAPI, scikit-learn | 8000 |
| Essay Grader | Python, FastAPI, SentenceTransformer | 8081 |
| Frontend Web (pengajar/admin) | React, Vite, Tailwind | 5173 |
| Mobile (mahasiswa) | Flutter | Chrome |

**Prasyarat:** PostgreSQL (sebagai Windows service), Node.js 22 melalui [fnm](https://github.com/Schniz/fnm), Python 3.10+, Flutter SDK, dan Google Chrome.

**Persiapan pertama kali.** Siapkan database, `.env` backend, virtual environment Python, `npm install`, dan `flutter pub get`. Langkah lengkapnya ada di [src/README.md](src/README.md).

**Menjalankan semua layanan sekaligus:**

```powershell
cd src\levelearn
powershell -ExecutionPolicy Bypass -File .\start-levelearn.ps1
```

Skrip ini menyalakan PostgreSQL bila belum berjalan, lalu membuka lima jendela PowerShell, satu untuk setiap layanan. Untuk menyalakan PostgreSQL dibutuhkan PowerShell yang dijalankan sebagai Administrator. Setelah semuanya siap, periksa:

| Layanan | URL |
| --- | --- |
| Backend | http://127.0.0.1:7000/api/ping |
| ML Service | http://127.0.0.1:8000/health |
| Essay Grader | http://127.0.0.1:8081/health |
| Frontend Web | http://localhost:5173 |

Cara menjalankan layanan satu per satu, menjalankan Mobile di HP Android, dan mengatasi masalah umum ada di [src/README.md](src/README.md).

## Menjalankan pipeline fine-tuning QG/AE

Semua perintah dijalankan dari folder `src/finetuning-qg-ae/`.

### Lingkungan

| Lingkungan | Kegunaan |
| --- | --- |
| Laptop (CPU cukup) | Menyusun data, memeriksa token dan template, uji unit |
| GPU ≥ 15 GB, misalnya Google Colab T4 | Uji 1 batch, training, dan generasi dengan model 9B |

Paket Python yang dibutuhkan:

```powershell
python -m pip install torch transformers peft bitsandbytes accelerate pillow faster-whisper
```

Versi yang sudah diuji: transformers 5.22.1 dan peft 0.21.2. Di Colab, pakai `torch` bawaan runtime dan jangan meng-upgrade `torch` atau `torchvision`, karena versi CUDA/cuDNN bisa tercampur.

### Bobot model

Bobot `Qwen/Qwen3.5-9B` (±19 GB) tidak disimpan di repositori. Unduh dari [Hugging Face](https://huggingface.co/Qwen/Qwen3.5-9B), lalu letakkan di `src/finetuning-qg-ae/Model/Qwen3.5-9B/`. Folder ini sudah diabaikan oleh `.gitignore` dan menjadi lokasi bawaan skrip. Lokasi lain bisa diberikan lewat argumen `--model`.

### Langkah

```powershell
cd src\finetuning-qg-ae

# 1. Bangun manifest segmen dan contoh latih (1 QG + 3 AE) dari contoh acuan pilot
python scripts/bangun_contoh_latih.py

# 2. Periksa token gambar, masking label, dan konsistensi template (hanya memuat processor)
python scripts/cek_sampel.py --max-side 1024

# 3. Uji unit skrip training (CPU, tanpa model 9B)
python scripts/uji_unit_latih_pilot.py

# 4. Uji 1 batch forward/backward dan ukur VRAM (GPU)
python scripts/uji_1_batch.py --model <folder model> --sweep 1024:5,768:9

# 5. Mini-training pilot, lalu muat ulang adapter di proses baru (GPU)
python scripts/latih_pilot.py --mode train --model <folder model> --output-dir runs/<nama run>
python scripts/latih_pilot.py --mode reload --run-dir runs/<nama run>
```

Catatan:
- Langkah 4 dan 5 bisa diawali dengan `--dry`. Opsi ini hanya memeriksa data dan jumlah token tanpa memuat model.
- Di Colab, jalankan langkah 5 dengan `PYTORCH_CUDA_ALLOC_CONF=expandable_segments:True` supaya memori GPU tidak habis (OOM).
- Skrip membaca data dari `Data/Pilot`, sedangkan folder di repositori bernama `data/pilot`. Di Windows keduanya sama. Di Linux atau Colab, ganti nama foldernya menjadi `Data/Pilot` terlebih dahulu.
- `scripts/transkrip.py` membuat transkrip dari video segmen dengan faster-whisper. Video tidak disertakan di repositori, sehingga transkrip pilot yang sudah dikoreksi tersedia langsung di `data/pilot/`.
- Adapter hasil training tidak disimpan di repositori karena ukurannya besar. Log, konfigurasi, dan keluaran generasi setiap run ada di `runs/`.

### Status

Alur fine-tuning sudah berjalan dari awal sampai akhir pada satu segmen pilot di Colab T4: latih, simpan adapter, lalu muat ulang. Loss latih turun pada 4 contoh yang sama. Ini menunjukkan alurnya bekerja, tetapi belum membuktikan kualitas soal dan pembahasan. Evaluasi kualitas menunggu dataset dari banyak video yang sudah diperiksa manusia. Keputusan penelitian dan alasannya dicatat di [docs/adr/](docs/adr/README.md).
