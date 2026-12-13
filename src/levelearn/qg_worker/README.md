# Worker QG/AE LeveLearn (`qg_worker`)

*Worker* Python yang menarik pekerjaan dari backend LeveLearn, lalu menjalankan tahap transkripsi → segmentasi → ekstraksi *frame* → pembangkitan soal (QG) → pembahasan (AE), dan mengirim hasilnya. Tiket: LV-008 (kerangka + mode tiruan), LV-009 (ASR), LV-010 (segmentasi Qwen), LV-011 (frame), LV-012 (pemuat model), LV-013 (QG), LV-014 (AE). Kontrak API: [ADR-0017](../../../docs/adr/0017-kontrak-api-backend-worker.md). Format QG/AE: [ADR-0015](../../../docs/adr/0015-kontrak-prompt-json-qg-ae-v01.md).

## Pilihan implementasi per tahap (ADR-0017 §6)

Setiap tahap dipilih **sendiri-sendiri** lewat env, supaya tahap nyata bisa dicoba satu per satu (misalnya ASR nyata di laptop, QG masih tiruan). `WORKER_MODE` tetap ada sebagai nilai bawaan untuk tahap yang env-nya kosong.

| Env | Pilihan | Bawaan `WORKER_MODE=mock` | Bawaan `WORKER_MODE=model` | Status |
|---|---|---|---|---|
| `TRANSCRIBER` | `mock` / `faster_whisper` | `mock` | `faster_whisper` | nyata (LV-009), jalan di CPU |
| `SEGMENTER` | `mock` / `qwen` | `mock` | `qwen` | nyata (LV-010), butuh GPU |
| `FRAME_EXTRACTOR` | `ffmpeg` | `ffmpeg` | `ffmpeg` | nyata (LV-011), tanpa GPU |
| `QG` | `mock` / `qwen` | `mock` | `qwen` | nyata (LV-013), butuh GPU |
| `AE` | `mock` / `qwen` | `mock` | `qwen` | nyata (LV-014), butuh GPU |

- Sebelum klaim, *worker* menjalankan pemeriksaan awal (*preflight*) tiap tahap terpilih: paket `faster-whisper`/Pillow terpasang, `ffmpeg` ada, dan untuk tahap `qwen`: paket model terpasang, CUDA ada, VRAM cukup, `ADAPTER_PATH` ada, lalu model dimuat (`MODEL_PRELOAD=true`). Bila gagal, kode keluar 2 dengan pesan jelas dan **tidak ada pekerjaan yang diklaim**. Jadi di laptop tanpa GPU, `SEGMENTER/QG/AE=qwen` gagal cepat; pakai `mock`.
- `ModelRun.mode` per tugas = implementasi yang benar-benar dipakai: `mock` untuk tiruan, `model` untuk faster-whisper/Qwen. Nama implementasinya dicatat di `modelRun.extra.implementation`.

Contoh di laptop: ASR nyata + QG tiruan.

```powershell
$env:TRANSCRIBER = "faster_whisper"     # tahap lain ikut WORKER_MODE=mock
qg_worker\.venv\Scripts\python -m qg_worker --once
```

## Tahap ASR nyata (LV-009, `TRANSCRIBER=faster_whisper`)

1. FFmpeg mengekstrak audio **mono 16 kHz** (WAV PCM 16-bit) dari video.
2. *faster-whisper* dijalankan dengan `ASR_MODEL` (bawaan `small`), `ASR_DEVICE` (`cpu`), `ASR_COMPUTE_TYPE` (`int8`), `ASR_VAD` (`true`), bahasa `ASR_LANGUAGE` (`id`), dan `ASR_BEAM_SIZE` (5). Model Whisper dimuat sekali per proses. Pada pemakaian pertama, model diunduh dari Hugging Face (`small` ±0,5 GB).
3. Potongan dirapikan:
   - teks kosong dibuang;
   - waktu dijepit ke `[0, durasi]` dan dibulatkan 0,01, lalu diurutkan;
   - tumpang tindih diklip ke akhir potongan sebelumnya. Potongan yang tertelan seluruhnya digabung ke potongan sebelumnya, jadi tidak ada ucapan yang hilang;
   - kode `T001…` diberikan setelah perapian.
4. Bila tidak ada ucapan terdeteksi, tahap gagal (`TahapError`) dengan pesan *"Tidak ada ucapan yang terdeteksi pada video …"*. Pekerjaan dilaporkan `fail` di tahap `TRANSCRIBING`, bukan menghasilkan segmen kosong.
5. `ModelRun` ASR: `checkpoint = faster-whisper-<ukuran>`, `precision = compute_type`, `device`, `durationMs`, `generation` (bahasa, beam, VAD). `extra` berisi versi `faster-whisper`/`ctranslate2`, bahasa terdeteksi, durasi audio dan ucapan, serta waktu ekstraksi audio, muat model, dan transkripsi.

