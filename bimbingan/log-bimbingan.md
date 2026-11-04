Masukan Bu Romasi 27 Oktober 2026

hipotesis dimana : di bab 2 (bandingkan dengan penelitian terdahulu, jika mirip buat hipotesis, positif jika hampir sama atau mirip atau relevan, negatif jika kurang)
fokus course login ; sem genap (uji coba belum bisa sem ini) apakah materi semua minggu atau dibatasi materi nya (semua materi)
proses machine learning : bagian metodologi (alur penelitian terdiri atas : survei,olah data : gambar,teks,url,jelaskan fine tuning : bagaimana mengevaluasi pakai apa saja (evaluasi), setelah itu ada hasil, kemudian kesimpulan
proses : input url ada akses disimpan dimana, OCR ada proses ribet ( bagaimana cara apk mengekstrak itu, berapa lama juga )
di bab 3 : metodologi bagaimana alur umum, dan detail,jelaskan alur lengkap nya semua
model : bab 2 jelaskan lebih rinci Qwen vl (tambahkan gambar arsitektur), jelaskan nenek moyang model transforman yg kontekstual, tujuan penggunaan Qwen vl (bisa melakukan apa2 aja, buat dlu definisi, baru jelaskan untuk apa saja, jika ada paper bisa digunakan)
cth gambar arsitektur buat sitasi karena bukan punya kita
semua materi punya video: dari youtube  yg sudah ada (bukan dari dosen Del) jelaskan video yang diambil darimana (bagian metodologi dataset)
bagaimana menjelaskan data itu,  melatih data video itu (API) jelaskan juga di metodologi
evaluasi : jelaskan apa yg akan dilihat (kualitatif) jika kuantitatif menggunakan matriks apa (row, dll) sebelum show ke mahasiswa it del
buat sub bab matriks evaluasi di bab 2, apa yg di kalkulasi dsitu
di bab 3 : jika positif atau negatif apa kesimpulan jelaskan)
matriks keberhasilan liat dari tujuan : harus tau apa yg di evaluasi
anotasi jelaskan juga di proposalnya (tujuan)
yg kita ukur : tujuan yg ke 2 bagaimana kita mengukur ketepatan materi berdasarkan apa
scope terlalu besar, pertimbangkan lagi
tujuan 3 : sudah acc. dosen kontennya, dan diuji lgi ke mahasiswa perbaiki kata tujuannya ( makna pelajaran terbatas yang dilakukan kepada mahasiswa yg mempelajari login)
ke3 keluaran ini dijelaskan dimana : hapus paragraf yg dibawah
jelaskan 3 keluaran nya di 1.1 (sebutkan  disitu)
rapikan dokumen (jika ada bhs asing buat miring)


----------------------------------------------------------------------------

Masukan Bu Ranty 28 Oktober 2026

Target jurnal luaran riset ini (submit Mei atau Juni 2027) adalah berikut: https://www.sciencedirect.com/journal/computers-and-education-artificial-intelligence
Setelah proposal sudah disesuaikan. Berikut beberapa perubahan yg harus disesuaikan juga sebelum sempro.
Judul: Pembangkitan Soal Pilihan Ganda dan Pembahasan Jawaban dari Video Pembelajaran Logika Proposisi Berbasis Vision-Language Model pada LeveLearn -- > yg sebelumnya masih terlihat luas, apalagi scope kita sudah kurangi.
Update RM-nya:
RM1: Bagaimana merancang dan mengimplementasikan alur pembangkitan soal pilihan ganda beserta kunci dan pembahasan dari video pembelajaran logika menggunakan Qwen-VL hasil fine-tuning, termasuk pemeriksaan pengajar, pada LeveLearn?
RM2: Seberapa besar masukan frame video dan fine-tuning memengaruhi kelayakan soal, ketepatan kunci, dan ketepatan pembahasan — khususnya kesalahan notasi logika — dibandingkan masukan transkrip saja, transkrip ditambah OCR, dan model dasar?
RM3: Bagaimana keterpahaman pembahasan yang telah diperiksa pengajar menurut mahasiswa, ditinjau dari hasil tes pemahaman dan penilaian kejelasan dalam uji terbatas?
Tambahkan hipotesis untuk RM2, misalnya: H1 tingkat kesalahan notasi pada kondisi dengan frame lebih rendah daripada transkrip saja, H2 yield soal layak model fine-tuning lebih tinggi daripada model dasar.
Tulis di 2.5 dan Tabel 3.6. Setiap AE wajib memuat:
Alasan kunci jawaban benar, dengan langkah penalaran dan notasi yang tepat.
Alasan singkat mengapa setiap pengecoh salah.
Rujukan segmen video sumber (waktu awal hingga akhir segmen, bukan tugas grounding).
Bahasa sederhana: batas panjang dan aturan istilah (istilah teknis dijelaskan saat pertama muncul). AE tidak boleh memuat informasi yang tidak ada di video, contoh tambahan hanya boleh bila diberi label dan diperiksa pengajar (aturan pengayaan yang sudah ada dipertahankan).
Tambahkan diagram dan uraian langkah di 1.6 dan 3.5: video --> ASR bertimestamp dan sampling frame (dilengkapi OCR untuk kondisi pembanding) --> segmentasi --> prompt QG per segmen (3 soal, 4 opsi, 1 kunci) --> validasi format --> prompt AE per soal (kunci, pengecoh, rujukan segmen) --> validasi --> draf --> pemeriksaan pengajar --> publikasi --> dst. Sebutkan apakah QG dan AE dibangkitkan dalam satu atau dua pemanggilan model.
Hasil bimbingan sebelumnya belum terjawab juga perihal data video (jumlah, legalitas, dan GPU): • Sumber: rekam sendiri video kuliah Logika Informatika IT Del dengan izin tertulis dosen, menggantikan unduhan YouTube. Tuliskan siapa dosennya, jumlah sesi, dan jadwal rekaman. • Ukuran: target ≥ 40 video atau ≥ 300 segmen dari ≥ 15 sumber independen, aturan go/no-go fine-tuning bila target tidak tercapai (jatuh ke few-shot dan evaluasi zero-shot). • GPU: lokasi, VRAM, jam pakai, varian model kandidat yang muat (keputusan Qwen2.5-VL/Qwen3-VL)?
Tambahkan ke Tabel 3.3: transkrip ditambah OCR tanpa frame (alternatif murah yang harus dikalahkan) dan satu model komersial multimodal zero-shot sebagai acuan atas. -- Ini harus sudah ada ya sebelum sempro.
Definisikan Symbol Error Rate pada soal, kunci, dan pembahasan: substitusi operator (∧/∨, -->/↔), negasi hilang atau tambahan, salah tanda kurung, salah nilai kebenaran, salah aturan inferensi --> dibagi dengan jumlah simbol logika yang relevan.
Rubrik AE dan ukuran sampel sudah harus clear.
