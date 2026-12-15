import { sound } from './audio';
import { appendSessionRecord, loadStore, recordAttempt } from './storage';
import type { Question, QuestionBank, SessionRecord } from './types';

const MIKRO_COURSE_KEY = 'quiz_atantya_course_mikro_v2';

type MikroGraphKind = 'prod' | 'isoquant' | 'cost' | 'profit' | 'lrs' | 'tax' | 'monopoly' | 'none';

interface MikroMiniQuiz {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface MikroStep {
  id: string;
  label: string;
  title: string;
  graph: MikroGraphKind;
  summaryHtml: string;
  quiz: MikroMiniQuiz;
  showRelatedQuestions?: boolean;
}

interface MikroChapterCourse {
  id: string;
  chapterId: string;
  badge: string;
  title: string;
  subtitle: string;
  steps: MikroStep[];
}

interface MikroCourseProgress {
  completedSteps: string[];
  correctSteps: string[];
  lastChapterId: string | null;
  startedAt: number;
  activeSec: number;
  relatedAnswers: Record<string, Record<string, boolean>>;
}

const MIKRO_CHAPTERS: MikroChapterCourse[] = [
  {
    id: 'ch-8',
    chapterId: 'mik-bab-8',
    badge: 'BAB 8 • 4 LANGKAH',
    title: 'Bab 8: Fungsi Produksi',
    subtitle: 'TP/AP/MP → 3 Tahap Produksi → Isoquant & RTS → Klinik Esai Bab 8',
    steps: [
      {
        id: 'b8-s1',
        label: 'A. TP, AP, MP',
        title: 'Langkah A: Mengenal TP, AP, dan MP',
        graph: 'none',
        summaryHtml: `
          <p>Sebelum masuk ke grafik, pahami dulu 3 ukuran dasar fungsi produksi jangka pendek $q = f(L)$ (dengan modal $K$ tetap):</p>
          <ul>
            <li><strong>Produk Total ($TP$):</strong> Jumlah output total $q = f(L)$.</li>
            <li><strong>Produk Rata-rata ($AP_L$):</strong> Output per pekerja, $AP_L = \\frac{q}{L}$.</li>
            <li><strong>Produk Marginal ($MP_L$):</strong> Tambahan output dari 1 pekerja ekstra, yaitu turunan pertama: $$MP_L = \\frac{dq}{dL}$$</li>
          </ul>
          <p><strong>Contoh cepat:</strong> Jika $q = -L^3 + 5L^2 - 7L$, maka $MP_L = -3L^2 + 10L - 7$ dan $AP_L = -L^2 + 5L - 7$.</p>
        `,
        quiz: {
          prompt: 'Jika fungsi produksi adalah $q = 10L^2 - L^3$, berapakah fungsi Produk Marginal ($MP_L$)?',
          options: ['$10L - L^2$', '$20L - 3L^2$', '$20 - 6L$', '$10L^2 - 3L^2$'],
          answer: 1,
          explanation: '$MP_L = \\frac{dq}{dL} = \\frac{d}{dL}(10L^2 - L^3) = 20L - 3L^2$.'
        }
      },
      {
        id: 'b8-s2',
        label: 'B. 3 Tahap & Kurva',
        title: 'Langkah B: Hubungan MP–AP & 3 Tahap Produksi',
        graph: 'prod',
        summaryHtml: `
          <p>Geser slider <strong>Tenaga Kerja ($L$)</strong> di atas dan perhatikan titik kritisnya:</p>
          <ul>
            <li><strong>Titik Maksimum $AP_L$:</strong> Terjadi tepat saat kurva $MP_L$ memotong $AP_L$ ($MP_L = AP_L$).</li>
            <li><strong>Titik Maksimum $TP$:</strong> Terjadi tepat saat $MP_L = 0$.</li>
            <li><strong>Tahap II (Daerah Rasional):</strong> Berada di antara $AP_L$ maksimum sampai $MP_L = 0$. Perusahaan rasional selalu berproduksi di Tahap II!</li>
          </ul>
        `,
        quiz: {
          prompt: 'Saat Produk Rata-rata ($AP_L$) mencapai titik maksimumnya, kondisi yang berlaku adalah:',
          options: ['$MP_L = 0$', '$MP_L = AP_L$', '$MP_L > AP_L$', '$TP = 0$'],
          answer: 1,
          explanation: 'Kurva $MP_L$ selalu memotong $AP_L$ tepat di titik maksimum $AP_L$ ($MP_L = AP_L$).'
        }
      },
      {
        id: 'b8-s3',
        label: 'C. Isoquant & RTS',
        title: 'Langkah C: Isoquant, RTS & Returns to Scale',
        graph: 'isoquant',
        summaryHtml: `
          <p>Di jangka panjang, $K$ dan $L$ sama-sama bisa diubah:</p>
          <ul>
            <li><strong>$RTS_{L,K}$ (Rate of Technical Substitution):</strong> $$RTS_{L,K} = -\\frac{dK}{dL} = \\frac{MP_L}{MP_K}$$</li>
            <li><strong>Minimisasi Biaya (Tangency):</strong> Terjadi saat $RTS_{L,K} = \\frac{w}{v}$ atau $\\frac{MP_L}{w} = \\frac{MP_K}{v}$.</li>
            <li><strong>Returns to Scale:</strong> Uji $f(tK, tL)$ dibanding $t \\cdot f(K, L)$: sama = <strong>CRS</strong>, lebih besar = <strong>IRS</strong>, lebih kecil = <strong>DRS</strong>.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Jika $MP_L = 50$ dan $RTS_{L,K} = 5$, berapakah nilai $MP_K$?',
          options: ['$250$', '$10$', '$45$', '$0{,}1$'],
          answer: 1,
          explanation: '$RTS = MP_L / MP_K \\Rightarrow 5 = 50 / MP_K \\Rightarrow MP_K = 10$.'
        }
      },
      {
        id: 'b8-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 8',
        graph: 'none',
        summaryHtml: `
          <p><strong>Checklist Wajib Esai Bab 8:</strong></p>
          <ol>
            <li>Jika $K$ konstan (misal $k = 10$), substitusikan dulu $k = 10$ ke $q = f(k, l)$ agar jadi fungsi 1 variabel $q(l)$.</li>
            <li>Cari $MP_L = dq/dL$ dan $AP_L = q/L$.</li>
            <li>Cari $L$ saat $MP_L$ maks ($dMP_L/dL = 0$) dan $L$ saat $AP_L$ maks ($dAP_L/dL = 0$ atau $MP_L = AP_L$).</li>
          </ol>
          <p>Sekarang uji pemahamanmu dengan seluruh soal asli Bab 8 di bawah ini!</p>
        `,
        quiz: {
          prompt: 'Untuk $q = -L^3 + 5L^2 - 7L$, pada $L$ berapakah $AP_L = -L^2 + 5L - 7$ mencapai maksimum?',
          options: ['$L = 1{,}5$', '$L = 2{,}5$', '$L = 5$', '$L = 7$'],
          answer: 1,
          explanation: 'Set $\\frac{dAP_L}{dL} = -2L + 5 = 0 \\Rightarrow L = 2{,}5$.'
        },
        showRelatedQuestions: true
      }
    ]
  },
  {
    id: 'ch-9',
    chapterId: 'mik-bab-9',
    badge: 'BAB 9 • 4 LANGKAH',
    title: 'Bab 9: Fungsi Biaya',
    subtitle: 'TC/FC/VC → Kurva MC/AC/AVC → Biaya Leontief → Klinik Esai Bab 9',
    steps: [
      {
        id: 'b9-s1',
        label: 'A. Komponen Biaya',
        title: 'Langkah A: Mengenal TC, FC, VC, AC, AVC, & MC',
        graph: 'none',
        summaryHtml: `
          <p>Fungsi biaya total jangka pendek terdiri dari dua bagian:</p>
          <ul>
            <li><strong>$TC(Q) = FC + VC(Q)$</strong> ($FC$ = konstanta tanpa $Q$; $VC$ = suku yang mengandung $Q$).</li>
            <li><strong>Biaya Rata-rata:</strong> $AC = \\frac{TC}{Q} = AFC + AVC$, dengan $AFC = \\frac{FC}{Q}$ dan $AVC = \\frac{VC}{Q}$.</li>
            <li><strong>Biaya Marginal:</strong> $MC = \\frac{dTC}{dQ} = \\frac{dVC}{dQ}$. Perhatikan bahwa $FC$ hilang saat diturunkan!</li>
          </ul>
        `,
        quiz: {
          prompt: 'Jika $TC(Q) = 200 + 2Q^2$, berapakah $FC$, $AVC$, dan $MC$?',
          options: [
            '$FC = 200,\\; AVC = 2Q,\\; MC = 4Q$',
            '$FC = 200,\\; AVC = 2Q^2,\\; MC = 2Q$',
            '$FC = 0,\\; AVC = 200/Q,\\; MC = 4Q$',
            '$FC = 200,\\; AVC = 4Q,\\; MC = 2Q$'
          ],
          answer: 0,
          explanation: '$FC = 200$, $VC = 2Q^2 \\Rightarrow AVC = VC/Q = 2Q$, dan $MC = dTC/dQ = 4Q$.'
        }
      },
      {
        id: 'b9-s2',
        label: 'B. Kurva MC & AC',
        title: 'Langkah B: Hubungan Kurva MC, AC, & AVC',
        graph: 'cost',
        summaryHtml: `
          <p>Geser slider <strong>Biaya Tetap ($FC$)</strong> di atas untuk melihat sifat kunci kurva biaya:</p>
          <ul>
            <li><strong>Aturan Emas:</strong> Kurva $MC$ selalu memotong $AC$ di titik <strong>minimum $AC$</strong> ($MC = AC$), dan memotong $AVC$ di titik <strong>minimum $AVC$</strong> ($MC = AVC$).</li>
            <li><strong>Efek Perubahan $FC$:</strong> Kenaikan $FC$ menggeser $AC$ ke atas, tetapi <strong>tidak menggeser $MC$ maupun $AVC$</strong>.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Jika $TC(Q) = 200 + 2Q^2$, pada output $Q$ berapakah $AC$ mencapai titik minimum?',
          options: ['$Q = 5$', '$Q = 10$', '$Q = 20$', '$Q = 50$'],
          answer: 1,
          explanation: 'Set $MC = AC \\Rightarrow 4Q = \\frac{200}{Q} + 2Q \\Rightarrow 2Q = \\frac{200}{Q} \\Rightarrow Q^2 = 100 \\Rightarrow Q = 10$.'
        }
      },
      {
        id: 'b9-s3',
        label: 'C. Biaya Leontief',
        title: 'Langkah C: Menurunkan Fungsi Biaya Leontief',
        graph: 'none',
        summaryHtml: `
          <p>Soal esai favorit Bab 9 adalah fungsi produksi proporsi tetap (<strong>Leontief</strong>): $q = \\min(ak, bl)$ dengan harga modal $v$ dan upah $w$.</p>
          <ol>
            <li>Agar tidak ada input mubazir, produksi selalu di sudut: $ak = q \\Rightarrow k = \\frac{q}{a}$ dan $bl = q \\Rightarrow l = \\frac{q}{b}$.</li>
            <li>Masukkan ke $TC = v \\cdot k + w \\cdot l$: $$TC(q) = \\left(\\frac{v}{a} + \\frac{w}{b}\\right) q$$</li>
            <li>Karena linear terhadap $q$, maka $AC = MC = \\frac{v}{a} + \\frac{w}{b}$ (konstan!).</li>
          </ol>
        `,
        quiz: {
          prompt: 'Diketahui $q = \\min(5k, 10l)$ dengan $v = 1$ dan $w = 3$. Berapakah $TC(q)$ dan $MC$?',
          options: [
            '$TC = 0{,}5q,\\; MC = 0{,}5$',
            '$TC = 4q,\\; MC = 4$',
            '$TC = 3{,}2q,\\; MC = 3{,}2$',
            '$TC = 15q,\\; MC = 15$'
          ],
          answer: 0,
          explanation: '$k = q/5$ dan $l = q/10 \\Rightarrow TC = 1(q/5) + 3(q/10) = 0{,}2q + 0{,}3q = 0{,}5q$, sehingga $MC = 0{,}5$.'
        }
      },
      {
        id: 'b9-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 9',
        graph: 'none',
        summaryHtml: `
          <p>Kamu sudah menguasai seluruh inti Bab 9: komponen $TC/AC/AVC/MC$, syarat $\\min AC$ ($MC = AC$), dan penurunan biaya Leontief.</p>
          <p>Sekarang uji pemahamanmu pada seluruh soal asli Bab 9 (PG, B/S, dan Esai) di bawah ini!</p>
        `,
        quiz: {
          prompt: 'Ketika $MC < AC$, maka kurva $AC$ sedang berada pada kondisi:',
          options: ['Menurun', 'Menaik', 'Minimum', 'Konstan'],
          answer: 0,
          explanation: 'Selama biaya tambahan ($MC$) lebih kecil dari rata-rata ($AC$), rata-rata akan tertarik turun.'
        },
        showRelatedQuestions: true
      }
    ]
  },
  {
    id: 'ch-10',
    chapterId: 'mik-bab-10',
    badge: 'BAB 10 • 4 LANGKAH',
    title: 'Bab 10: Maksimisasi Keuntungan',
    subtitle: 'Price Taker → Syarat P = MC → Shutdown Point → Klinik Esai Bab 10',
    steps: [
      {
        id: 'b10-s1',
        label: 'A. Price Taker',
        title: 'Langkah A: Perusahaan Price Taker (P = AR = MR)',
        graph: 'none',
        summaryHtml: `
          <p>Di pasar persaingan sempurna, perusahaan tidak bisa mengubah harga pasar $P$:</p>
          <ul>
            <li><strong>Total Revenue:</strong> $TR = P \\cdot Q$.</li>
            <li><strong>Marginal Revenue:</strong> $MR = \\frac{dTR}{dQ} = P$ (konstan!).</li>
            <li><strong>Profit:</strong> $\\pi = TR - TC = P \\cdot Q - TC(Q)$.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Bagi perusahaan price taker di pasar persaingan sempurna, kurva permintaan yang dihadapinya berbentuk:',
          options: ['Vertikal (inelastis sempurna)', 'Horizontal (elastis sempurna, $P = MR$)', 'Miring ke bawah', 'Miring ke atas'],
          answer: 1,
          explanation: 'Karena perusahaan menerima harga pasar tetap, kurva permintaannya horizontal di $P = AR = MR$.'
        }
      },
      {
        id: 'b10-s2',
        label: 'B. Syarat P = MC',
        title: 'Langkah B: Menentukan Output Optimal (P = MC)',
        graph: 'none',
        summaryHtml: `
          <p>Untuk memaksimalkan profit $\\pi = P \\cdot Q - TC(Q)$, turunkan terhadap $Q$ dan samakan dengan nol:</p>
          <ul>
            <li><strong>Syarat Orde 1 (FOC):</strong> $MR = MC \\Rightarrow P = MC(Q)$.</li>
            <li><strong>Syarat Orde 2 (SOC):</strong> $MC$ harus sedang naik ($dMC/dQ > 0$).</li>
            <li>Setelah dapat $Q^*$, hitung profit: $\\pi^* = P \\cdot Q^* - TC(Q^*)$.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Diketahui $P = 30$ dan $TC = 0{,}1Q^2 + 10Q + 50$. Berapakah output optimal $Q^*$?',
          options: ['$Q^* = 50$', '$Q^* = 100$', '$Q^* = 150$', '$Q^* = 200$'],
          answer: 1,
          explanation: '$MC = 0{,}2Q + 10$. Set $P = MC \\Rightarrow 30 = 0{,}2Q + 10 \\Rightarrow Q^* = 100$.'
        }
      },
      {
        id: 'b10-s3',
        label: 'C. Shutdown Point',
        title: 'Langkah C: Breakeven vs Shutdown Point',
        graph: 'profit',
        summaryHtml: `
          <p>Geser slider <strong>Harga Pasar ($P$)</strong> di atas dan amati 3 zona keputusan perusahaan:</p>
          <ul>
            <li><strong>$P > \\min AC$:</strong> Laba ekonomi positif ($\\pi > 0$).</li>
            <li><strong>$\\min AVC \\le P < \\min AC$:</strong> Rugi, tetapi <strong>tetap berproduksi</strong> karena penerimaan masih menutup $VC$ dan sebagian $FC$.</li>
            <li><strong>$P < \\min AVC$ (Shutdown Point):</strong> Perusahaan memilih <strong>tutup sementara ($Q = 0$)</strong> agar rugi maksimal hanya sebesar $FC$.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Kapan perusahaan kompetitif memilih menutup usaha sementara ($Q = 0$) dalam jangka pendek?',
          options: ['$P < \\min AC$', '$P < \\min AVC$', '$P = MC$', '$\\pi = 0$'],
          answer: 1,
          explanation: 'Jika $P < \\min AVC$, setiap unit yang diproduksi justru menambah kerugian di atas $FC$, sehingga lebih baik shutdown ($Q = 0$).'
        }
      },
      {
        id: 'b10-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 10',
        graph: 'none',
        summaryHtml: `
          <p><strong>Checklist Wajib Esai Bab 10:</strong></p>
          <ol>
            <li>Cari $MC = dTC/dQ$, set $P = MC$ untuk dapat $Q^*$.</li>
            <li>Cek syarat shutdown: apakah $P \\ge AVC(Q^*)$? Jika ya, lanjut hitung $\\pi = P Q^* - TC(Q^*)$.</li>
            <li>Kurva penawaran jangka pendek perusahaan adalah $q_s(P)$ dari $P = MC$ untuk $P \\ge \\min AVC$.</li>
          </ol>
        `,
        quiz: {
          prompt: 'Jika $P = 30$, $Q^* = 100$, dan $TC(100) = 2050$, berapakah profit perusahaan?',
          options: ['$550$', '$950$', '$1000$', '$2050$'],
          answer: 1,
          explanation: '$TR = 30 \\times 100 = 3000$, maka $\\pi = 3000 - 2050 = 950$.'
        },
        showRelatedQuestions: true
      }
    ]
  },
  {
    id: 'ch-11',
    chapterId: 'mik-bab-11',
    badge: 'BAB 11 • 4 LANGKAH',
    title: 'Bab 11: Keseimbangan Parsial Kompetitif',
    subtitle: 'Agregasi Penawaran → Jangka Panjang (π = 0) → Kurva LRS → Klinik Esai Bab 11',
    steps: [
      {
        id: 'b11-s1',
        label: 'A. Agregasi Supply',
        title: 'Langkah A: Menurunkan Kurva Penawaran Industri',
        graph: 'none',
        summaryHtml: `
          <p>Jika sebuah industri kompetitif terdiri dari $n$ perusahaan identik:</p>
          <ol>
            <li>Dari $TC(q)$, cari $MC(q)$, lalu set $P = MC(q)$ dan nyatakan $q_s$ dalam $P$.</li>
            <li>Kalikan dengan jumlah perusahaan $n$: $$Q_S(P) = n \\cdot q_s(P)$$</li>
          </ol>
          <p><strong>Contoh:</strong> $TC = 500 + 20q + q^2 \\Rightarrow MC = 20 + 2q = P \\Rightarrow q_s = 0{,}5P - 10$. Dengan $n = 50$, maka $Q_S = 25P - 500$.</p>
        `,
        quiz: {
          prompt: 'Jika penawaran 1 perusahaan adalah $q_s = 0{,}5P - 10$ dan ada $50$ perusahaan identik, berapakah penawaran industri $Q_S$ saat $P = 60$?',
          options: ['$20$', '$500$', '$1000$', '$1500$'],
          answer: 2,
          explanation: '$q_s(60) = 0{,}5(60) - 10 = 20$, maka $Q_S = 50 \\times 20 = 1000$.'
        }
      },
      {
        id: 'b11-s2',
        label: 'B. Jangka Panjang',
        title: 'Langkah B: Keseimbangan Jangka Panjang (Free Entry)',
        graph: 'none',
        summaryHtml: `
          <p>Dalam jangka panjang, perusahaan bebas masuk dan keluar industri (<em>free entry &amp; exit</em>):</p>
          <ul>
            <li>Jika $\\pi > 0$ → perusahaan baru masuk → $Q_S$ geser kanan → $P$ turun hingga $\\pi = 0$.</li>
            <li>Jika $\\pi < 0$ → perusahaan keluar → $Q_S$ geser kiri → $P$ naik hingga $\\pi = 0$.</li>
            <li><strong>Keseimbangan Jangka Panjang:</strong> $P = LMC = \\min LAC$ dan $\\pi = 0$.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Dalam keseimbangan jangka panjang pasar persaingan sempurna, setiap perusahaan memperoleh:',
          options: ['Laba ekonomi positif', 'Laba ekonomi nol ($P = \\min LAC$)', 'Kerugian sebesar $FC$', 'Harga di atas $MC$'],
          answer: 1,
          explanation: 'Free entry & exit mendorong harga ke titik minimum $LAC$ sehingga laba ekonomi = 0.'
        }
      },
      {
        id: 'b11-s3',
        label: 'C. Kurva LRS',
        title: 'Langkah C: Penurunan Kurva LRS (Increasing Cost)',
        graph: 'lrs',
        summaryHtml: `
          <p>Geser slider <strong>Permintaan Industri ($D$)</strong> di atas. Bentuk kurva Penawaran Jangka Panjang ($LRS$) bergantung pada harga input:</p>
          <ul>
            <li><strong>Constant Cost Industry:</strong> Harga input tetap → $LRS$ <strong>horizontal</strong>.</li>
            <li><strong>Increasing Cost Industry:</strong> Ekspansi industri menaikkan harga input → $LAC$ bergeser naik → $P$ jangka panjang lebih tinggi → $LRS$ <strong>miring ke atas (positif)</strong>.</li>
            <li><strong>Decreasing Cost Industry:</strong> Ekspansi menurunkan harga input → $LRS$ <strong>miring ke bawah (negatif)</strong>.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Mengapa kurva $LRS$ pada Increasing Cost Industry miring ke atas?',
          options: [
            'Karena pajak pemerintah naik',
            'Karena ekspansi industri menaikkan harga input sehingga $\\min LAC$ meningkat',
            'Karena perusahaan menjadi monopoli',
            'Karena permintaan turun'
          ],
          answer: 1,
          explanation: 'Masuknya perusahaan baru meningkatkan permintaan faktor produksi, menaikkan harga input & kurva $LAC$.'
        }
      },
      {
        id: 'b11-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 11',
        graph: 'none',
        summaryHtml: `
          <p><strong>Checklist Wajib Esai Bab 11:</strong></p>
          <ol>
            <li>Agregasi $n$ perusahaan: cari $q_s$ dari $P = MC$, lalu kalikan $n$.</li>
            <li>Fungsi permintaan linear dari 2 titik: cari slope $b = \\Delta Q / \\Delta P$, lalu substitusi ke $Q = a + bP$.</li>
            <li>Penjelasan $LRS$ Increasing Cost: mulai dari keseimbangan awal → $D$ naik → $\\pi > 0$ → entry → harga input & $LAC$ naik → keseimbangan baru di $P$ lebih tinggi → hubungkan titik awal & akhir = $LRS$.</li>
          </ol>
        `,
        quiz: {
          prompt: 'Saat harga Rp15.000 permintaan $4.000$ unit; setiap kenaikan harga Rp1.000 permintaan turun $500$ unit. Slope $\\Delta Q / \\Delta P$ adalah:',
          options: ['$-0{,}5$', '$-2$', '$-500$', '$+0{,}5$'],
          answer: 0,
          explanation: '$\\Delta Q / \\Delta P = -500 / 1000 = -0{,}5$, sehingga $Q_d = 11.500 - 0{,}5P$.'
        },
        showRelatedQuestions: true
      }
    ]
  },
  {
    id: 'ch-12',
    chapterId: 'mik-bab-12',
    badge: 'BAB 12 • 4 LANGKAH',
    title: 'Bab 12: Aplikasi Pasar Kompetitif',
    subtitle: 'Surplus CS & PS → Pajak Spesifik → Deadweight Loss → Klinik Esai Bab 12',
    steps: [
      {
        id: 'b12-s1',
        label: 'A. Surplus CS & PS',
        title: 'Langkah A: Surplus Konsumen (CS) & Produsen (PS)',
        graph: 'none',
        summaryHtml: `
          <p>Kesejahteraan total pasar diukur dari penjumlahan dua segitiga di grafik $D$–$S$:</p>
          <ul>
            <li><strong>Surplus Konsumen ($CS$):</strong> Area di bawah kurva $D$ dan di atas harga $P^*$: $$CS = \\frac{1}{2} (P_{\\max} - P^*) \\cdot Q^*$$</li>
            <li><strong>Surplus Produsen ($PS$):</strong> Area di atas kurva $S$ dan di bawah harga $P^*$: $$PS = \\frac{1}{2} (P^* - P_{\\min}) \\cdot Q^*$$</li>
          </ul>
        `,
        quiz: {
          prompt: 'Diketahui $Q_d = 1000 - 5P$ dan $Q_s = 4P - 80$. Berapakah harga keseimbangan $P^*$ dan $Q^*$?',
          options: ['$P^* = 100,\\; Q^* = 500$', '$P^* = 120,\\; Q^* = 400$', '$P^* = 80,\\; Q^* = 600$', '$P^* = 150,\\; Q^* = 250$'],
          answer: 1,
          explanation: '$1000 - 5P = 4P - 80 \\Rightarrow 9P = 1080 \\Rightarrow P^* = 120$, lalu $Q^* = 1000 - 5(120) = 400$.'
        }
      },
      {
        id: 'b12-s2',
        label: 'B. Pajak Spesifik',
        title: 'Langkah B: Pajak Spesifik (t) & Tax Incidence',
        graph: 'none',
        summaryHtml: `
          <p>Pajak spesifik sebesar $t$ per unit menciptakan jarak antara harga pembeli ($P_b$) dan harga penjual ($P_s$):</p>
          <ul>
            <li><strong>Hubungan Harga:</strong> $P_b - P_s = t \\Rightarrow P_s = P_b - t$.</li>
            <li><strong>Cara Hitung:</strong> Substitusi $P_s = P_b - t$ ke fungsi $Q_s$, lalu set $Q_d(P_b) = Q_s(P_b - t)$ untuk mendapat $P_b, P_s, Q_t$.</li>
            <li><strong>Beban Pajak (Tax Incidence):</strong> Pihak yang lebih <strong>inelastis</strong> menanggung beban pajak lebih besar!</li>
          </ul>
        `,
        quiz: {
          prompt: 'Jika permintaan jauh lebih inelastis dibanding penawaran, maka sebagian besar beban pajak spesifik ditanggung oleh:',
          options: ['Produsen', 'Konsumen', 'Pemerintah', 'Sama rata 50:50'],
          answer: 1,
          explanation: 'Pihak yang kurang responsif terhadap harga (lebih inelastis) menanggung porsi beban pajak lebih besar.'
        }
      },
      {
        id: 'b12-s3',
        label: 'C. Deadweight Loss',
        title: 'Langkah C: Deadweight Loss (DWL) Pajak',
        graph: 'tax',
        summaryHtml: `
          <p>Geser slider <strong>Pajak Spesifik ($t$)</strong> di atas dan amati segitiga merah <strong>DWL</strong>:</p>
          <ul>
            <li><strong>Penerimaan Pajak:</strong> $T = t \\cdot Q_t$.</li>
            <li><strong>Deadweight Loss (DWL):</strong> Surplus yang hilang karena transaksi berkurang dari $Q^*$ ke $Q_t$: $$DWL = \\frac{1}{2} \\cdot t \\cdot (Q^* - Q_t)$$</li>
          </ul>
        `,
        quiz: {
          prompt: 'Jika pajak $t = 9$ menurunkan kuantitas dari $Q^* = 400$ menjadi $Q_t = 380$, berapakah $DWL$-nya?',
          options: ['$45$', '$90$', '$180$', '$360$'],
          answer: 1,
          explanation: '$DWL = \\frac{1}{2} \\times 9 \\times (400 - 380) = \\frac{1}{2} \\times 9 \\times 20 = 90$.'
        }
      },
      {
        id: 'b12-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 12',
        graph: 'none',
        summaryHtml: `
          <p>Kamu sudah menguasai seluruh inti Bab 12: $CS$, $PS$, pajak spesifik ($P_b - P_s = t$), tax incidence, dan $DWL$.</p>
          <p>Uji pemahamanmu pada seluruh soal asli Bab 12 di bawah ini!</p>
        `,
        quiz: {
          prompt: 'Kebijakan harga maksimum (price ceiling) yang efektif (di bawah $P^*$) akan menyebabkan:',
          options: ['Excess supply (surplus)', 'Excess demand (shortage)', 'Keseimbangan tetap', 'Pajak naik'],
          answer: 1,
          explanation: 'Harga dipaksa lebih rendah dari $P^*$ sehingga $Q_d > Q_s$ (terjadi kelangkaan / shortage).'
        },
        showRelatedQuestions: true
      }
    ]
  },
  {
    id: 'ch-13',
    chapterId: 'mik-bab-13',
    badge: 'BAB 13 • 4 LANGKAH',
    title: 'Bab 13: Monopoli',
    subtitle: 'Trik MR → MR = MC & DWL → Diskriminasi 2 Pasar → Klinik Esai Bab 13',
    steps: [
      {
        id: 'b13-s1',
        label: 'A. Trik MR & MC',
        title: 'Langkah A: Kurva MR (2× Lebih Curam) & Syarat MR = MC',
        graph: 'none',
        summaryHtml: `
          <p>Monopolis menghadapi kurva permintaan pasar $P = a - bQ$:</p>
          <ul>
            <li><strong>Trik Cepat $MR$:</strong> Karena $TR = aQ - bQ^2$, maka <strong>$MR = a - 2bQ$</strong> (intersep sama, slope 2× lipat!).</li>
            <li><strong>Langkah Optimal:</strong>
              <ol>
                <li>Set <strong>$MR = MC$</strong> → dapat $Q_M$.</li>
                <li>Masukkan $Q_M$ ke kurva <strong>Permintaan $P(Q)$</strong> → dapat $P_M$.</li>
                <li>Hitung profit: $\\pi_M = P_M Q_M - TC(Q_M)$.</li>
              </ol>
            </li>
          </ul>
        `,
        quiz: {
          prompt: 'Monopolis menghadapi $P = 50 - Q$ dengan $MC = 10$. Berapakah $Q_M$ dan $P_M$?',
          options: ['$Q_M = 40,\\; P_M = 10$', '$Q_M = 20,\\; P_M = 30$', '$Q_M = 25,\\; P_M = 25$', '$Q_M = 30,\\; P_M = 20$'],
          answer: 1,
          explanation: '$MR = 50 - 2Q = 10 \\Rightarrow Q_M = 20$, lalu $P_M = 50 - 20 = 30$.'
        }
      },
      {
        id: 'b13-s2',
        label: 'B. Grafik & DWL',
        title: 'Langkah B: Profit Monopoli & Deadweight Loss',
        graph: 'monopoly',
        summaryHtml: `
          <p>Geser slider <strong>Biaya Marginal ($MC$)</strong> di atas:</p>
          <ul>
            <li>Monopolis memproduksi lebih sedikit ($Q_M < Q_C$) dan menjual lebih mahal ($P_M > MC$) dibanding pasar kompetitif.</li>
            <li><strong>DWL Monopoli (Segitiga Merah):</strong> $$DWL = \\frac{1}{2} (P_M - MC(Q_M))(Q_C - Q_M)$$ dengan $Q_C$ dicari dari $P = MC$.</li>
          </ul>
        `,
        quiz: {
          prompt: 'Dari soal sebelumnya ($P = 50 - Q$, $MC = 10$, $Q_M = 20$, $P_M = 30$, $Q_C = 40$), berapakah DWL Monopoli?',
          options: ['$100$', '$200$', '$400$', '$800$'],
          answer: 1,
          explanation: '$DWL = \\frac{1}{2} (30 - 10)(40 - 20) = \\frac{1}{2} \\times 20 \\times 20 = 200$.'
        }
      },
      {
        id: 'b13-s3',
        label: 'C. Diskriminasi & Lerner',
        title: 'Langkah C: Indeks Lerner & Diskriminasi Harga 2 Pasar',
        graph: 'none',
        summaryHtml: `
          <p>Dua rumus esai wajib Bab 13:</p>
          <ul>
            <li><strong>Indeks Lerner:</strong> $L = \\frac{P - MC}{P} = -\\frac{1}{e_Q}$. Monopolis selalu beroperasi di daerah <strong>elastis ($|e_Q| > 1$)</strong>.</li>
            <li><strong>Diskriminasi Harga Derajat 3 (2 Pasar):</strong>
              <br/>Ubah $Q_1(P_1)$ &amp; $Q_2(P_2)$ ke invers $P_1(Q_1)$ &amp; $P_2(Q_2)$, cari $MR_1$ &amp; $MR_2$, lalu set:
              $$MR_1 = MC \\quad \\text{dan} \\quad MR_2 = MC$$
              Pasar yang lebih inelastis selalu dikenakan harga lebih tinggi!</li>
          </ul>
        `,
        quiz: {
          prompt: 'Pada diskriminasi harga derajat 3 dengan 2 pasar terpisah, syarat maksimisasi profit adalah:',
          options: ['$P_1 = P_2 = MC$', '$MR_1 = MR_2 = MC$', '$Q_1 = Q_2$', '$P_1 = MR_2$'],
          answer: 1,
          explanation: 'Monopolis menyamakan penerimaan marginal tiap segmen dengan biaya marginal: $MR_1 = MR_2 = MC$.'
        }
      },
      {
        id: 'b13-s4',
        label: 'D. Esai & Latihan',
        title: 'Langkah D: Klinik Hitungan Esai & Soal Bab 13',
        graph: 'none',
        summaryHtml: `
          <p><strong>Checklist Wajib Esai Bab 13:</strong></p>
          <ol>
            <li>Jika fungsi permintaan ditulis $Q = c - dP$, balikkan dulu ke $P = \\frac{c}{d} - \\frac{1}{d}Q$ sebelum mencari $MR$.</li>
            <li>Jika $TC$ kuadratik (misal $TC = 60 + 70Q + 5Q^2$), turunkan dulu $MC = 70 + 10Q$, lalu set $MR = MC$.</li>
            <li>Untuk 2 pasar, kerjakan terpisah $MR_1 = MC$ dan $MR_2 = MC$, lalu jumlahkan profit totalnya.</li>
          </ol>
        `,
        quiz: {
          prompt: 'Monopolis menghadapi $P = 190 - 5Q$ dan $TC = 60 + 70Q + 5Q^2$. Output optimal $Q_M$ adalah:',
          options: ['$Q_M = 4$', '$Q_M = 6$', '$Q_M = 8$', '$Q_M = 12$'],
          answer: 1,
          explanation: '$MR = 190 - 10Q$ dan $MC = 70 + 10Q$. Set $MR = MC \\Rightarrow 20Q = 120 \\Rightarrow Q_M = 6$.'
        },
        showRelatedQuestions: true
      }
    ]
  }
];

function getEl<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing lab element: #${id}`);
  return el as unknown as T;
}