Hasil uji pada video pilot (137 dtk, `small`, CPU INT8): 15 potongan dalam ±30–40 dtk, dengan batas waktu dan teks sama dengan transkrip riset `data/pilot/transkrip.json`.

## Tahap *frame* (LV-011, ADR-0016)

Kebijakan yang sama dipakai untuk semua segmen dan tidak bergantung pada hasil QG:

1. **Kandidat**: FFmpeg mengambil frame resolusi asli tiap `FRAME_INTERVAL_SEC` (bawaan 5, sama dengan pilot `fps=1/5`), mulai `start + interval/2`, selalu di dalam segmen.
2. **Potong pita hitam per frame** (`FRAME_CROP_BANDS=true`, `FRAME_CROP_THRESHOLD=30`): kotak terkecil yang memuat piksel abu-abu > 30, dilakukan **sebelum** gambar diperkecil.
3. **Buang frame hampir identik** (bawaan **mati**, `FRAME_DEDUP_HAMMING=-1`): dHash 64-bit. Bila ambang ≥ 0, kandidat dibuang jika jarak Hamming ke frame terakhir yang dipertahankan ≤ ambang, jadi frame pertama dari satu deretan mirip yang dipertahankan.
4. **Pilih merata** `MAX_FRAMES_PER_SEGMENT` (bawaan 5), selalu memuat frame pertama dan terakhir. Fungsinya `prompt_qg_ae.pilih_frame`, dipakai apa adanya.
5. **Perkecil** sisi terpanjang ke `FRAME_MAX_SIDE` (bawaan 1024, LANCZOS), simpan JPEG, beri kode `F001…`, lalu unggah.

Langkah 2 dan 5 setara bit-per-bit dengan `cek_sampel.muat_gambar(..., potong_pita=True)` yang dipakai training. Kesetaraan ini diuji di `tests/test_frames.py` dengan menjalankan fungsi riset itu sendiri pada frame pilot.

Konfigurasi frame dan ringkasan pemilihan per segmen (jumlah kandidat, sisa setelah dedup, waktu terpilih) dicatat di `modelRun.extra.frameConfig` dan `modelRun.extra.frameSelection` pada ModelRun QG/AE.

**Mengapa bawaan `FRAME_DEDUP_HAMMING=-1`.** ADR-0016 meminta fungsi pemilihan frame yang sama untuk training dan inferensi. Adapter `pilot_02` dilatih tanpa dedup, jadi dedup dimatikan sampai data training berikutnya disiapkan dengan fungsi *worker* (keputusan tim 2026-11-19). Sebagai catatan, segmen pilot berupa satu slide yang dicoret bertahap, dan dHash 8×8 hampir tidak menangkap coretan: semua frame berpita berjarak ≤ 5 dari F002. Dampak tiap ambang pada 27 frame pilot:

| `FRAME_DEDUP_HAMMING` | Sisa setelah dedup | Frame terpilih |
|---|---|---|
| **-1 (mati, bawaan)** | 27 | F001, F007, F014, F021, F027 (= pilihan riset pilot_02) |
| 0 | 14 | F001, F009, F014, F022, F027 |
| 2 | 4 | F001, F002, F011, F014 |
| 5 | 2 | F001, F002 |

Ambang ≥ 2 kehilangan frame akhir (slide yang sudah lengkap dicoret). Bila dedup diaktifkan lagi, ambang 0 adalah pilihan paling aman.

## Pemuat model Qwen3.5-9B (LV-012)

`qg_worker/model/loader.py` (`get_loader(cfg)` → `QwenLoader`) mengikuti `latih_pilot.py`:

- `AutoProcessor` + `AutoModelForImageTextToText`, `attn_implementation="sdpa"`, `device_map={"": 0}`, dan `MODEL_REVISION` bila diisi;
- `MODEL_QUANT=nf4`: `BitsAndBytesConfig` 4-bit NF4 dengan *double quant* dan *compute dtype* = dtype;
- dtype bf16 bila kapabilitas GPU ≥ 8, selain itu fp16 (T4);
- `ADAPTER_PATH` kosong berarti model dasar. Bila diisi folder adapter, dimuat dengan `PeftModel.from_pretrained(..., is_trainable=False)` dan sha256 `adapter_model.safetensors` dicatat;
- generasi:
  - `do_sample=False`, `num_beams=1`, `max_new_tokens` per tugas (`MAX_NEW_TOKENS_QG/AE/SEGMENTATION`);
  - *thinking mode* mati (`enable_thinking=False`, ADR-0008);
  - EOS `<|im_end|>`, dan `set_seed(MODEL_SEED)` sebelum tiap pemanggilan;
