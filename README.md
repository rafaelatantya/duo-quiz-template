# DuoMacro — Duolingo-Style Offline Quiz Web App

Aplikasi latihan soal bergaya **Duolingo** yang dirancang **mobile-first** dan **100% offline** (tanpa backend/server) untuk belajar materi kuliah yang menantang seperti **Makroekonomi**. Siap langsung di-host di **GitHub Pages**.

## Fitur Utama

- **4 Tipe Soal Lengkap**:
  1. **Benar / Salah** (`true_false`)
  2. **Pilihan Ganda 1 Jawaban** (`single_choice`)
  3. **Multiple Choice (Banyak Jawaban)** (`multiple_choice`)
  4. **Dropdown / Menjodohkan** (`matching`)
- **UI Mobile-First Mirip Duolingo**: Tombol 3D taktil, progress bar animasi, banner feedback hijau/merah, serta tampilan terpusat ala aplikasi mobile meskipun dibuka di PC.
- **Efek Suara Offline (Web Audio API)**: Bunyi *"ting!"* saat benar, nada lembut saat salah, suara klik, hint, dan fanfare saat selesai latihan — tanpa butuh file MP3 eksternal.
- **Hint Per Soal**: Tersembunyi secara default; klik tombol **Lihat Hint** untuk memunculkan petunjuk.
- **Filter Latihan Fleksibel (Semua Kombinasi)**:
  - Pilih satu, beberapa, atau semua **Bab**.
  - Filter status soal berdasarkan kombinasi bebas dari: **Belum dikerjakan**, **Pernah salah**, dan **Sudah benar** (mendukung seluruh 7 kombinasi yang mungkin).
- **Simpan, Export, & Import Progress**: Progress tersimpan otomatis di `localStorage`, dapat di-**export** ke file `.json` untuk backup/pindah perangkat, dan di-**import** kembali kapan saja.
- **100% Statis & Offline**: Semua soal dibaca dari `question.json`. Mendukung Service Worker (`sw.js`) untuk caching offline.

## Struktur Proyek

```text
.
├── index.html        # Markup aplikasi mobile-first
├── styles.css        # Styling Duolingo-inspired 3D tactile UI
├── app.js            # Logika utama kuis, filter, dan rendering
├── audio.js          # Web Audio API sound synthesizer ("ting", dll.)
├── storage.js        # Manajemen localStorage, export & import JSON
├── question.json     # Bank soal (edit file ini untuk mengganti materi)
├── manifest.json     # PWA manifest
├── sw.js             # Service Worker untuk mode offline
├── README.md         # Dokumentasi pengguna
└── AGENTS.md         # Panduan arsitektur & konvensi untuk AI agents
```

## Format `question.json`

Edit `question.json` untuk menambahkan atau mengganti soal:

```json
{
  "meta": {
    "title": "Makroekonomi Lanjutan",
    "subtitle": "Latihan Soal Interaktif"
  },
  "chapters": [
    { "id": "bab-1", "title": "Bab 1: Pendapatan Nasional & PDB" }
  ],
  "questions": [
    {
      "id": "q1",
      "chapterId": "bab-1",
      "type": "true_false",
      "prompt": "Pernyataan soal...",
      "hint": "Petunjuk singkat...",
      "answer": true,
      "explanation": "Penjelasan jawaban..."
    },
    {
      "id": "q2",
      "chapterId": "bab-1",
      "type": "single_choice",
      "prompt": "Pertanyaan pilihan ganda...",
      "hint": "Petunjuk...",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D"],
      "answer": 1,
      "explanation": "Penjelasan..."
    },
    {
      "id": "q3",
      "chapterId": "bab-1",
      "type": "multiple_choice",
      "prompt": "Pilih semua pernyataan yang benar...",
      "hint": "Petunjuk...",
      "options": ["Opsi A", "Opsi B", "Opsi C", "Opsi D"],
      "answers": [0, 2],
      "explanation": "Penjelasan..."
    },
    {
      "id": "q4",
      "chapterId": "bab-1",
      "type": "matching",
      "prompt": "Jodohkan konsep berikut dengan definisinya:",
      "hint": "Petunjuk...",
      "pairs": [
        { "left": "PDB Nominal", "right": "Diukur pada harga berlaku" },
        { "left": "PDB Riil", "right": "Diukur pada harga konstan tahun dasar" }
      ],
      "explanation": "Penjelasan..."
    }
  ]
}
```

## Cara Menjalankan Lokal

Karena aplikasi mengambil `question.json` melalui `fetch`, jalankan dengan static server lokal (misalnya Python atau VS Code Live Server):

```bash
python -m http.server 8080
```

Lalu buka `http://localhost:8080` di browser.

## Deploy ke GitHub Pages

1. Push repositori ini ke GitHub.
2. Buka **Settings → Pages**.
3. Pada **Source**, pilih **Deploy from a branch**, pilih branch `main` dan folder `/ (root)`.
4. Simpan — situs Anda langsung live dan bisa diakses dari HP!