function renderMathSafe(el: HTMLElement): void {
  const w = window as unknown as {
    renderMathInElement?: (elem: HTMLElement, opts: Record<string, unknown>) => void;
  };
  if (typeof w.renderMathInElement === 'function') {
    w.renderMathInElement(el, {
      delimiters: [
        { left: '$$', right: '$$', display: true },
        { left: '$', right: '$', display: false }
      ],
      throwOnError: false
    });
  }
}

function loadMikroProgress(): MikroCourseProgress {
  try {
    const raw = localStorage.getItem(MIKRO_COURSE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<MikroCourseProgress>;
      return {
        completedSteps: Array.isArray(p.completedSteps) ? p.completedSteps : [],
        correctSteps: Array.isArray(p.correctSteps) ? p.correctSteps : [],
        lastChapterId: typeof p.lastChapterId === 'string' ? p.lastChapterId : null,
        startedAt: typeof p.startedAt === 'number' ? p.startedAt : Date.now(),
        activeSec: typeof p.activeSec === 'number' ? p.activeSec : 0,
        relatedAnswers: p.relatedAnswers && typeof p.relatedAnswers === 'object' ? p.relatedAnswers : {}
      };
    }
  } catch {
    // ignore
  }
  return { completedSteps: [], correctSteps: [], lastChapterId: null, startedAt: Date.now(), activeSec: 0, relatedAnswers: {} };
}