- model dimuat **sekali per proses**. Segmentasi memakai model dasar lewat `disable_adapter()`, sedangkan QG/AE memakai adapter;
- *preflight*: tanpa CUDA, atau VRAM bebas < `MODEL_MIN_VRAM_GIB` (otomatis 12 GiB untuk nf4), langsung gagal dengan pesan jelas sebelum mengunduh atau memuat 9B. Contohnya laptop RTX 3060 6 GB;
- `ModelRun`: checkpoint, revisi, adapter + sha256, versi prompt, *seed*, presisi, kuantisasi, konfigurasi generasi, jumlah dan ukuran *frame*, GPU, durasi, serta di `extra`: token masuk/keluar, alasan berhenti, memori puncak, VRAM total, versi paket.

Semua impor berat (torch, transformers, peft, bitsandbytes) ada **di dalam fungsi**. Mode tiruan dan uji unit (`tests/test_loader.py`, memakai objek palsu) tidak membutuhkannya. Tahap `SEGMENTER/QG/AE=qwen` memakai pemuat ini lewat `get_loader(cfg)`; satu model dipakai bersama ketiganya.

Bobot model **tidak** disimpan di repo. Model diunduh ke *cache* Hugging Face atau dibaca dari Drive.

## Tahap segmentasi Qwen (LV-010, `SEGMENTER=qwen`)

Proposal §3.5.1: segmentasi dilakukan **sekali** dengan *checkpoint* **dasar** Qwen3.5-9B (adapter dimatikan lewat `disable_adapter()`, walau `ADAPTER_PATH` diisi). Hasilnya disimpan backend dan dipakai bersama oleh QG/AE.

1. **Prompt `seg-0.1`** (`prompt_segmentasi.py`, terpisah dari prompt QG/AE). `system` berisi aturan tetap; `user` berisi metadata, transkrip berlabel ID+waktu (`T001 [0.0–10.0] …`, format sama dengan QG), lalu instruksi:
   - usulkan batas pada **perubahan subtopik** atau **setelah contoh/penjelasan selesai**, jangan memisahkan definisi, contoh, atau langkah yang saling bergantung;
   - batas hanya berupa **ID potongan**, tanpa waktu baru; setiap potongan masuk tepat satu segmen; mulai di potongan pertama dan berakhir di potongan terakhir;
   - keluaran JSON ketat `{"segments":[{"index","start_chunk","end_chunk","topic"}]}`, `topic` singkat dalam Bahasa Indonesia.
2. **Jendela**: transkrip lebih dari `SEG_WINDOW_CHUNKS` (bawaan 120) potongan dibagi jendela dengan tumpang tindih `SEG_WINDOW_OVERLAP` (bawaan 20). Satu jendela = satu pemanggilan.
3. **Validasi lokal per jendela** (aturan sama dengan backend): ID dikenal, `index` 1..N, `start_chunk ≤ end_chunk`, tanpa celah atau potongan ganda, mulai/berakhir di potongan pertama/terakhir jendela, `topic` terisi, dan opsional `SEG_MIN_CHUNKS`/`SEG_MAX_CHUNKS`.
4. **Percobaan ulang**: usulan tidak valid diulang sampai `SEG_MAX_ATTEMPTS` (bawaan 3). Karena *decoding* deterministik (`do_sample=False`), percobaan ulang menyertakan respons sebelumnya + daftar galat validasi. Tetap gagal → pekerjaan **FAILED di tahap `SEGMENTING`** dengan pesan galat jelas, jadi video tidak pernah tampil "Siap diperiksa".
5. **Penyatuan jendela**: batas = potongan awal segmen. Daerah tumpang tindih dibagi dua di tengah; setiap jendela hanya memiliki batas di daerahnya, sehingga usulan ganda dari dua jendela terhapus. Awal jendela **bukan** batas segmen (pembagian teknis masukan). Segmen yang menjadi lebih pendek dari `SEG_MIN_CHUNKS` akibat penyatuan digabung ke segmen sebelumnya. Catatan: `SEG_MAX_CHUNKS` diperiksa per jendela, jadi segmen yang melewati batas dua jendela bisa sedikit lebih panjang.
6. **Batas durasi segmen (ADR-0020):** segmen yang lebih panjang dari `SEG_MAX_DURATION_SEC` (bawaan **240 dtk**, 0 = nonaktif) dibelah **kode** di jeda bicara terpanjang dekat pembagian rata, dan diberi topik `"<topik> (bagian i/k)"`. Ini pengaman supaya segmen tidak melebihi kapasitas GPU (video 20 menit tanpa batas ini menjadi satu segmen dan QG gagal CUDA OOM). Model tetap menentukan batas subtopik; kode hanya membelah yang kebesaran. Dicatat di `modelRun.extra.splitByDuration`. `SEG_MAX_CHUNKS` (lewat prompt) tidak dijamin dipatuhi model dan bukan ukuran durasi, jadi tidak disarankan sebagai pengganti.
7. Hasil akhir divalidasi ulang dengan aturan kontrak penuh sebelum `POST segments`.
8. `ModelRun` (task `SEGMENTATION`, `promptVersion` `seg-0.1`, `adapter` null): satu objek untuk `POST segments`, dengan setiap pemanggilan (jendela × percobaan) di `extra.calls` beserta respons mentah, galat, token, dan durasi. Respons mentah juga disimpan di `<WORK_DIR>/job_*/model_raw/seg_wNN_aK.raw.txt`.

