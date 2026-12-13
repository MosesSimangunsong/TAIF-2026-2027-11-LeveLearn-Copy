# Progres 30 November 2026 — Worker model nyata pertama kali berjalan

## Ringkasan

- *Worker* `qg_worker` berhasil dijalankan **dengan model sungguhan** (Qwen3.5-9B + adapter `pilot_02`) di Google Colab T4. *Worker* terhubung ke backend LeveLearn di laptop lewat terowongan `cloudflared`.
- **Job 87** (video "Uji E2E BDD", 2 menit 17 detik) selesai dalam ±5 menit dengan status `READY_FOR_REVIEW`. Hasilnya 1 segmen, 3 slot: **1 soal OK dan 2 DUPLICATE**.
- Seluruh alur ujung-ke-ujung sudah terbukti jalan dengan model nyata: unggah → ASR → segmentasi → *frame* → QG → AE → siap diperiksa.
- **Kualitas soal masih rendah** (banyak duplikat). Ini sesuai dugaan, karena adapter pilot baru dilatih dengan sedikit data.
- Selama proses ditemukan dan diperbaiki **5 kendala lingkungan**. Belum ada perubahan kode di repo.

---

## 1. Tujuan sesi

Mengganti *worker* tiruan (`WORKER_MODE=mock`) dengan *worker* yang membuat soal **langsung dari model**.

Kode mode model sudah ada sejak tiket LV-009 sampai LV-014. Yang belum pernah dilakukan adalah **menjalankannya di GPU sungguhan** dan menyambungkannya ke backend.

---

## 2. Yang dikerjakan

| No | Langkah | Hasil |
|---|---|---|
| 1 | Menjalankan backend di laptop tanpa *worker* tiruan (`start-levelearn.ps1 -TanpaWorker`) | Backend jalan di port 7000 |
| 2 | Membuka terowongan `cloudflared tunnel --url http://localhost:7000` | Backend bisa dijangkau Colab. `/api/ping` → `{"ok":true}` |
| 3 | *Push* commit lokal ke `origin/development-1` | Kode *worker* (LV-008 s.d. LV-014) sekarang ada di GitHub |
| 4 | Membawa kode ke Colab lewat **zip di Google Drive** (`git archive`), karena repo *private* dan token GitHub ditolak (403) | Kode dan adapter tersedia di Colab |
| 5 | Memasang paket di Colab T4 | Berhasil setelah memperbaiki torchvision dan PyAV (lihat §3) |
| 6 | Uji asap `smoke_qg` (model dasar, lalu dengan adapter) | Model termuat dan menghasilkan JSON (lihat §4.1) |
| 7 | Menjalankan *worker* `--once`, lalu **Proses ulang seluruh video** dari web dosen | Job 85 dan 86 gagal, **job 87 berhasil** |

---

## 3. Kendala dan solusinya

