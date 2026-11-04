**PROPOSAL TUGAS AKHIR**

**MULTIMODAL VIDEO UNDERSTANDING BERBASIS VISION-LANGUAGE MODEL UNTUK QUESTION GENERATION DAN ANSWER EXPLANATION PADA LEVELEARN** 

Disusun untuk Seminar Proposal Tugas Akhir  
Program Studi Sarjana Informatika

**Kelompok TAIF-2026/2027-11**

11S23003 — Sefa Nathan Situmeang  
11S23011 — Moses Romulus Simangunsong  
11S23020 — D. Yophanci P. Sihombing

**PROGRAM STUDI SARJANA INFORMATIKA**  
**FAKULTAS INFORMATIKA DAN TEKNIK ELEKTRO**  
**INSTITUT TEKNOLOGI DEL**  
**2026**  
**ABSTRAK**

Video pembelajaran Logika Proposisi memadukan penjelasan lisan, formula, tabel kebenaran, diagram, dan langkah pembuktian. Pengolahan yang hanya menggunakan transkrip berpotensi melewatkan informasi visual, sedangkan penggunaan model multimodal belum menjamin ketepatan soal dan pembahasan. Penelitian ini bertujuan mengembangkan dan mengevaluasi pembangkitan soal pilihan ganda beserta kunci dan pembahasan jawaban menggunakan Qwen3.5-9B melalui supervised fine-tuning pada LeveLearn. Cakupan materi meliputi formula dan interpretasi, tabel kebenaran, ekuivalensi logis, semantic tableaux, sistem deduksi Gentzen dan Hilbert, resolusi proposisi, serta Binary Decision Diagram (BDD). Penelitian menggunakan Design Science Research Methodology (DSRM). Video disegmentasi berdasarkan keutuhan topik atau rangkaian penalaran, dengan target durasi awal sekitar tiga menit yang ditinjau melalui uji pendahuluan. Pembangkitan soal dilakukan per segmen, sedangkan pembahasan dibangkitkan secara terpisah untuk setiap soal. Pembahasan menjelaskan alasan kunci benar, seluruh langkah penalaran yang diperlukan, dan alasan setiap pengecoh salah menggunakan bahasa sederhana serta rujukan segmen sumber. Data latih, validasi, dan uji dipisahkan berdasarkan kelompok sumber untuk mengurangi risiko kebocoran data. Evaluasi membandingkan model dasar dan model hasil fine-tuning, serta kondisi masukan transkrip saja, transkrip ditambah OCR, dan transkrip ditambah frame video. Keluaran mentah dinilai melalui proporsi soal layak, ketepatan kunci, kualitas pembahasan, tingkat kesalahan simbol, validitas langkah penalaran, dan dukungan sumber. Konten yang telah diperiksa pengajar digunakan dalam uji mahasiswa terbatas untuk menilai keterpahaman pembahasan melalui tes sebelum–sesudah dan penilaian kejelasan. Hasil yang diharapkan berupa prototipe terintegrasi pada LeveLearn serta bukti empiris mengenai kontribusi dan keterbatasan informasi visual dan adaptasi model dalam menghasilkan soal dan pembahasan Logika Proposisi.

Kata kunci: vision-language model, logika proposisi, fine-tuning, question generation, answer explanation, LeveLearn.

**ABSTRACT**

Instructional videos on propositional logic combine narration, formulas, truth tables, diagrams, and proof steps. Transcript-only processing may omit visual information, while multimodal models do not guarantee accurate questions and explanations. This study aims to develop and evaluate the generation of multiple-choice questions, answer keys, and answer explanations using Qwen3.5-9B through supervised fine-tuning in LeveLearn. The material covers formulas and interpretations, truth tables, logical equivalence, semantic tableaux, Gentzen and Hilbert deduction systems, propositional resolution, and Binary Decision Diagrams (BDDs). The study follows Design Science Research Methodology (DSRM). Videos are segmented into coherent topics or complete reasoning sequences, with an initial target duration of approximately three minutes assessed through a pilot study. Questions are generated per segment, while explanations are generated separately for each question. Each explanation presents the justification for the correct answer, all necessary reasoning steps, and the reasons each distractor is incorrect, using plain language and references to the source segment. Training, validation, and test data are separated by source group to reduce data leakage. Evaluation compares the base and fine-tuned models across transcript-only, transcript-plus-OCR, and transcript-plus-video-frame input conditions. Unedited outputs are assessed using the proportion of eligible questions, answer-key correctness, explanation quality, symbol error rate, reasoning-step validity, and source support. Instructor-reviewed content is used in a limited student study to assess explanation comprehensibility through pre- and post-tests and clarity ratings. The expected outcomes are an integrated LeveLearn prototype and empirical evidence on the contributions and limitations of visual information and model adaptation in generating questions and explanations for propositional logic.

Keywords: vision-language model, propositional logic, fine-tuning, question generation, answer explanation, LeveLearn.

**KATA PENGANTAR**

Puji syukur penulis panjatkan kepada Tuhan Yang Maha Esa atas kesempatan untuk menyusun proposal Tugas Akhir ini. Proposal membahas pengembangan pendamping video pembelajaran Logika Proposisi dan Sistem Deduksi Proposisi pada LeveLearn melalui adaptasi model visual-bahasa.

Proposal disusun sebagai persiapan Seminar Proposal Tugas Akhir pada Program Studi Sarjana Informatika, Fakultas Informatika dan Teknik Elektro, Institut Teknologi Del. Penulis menyampaikan terima kasih kepada dosen pembimbing, tim pengembang LeveLearn sebelumnya, dan pihak yang membantu pengumpulan literatur serta pengamatan video.