Bawaan jendela, batas percobaan, dan batas ukuran adalah nilai awal. Nilai finalnya ditetapkan lewat uji pendahuluan pada data pengembangan (proposal §3.5.1).

## Tahap QG dan AE Qwen (LV-013, LV-014, `QG=qwen`, `AE=qwen`)

**QG**, satu pemanggilan per segmen:
- pesan dari `prompt_qg_ae.susun_pesan("qg", …)` apa adanya (Layout A, ADR-0015): metadata segmen → *frame* berlabel ID+waktu → transkrip berlabel ID+waktu → instruksi (target 3 soal, 4 opsi A–D, 1 kunci);
- `QG_INPUT_MODE=V` (bawaan) mengirim *frame* hasil tahap *frame* (potong pita, dedup, 1024 px; ADR-0016). `T` hanya transkrip, tanpa gambar; di mode `T`, ID *frame* tidak sah sebagai `evidence_ids`;
- generasi lewat pemuat bersama: adapter dipakai bila `ADAPTER_PATH` diisi, `do_sample=False`, `num_beams=1`, *thinking* mati (ADR-0008), bahasa keluaran Indonesia (ADR-0010);
- **respons mentah disimpan apa adanya** sebelum *parsing* (`rawText`, termasuk `<|im_end|>`, dan berkas `model_raw/qg_segNNN.raw.txt`). Parser membaca teks tanpa `<|im_end|>`;
- pemetaan slot lewat `qg_mapping` yang sama dengan mode tiruan: hanya 3 soal pertama, JSON terpotong → 3 slot `GENERATION_FAILED`, `insufficient_context` → 3 slot `INSUFFICIENT_CONTEXT`, dan seterusnya;
- `ModelRun`: `promptVersion` `qg-0.1` (dari modul riset), `inputMode`, token masuk/keluar, alasan berhenti, `durationMs`, jumlah dan ukuran *frame*, konfigurasi dan ringkasan pemilihan *frame*.

**AE**, satu pemanggilan per soal yang lolos struktur (slot `OK` dari backend), dengan konteks segmen pada mode yang sama dan **soal hasil QG** itu sendiri (`susun_pesan("ae", …, soal)`). Hasilnya divalidasi `validasi_ae` (cocok `question_id`, prinsip, langkah, simpulan, tepat 3 pengecoh selain kunci, `evidence_ids`). AE yang gagal tetap dikirim dengan `parseStatus: failed` atau `failureReason`.

**CUDA OOM (ADR-0020):** tidak diulang dengan masukan yang sama (hasilnya pasti sama). Jumlah *frame* diturunkan bertahap menurut `GEN_OOM_FRAME_STEPS` (bawaan `3,0`): 5 → 3 *frame* → tanpa *frame* (mode T). AE segmen itu mulai dari jumlah *frame* yang terbukti muat pada QG. Dicatat di `modelRun.extra.oomFallback`; `inputMode` mengikuti kondisi sebenarnya (`T` bila akhirnya tanpa *frame*), dan `evidence_ids` divalidasi terhadap *frame* yang benar-benar ditampilkan. `GEN_OOM_FRAME_STEPS=off` mematikan penurunan.

**Percobaan ulang** (proposal §3.3.2): hanya untuk **galat runtime non-OOM** (mis. `CUDA error`), sampai `GEN_MAX_ATTEMPTS` (bawaan 2) dengan masukan yang sama. Isi yang buruk (JSON rusak/terpotong, soal tidak valid) **tidak pernah** diulang. Bila semua percobaan gagal, `rawText` kosong dan `modelRun.extra.generationError` diisi, sehingga ketiga slot menjadi `GENERATION_FAILED` dan pemrosesan segmen lain berlanjut.

## Job `SEGMENT`: proses ulang satu segmen (ADR-0017 §7.3)

`claim` mengembalikan `scope` (`ALL` | `SEGMENT`) dan `segmentId`. Untuk `SEGMENT`, *worker* **tidak** mengunduh video dan **tidak** menjalankan ASR, segmentasi, maupun ekstraksi *frame*:

1. heartbeat `GENERATING`;
2. `GET /api/worker/jobs/:id/segments/:segmentId/context` → segmen, potongan transkrip, daftar *frame*;
3. `GET /api/worker/jobs/:id/frames/:frameId` untuk setiap *frame* (disimpan sebagai JPEG lokal, dipakai apa adanya);
4. QG/AE hanya untuk segmen itu (jalur yang sama dengan `ALL`, untuk tahap `mock` maupun `qwen`);
5. heartbeat `VALIDATING`, lalu `complete`.