| Kendala | Penyebab | Solusi |
|---|---|---|
| `git clone` di Colab ditolak **403** ("Write access to repository not granted") | Repo organisasi *private*. Token tidak punya izin baca, atau belum disetujui organisasi | Pakai **zip lewat Google Drive**: `git archive` untuk kode (tanpa `.env`/`.venv`) dan zip terpisah untuk adapter |
| `torchvision::nms does not exist` saat impor model | `requirements-model.txt` mengunci `torch==2.11.0`, sedangkan torchvision bawaan Colab (0.29.1) dibuat untuk torch 2.14 | `pip install --no-deps "torchvision==0.26.0"`, lalu **restart sesi** |
| Job 85 dan 86 gagal di `TRANSCRIBING`: `open() got an unexpected keyword argument 'metadata_errors'` | PyAV (`av`) di Colab terlalu lama untuk faster-whisper 1.2.1 | `pip install --force-reinstall --no-deps "av==18.1.1"`. Versi 18.1.0 ditarik dari PyPI karena bug memori |
| *Worker* tampak "diam" 24 menit | Tidak ada job di antrean. Halaman web masih menampilkan **draf tiruan lama** (job #4 dan #69) | Klik **Proses ulang seluruh video**. Saat antrean kosong, *worker* memang tidak mencetak log |
| Keluaran sel Colab tidak bertambah, padahal *worker* sudah jalan | Tampilan sel `%%bash` di Colab tertahan | Baca `/content/worker.log` dari panel *Files*. Log di sana selalu terbaru |

**Catatan:**
- Setelah job gagal, halaman Review draf **tetap menampilkan hasil proses sebelumnya**. Ini disengaja, karena riwayat tidak dihapus. Jangan mengira draf itu hasil model.
- *Worker* tiruan di laptop harus **mati** saat *worker* Colab dipakai. Kalau tidak, job bisa diklaim lebih dulu oleh *worker* tiruan.

---

## 4. Hasil uji

### 4.1 Uji asap `smoke_qg` (segmen pilot BDD, tanpa backend)

| | Model dasar | Dengan adapter `pilot_02` |
|---|---|---|
| Status parsing | `parsed` | `parsed` |
| Slot | 3 × `INSUFFICIENT_CONTEXT` | **2 × OK**, 1 × `DUPLICATE` |
| Catatan | Model menolak: konteks hanya reduksi tabel kebenaran `p ∨ (q ∧ r)` | Model membuat **10 soal** (diminta 3). 3 pertama dipakai, 7 dibuang |
| Token masuk / keluar | 3.455 / 872 | 3.455 / 1.916 |
| Waktu generasi | 93 dtk | 290 dtk |
| Puncak VRAM | 9,64 GiB | 9,79 GiB |
| Waktu muat model | 384 dtk (unduh pertama) | 86 dtk (dari *cache*) |

Hasil model dasar **sama persis** dengan riset `runs/pilot_02/baseline_qg.raw.txt` (alasan penolakan dan 872 token keluaran sama). Artinya *worker* menjalankan pipeline yang sama dengan riset.

### 4.2 Job 87: alur penuh lewat backend

| Tahap | Hasil | Waktu |
|---|---|---|
| Unduh video (lewat terowongan) | 3,4 MB | 65 dtk |
| ASR (faster-whisper `small`, GPU fp16) | audio 137 dtk → 13 potongan | 9 dtk |
| Segmentasi (Qwen dasar, adapter mati) | 13 potongan → **1 segmen** | 11 dtk |
| Ekstraksi *frame* (FFmpeg) | 27 kandidat → 5 *frame* | 17 dtk |
| QG (Qwen + adapter) | 3.422 token masuk, 555 keluar → **1 OK, 2 DUPLICATE** | 87 dtk |
| AE (1 soal OK) | 1 pembahasan | ±104 dtk |
| **Total** | `READY_FOR_REVIEW` | **±5 menit** |

Perkiraan kasar: **2 sampai 3 menit GPU per menit video** di T4. Angka ini perlu diukur ulang dengan video yang lebih panjang.

---

## 5. Temuan

1. **Pipeline sudah benar.** Validasi slot, deteksi duplikat, pembuangan soal berlebih, dan pencatatan `ModelRun` berjalan sesuai kontrak (ADR-0015, ADR-0017).
2. **Kualitas dibatasi adapter pilot.** Model sering membuat soal ganda dan jumlah soal tidak sesuai instruksi. Perlu adapter hasil pelatihan dengan data lebih banyak.
3. **"Bangkitkan ulang segmen" tidak mengubah hasil.** Generasi bersifat deterministik (`do_sample=False`, *seed* 42), jadi masukan sama selalu menghasilkan soal sama. Slot duplikat harus diisi manual oleh dosen atau menunggu adapter baru.
4. **Generasi lambat.** Transformers memakai implementasi cadangan karena `causal_conv1d` dan `flash-linear-attention` tidak terpasang. Hasilnya tetap benar. Pemasangan pustaka itu **ditunda**, karena salah satunya perlu dikompilasi dan berisiko merusak lingkungan.
5. **Model dasar cenderung menolak** (`insufficient_context`) pada segmen pilot. Ini memperkuat alasan memakai adapter.

---

## 6. Penjelasan arsitektur (hasil diskusi)

### Siapa mengerjakan apa

| Bagian | Tugas | Butuh GPU besar? |
|---|---|---|
| **Backend** (Node.js) | Terima video, cek format dengan `ffprobe`, antrean, simpan hasil, review, terbit | Tidak |
| **Worker** (Python): ASR, *frame* | faster-whisper, FFmpeg | Tidak (CPU bisa) |
| **Worker** (Python): segmentasi, QG, AE | Qwen3.5-9B | **Ya, VRAM ≥ 16 GB** |

- Backend **tidak** membuat transkrip dan tidak memanggil model. Tidak ada OCR. *Frame* dikirim ke Qwen sebagai gambar, dan model "membaca" slide langsung.
- **Kode model sudah ada di repo** (`qg_worker/model/loader.py`, `stages/qwen_*.py`). Yang tidak disimpan di repo hanya **bobot model** (±19 GB, diunduh dari Hugging Face) dan **adapter** (154 MB, diabaikan `.gitignore`).

### Kenapa Colab dipakai

Karena **perangkat keras, bukan kode**. Model 9B (nf4) butuh VRAM ±10 GiB, ditambah whisper dan cadangan, jadi minimal 16 GB. Laptop tim punya RTX 3060 dengan 6 GB, sehingga *preflight* menolak. Colab hanya meminjamkan GPU T4 16 GB gratis. Di CPU, model 9B bisa makan berjam-jam per soal, jadi tidak layak.

### Worker bukan untuk pelatihan

| | Pelatihan (*fine-tuning*) | Worker (inferensi) |
|---|---|---|
| Kode | `src/finetuning-qg-ae/scripts/` | `src/levelearn/qg_worker/` |
| Hasil | **adapter** | draf soal dan pembahasan di backend |
| Model berubah? | Ya | Tidak, hanya dipakai |

### Mekanisme agar otomatis (tanpa Colab manual)

*Worker* menarik pekerjaan (*pull*), jadi bisa ditaruh di mana saja yang punya GPU ≥ 16 GB **tanpa mengubah kode**. Bentuk produksinya:

```
Satu server dengan GPU ≥ 16 GB
├── Backend Node.js  (port 7000, alamat tetap)
└── qg_worker        (BACKEND_URL=http://127.0.0.1:7000, tanpa --once,
                      layanan otomatis menyala & hidup ulang: systemd / Docker)
```

Dosen cukup mengunggah video, lalu draf soal muncul sendiri. Syaratnya dua: **GPU yang selalu tersedia** dan **backend dengan alamat tetap** (bukan laptop + terowongan).

---

## 7. Pilihan sumber GPU

| Opsi | Otomatis | Biaya | Ubah kode | Catatan |
|---|---|---|---|---|
| **HPC IT Del (H200, container LXC)** | Ya, selama alokasi | Gratis | Tidak | Perlu pengajuan oleh dosen. Alokasi terbatas waktu |
| **GPU *serverless*** (Modal, RunPod Serverless) | Ya | ±US$0,6–1,3/jam GPU, dibayar per detik saat aktif saja | Kecil: mode "proses sampai antrean kosong" + pemicu dari backend | Kandidat terbaik di luar Del. Video 20 menit ±US$1 |
| **VM GPU sewaan** (GCP L4 Jakarta, RunPod Pod) | Ya | Ratusan US$/bulan bila 24 jam | Tidak | Paling sederhana bila ada dana |
| **Colab** | **Manual** | Gratis/murah | Tidak | Cocok untuk eksperimen |
| API komersial (Gemini, dll.) | Ya | Per panggilan | Besar | **Tidak dipakai**: bertentangan dengan kontribusi riset (Qwen *fine-tuned*) |

Harga di atas berasal dari halaman penyedia per November 2026 dan bisa berubah. Cek ulang sebelum dianggarkan. Video yang dikirim ke layanan pihak ketiga juga perlu dicek terhadap izin pemakaian video.

### Kebutuhan bila mengajukan HPC Del

Dasar angka: pengukuran di T4 (§4).

| Sumber daya | Saran | Alasan |
|---|---|---|
| GPU | **1 MIG H200 18 GB** | Puncak 9,8 GiB + whisper ±1 GiB |
| RAM | **16 GB** (min. 12 GB) | Model dimuat lewat RAM. Contoh 2 GB di panduan **tidak cukup** |
| CPU | 4 core | FFmpeg, unduhan, tokenisasi |
| Storage | 60 GB | Model ±19 GB, paket torch/CUDA, *cache*, berkas kerja |
| Durasi | ±3 bulan (sesuaikan jadwal TA) | Penyiapan video, eksperimen, uji mahasiswa |

- Pakai **container H200**, karena *worker* harus menyala terus. B200 dengan Slurm (`sbatch`) punya batas waktu per tugas, jadi lebih cocok untuk pelatihan.
- **Alur pengajuan** (SOP AI Center): dosen mengirim email ke admin HPC dengan CC wajib ke KA Puslit, subjek `[Permohonan Penggunaan Resource HPC] – Nama Pemohon – Topik Riset`. Admin membalas dengan formulir, KA Puslit menyetujui, lalu kredensial SSH dikirim.
- **Pertanyaan untuk admin:**
  - Bolehkah proses berjalan terus-menerus?
  - Apakah ada akses internet keluar?
  - Bisakah SSH dari luar kampus?
  - Bisakah alokasi diperpanjang?
- Panduan teknis ada di [`docs/izin/Akses dan Penggunaan HPC.pdf`](../izin/Akses%20dan%20Penggunaan%20HPC.pdf).

---

## 8. Langkah Colab yang terbukti berhasil

**Di laptop:**
1. `start-levelearn.ps1 -TanpaWorker`.
2. `cloudflared tunnel --url http://localhost:7000`. Catat alamat `https://….trycloudflare.com`. Alamat ini **berubah tiap dijalankan ulang**.

**Di Colab** (runtime **T4 GPU**; secret `LEVELEARN_WORKER_TOKEN` di panel *Secrets*):

```python
# 1. Kode + adapter dari Drive
from google.colab import drive; drive.mount("/content/drive")
!mkdir -p /content/TAIF-2026-2027-11
!unzip -q -o /content/drive/MyDrive/TAIF/taif_worker.zip -d /content/TAIF-2026-2027-11
!unzip -q -o /content/drive/MyDrive/TAIF/adapter_pilot02.zip -d /content/adapter_pilot02
%cd /content/TAIF-2026-2027-11/src/levelearn

# 2. Paket + perbaikan versi (lalu Runtime → Restart session, %cd ulang)
!pip install -q -r qg_worker/requirements.txt -r qg_worker/requirements-model.txt
!pip install -q --no-deps "torchvision==0.26.0"
!pip install -q --force-reinstall --no-deps "av==18.1.1"
```

```python
# 3. Konfigurasi
import os
from google.colab import userdata
os.environ.update({
    "BACKEND_URL": "https://<alamat-terowongan>.trycloudflare.com",
    "WORKER_TOKEN": userdata.get("LEVELEARN_WORKER_TOKEN"),
    "WORKER_ID": "colab-t4-01", "WORKER_MODE": "model",
    "TRANSCRIBER": "faster_whisper", "ASR_DEVICE": "cuda", "ASR_COMPUTE_TYPE": "float16",
    "SEGMENTER": "qwen", "QG": "qwen", "AE": "qwen",
    "MODEL_ID_OR_PATH": "Qwen/Qwen3.5-9B", "MODEL_QUANT": "nf4",
    "ADAPTER_PATH": "/content/adapter_pilot02/adapter",
    "QG_INPUT_MODE": "V", "WORK_DIR": "/content/qg_work", "KEEP_WORK_FILES": "true",
    "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True",
})
```

```bash
%%bash
# 4. Jalankan worker (pantau /content/worker.log, bukan tampilan sel)
cd /content/TAIF-2026-2027-11/src/levelearn
set -o pipefail
python -m qg_worker --once 2>&1 | tee /content/worker.log
```

5. Tunggu baris `Worker colab-t4-01 mode=model …` muncul di log.
6. Di web dosen, klik **Proses ulang seluruh video** atau unggah video baru.
7. Pantau log sampai muncul `[job N] selesai: videoStatus=READY_FOR_REVIEW`.

---

## 9. Pekerjaan lanjutan

| Prioritas | Pekerjaan |
|---|---|
| Tinggi | Mengunci versi di repo: `av>=18.1.1` di `requirements.txt`, dan `torchvision==0.26.0` di `requirements-model.txt` |
| Tinggi | Memperbarui README *worker* bagian Colab: jalur zip lewat Drive, membaca `worker.log`, perbaikan versi paket, catatan draf lama tetap tampil saat job gagal |
| Tinggi | Memutuskan sumber GPU produksi (HPC Del dan/atau *serverless*), lalu menyusun email pengajuan HPC bersama dosen pembimbing |
| Sedang | Memasang backend di server dengan alamat tetap supaya tidak bergantung laptop + terowongan |
| Sedang | Melatih adapter dengan data lebih banyak untuk mengurangi soal duplikat dan jumlah soal yang tidak sesuai |
| Sedang | Uji dengan video kuliah panjang (≥ 20 menit) untuk mengukur waktu dan jumlah segmen sebenarnya |
| Rendah | Indikator "Worker aktif / tidak aktif" di halaman video dosen (usulan) |
| Rendah | Uji pustaka percepatan (`flash-linear-attention`, `causal_conv1d`) secara terpisah |

---

## 10. Catatan keamanan

- Token *worker* dan token GitHub **tidak pernah** ditulis di sel notebook atau dokumen. Keduanya disimpan di panel *Secrets* Colab.
- Saat diperiksa, `git archive` tidak membawa `.env`, dan tidak ada `.env` yang ikut ter-*push*.
- Token GitHub yang dibuat untuk *clone* **sebaiknya dicabut**, karena tidak dipakai lagi.
- Tutup `cloudflared` setelah selesai. Selama terowongan hidup, backend bisa dijangkau dari internet.
