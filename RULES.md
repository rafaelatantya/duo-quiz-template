# RULES.md — System & Learning Logic Specification (`quiz.atantya.com`)

Dokumen ini menjadi *single source of truth* untuk seluruh aturan bisnis, struktur data, dan alur belajar di **DuoMacro / `quiz.atantya.com`** agar konsisten dan tidak pernah *lost* saat pengembangan fitur baru.

---

## 1. Arsitektur & Separation of Concerns
- **100% Static & Offline-First**: TypeScript + Vite (`base: './'`), di-host di GitHub Pages tanpa backend.
- **UTS & UAS Dipisahkan**: Setiap mata kuliah memiliki deck UTS dan UAS terpisah (`makro1-uas`, `mikro1-uas`, `makro1-uts`, `mikro1-uts`) dengan `QuestionBank` dan progress `localStorage` masing-masing.
- **Urutan Homepage**: UAS Makro → UAS Mikro → UTS Makro → UTS Mikro, disertai Materi Interaktif (Kursus 12 Halaman & Animasi Esai Terpisah Makro/Mikro).
- **Backward Compatibility**: Semua perubahan schema `localStorage` (`quiz_atantya_progress_v2`) dan file export `.quiz_atantya` **wajib** backward compatible (field baru opsional dengan fallback default).

---

## 2. Tracking Progress per Soal (`QuestionRecord`)
Setiap soal yang pernah dikerjakan menyimpan record berikut di `store.decks[deckId].records[questionId]`:
- `status`: `'correct' | 'wrong'` (status percobaan terakhir).
- `attempts`: total percobaan (`number`).
- `correctCount`: total berapa kali dijawab benar (`number`, fallback `attempts - wrongCount` untuk data lama).
- `wrongCount`: total berapa kali dijawab salah (`number`, tidak pernah di-reset kecuali user reset progress deck).
- `evaluated`: `0 | 1` (default `0`). Menandakan apakah soal ini sudah lulus **Mode Evaluasi Soal Salah**.
- `lastAnsweredAt`: timestamp ISO terakhir dikerjakan.

### Aturan Update Counter & `evaluated`
1. **Jawab BENAR di Kuis Biasa / Materi Interaktif (Opsional)**:
   - `status = 'correct'`
   - `attempts += 1`, `correctCount += 1`
   - `wrongCount` tetap (tidak dikurangi/di-reset).
   - `evaluated` **TIDAK** diubah menjadi `1` (tetap nilai sebelumnya).
2. **Jawab BENAR di Mode Evaluasi (`Kerjakan Top 10 Soal Salah`)**:
   - `status = 'correct'`
   - `attempts += 1`, `correctCount += 1`
   - `evaluated = 1` → soal ini **dieliminasi** dari antrean Top 10 berikutnya.
3. **Jawab SALAH di Mode APAPUN (Kuis Biasa, Materi Interaktif, atau Mode Evaluasi)**:
   - `status = 'wrong'`
   - `attempts += 1`, `wrongCount += 1` (tidak me-reset count lama, hanya `+1`).
   - `evaluated = 0` → soal otomatis **masuk kembali** ke pool perhitungan Soal Paling Sering Salah.

---

## 3. Halaman Analisis Soal Paling Sering Salah (`#screen-wrong-stats`)
- Diakses dari halaman **👤 Profil & Analisis** melalui kartu navigasi khusus (tidak dicampur di halaman Profil utama).
- **Filter Mata Kuliah**: Bisa melihat `Semua Mata Kuliah` atau per matkul spesifik.
- **Grafik Distribusi**:
  1. **Distribusi Salah per Bab**: Bar chart horizontal berdasarkan total `wrongCount` per bab.
  2. **Distribusi Salah per Soal (Top 10)**: Stacked bar chart perbandingan `wrongCount` (merah) vs `correctCount` (hijau).
- **Mode Evaluasi (`🎯 Kerjakan Top 10 Soal Salah`)**:
  - Mengambil soal dengan syarat `wrongCount > 0` DAN `evaluated !== 1`.
  - Diurutkan dari `wrongCount` tertinggi (tie-breaker: `correctCount` terendah).
  - Diambil maksimal **10 soal teratas** (Top 1–10 pada percobaan ke-1; jika lulus, percobaan ke-2 otomatis mengambil urutan 11–20; percobaan ke-3 urutan 21–30, dst.).
  - Soal yang sudah `evaluated === 1` ditandai badge `✅ Terevaluasi` di daftar dan tidak masuk antrean Top 10 lagi kecuali salah lagi di kemudian hari.

---

## 4. Sinkronisasi Materi Interaktif → Progress Global
- Soal opsional terkait (*Latihan Soal Terkait*) di **Kursus Interaktif Makroekonomi** (`src/lab.ts`) selalu memanggil `recordAttempt(store, 'makro1-uas', questionId, isCorrect)` sehingga:
  - Status global, XP, `correctCount`, `wrongCount`, dan `evaluated` (reset ke `0` jika salah) selalu sinkron dengan kuis utama.

---

## 5. Filter Latihan & Mode Baca
- **1. Pilih Bab**: Multi-select per bab.
- **2. Filter Status Soal**: Mendukung seluruh 7 kombinasi non-kosong dari `{Belum Dikerjakan, Pernah Salah, Sudah Benar}`.
- **3. Filter Tipe Soal**: Pilihan Ganda, Benar/Salah, Esai (Self-Check).
- **Filter Tambahan (Collapsed by default)**: `Keduanya` / `Hitungan` / `Teori`.
- **Custom Jumlah Soal**: Validasi `1–1000`, peringatan jika jumlah diminta > soal tersedia.
- **Mode Baca Soal**: Menampilkan seluruh soal + filter bab + toggle Kunci Jawaban + konteks stimulus bersama.

---

## 6. Sesi, Timer, & Export/Import
- **Dual Timer**: Timer sesi keseluruhan di sebelah progress bar + timer per soal di sebelah tombol Hint; mencatat waktu aktif vs idle/baca di Profil.
- **Auto-Save & Resume**: Menutup tab/refresh otomatis menyimpan sesi berjalan; keluar lewat `✕` menampilkan konfirmasi pencatatan permanen.
- **Export/Import**: Single-deck `[YYYY-MM-DD]_[8-char-uuid].quiz_atantya` termasuk riwayat sesi deck tersebut.

---

## 7. Changelog & Git Workflow
- **Changelog (`public/changelog.json`)**: Muncul otomatis 1× per versi baru, dilengkapi tab riwayat versi + tanggal di dalam pop-up dan tombol badge versi di homepage.
- **Git**: Commit lokal setelah setiap fitur terverifikasi. **Jangan pernah `git push` otomatis** sebelum user meminta.