`scope` yang tidak ada di respons dianggap `ALL`.

## Apa yang dilakukan mode tiruan (`mock`)

Mode ini membuat alur ujung-ke-ujung dan halaman review bisa dikembangkan di laptop sebelum model siap. Data yang dikirim **berformat sama persis** dengan mode model.

1. **Unduh video** lewat `GET /api/worker/jobs/:id/video`, lalu baca durasi dengan `ffprobe`.
2. **Transkrip tiruan**: potongan `T001…` tiap ±15 detik sepanjang durasi asli video. Teksnya ditandai `[tiruan]`.
3. **Segmen**: potongan dibagi menjadi paling banyak 4 segmen berurutan (lebih sedikit bila video pendek, minimal 1). Setiap potongan masuk tepat satu segmen sesuai aturan validasi kontrak.
4. **Frame sungguhan**: tahap *frame* LV-011 (lihat di atas), lalu diunggah sebagai *multipart*.
5. **QG**: 3 soal logika proposisi per segmen dari `fixtures/pool_soal_logika.json`. Soal diubah dulu menjadi teks JSON `qg-0.1`, lalu melewati `qg_mapping` yang **sama** dengan keluaran model.
6. **Kegagalan disengaja**: segmen ke-`MOCK_FAIL_SEGMENT` (default 3) memakai respons model nyata yang terpotong (`runs/pilot_02/after_qg.raw.txt`). Hasilnya `parseStatus: "failed"`, ketiga slot `GENERATION_FAILED`, dan `rawText` tetap tersimpan. Dengan video ≥ 4 segmen, hasilnya **4 segmen, 12 slot: 9 OK + 3 gagal**. Video yang hanya punya 1 segmen tidak diberi kegagalan supaya tetap ada slot OK.
7. **AE**: setiap slot OK mendapat pembahasan dari *fixture* (prinsip, langkah, simpulan, dan alasan untuk 3 opsi pengecoh).
8. `ModelRun.mode = "mock"` di semua tugas tiruan, lalu `complete`.

## Menjalankan di laptop

Prasyarat: Python 3.11, FFmpeg/ffprobe di `PATH`, dan backend LeveLearn berjalan (default `http://127.0.0.1:7000`).

```powershell
cd src\levelearn\qg_worker
py -3.11 -m venv .venv
.venv\Scripts\python -m pip install -r requirements-dev.txt
copy .env.example .env      # lalu isi WORKER_TOKEN (sama dengan .env backend)

cd ..                        # jalankan dari src\levelearn
qg_worker\.venv\Scripts\python -m qg_worker --once   # proses satu pekerjaan lalu keluar
qg_worker\.venv\Scripts\python -m qg_worker          # loop terus (Ctrl+C untuk berhenti)
```

- `--once` menunggu sampai ada satu pekerjaan, memprosesnya, lalu keluar. Kode keluar: 0 = sukses, 1 = pekerjaan gagal, 2 = konfigurasi/token salah.
- `--mode mock|model` menimpa `WORKER_MODE` (bawaan semua tahap) untuk sekali jalan. Env per tahap tetap berlaku.
- `.env` dicari di folder kerja saat ini, lalu di folder `qg_worker/`. Variabel lingkungan proses menimpa isi `.env`.
- Daftar lengkap konfigurasi ada di [`.env.example`](.env.example).

Uji:

```powershell
cd src\levelearn
qg_worker\.venv\Scripts\python -m pytest qg_worker\tests -q
```

Uji ujung-ke-ujung (`tests/test_e2e_fake_backend.py`, `tests/test_e2e_qwen_segment.py`) menjalankan *worker* terhadap backend palsu (`http.server`) dengan video `src/finetuning-qg-ae/data/pilot/segmen_0410_0627.mp4`: job `ALL` dengan tahap tiruan dan dengan `SEGMENTER/QG/AE=qwen` memakai **pemuat model palsu** (`tests/fake_model.py`, tanpa torch/GPU), serta job `SEGMENT` dengan tahap tiruan dan qwen palsu. Uji unit segmentasi dan QG/AE Qwen ada di `tests/test_qwen_segmenter.py` dan `tests/test_qwen_qg_ae.py`.

Uji lambat bertanda `@pytest.mark.slow` dilewati secara bawaan. Uji ini memakai faster-whisper `small` sungguhan, termasuk ujung-ke-ujung `TRANSCRIBER=faster_whisper`, dan mengunduh ±0,5 GB pada pemakaian pertama:

```powershell
$env:RUN_SLOW = "1"; qg_worker\.venv\Scripts\python -m pytest qg_worker\tests -q -s; Remove-Item Env:RUN_SLOW
```

## Menjalankan worker mode model di Colab

Bagian ini menjalankan **seluruh** tahap nyata (ASR faster-whisper di GPU, segmentasi/QG/AE Qwen3.5-9B) di Colab T4, terhubung ke backend di laptop.