Penulis menyadari bahwa pelaksanaan penelitian masih memerlukan kurasi data, pengujian kelayakan komputasi, dan penilaian yang cermat. Masukan pembimbing akan digunakan untuk menyempurnakan pelaksanaan. Seluruh hasil eksperimen dan penggunaan akan dilaporkan berdasarkan data yang diperoleh.

Laguboti, Oktober 2026  
Penulis

**DAFTAR ISI**

BAB I PENDAHULUAN	1

1.1 Latar Belakang	1

1.2 Rumusan Masalah	4

1.3 Tujuan Penelitian	5

1.4 Ruang Lingkup Penelitian	6

1.5 Hasil yang Diharapkan	8

1.6 Tahapan Penelitian	8

1.7 Sistematika Penyajian	10

BAB II TINJAUAN PUSTAKA	11

2.1 Video Pembelajaran dan Informasi Multimodal	11

2.2 LeveLearn dan Posisi Penelitian Lanjutan	12

2.3 Transkripsi, OCR, dan Ekstraksi Frame	13

2.4 Vision-Language Model dan Pemahaman Video	15

2.5 Pembangkitan Soal dan Pembahasan Jawaban	19

2.6 Keterlacakan Bukti dan Review Pengajar	22

2.7 Dasar dan Metrik Evaluasi Kualitas	22

2.8 Penelitian Terkait	29

2.9 Kerangka Konseptual	30

2.10 Hipotesis Penelitian	31

BAB III METODOLOGI	33

3.1 Pendekatan 	33

3.2 Lokasi, Waktu, dan Objek Penelitian	35

3.3 Tahapan Penelitian	37

3.4 Analisis Dataset dan Anotasi Referensi	39

3.5 Analisis Alur Pemrosesan dan Pembangkitan	42

3.6 Analisis Integrasi ke LeveLearn	44

3.7 Analisis Instrumen dan Prosedur Penilaian	47

3.8 Rencana Analisis Data	49

3.9 Rencana Pengujian Perangkat Lunak	52

3.10 Ancaman Validitas dan Pengelolaan Data	53

3.11 Rencana Pelaksanaan dan Pembagian Pekerjaan	54

3.12 Kriteria Penyelesaian Penelitian	56

DAFTAR PUSTAKA	57

**DAFTAR GAMBAR**

Gambar 1.1 Alur pembangkitan dan evaluasi yang direncanakan	10

Gambar 2.1 Skema konseptual arsitektur Qwen3.5-9B	18

Gambar 2.2 Kerangka konseptual penelitian	31

Gambar 3.1 Rancangan arsitektur integrasi layanan video	45

Gambar 3.2 Alur draf, pemeriksaan, dan publikasi	45

**DAFTAR TABEL**

Tabel 2.1 Posisi pengembangan terhadap sistem yang ditelaah	12

Tabel 2.2 Sasaran kognitif soal LeveLearn	21

Tabel 2.3 Hubungan tujuan dengan indikator evaluasi	23

Tabel 2.4 Rubrik analitik pembahasan jawaban	27

Tabel 2.5 Perbandingan penelitian terdekat	29

Tabel 3.1 Temuan studi pendahuluan dan tindak lanjut	34

Tabel 3.2 Kebutuhan fungsional yang diusulkan	36

Tabel 3.3 Kondisi eksperimen	37

Tabel 3.4 Kontrol eksperimen dan pencatatannya	38

Tabel 3.5 Struktur anotasi referensi	40

Tabel 3.6 Spesifikasi keluaran pembangkitan	43

Tabel 3.7 Entitas tambahan yang diusulkan	46

Tabel 3.8 Indikator penilaian materi	47

Tabel 3.9 Rubrik kelayakan soal pilihan ganda	48

Tabel 3.10 Skenario pengujian integrasi	52

Tabel 3.11 Ancaman validitas dan mitigasi	53

Tabel 3.12 Rencana jadwal penelitian	54

**DAFTAR SINGKATAN**

AI — Artificial Intelligence

API — Application Programming Interface

ASR — Automatic Speech Recognition

DSRM — Design Science Research Methodology

GPU — Graphics Processing Unit

JSON — JavaScript Object Notation

LLM — Large Language Model

LoRA — Low-Rank Adaptation

MCQ — Multiple-Choice Question

OCR — Optical Character Recognition

QA — Question–Answer

QLoRA — Quantized Low-Rank Adaptation

QG — Question Generation

VLM — Vision-Language Model

**DAFTAR PERSAMAAN**

Persamaan 2.1 Mekanisme perhatian	16

Persamaan 2.2 Adaptasi LoRA	19

Persamaan 2.3 Yield soal layak	23

Persamaan 2.4 Ketepatan kunci	24

Persamaan 2.5 Yield paket layak	24

Persamaan 2.6 Tingkat kesalahan simbol	24

Persamaan 2.7 Kesalahan langkah	26

Persamaan 2.8 Cakupan langkah	26

Persamaan 2.9 Dukungan sumber	26

Persamaan 3.1 Dukungan sumber	49

Persamaan 3.2 Cakupan konsep	49

Persamaan 3.3 Yield soal layak	49

Persamaan 3.4 Dukungan segmen	50

Persamaan 3.5 Kecocokan rujukan	50

Persamaan 3.6 Selisih adaptasi	50

Persamaan 3.7 Selisih visual	50