function saveMikroProgress(p: MikroCourseProgress): void {
  try {
    localStorage.setItem(MIKRO_COURSE_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export function updateMikroCourseLandingBadge(): void {
  const badge = document.getElementById('lab-mikro-landing-progress');
  if (!badge) return;
  const p = loadMikroProgress();
  const totalSteps = MIKRO_CHAPTERS.reduce((s, c) => s + c.steps.length, 0);
  const done = p.completedSteps.length;
  if (done > 0) {
    badge.textContent = `⏳ ${done}/${totalSteps} langkah selesai • Pilih Bab & lanjutkan belajar`;
  } else {
    badge.textContent = `6 Bab Step-by-Step (24 Langkah) • Grafik Live & 104 Soal Terkait`;
  }
}

let progress: MikroCourseProgress = loadMikroProgress();
let activeChapterIdx: number | null = null;
let activeStepIdx = 0;
let stepQuizPool: Question[] = [];
let stepStartedAt = Date.now();
let s1 = 0;
let cachedMikroQuestions: Question[] | null = null;
const relatedIndexMap: Record<string, number> = {};

async function ensureMikroUasBank(): Promise<Question[]> {
  if (cachedMikroQuestions) return cachedMikroQuestions;
  try {
    const res = await fetch('./data/mikro1-uas.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const bank = (await res.json()) as QuestionBank;
    cachedMikroQuestions = bank.questions || [];
    return cachedMikroQuestions;
  } catch {
    return [];
  }
}

async function renderRelatedQuestions(chapterId: string): Promise<void> {
  const allQs = await ensureMikroUasBank();
  const relQs = allQs.filter((q) => q.chapterId === chapterId);
  const card = getEl('lab-related-card');
  if (!relQs.length) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');

  if (!progress.relatedAnswers[chapterId]) {
    progress.relatedAnswers[chapterId] = {};
  }
  const pageAns = progress.relatedAnswers[chapterId];

  const updateRelatedStats = (): void => {
    const total = relQs.length;
    let answered = 0;
    let correct = 0;
    relQs.forEach((q) => {
      if (typeof pageAns[q.id] === 'boolean') {
        answered++;
        if (pageAns[q.id]) correct++;
      }
    });
    const wrong = answered - correct;
    const pct = total ? Math.round((answered / total) * 100) : 0;
    const acc = answered ? Math.round((correct / answered) * 100) : 0;
    getEl('lab-related-bar').style.width = `${pct}%`;
    getEl('lab-related-stats').innerHTML = `
      <span class="session-chip">📋 ${answered}/${total} terjawab</span>
      <span class="session-chip">✅ ${correct} benar</span>
      <span class="session-chip muted">❌ ${wrong} salah</span>
      <span class="session-chip">🎯 Akurasi ${acc}%</span>
    `;
  };

  const listEl = getEl('lab-related-list');
  const letters = ['A', 'B', 'C', 'D', 'E'];
  let curIdx = relatedIndexMap[chapterId] ?? 0;
  if (curIdx < 0 || curIdx >= relQs.length) curIdx = 0;

  const renderSingleRelated = (): void => {
    relatedIndexMap[chapterId] = curIdx;
    const q = relQs[curIdx];
    listEl.innerHTML = '';

    const navBar = document.createElement('div');
    navBar.className = 'lab-rel-nav';
    navBar.innerHTML = `
      <button type="button" class="btn-collapse-fb" id="btn-rel-prev" ${curIdx === 0 ? 'disabled' : ''}>Prev</button>
      <span class="lab-rel-counter">Soal ${curIdx + 1} / ${relQs.length}</span>
      <button type="button" class="btn-collapse-fb" id="btn-rel-next" ${curIdx >= relQs.length - 1 ? 'disabled' : ''}>Next</button>
    `;
    listEl.appendChild(navBar);

    const item = document.createElement('div');
    item.className = 'lab-rel-item';
    const prevResult = pageAns[q.id];
    if (prevResult === true) item.classList.add('is-correct');
    else if (prevResult === false) item.classList.add('is-wrong');

    const head = document.createElement('div');
    head.className = 'lab-rel-head';
    head.innerHTML = `
      <span class="pill pill-code">#${q.id.toUpperCase()}</span>
      <span class="lab-rel-status">${
        prevResult === true ? '✅ Benar' : prevResult === false ? '❌ Salah' : 'Belum dijawab'
      }</span>
    `;
    item.appendChild(head);

    if (q.context) {
      const ctx = document.createElement('div');
      ctx.className = 'q-context-box';
      ctx.style.marginBottom = '6px';
      ctx.textContent = q.context;
      item.appendChild(ctx);
    }

    const promptEl = document.createElement('div');
    promptEl.className = 'lab-rel-prompt';
    promptEl.textContent = `${curIdx + 1}. ${q.prompt}`;
    item.appendChild(promptEl);

    const optsWrap = document.createElement('div');
    optsWrap.className = 'lab-rel-opts';
    const fbEl = document.createElement('div');
    fbEl.className = 'lab-drill-feedback hidden';

    const finishAns = (isCorrect: boolean): void => {
      pageAns[q.id] = isCorrect;
      saveMikroProgress(progress);
      recordAttempt(loadStore(), 'mikro1-uas', q.id, isCorrect);

      if (isCorrect) sound.playCorrect();
      else sound.playWrong();

      item.classList.remove('is-correct', 'is-wrong');
      item.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
      head.querySelector('.lab-rel-status')!.textContent = isCorrect ? '✅ Benar' : '❌ Salah';
      fbEl.textContent = `${isCorrect ? '✅ Benar! ' : '❌ Kurang tepat. '}${q.explanation || ''}`;
      fbEl.className = `lab-drill-feedback ${isCorrect ? 'ok' : 'err'}`;
      renderMathSafe(fbEl);
      updateRelatedStats();
    };

    if (q.type === 'true_false') {
      [
        { label: 'BENAR', val: true },
        { label: 'SALAH', val: false }
      ].forEach((opt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lab-rel-opt-btn';
        b.textContent = opt.label;
        if (typeof prevResult === 'boolean') {
          b.disabled = true;
          if (opt.val === q.answer) b.classList.add('correct');
        }
        b.addEventListener('click', () => {
          optsWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
            btn.disabled = true;
          });
          const ok = opt.val === q.answer;
          b.classList.add(ok ? 'correct' : 'wrong');
          if (!ok) {
            optsWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => {
              if ((btn.textContent === 'BENAR') === q.answer) btn.classList.add('correct');
            });
          }
          finishAns(ok);
        });
        optsWrap.appendChild(b);
      });
    } else if (q.type === 'single_choice') {
      q.options.forEach((optText, oIdx) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'lab-rel-opt-btn';
        b.innerHTML = `<strong>${letters[oIdx] || oIdx + 1}.</strong> ${optText}`;
        if (typeof prevResult === 'boolean') {
          b.disabled = true;
          if (oIdx === q.answer) b.classList.add('correct');
        }
        b.addEventListener('click', () => {
          optsWrap.querySelectorAll<HTMLButtonElement>('button').forEach((btn, bi) => {
            btn.disabled = true;
            if (bi === q.answer) btn.classList.add('correct');
          });
          const ok = oIdx === q.answer;
          if (!ok) b.classList.add('wrong');
          finishAns(ok);
        });
        optsWrap.appendChild(b);
      });
    } else if (q.type === 'essay') {
      const revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'btn-3d btn-outline btn-sm';
      revealBtn.textContent = '📖 Lihat Pembahasan & Kunci Hitungan';
      const selfWrap = document.createElement('div');
      selfWrap.className = 'hidden';
      selfWrap.style.display = 'flex';
      selfWrap.style.gap = '8px';
      selfWrap.style.marginTop = '8px';

      const okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'btn-3d btn-green btn-sm';
      okBtn.style.flex = '1';
      okBtn.textContent = '✅ Jawaban Saya Benar';
      okBtn.addEventListener('click', () => {
        okBtn.disabled = true;
        noBtn.disabled = true;
        finishAns(true);
      });

      const noBtn = document.createElement('button');
      noBtn.type = 'button';
      noBtn.className = 'btn-3d btn-red btn-sm';
      noBtn.style.flex = '1';
      noBtn.textContent = '❌ Masih Salah';
      noBtn.addEventListener('click', () => {
        okBtn.disabled = true;
        noBtn.disabled = true;
        finishAns(false);
      });

      selfWrap.appendChild(okBtn);
      selfWrap.appendChild(noBtn);

      revealBtn.addEventListener('click', () => {
        sound.playClick();
        revealBtn.classList.add('hidden');
        fbEl.textContent = `${q.sampleAnswer ? `Ringkasan: ${q.sampleAnswer}\n\n` : ''}${q.explanation || ''}`;
        fbEl.className = 'lab-drill-feedback ok';
        selfWrap.classList.remove('hidden');
        renderMathSafe(fbEl);
      });

      optsWrap.appendChild(revealBtn);
      optsWrap.appendChild(selfWrap);
    }

    if (typeof prevResult === 'boolean' && q.explanation) {
      fbEl.textContent = `${prevResult ? '✅ Benar! ' : '❌ Kurang tepat. '}${q.explanation}`;
      fbEl.className = `lab-drill-feedback ${prevResult ? 'ok' : 'err'}`;
    }

    item.appendChild(optsWrap);
    item.appendChild(fbEl);
    listEl.appendChild(item);

    navBar.querySelector<HTMLButtonElement>('#btn-rel-prev')?.addEventListener('click', () => {
      if (curIdx > 0) {
        sound.playClick();
        curIdx--;
        renderSingleRelated();
      }
    });
    navBar.querySelector<HTMLButtonElement>('#btn-rel-next')?.addEventListener('click', () => {
      if (curIdx < relQs.length - 1) {
        sound.playClick();
        curIdx++;
        renderSingleRelated();
      }
    });

    renderMathSafe(item);
  };

  renderSingleRelated();
  updateRelatedStats();
}