Colab tidak bisa mengakses `localhost` laptop. Karena itu backend dibuka lewat **terowongan** (*tunnel*) `cloudflared`, lalu *worker* di Colab memanggil URL terowongan itu.

**0. Di laptop**: jalankan backend LeveLearn (port 7000), lalu di terminal lain:

```powershell
cloudflared tunnel --url http://localhost:7000
# salin URL yang muncul: https://xxxx-xxxx.trycloudflare.com (berubah setiap kali dijalankan)
```

Biarkan terminal ini terbuka selama *worker* berjalan.

**1. Colab: pilih runtime GPU T4** (menu *Runtime → Change runtime type → T4 GPU*), lalu periksa:

```python
!nvidia-smi --query-gpu=name,memory.total,memory.used --format=csv
```

**2. Kode** (*clone*, atau unggah/salin folder repo dari Drive ke `/content/TAIF-2026-2027-11`):

```python
!git clone https://github.com/<org>/TAIF-2026-2027-11.git /content/TAIF-2026-2027-11
%cd /content/TAIF-2026-2027-11/src/levelearn
```

**3. Paket** (torch sudah ada di Colab; ffmpeg juga):

```python
!pip install -q -r qg_worker/requirements.txt -r qg_worker/requirements-model.txt
```

**4. Uji asap LV-012 dulu** (tanpa backend): memastikan model termuat dan satu QG pada segmen pilot berjalan.

```python
import os
os.environ["MODEL_ID_OR_PATH"] = "Qwen/Qwen3.5-9B"   # atau folder Drive, mis. "/content/drive/MyDrive/Model/Qwen3.5-9B"
os.environ["MODEL_QUANT"] = "nf4"
os.environ["ADAPTER_PATH"] = ""                      # kosong = model dasar
os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"
!python -m qg_worker.tools.smoke_qg --out /content/smoke_base
```

Lanjutkan hanya bila kode keluarnya 0 (JSON ter-parse) atau 3 (generasi jalan, JSON gagal di-parse). Kode 2 = *preflight*/pemuatan gagal; kirim keluarannya. Bila model dibaca dari Drive, jalankan dulu `from google.colab import drive; drive.mount("/content/drive")`.

**5. Konfigurasi *worker*** (token disimpan di panel *Secrets* Colab dengan nama `LEVELEARN_WORKER_TOKEN`, bukan di sel):

```python
import os
from google.colab import userdata
os.environ.update({
    "BACKEND_URL": "https://xxxx-xxxx.trycloudflare.com",   # URL dari langkah 0
    "WORKER_TOKEN": userdata.get("LEVELEARN_WORKER_TOKEN"), # sama dengan WORKER_TOKEN di .env backend
    "WORKER_ID": "colab-t4-01",
    "WORKER_MODE": "model",
    "TRANSCRIBER": "faster_whisper", "ASR_DEVICE": "cuda", "ASR_COMPUTE_TYPE": "float16",
    "SEGMENTER": "qwen", "QG": "qwen", "AE": "qwen",
    "MODEL_ID_OR_PATH": "Qwen/Qwen3.5-9B",                  # atau folder Drive
    "MODEL_QUANT": "nf4",
    "ADAPTER_PATH": "",                                     # opsional, mis. ".../runs/pilot_02/adapter"
    "QG_INPUT_MODE": "V",
    "WORK_DIR": "/content/qg_work", "KEEP_WORK_FILES": "true",
    "PYTORCH_CUDA_ALLOC_CONF": "expandable_segments:True",
})
```

**6. Jalankan satu pekerjaan** (unggah video dari halaman dosen di laptop dulu, atau minta proses ulang):

```bash
%%bash
cd /content/TAIF-2026-2027-11/src/levelearn
set -o pipefail
python -m qg_worker --once 2>&1 | tee /content/worker.log
echo "kode keluar: $?"
```

Sel `%%bash` mewarisi variabel dari `os.environ` pada langkah 5. Tanpa `--once`, *worker* terus menunggu pekerjaan berikutnya (hentikan dengan tombol *stop*).

- Model dimuat saat *preflight*, **sebelum** klaim (`MODEL_PRELOAD=true`). Tanpa GPU/paket, *worker* keluar kode 2 tanpa mengklaim pekerjaan.
- Kode keluar: 0 = sukses, 1 = pekerjaan gagal (sudah dilaporkan `fail` ke backend), 2 = konfigurasi/token/preflight salah.
- Bila ASR di GPU membuat memori habis, ganti `"ASR_DEVICE": "cpu", "ASR_COMPUTE_TYPE": "int8"`.

**7. Bila gagal, kirim balik** berkas zip berikut:

```python
!cd /content && zip -qr hasil_worker.zip worker.log qg_work smoke_base 2>/dev/null; ls -la /content/hasil_worker.zip
from google.colab import files; files.download("/content/hasil_worker.zip")
```

Isinya:
- `worker.log`: log lengkap, termasuk tahap gagal dan *traceback*. Token disamarkan `***`, tetapi periksa ulang sebelum dibagikan;
- `qg_work/job_*/model_runs/*.json`: `ModelRun` + hasil per tugas (`segmentation.json`, `qg_segNNN.json`, `ae_segNNN_slotK.json`);
- `qg_work/job_*/model_raw/*.raw.txt`: respons mentah model per pemanggilan, termasuk percobaan segmentasi yang tidak valid;
- `smoke_base/`: hasil uji asap LV-012.

`ModelRun` yang sudah terkirim juga tersimpan di tabel `model_runs` backend.

## Uji LV-012 di Colab (muat model + satu QG pada segmen pilot)

Kriteria penerimaan LV-012 dibuktikan dengan alat uji asap `python -m qg_worker.tools.smoke_qg`. Alat ini tidak butuh backend. Ia memuat Qwen3.5-9B 4-bit (opsional + adapter), lalu menjalankan **satu** QG pada segmen pilot dengan masukan yang sama dengan riset:

- manifest `data/pilot/segmen.json`;
- 5 frame F001, F007, F014, F021, F027 yang dipotong pita dan diperkecil ke 1024 px;
- transkrip `transkrip.txt`;
- pesan dari `susun_pesan("qg", …)`.

Hasilnya diparse dan divalidasi lewat `qg_mapping` + `validasi_qg`. Keluaran disimpan di folder `--out`: `qg.raw.txt` (mentah), `model_run.json`, `qg_result.json`, dan `messages.json`. Kode keluar: 0 = ter-parse, 3 = generasi jalan tetapi JSON gagal di-parse, 2 = *preflight*/konfigurasi gagal.

Runtime: **GPU T4**. Sel demi sel:

```python
# 1. Kode (atau salin dari Drive)
!git clone https://github.com/<org>/TAIF-2026-2027-11.git
%cd TAIF-2026-2027-11/src/levelearn
```

```python
# 2. Paket (torch sudah ada di Colab; versi lain dipin sama dengan runs/pilot_02/environment.json)
!pip install -q -r qg_worker/requirements.txt -r qg_worker/requirements-model.txt
!nvidia-smi --query-gpu=name,memory.total,memory.used --format=csv
```

```python
# 3a. Model dari Hugging Face (unduh ±19 GB ke cache Colab, bukan ke repo)
import os
os.environ["MODEL_ID_OR_PATH"] = "Qwen/Qwen3.5-9B"
os.environ["MODEL_QUANT"] = "nf4"
os.environ["PYTORCH_CUDA_ALLOC_CONF"] = "expandable_segments:True"

# 3b. ATAU model dari Drive (lebih cepat bila sudah tersalin)
# from google.colab import drive; drive.mount("/content/drive")
# os.environ["MODEL_ID_OR_PATH"] = "/content/drive/MyDrive/Model/Qwen3.5-9B"
```

```python
# 4. Model dasar (kriteria 1)
os.environ["ADAPTER_PATH"] = ""
!python -m qg_worker.tools.smoke_qg --out /content/smoke_base
```

```python
# 5. Dengan adapter pilot_02 tanpa mengubah kode (kriteria 2): ModelRun mencatat adapter + sha256
os.environ["ADAPTER_PATH"] = "/content/TAIF-2026-2027-11/src/finetuning-qg-ae/runs/pilot_02/adapter"
!python -m qg_worker.tools.smoke_qg --out /content/smoke_adapter
!python -c "import json; r=json.load(open('/content/smoke_adapter/model_run.json')); print(r['adapter'], r['extra']['adapterUsed'], r['extra']['adapterSha256'])"
```

Catatan:
- Setiap sel `!python …` adalah proses baru, jadi model dimuat ulang. Di dalam satu proses *worker*, model hanya dimuat sekali.
- Simpan folder `/content/smoke_*` ke Drive bila hasilnya mau dilampirkan ke laporan sprint.
- `--dry` hanya menyusun pesan dan gambar tanpa model, jadi bisa dijalankan di laptop untuk memeriksa masukan.
- Laptop dengan GPU < 12 GiB bebas (misalnya RTX 3060 6 GB) akan gagal di *preflight* dengan pesan jelas. Ini memang disengaja.

### ⚠️ Peringatan keamanan token

- Selama terowongan aktif, **backend laptop bisa diakses siapa pun yang tahu URL-nya**. Endpoint `/api/worker/*` hanya dilindungi `WORKER_TOKEN`.
- Pakai token **panjang dan acak** (misalnya `python -c "import secrets; print(secrets.token_urlsafe(32))"`), jangan nilai contoh.
- **Jangan** menulis token di sel notebook, di berkas yang di-*commit*, atau di tangkapan layar. Pakai *Colab Secrets* (`userdata.get`) atau `.env` yang di-*ignore*. Log *worker* menyamarkan token (`***`).
- **Jangan** membagikan notebook yang keluarannya memuat URL terowongan dan token.
- Matikan terowongan (Ctrl+C) setelah selesai. Bila token mungkin bocor, **ganti `WORKER_TOKEN` di backend**, lalu mulai ulang.
- Untuk akses lebih ketat, pakai fitur akses ngrok atau Cloudflare Access. Jangan membuka port database atau *dev server* frontend lewat terowongan yang sama.