// ==================== INTERACTIVE SVG GRAPH ENGINE (EXACT MATH) ====================
function renderMikroGraph(kind: MikroGraphKind): void {
  const wrap = getEl('lab-graph-wrap');
  const svg = getEl<SVGSVGElement>('lab-svg-canvas');
  const controls = getEl('lab-slider-controls');
  const badges = getEl('lab-status-badges');
  const insight = getEl('lab-live-insight');

  if (kind === 'none') {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');

  const X0 = 48;
  const X1 = 336;
  const Y0 = 208;
  const Y1 = 22;

  const makeScaler = (xMax: number, yMax: number) => ({
    tx: (x: number) => X0 + (x / xMax) * (X1 - X0),
    ty: (y: number) => Y0 - (y / yMax) * (Y0 - Y1)
  });

  const samplePath = (
    fn: (x: number) => number,
    xStart: number,
    xEnd: number,
    steps: number,
    tx: (x: number) => number,
    ty: (y: number) => number,
    yMin = 0,
    yMax = 9999
  ): string => {
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = xStart + ((xEnd - xStart) * i) / steps;
      const y = fn(x);
      if (!Number.isFinite(y) || y < yMin || y > yMax) continue;
      pts.push(`${pts.length === 0 ? 'M' : 'L'} ${tx(x).toFixed(1)} ${ty(y).toFixed(1)}`);
    }
    return pts.join(' ');
  };

  const baseAxes = (yLabel: string, xLabel: string): string => `
    <line x1="${X0}" y1="${Y1 - 4}" x2="${X0}" y2="${Y0}" stroke="#777" stroke-width="2" />
    <line x1="${X0}" y1="${Y0}" x2="${X1 + 4}" y2="${Y0}" stroke="#777" stroke-width="2" />
    <text x="16" y="116" fill="#555" font-size="11" font-weight="800" transform="rotate(-90 16 116)" text-anchor="middle">${yLabel}</text>
    <text x="192" y="232" fill="#555" font-size="11" font-weight="800" text-anchor="middle">${xLabel}</text>
  `;

  if (kind === 'prod') {
    // q(L) = 15L^2 - L^3 => AP = 15L - L^2 (max 56.25 at L=7.5), MP = 30L - 3L^2 (max 75 at L=5, 0 at L=10)
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Tenaga Kerja ($L$): <strong id="lbl-s1">${(7.5 + s1 * 1.25).toFixed(2).replace(/\.00$/, '')}</strong></label>
        <input id="inp-s1" type="range" min="-4" max="2" step="1" value="${s1}" />
      </div>
    `;
    const L = 7.5 + s1 * 1.25; // 2.5 .. 10.0, with 7.5 at s1=0 (exact MP = AP!)
    const { tx, ty } = makeScaler(11, 82);
    const apFn = (l: number) => 15 * l - l * l;
    const mpFn = (l: number) => 30 * l - 3 * l * l;
    const apVal = apFn(L);
    const mpVal = mpFn(L);
    const stage = L < 7.5 ? 'Tahap I (AP naik)' : L <= 10 ? 'Tahap II (Rasional!)' : 'Tahap III (MP < 0)';

    svg.innerHTML = `
      ${baseAxes('AP / MP', 'Tenaga Kerja (L)')}
      <path d="${samplePath(apFn, 0.5, 10.5, 40, tx, ty, 0, 82)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(mpFn, 0.5, 10, 40, tx, ty, 0, 82)}" fill="none" stroke="#58CC02" stroke-width="3" />
      <line x1="${tx(L).toFixed(1)}" y1="${Y1}" x2="${tx(L).toFixed(1)}" y2="${Y0}" stroke="#CBD5E1" stroke-dasharray="4 4" stroke-width="1.5" />
      <circle cx="${tx(L).toFixed(1)}" cy="${ty(apVal).toFixed(1)}" r="5.5" fill="#2F9E44" stroke="#FFF" stroke-width="2" />
      <circle cx="${tx(L).toFixed(1)}" cy="${ty(Math.max(0, mpVal)).toFixed(1)}" r="5.5" fill="#58CC02" stroke="#FFF" stroke-width="2" />
      <text x="${(tx(10.2) + 4).toFixed(1)}" y="${(ty(apFn(10.2)) - 6).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">AP</text>
      <text x="${(tx(9.2) - 18).toFixed(1)}" y="${(ty(mpFn(9.2)) + 14).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">MP</text>
    `;
    badges.innerHTML = `<span class="session-chip">L = ${L}</span><span class="session-chip">${stage}</span>`;
    insight.textContent =
      Math.abs(L - 7.5) < 0.01
        ? 'Titik Kritis! Di L = 7.5, kurva MP memotong AP tepat di puncak AP (MP = AP = 56.25).'
        : Math.abs(L - 10) < 0.01
          ? 'Di L = 10, MP = 0 (batas akhir Tahap II; TP mencapai maksimum).'
          : 'Geser slider L ke 7.5 untuk melihat titik potong tepat MP = AP!';
  } else if (kind === 'isoquant') {
    // Isoquant: K = 36 / L; Isocost tangent at (6, 6): K = 12 - L
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Tenaga Kerja ($L$): <strong id="lbl-s1">${6 + s1 * 1.5}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const L = 6 + s1 * 1.5; // 3, 4.5, 6, 7.5, 9
    const K = 36 / L;
    const rts = (36 / (L * L)).toFixed(2);
    const { tx, ty } = makeScaler(14, 15);
    const isoFn = (l: number) => 36 / l;
    const costFn = (l: number) => 12 - l;

    svg.innerHTML = `
      ${baseAxes('Modal (K)', 'Tenaga Kerja (L)')}
      <path d="${samplePath(isoFn, 2.5, 13, 45, tx, ty, 0, 14.5)}" fill="none" stroke="#58CC02" stroke-width="3" />
      <path d="${samplePath(costFn, 0.5, 11.5, 20, tx, ty, 0, 14.5)}" fill="none" stroke="#2F9E44" stroke-width="2.5" stroke-dasharray="6 4" />
      <circle cx="${tx(L).toFixed(1)}" cy="${ty(K).toFixed(1)}" r="6" fill="#1E293B" stroke="#FFF" stroke-width="2" />
      <text x="${tx(11.4).toFixed(1)}" y="${(ty(isoFn(11.4)) - 8).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">Isoquant</text>
      <text x="${(tx(10.6) - 6).toFixed(1)}" y="${(ty(costFn(10.6)) + 14).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">Isocost</text>
    `;
    badges.innerHTML = `<span class="session-chip">RTS = ${rts}</span><span class="session-chip">${s1 === 0 ? 'Biaya Minimum (RTS = 1)' : 'Belum Optimal'}</span>`;
    insight.textContent =
      s1 === 0
        ? 'Titik singgung tepat di (L=6, K=6): RTS = MP_L/MP_K = w/v = 1 → biaya minimum!'
        : s1 > 0
          ? 'Terlalu banyak L → RTS menurun, lebih murah substitusi ke K.'
          : 'Terlalu banyak K → RTS tinggi, lebih murah substitusi ke L.';
  } else if (kind === 'cost') {
    // TC = FC + 4Q + 0.5Q^2 => MC = 4 + Q, AVC = 4 + 0.5Q, AC = FC/Q + 4 + 0.5Q
    // Min AC at Q* = sqrt(2*FC), where MC(Q*) = AC(Q*)!
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Biaya Tetap ($FC$): <strong id="lbl-s1">${32 + s1 * 10}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const FC = 32 + s1 * 10; // 12, 22, 32, 42, 52
    const qMin = Math.sqrt(2 * FC);
    const mcFn = (q: number) => 4 + q;
    const avcFn = (q: number) => 4 + 0.5 * q;
    const acFn = (q: number) => FC / q + 4 + 0.5 * q;
    const { tx, ty } = makeScaler(16, 22);

    svg.innerHTML = `
      ${baseAxes('Biaya / Unit', 'Output (Q)')}
      <path d="${samplePath(mcFn, 0, 15.5, 30, tx, ty, 0, 21.5)}" fill="none" stroke="#58CC02" stroke-width="3" />
      <path d="${samplePath(acFn, 1.5, 15.5, 45, tx, ty, 0, 21.5)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(avcFn, 0, 15.5, 30, tx, ty, 0, 21.5)}" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="5 4" />
      <circle cx="${tx(qMin).toFixed(1)}" cy="${ty(mcFn(qMin)).toFixed(1)}" r="5.5" fill="#1E293B" stroke="#FFF" stroke-width="2" />
      <text x="${(tx(14.5) - 18).toFixed(1)}" y="${(ty(mcFn(14.5)) - 6).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">MC</text>
      <text x="${(tx(15.2) - 14).toFixed(1)}" y="${(ty(acFn(15.2)) - 8).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">AC</text>
      <text x="${(tx(15.2) - 22).toFixed(1)}" y="${(ty(avcFn(15.2)) + 14).toFixed(1)}" fill="#64748B" font-size="11" font-weight="900">AVC</text>
    `;
    badges.innerHTML = `<span class="session-chip">MC: Tetap!</span><span class="session-chip">min AC di Q = ${qMin.toFixed(1)}</span>`;
    insight.textContent =
      'Perhatikan titik hitam: berapapun nilai FC, kurva MC SELALU memotong AC tepat di titik minimumnya (MC = AC), dan MC/AVC tidak pernah bergeser!';
  } else if (kind === 'profit') {
    // TC = 32 + 4Q + 0.5Q^2 => MC = 4 + Q, min AC = 12 (Q=8), min AVC = 4
    const prices = [2, 8, 12, 16, 20];
    const P = prices[s1 + 2];
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Harga Pasar ($P$): <strong id="lbl-s1">${P}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const mcFn = (q: number) => 4 + q;
    const acFn = (q: number) => 32 / q + 4 + 0.5 * q;
    const avcFn = (q: number) => 4 + 0.5 * q;
    const { tx, ty } = makeScaler(18, 23);
    const isShutdown = P < 4;
    const qOpt = isShutdown ? 0 : P - 4;
    const status = P > 12 ? 'Laba (π > 0)' : P === 12 ? 'Breakeven (π = 0)' : P >= 4 ? 'Rugi, Tetap Produksi' : 'SHUTDOWN (Q = 0)!';
    const pColor = P >= 12 ? '#58CC02' : P >= 4 ? '#D97706' : '#FF4B4B';

    svg.innerHTML = `
      ${baseAxes('Harga / Biaya', 'Output (Q)')}
      <path d="${samplePath(mcFn, 0, 17, 30, tx, ty, 0, 22.5)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(acFn, 2, 17, 45, tx, ty, 0, 22.5)}" fill="none" stroke="#64748B" stroke-width="2.5" />
      <path d="${samplePath(avcFn, 0, 17, 30, tx, ty, 0, 22.5)}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 4" />
      <line x1="${X0}" y1="${ty(P).toFixed(1)}" x2="${X1}" y2="${ty(P).toFixed(1)}" stroke="${pColor}" stroke-width="2.6" />
      <circle cx="${tx(qOpt).toFixed(1)}" cy="${ty(P).toFixed(1)}" r="6" fill="${pColor}" stroke="#FFF" stroke-width="2" />
      <text x="${(tx(16.2) - 18).toFixed(1)}" y="${(ty(mcFn(16.2)) - 6).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">MC</text>
      <text x="${(tx(16.8) - 14).toFixed(1)}" y="${(ty(acFn(16.8)) - 8).toFixed(1)}" fill="#64748B" font-size="11" font-weight="800">AC</text>
      <text x="${(tx(16.8) - 22).toFixed(1)}" y="${(ty(avcFn(16.8)) + 14).toFixed(1)}" fill="#94A3B8" font-size="11" font-weight="800">AVC</text>
      <text x="${X0 + 8}" y="${(ty(P) - 6).toFixed(1)}" fill="${pColor}" font-size="11" font-weight="900">P = ${P}</text>
    `;
    badges.innerHTML = `<span class="session-chip">${status}</span><span class="session-chip">Q* = ${qOpt}</span>`;
    insight.textContent =
      isShutdown
        ? 'Harga P = 2 di bawah min AVC (4) → Shutdown (Q* = 0) agar rugi tidak melebihi FC.'
        : P === 12
          ? 'Titik Breakeven (P = min AC = 12 di Q* = 8): laba ekonomi nol.'
          : P > 12
            ? `P = ${P} > AC di titik P = MC (Q* = ${qOpt}) → perusahaan meraih laba positif!`
            : `P = ${P} di antara min AVC (4) dan min AC (12): rugi, tapi tetap produksi di Q* = ${qOpt}.`;
  } else if (kind === 'lrs') {
    // LRS: P = 6 + 0.4Q; D: P = (20 + s1*2.4) - 0.8Q; exact eq Q* = (14 + s1*2.4)/1.2
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Permintaan Industri ($D$): <strong id="lbl-s1">${s1 >= 0 ? `+${s1}` : s1}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const dInt = 20 + s1 * 2.4;
    const qEq = (dInt - 6) / 1.2;
    const pEq = 6 + 0.4 * qEq;
    const lrsFn = (q: number) => 6 + 0.4 * q;
    const dFn = (q: number) => dInt - 0.8 * q;
    const srsFn = (q: number) => pEq + 1.2 * (q - qEq);
    const { tx, ty } = makeScaler(24, 24);

    svg.innerHTML = `
      ${baseAxes('Harga (P)', 'Output Industri (Q)')}
      <path d="${samplePath(lrsFn, 1, 22, 20, tx, ty, 0, 23)}" fill="none" stroke="#58CC02" stroke-width="3" />
      <path d="${samplePath(dFn, 1, 23, 25, tx, ty, 0.5, 23)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(srsFn, Math.max(0.5, qEq - 6), Math.min(23, qEq + 6), 20, tx, ty, 0.5, 23)}" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 4" />
      <circle cx="${tx(qEq).toFixed(1)}" cy="${ty(pEq).toFixed(1)}" r="6" fill="#1E293B" stroke="#FFF" stroke-width="2" />
      <text x="${(tx(21.5) - 18).toFixed(1)}" y="${(ty(lrsFn(21.5)) - 8).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">LRS</text>
      <text x="${tx(Math.min(22, (dInt - 2) / 0.8)).toFixed(1)}" y="${(ty(2) - 8).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="${(tx(Math.min(22, qEq + 4.5)) + 4).toFixed(1)}" y="${(ty(Math.min(22, srsFn(qEq + 4.5))) + 4).toFixed(1)}" fill="#64748B" font-size="10" font-weight="800">SRS</text>
    `;
    badges.innerHTML = `<span class="session-chip">Increasing Cost</span><span class="session-chip">Q* = ${qEq.toFixed(1)}, P* = ${pEq.toFixed(1)}</span>`;
    insight.textContent =
      s1 > 0
        ? 'Permintaan naik → SRS bergeser kanan saat perusahaan baru masuk → keseimbangan baru tetap di kurva LRS pada P lebih tinggi!'
        : 'Pada Increasing Cost Industry, kurva LRS menghubungkan seluruh titik keseimbangan jangka panjang dan miring ke atas.';
  } else if (kind === 'tax') {
    // D: P = 24 - Q; S: P = 4 + Q => Q*=10, P*=14; S+t: P = 4 + t + Q => Qt = 10 - t/2, Pb = 14 + t/2, Ps = 14 - t/2
    const t = (s1 + 2) * 2; // 0, 2, 4, 6, 8
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Pajak Spesifik ($t$): <strong id="lbl-s1">${t}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const q0 = 10;
    const p0 = 14;
    const qt = 10 - t / 2;
    const pb = 14 + t / 2;
    const ps = 14 - t / 2;
    const dwl = (0.5 * t * (q0 - qt)).toFixed(1);
    const dFn = (q: number) => 24 - q;
    const sFn = (q: number) => 4 + q;
    const stFn = (q: number) => 4 + t + q;
    const { tx, ty } = makeScaler(22, 26);

    svg.innerHTML = `
      ${baseAxes('Harga (P)', 'Kuantitas (Q)')}
      <path d="${samplePath(dFn, 1, 21, 20, tx, ty, 0, 25)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(sFn, 0, 20, 20, tx, ty, 0, 25)}" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="5 4" />
      ${t > 0 ? `<path d="${samplePath(stFn, 0, 20 - t, 20, tx, ty, 0, 25)}" fill="none" stroke="#58CC02" stroke-width="3" />` : ''}
      ${t > 0 ? `<polygon points="${tx(qt).toFixed(1)},${ty(pb).toFixed(1)} ${tx(q0).toFixed(1)},${ty(p0).toFixed(1)} ${tx(qt).toFixed(1)},${ty(ps).toFixed(1)}" fill="#FF4B4B" fill-opacity="0.35" stroke="#FF4B4B" stroke-width="1.5" />` : ''}
      <circle cx="${tx(q0).toFixed(1)}" cy="${ty(p0).toFixed(1)}" r="4.5" fill="#64748B" />
      ${t > 0 ? `<circle cx="${tx(qt).toFixed(1)}" cy="${ty(pb).toFixed(1)}" r="5.5" fill="#58CC02" stroke="#FFF" stroke-width="1.5" />` : ''}
      <text x="${(tx(20) - 6).toFixed(1)}" y="${(ty(dFn(20)) - 8).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="${(tx(19) - 10).toFixed(1)}" y="${(ty(sFn(19)) + 14).toFixed(1)}" fill="#64748B" font-size="11" font-weight="900">S</text>
      ${t > 0 ? `<text x="${(tx(19 - t) - 16).toFixed(1)}" y="${(ty(stFn(19 - t)) - 6).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">S+t</text>` : ''}
      ${t > 0 ? `<text x="${(tx(qt) - 34).toFixed(1)}" y="${(ty(p0) + 4).toFixed(1)}" fill="#B81D1D" font-size="10" font-weight="900">DWL</text>` : ''}
    `;
    badges.innerHTML = `<span class="session-chip">Pajak t = ${t}</span><span class="session-chip">DWL = ${dwl}</span>`;
    insight.textContent =
      t === 0
        ? 'Tanpa pajak (t = 0): keseimbangan efisien di Q* = 10, P* = 14, dan DWL = 0.'
        : `Pajak t = ${t} menurunkan Q menjadi ${qt} (P_b = ${pb}, P_s = ${ps}) dan menciptakan segitiga merah DWL = ½·t·ΔQ = ${dwl}!`;
  } else if (kind === 'monopoly') {
    // D: P = 24 - Q, MR: P = 24 - 2Q, MC = c
    const c = 8 + s1 * 2; // 4, 6, 8, 10, 12
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Biaya Marginal ($MC$): <strong id="lbl-s1">${c}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const qm = (24 - c) / 2;
    const pm = 24 - qm;
    const qc = 24 - c;
    const dwl = (0.5 * (pm - c) * (qc - qm)).toFixed(0);
    const dFn = (q: number) => 24 - q;
    const mrFn = (q: number) => 24 - 2 * q;
    const { tx, ty } = makeScaler(25, 26);

    svg.innerHTML = `
      ${baseAxes('Harga / Biaya', 'Output (Q)')}
      <path d="${samplePath(dFn, 0, 23.5, 25, tx, ty, 0, 25)}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="${samplePath(mrFn, 0, 12, 20, tx, ty, 0, 25)}" fill="none" stroke="#58CC02" stroke-width="2.8" />
      <line x1="${X0}" y1="${ty(c).toFixed(1)}" x2="${X1}" y2="${ty(c).toFixed(1)}" stroke="#1E293B" stroke-width="2.5" />
      <rect x="${X0}" y="${ty(pm).toFixed(1)}" width="${(tx(qm) - X0).toFixed(1)}" height="${(ty(c) - ty(pm)).toFixed(1)}" fill="#58CC02" fill-opacity="0.16" />
      <polygon points="${tx(qm).toFixed(1)},${ty(pm).toFixed(1)} ${tx(qc).toFixed(1)},${ty(c).toFixed(1)} ${tx(qm).toFixed(1)},${ty(c).toFixed(1)}" fill="#FF4B4B" fill-opacity="0.32" stroke="#FF4B4B" stroke-width="1.5" />
      <circle cx="${tx(qm).toFixed(1)}" cy="${ty(c).toFixed(1)}" r="5" fill="#58CC02" />
      <circle cx="${tx(qm).toFixed(1)}" cy="${ty(pm).toFixed(1)}" r="5.5" fill="#2F9E44" stroke="#FFF" stroke-width="1.5" />
      <text x="${(tx(21.5)).toFixed(1)}" y="${(ty(dFn(21.5)) - 10).toFixed(1)}" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="${(tx(11.2) - 18).toFixed(1)}" y="${(ty(mrFn(11.2)) - 6).toFixed(1)}" fill="#58CC02" font-size="11" font-weight="900">MR</text>
      <text x="${(X1 - 22).toFixed(1)}" y="${(ty(c) - 6).toFixed(1)}" fill="#1E293B" font-size="11" font-weight="900">MC</text>
      <text x="${(tx(qm) + 6).toFixed(1)}" y="${(ty(c) - 6).toFixed(1)}" fill="#B81D1D" font-size="10" font-weight="900">DWL</text>
    `;
    badges.innerHTML = `<span class="session-chip">Qₘ = ${qm}, Pₘ = ${pm}</span><span class="session-chip">DWL = ${dwl}</span>`;
    insight.textContent =
      `Monopolis menetapkan Qₘ = ${qm} di MR = MC, lalu menarik ke kurva D untuk harga Pₘ = ${pm}. Area hijau = Profit, segitiga merah = DWL (${dwl})!`;
  }

  const inp1 = document.getElementById('inp-s1') as HTMLInputElement | null;
  if (inp1) {
    inp1.addEventListener('input', () => {
      s1 = Number(inp1.value);
      renderMikroGraph(kind);
    });
  }
  renderMathSafe(controls);
  renderMathSafe(insight);
}

// ==================== CHAPTER PICKER VIEW ====================
function renderChapterPicker(): void {
  activeChapterIdx = null;
  const totalSteps = MIKRO_CHAPTERS.reduce((s, c) => s + c.steps.length, 0);
  const doneSteps = progress.completedSteps.length;
  const pct = totalSteps ? Math.round((doneSteps / totalSteps) * 100) : 0;

  getEl('lab-progress-fill').style.width = `${pct}%`;
  getEl('lab-page-counter').textContent = `${doneSteps}/${totalSteps} step`;
  getEl('lab-page-pills').innerHTML = '';
  getEl('lab-page-badge').textContent = '🎛️ KURSUS INTERAKTIF MIKROEKONOMI';
  getEl('lab-page-title').textContent = 'Pilih Bab untuk Mulai Walkthrough';

  getEl('lab-graph-wrap').classList.add('hidden');
  getEl('lab-drill-card').classList.add('hidden');
  getEl('lab-related-card').classList.add('hidden');
  const summaryCard = getEl('lab-page-summary').closest('.lab-card') as HTMLElement | null;
  if (summaryCard) summaryCard.classList.remove('hidden');

  const summaryEl = getEl('lab-page-summary');
  summaryEl.innerHTML = `
    <p style="margin-top:0;">Setiap bab dibagi menjadi <strong>4 langkah bertahap (A → B → C → D)</strong>: pahami konsep dasar dulu, cek dengan mini-tes singkat, lanjut ke tahap berikutnya, lalu tuntaskan soal asli bab tersebut!</p>
    <div id="mikro-ch-picker-list" style="display:flex;flex-direction:column;gap:10px;margin-top:12px;"></div>
  `;

  const list = document.getElementById('mikro-ch-picker-list')!;
  MIKRO_CHAPTERS.forEach((ch, cIdx) => {
    const chDone = ch.steps.filter((st) => progress.completedSteps.includes(st.id)).length;
    const chPct = Math.round((chDone / ch.steps.length) * 100);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'deck-card accent-green';
    btn.style.textAlign = 'left';
    btn.innerHTML = `
      <div class="deck-card-top">
        <span class="deck-course-code">${ch.badge}</span>
        <span class="deck-exam-badge">${chDone === ch.steps.length ? '✓ SELESAI' : `${chDone}/${ch.steps.length}`}</span>
      </div>
      <h3 class="deck-title" style="font-size:16px;">${ch.title}</h3>
      <p class="deck-sub" style="margin-bottom:8px;">${ch.subtitle}</p>
      <div class="deck-footer-row">
        <div class="deck-bar"><div class="deck-bar-fill" style="width:${chPct}%"></div></div>
        <span class="deck-stats-text">${chPct}%</span>
      </div>
    `;
    btn.addEventListener('click', () => {
      sound.playClick();
      activeChapterIdx = cIdx;
      // Jump to first incomplete step, or 0 if all done
      const firstTodo = ch.steps.findIndex((st) => !progress.completedSteps.includes(st.id));
      activeStepIdx = firstTodo >= 0 ? firstTodo : 0;
      progress.lastChapterId = ch.id;
      saveMikroProgress(progress);
      renderMikroStep();
    });
    list.appendChild(btn);
  });

  const footer = getLabFooter();
  if (footer) footer.classList.add('hidden');
  document.getElementById('mikro-inline-stack')?.remove();

  // Top-left back button goes back to Homepage when on Chapter Picker
  const backBtn = getEl('btn-back-from-lab');
  backBtn.onclick = null;

  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function loadStepQuizQuestions(chapterId: string, stepIdx: number): Promise<Question[]> {
  const allQs = await ensureMikroUasBank();
  const pool = allQs.filter(
    (q) => q.chapterId === chapterId && (q.type === 'single_choice' || q.type === 'true_false')
  );
  if (!pool.length) return [];
  // Distribute 2-3 distinct questions per step from different viewpoints across the chapter
  const perStep = pool.length >= 12 ? 3 : 2;
  const start = (stepIdx * perStep) % pool.length;
  const picked: Question[] = [];
  for (let i = 0; i < Math.min(perStep, pool.length); i++) {
    picked.push(pool[(start + i) % pool.length]);
  }
  return picked;
}

function getLabFooter(): HTMLElement | null {
  return document.querySelector('#screen-lab .bottom-cta-bar');
}

function appendInlineContinueBtn(container: HTMLElement, label: string, onClick: () => void): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn-3d btn-green btn-block';
  btn.style.marginTop = '12px';
  btn.textContent = label;
  btn.addEventListener('click', () => {
    sound.playClick();
    btn.remove();
    onClick();
  });
  container.appendChild(btn);
  return btn;
}

function appendQuestionCard(
  container: HTMLElement,
  ch: MikroChapterCourse,
  step: MikroStep,
  qIdx: number
): void {
  const realQ = stepQuizPool[qIdx];
  if (!realQ) return;

  const card = document.createElement('div');
  card.className = 'lab-card';
  card.style.marginTop = '12px';

  const head = document.createElement('div');
  head.style.display = 'flex';
  head.style.alignItems = 'center';
  head.style.justifyContent = 'space-between';
  head.style.gap = '6px';
  head.style.marginBottom = '8px';
  head.innerHTML = `
    <span class="pill pill-code">#${realQ.id.toUpperCase()}</span>
    <span class="session-chip">Tes ${qIdx + 1} / ${stepQuizPool.length}</span>
  `;
  card.appendChild(head);

  if (realQ.context) {
    const ctx = document.createElement('div');
    ctx.className = 'q-context-box';
    ctx.style.marginBottom = '8px';
    ctx.textContent = realQ.context;
    card.appendChild(ctx);
  }

  const promptEl = document.createElement('p');
  promptEl.className = 'lab-drill-prompt';
  promptEl.textContent = realQ.prompt;
  card.appendChild(promptEl);

  const optsEl = document.createElement('div');
  optsEl.className = 'answer-area';
  card.appendChild(optsEl);

  const fb = document.createElement('div');
  fb.className = 'lab-drill-feedback hidden';
  card.appendChild(fb);

  let finished = false;
  let wrongTries = 0;
  stepStartedAt = Date.now();

  const finishCard = (isRight: boolean): void => {
    finished = true;
    const stepElapsed = Math.min(120, Math.max(0.5, (Date.now() - stepStartedAt) / 1000));
    progress.activeSec = Number(((progress.activeSec || 0) + stepElapsed).toFixed(1));
    if (isRight) sound.playCorrect();
    else sound.playWrong();

    recordAttempt(loadStore(), 'mikro1-uas', realQ.id, isRight);

    if (qIdx === stepQuizPool.length - 1) {
      if (!progress.completedSteps.includes(step.id)) progress.completedSteps.push(step.id);
      if (isRight && !progress.correctSteps.includes(step.id)) progress.correctSteps.push(step.id);
    }
    saveMikroProgress(progress);
    updateMikroCourseLandingBadge();

    fb.textContent = `${isRight ? '✅ Benar! ' : '❌ Belum tepat (3× salah). '}${realQ.explanation || ''}`;
    fb.className = `lab-drill-feedback ${isRight ? 'ok' : 'err'}`;
    renderMathSafe(fb);

    if (qIdx < stepQuizPool.length - 1) {
      appendInlineContinueBtn(card, 'LANJUTKAN', () => {
        appendQuestionCard(container, ch, step, qIdx + 1);
      });
    } else {
      if (step.showRelatedQuestions) {
        void renderRelatedQuestions(ch.chapterId);
      }
      const nextLabel =
        activeStepIdx < ch.steps.length - 1
          ? 'LANJUTKAN KE LANGKAH BERIKUTNYA'
          : activeChapterIdx !== null && activeChapterIdx < MIKRO_CHAPTERS.length - 1
            ? 'LANJUTKAN KE BAB BERIKUTNYA'
            : 'SELESAI & SIMPAN';
      appendInlineContinueBtn(card, nextLabel, () => {
        if (activeStepIdx < ch.steps.length - 1) {
          activeStepIdx++;
          renderMikroStep();
        } else if (activeChapterIdx !== null && activeChapterIdx < MIKRO_CHAPTERS.length - 1) {
          activeChapterIdx++;
          activeStepIdx = 0;
          renderMikroStep();
        } else {
          finishMikroCourseAndRecord();
        }
      });
    }
  };

  const handleWrongAttempt = (clickedBtn: HTMLButtonElement, revealCorrectFn: () => void): void => {
    wrongTries++;
    clickedBtn.disabled = true;
    clickedBtn.classList.add('wrong');
    sound.playWrong();

    if (wrongTries === 1) {
      fb.textContent = '❌ Belum tepat, coba lagi! Pilih jawaban yang lain.';
      fb.className = 'lab-drill-feedback err';
    } else if (wrongTries === 2) {
      const hintText = realQ.hint || 'Perhatikan kembali rumus dan konsep di Inti Materi di atas.';
      fb.textContent = `💡 Hint (kesempatan terakhir): ${hintText}`;
      fb.className = 'lab-drill-feedback err';
      renderMathSafe(fb);
    } else {
      optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b) => {
        b.disabled = true;
      });
      revealCorrectFn();
      finishCard(false);
    }
  };

  if (realQ.type === 'single_choice') {
    const letters = ['A', 'B', 'C', 'D', 'E'];
    realQ.options.forEach((opt, oIdx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-key">${letters[oIdx] || oIdx + 1}</span><span>${opt}</span>`;
      btn.addEventListener('click', () => {
        if (finished || btn.disabled) return;
        const isRight = oIdx === realQ.answer;
        if (isRight) {
          optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b, bIdx) => {
            b.disabled = true;
            if (bIdx === realQ.answer) b.classList.add('correct');
          });
          finishCard(true);
        } else {
          handleWrongAttempt(btn, () => {
            optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b, bIdx) => {
              if (bIdx === realQ.answer) b.classList.add('correct');
            });
          });
        }
      });
      optsEl.appendChild(btn);
    });
  } else if (realQ.type === 'true_false') {
    [
      { label: 'BENAR', val: true },
      { label: 'SALAH', val: false }
    ].forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `<span class="choice-key">${opt.val ? '✓' : '✕'}</span><span>${opt.label}</span>`;
      btn.addEventListener('click', () => {
        if (finished || btn.disabled) return;
        const isRight = opt.val === realQ.answer;
        if (isRight) {
          optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b) => {
            b.disabled = true;
            if (b === btn) b.classList.add('correct');
          });
          finishCard(true);
        } else {
          handleWrongAttempt(btn, () => {
            optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b) => {
              const bIsTrue = b.textContent?.includes('BENAR');
              if (bIsTrue === realQ.answer) b.classList.add('correct');
            });
          });
        }
      });
      optsEl.appendChild(btn);
    });
  }

  container.appendChild(card);
  renderMathSafe(card);
  card.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ==================== STEP-BY-STEP WALKTHROUGH VIEW ====================