## Struktur

| Berkas | Isi |
|---|---|
| `__main__.py` | CLI `python -m qg_worker [--once] [--mode]` |
| `config.py` | konfigurasi dari env / `.env` |
| `client.py` | klien API worker: header `X-Worker-Token`, percobaan ulang **hanya** untuk galat jaringan |
| `runner.py` | loop `claim → tahap → heartbeat → complete/fail`, termasuk heartbeat ulang di latar untuk tahap panjang |
| `stages/base.py` | antarmuka `Transcriber`, `Segmenter`, `FrameExtractor`, `QuestionGenerator`, `ExplanationGenerator` |
| `stages/mock.py` | implementasi tiruan |
| `stages/__init__.py` | `build_stages`: pilihan implementasi per tahap (ADR-0017 §6) |
| `stages/asr.py` | ASR faster-whisper (LV-009) |
| `stages/frames.py` | kandidat FFmpeg → potong pita → dedup dHash → pilih merata → perkecil (LV-011) |
| `stages/qwen_segmenter.py` | segmentasi Qwen: jendela, validasi, percobaan ulang, penyatuan (LV-010) |
| `stages/qwen_qg.py`, `stages/qwen_ae.py` | QG dan AE Qwen (LV-013, LV-014) |
| `stages/qwen_common.py` | pemuat bersama, preflight, percobaan ulang runtime, konteks segmen |
| `prompt_segmentasi.py` | prompt segmentasi `seg-0.1` |
| `model/loader.py` | pemuat Qwen3.5-9B + adapter, generasi, `ModelRun` (LV-012) |
| `tools/smoke_qg.py` | uji asap LV-012 di Colab: satu QG pada segmen pilot |
| `requirements-model.txt` | torch/transformers/peft/bitsandbytes/accelerate (hanya mesin GPU) |
| `qg_mapping.py` | keluaran ADR-0015 → `QgResult`/`AeResult` (aturan slot LV-013) |
| `research.py` | memuat `src/finetuning-qg-ae/scripts/prompt_qg_ae.py` apa adanya |
| `modelrun.py` | pembentuk objek `ModelRun` |
| `fixtures/` | pool soal + AE (`pool_soal_logika.json`), respons QG terpotong nyata dari `pilot_02` |

## Pemakaian ulang `prompt_qg_ae.py`

`prompt_qg_ae.py` hanya mengimpor pustaka standar, jadi aman dimuat di mode tiruan tanpa torch/transformers. `research.py` memuatnya **berdasarkan path** (tanpa menyalin dan tanpa mengubah `sys.path`). Fungsi yang dipakai:

- `validasi_qg`: per soal, dengan membungkus soal sebagai objek `insufficient_context` ber-`issue` supaya validator hanya melaporkan galat soal itu, dan juga untuk objek utuh (dicatat di `modelRun.extra.validasiQg`);
- `validasi_ae`;
- `pilih_frame` untuk memilih *frame* merata (LV-011);
- `susun_pesan` dan `baca_transkrip` untuk alat uji asap LV-012 dan tahap Qwen (LV-013/014).

`cek_sampel.muat_gambar` (potong pita + perkecil) tidak bisa diimpor tanpa torch, jadi logikanya ditiru di `stages/frames.py` dan diuji setara bit-per-bit terhadap fungsi aslinya. Impor berat untuk mode model wajib dilakukan di dalam kelas tahap (*lazy*), bukan di tingkat modul.

## Aturan slot QG (ringkas)

| Keluaran model | Slot |
|---|---|
| JSON tidak terbaca / terpotong | `parseStatus: failed`, ketiga slot `GENERATION_FAILED` |
| `status: insufficient_context` | ketiga slot `INSUFFICIENT_CONTEXT` (`reason` = `issue`) |
| > 3 soal | 3 pertama dipakai, sisanya dicatat di `modelRun.extra.droppedQuestions` |
| < 3 soal | slot sisa `GENERATION_FAILED` |
| soal gagal `validasi_qg` (opsi, kunci, `evidence_ids` di luar segmen, dll.) | `INVALID_STRUCTURE` |
| stimulus+stem sama dengan soal sebelumnya | `DUPLICATE` |

Opsi berbentuk list `["A. …", …]` (pernah muncul di `pilot_02`) dinormalisasi menjadi `{A: …}`. Slot yang bukan `OK` dikirim dengan `question: null`, tetapi isi lengkapnya tetap ada di `rawText`.