function renderMikroStep(): void {
  if (activeChapterIdx === null) {
    renderChapterPicker();
    return;
  }
  const ch = MIKRO_CHAPTERS[activeChapterIdx];
  const step = ch.steps[activeStepIdx];
  s1 = 0;
  saveMikroProgress(progress);
  updateMikroCourseLandingBadge();

  const pct = Math.round(((activeStepIdx + 1) / ch.steps.length) * 100);
  getEl('lab-progress-fill').style.width = `${pct}%`;
  getEl('lab-page-counter').textContent = `Step ${activeStepIdx + 1} / ${ch.steps.length}`;
  getEl('lab-page-badge').textContent = `${ch.title.toUpperCase()} • ${step.label.toUpperCase()}`;
  getEl('lab-page-title').textContent = step.title;

  // Step pills (use top-left ← back button to return to Pilih Bab)
  const pillsEl = getEl('lab-page-pills');
  pillsEl.innerHTML = '';

  // Top-left ← back button is handled cleanly via handleMikroLabBack() in main.ts

  ch.steps.forEach((st, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isDone = progress.completedSteps.includes(st.id);
    btn.className = `browse-ch-chip${i === activeStepIdx ? ' active' : ''}`;
    btn.textContent = `${isDone ? '✓ ' : ''}${st.label}`;
    btn.addEventListener('click', () => {
      sound.playClick();
      activeStepIdx = i;
      renderMikroStep();
    });
    pillsEl.appendChild(btn);
  });

  const footer = getLabFooter();
  if (footer) footer.classList.add('hidden');

  const summaryCard = getEl('lab-page-summary').closest('.lab-card') as HTMLElement | null;
  const drillCard = getEl('lab-drill-card');
  drillCard.classList.add('hidden');
  getEl('lab-related-card').classList.add('hidden');

  renderMikroGraph(step.graph);
  if (summaryCard) summaryCard.classList.remove('hidden');
  const summaryEl = getEl('lab-page-summary');
  summaryEl.innerHTML = step.summaryHtml;
  renderMathSafe(summaryEl);

  // Create fresh vertical stack container right below Inti Materi
  document.getElementById('mikro-inline-stack')?.remove();
  const stack = document.createElement('div');
  stack.id = 'mikro-inline-stack';
  if (summaryCard && summaryCard.parentElement) {
    summaryCard.insertAdjacentElement('afterend', stack);
  }

  appendInlineContinueBtn(stack, 'LANJUTKAN', async () => {
    stepQuizPool = await loadStepQuizQuestions(ch.chapterId, activeStepIdx);
    appendQuestionCard(stack, ch, step, 0);
  });

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function finishMikroCourseAndRecord(): void {
  const wallSec = Math.max(5, Number(((Date.now() - progress.startedAt) / 1000).toFixed(1)));
  const activeSec = Math.min(wallSec, Math.max(1, Number((progress.activeSec || 0).toFixed(1))));
  const idleSec = Number(Math.max(0, wallSec - activeSec).toFixed(1));
  const doneCount = Math.max(1, progress.completedSteps.length);
  const correctCount = progress.correctSteps.length;
  const rec: SessionRecord = {
    id: `lab-mikro-${Date.now().toString(36)}`,
    deckId: 'mikro1-uas',
    deckTitle: '🎛️ Kursus Interaktif Mikroekonomi (6 Bab)',
    finishedAt: new Date().toISOString(),
    totalQuestions: doneCount,
    correctCount,
    accuracy: Math.round((correctCount / doneCount) * 100),
    totalDurationSec: activeSec,
    sessionWallSec: wallSec,
    idleDurationSec: idleSec,
    avgSecPerQuestion: Number((activeSec / doneCount).toFixed(1)),
    byType: {},
    items: []
  };

  appendSessionRecord(rec);
  sound.playComplete();
  alert(`🎉 Keren! Kursus Interaktif Mikroekonomi selesai (${correctCount}/${doneCount} mini-tes benar) dan sudah tercatat di Profil & Analisis!`);
  progress.startedAt = Date.now();
  progress.activeSec = 0;
  saveMikroProgress(progress);
  updateMikroCourseLandingBadge();
  renderChapterPicker();
}

function bindMikroLabControls(): void {
  getEl('btn-lab-reset-graph').onclick = () => {
    if (activeChapterIdx === null) return;
    sound.playClick();
    s1 = 0;
    renderMikroGraph(MIKRO_CHAPTERS[activeChapterIdx].steps[activeStepIdx].graph);
  };

  getEl('btn-lab-reset-related').onclick = () => {
    if (activeChapterIdx === null) return;
    const ch = MIKRO_CHAPTERS[activeChapterIdx];
    if (!confirm(`Reset progress latihan soal terkait untuk ${ch.title}?`)) return;
    sound.playClick();
    progress.relatedAnswers[ch.chapterId] = {};
    relatedIndexMap[ch.chapterId] = 0;
    saveMikroProgress(progress);
    void renderRelatedQuestions(ch.chapterId);
  };
}

export function handleMikroLabBack(): boolean {
  if (activeChapterIdx !== null) {
    renderChapterPicker();
    return true;
  }
  return false;
}

export function openMikroLabCourse(): void {
  progress = loadMikroProgress();
  bindMikroLabControls();
  renderChapterPicker();
}
