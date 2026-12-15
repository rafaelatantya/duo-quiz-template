import { sound } from './audio';
import { appendSessionRecord, loadStore, recordAttempt } from './storage';
import type { Question, QuestionBank, SessionRecord } from './types';

const MIKRO_COURSE_KEY = 'quiz_atantya_course_mikro_v1';

type MikroGraphKind = 'prod' | 'isoquant' | 'cost' | 'profit' | 'lrs' | 'tax' | 'monopoly' | 'none';

interface MikroMiniQuiz {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface MikroCoursePage {
  id: string;
  shortTitle: string;
  badge: string;
  title: string;
  graph: MikroGraphKind;
  summaryHtml: string;
  quiz: MikroMiniQuiz;
}

interface MikroCourseProgress {
  currentPage: number;
  completedPages: number[];
  correctPages: number[];
  startedAt: number;
  relatedAnswers: Record<string, Record<string, boolean>>;
}

const MIKRO_PAGES: MikroCoursePage[] = [
  {
    id: 'm1-prod',
    shortTitle: '1. Produksi',
    badge: 'KURVA INTI 1/7 • BAB 8',
    title: 'Fungsi Produksi: TP, AP, & MP',
    graph: 'prod',
    summaryHtml: `
      <p>Fungsi produksi jangka pendek $q = f(L)$ dengan modal $K$ tetap memiliki tiga ukuran utama:</p>
      <ul>
        <li><strong>Produk Total ($TP$):</strong> $q = f(L)$.</li>
        <li><strong>Produk Rata-rata ($AP_L$):</strong> $AP_L = \\frac{q}{L}$ (kemiringan garis dari titik asal ke kurva $TP$).</li>
        <li><strong>Produk Marginal ($MP_L$):</strong> $MP_L = \\frac{dq}{dL}$ (turunan pertama fungsi produksi).</li>
        <li><strong>Hubungan Kunci:</strong> Kurva $MP_L$ selalu memotong $AP_L$ di titik <strong>maksimum $AP_L$</strong> ($MP_L = AP_L$). Saat $MP_L = 0$, $TP$ mencapai <strong>maksimum</strong>.</li>
        <li><strong>Tahap II (Rasional):</strong> Dimulai dari $AP_L$ maksimum hingga $MP_L = 0$.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Pada titik di mana Produk Rata-rata Tenaga Kerja ($AP_L$) mencapai nilai maksimumnya, maka:',
      options: [
        '$MP_L = 0$',
        '$MP_L = AP_L$',
        '$MP_L > AP_L$',
        '$TP$ mencapai maksimum'
      ],
      answer: 1,
      explanation: 'Saat $AP_L$ mencapai maksimum, turunannya nol sehingga $MP_L = AP_L$. ($MP_L = 0$ terjadi saat $TP$ maksimum).'
    }
  },
  {
    id: 'm2-isoquant',
    shortTitle: '2. Isoquant',
    badge: 'KURVA INTI 2/7 • BAB 8',
    title: 'Isoquant, RTS & Returns to Scale',
    graph: 'isoquant',
    summaryHtml: `
      <p>Dalam jangka panjang, kedua input ($K$ dan $L$) bersifat variabel:</p>
      <ul>
        <li><strong>Isoquant:</strong> Kombinasi $(L, K)$ yang menghasilkan output $q$ sama.</li>
        <li><strong>Rate of Technical Substitution ($RTS$):</strong> $RTS_{L,K} = -\\frac{dK}{dL} = \\frac{MP_L}{MP_K}$.</li>
        <li><strong>Minimisasi Biaya (Tangency):</strong> Terjadi saat lereng Isoquant = lereng Isocost, yaitu $\\frac{MP_L}{MP_K} = \\frac{w}{v}$ atau $\\frac{MP_L}{w} = \\frac{MP_K}{v}$.</li>
        <li><strong>Returns to Scale ($f(tK, tL)$ vs $t \\cdot f(K, L)$):</strong>
          <ul>
            <li><strong>CRS</strong> (Constant): $f(tK, tL) = t \\cdot q$ (misal Cobb-Douglas $\\alpha + \\beta = 1$).</li>
            <li><strong>IRS</strong> (Increasing): $f(tK, tL) > t \\cdot q$ ($\\alpha + \\beta > 1$).</li>
            <li><strong>DRS</strong> (Decreasing): $f(tK, tL) < t \\cdot q$ ($\\alpha + \\beta < 1$).</li>
          </ul>
        </li>
      </ul>
    `,
    quiz: {
      prompt: 'Jika $MP_L = 50$ dan $RTS_{L,K} = 5$, berapakah Produk Marginal Modal ($MP_K$)?',
      options: ['$250$', '$10$', '$45$', '$0{,}1$'],
      answer: 1,
      explanation: 'Karena $RTS_{L,K} = \\frac{MP_L}{MP_K} \\Rightarrow 5 = \\frac{50}{MP_K} \\Rightarrow MP_K = 10$.'
    }
  },
  {
    id: 'm3-cost',
    shortTitle: '3. Biaya',
    badge: 'KURVA INTI 3/7 • BAB 9',
    title: 'Fungsi Biaya: MC, AC, AVC & Leontief',
    graph: 'cost',
    summaryHtml: `
      <p>Dari fungsi biaya total $TC(Q) = FC + VC(Q)$, kita turunkan:</p>
      <ul>
        <li>$AC = \\frac{TC}{Q} = AFC + AVC$, dengan $AFC = \\frac{FC}{Q}$ dan $AVC = \\frac{VC}{Q}$.</li>
        <li><strong>Biaya Marginal:</strong> $MC = \\frac{dTC}{dQ} = \\frac{dVC}{dQ}$ (tidak dipengaruhi $FC$!).</li>
        <li><strong>Titik Minimum:</strong> $MC$ memotong $AC$ di titik $\\min AC$ ($MC = AC$) dan memotong $AVC$ di titik $\\min AVC$ ($MC = AVC$).</li>
        <li><strong>Resep Esai Leontief $q = \\min(ak, bl)$:</strong> Input selalu dipakai tepat di sudut $ak = bl = q \\Rightarrow k = \\frac{q}{a},\\; l = \\frac{q}{b}$, sehingga $TC(q) = v k + w l = \\left(\\frac{v}{a} + \\frac{w}{b}\\right)q$ dan $AC = MC = \\frac{v}{a} + \\frac{w}{b}$.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Untuk fungsi produksi Leontief $q = \\min(5k, 10l)$ dengan $v = 1$ dan $w = 3$, berapakah fungsi biaya total $TC(q)$?',
      options: ['$TC = 0{,}5q$', '$TC = 4q$', '$TC = 15q$', '$TC = 0{,}2q + 3q$'],
      answer: 0,
      explanation: '$k = q/5$ dan $l = q/10$, maka $TC = 1(q/5) + 3(q/10) = 0{,}2q + 0{,}3q = 0{,}5q$.'
    }
  },
  {
    id: 'm4-profit',
    shortTitle: '4. Profit',
    badge: 'KURVA INTI 4/7 • BAB 10',
    title: 'Maksimisasi Profit & Shutdown Point',
    graph: 'profit',
    summaryHtml: `
      <p>Perusahaan di <strong>Pasar Persaingan Sempurna</strong> adalah <em>price taker</em> ($P = AR = MR$):</p>
      <ul>
        <li><strong>Syarat Profit Maksimum:</strong> $P = MC$ (dengan $MC$ sedang naik, $dMC/dQ > 0$).</li>
        <li><strong>Laba / Rugi:</strong> $\\pi = TR - TC = (P - AC) \\cdot Q$.</li>
        <li><strong>Breakeven Point:</strong> $P = \\min AC$ ($\\pi = 0$).</li>
        <li><strong>Shutdown Point (Tutup Usaha Jangka Pendek):</strong> Jika $P < \\min AVC$, perusahaan memilih $Q = 0$ (rugi hanya sebesar $FC$).</li>
        <li><strong>Kurva Penawaran Perusahaan ($q_s$):</strong> Bagian kurva $MC$ yang berada <strong>di atas $\\min AVC$</strong>.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Perusahaan price taker dengan $P = 30$ dan $TC = 0{,}1Q^2 + 10Q + 50$ akan memproduksi output optimal $Q^*$ sebesar:',
      options: ['$Q^* = 50$', '$Q^* = 100$', '$Q^* = 150$', '$Q^* = 200$'],
      answer: 1,
      explanation: '$MC = 0{,}2Q + 10$. Set $P = MC \\Rightarrow 30 = 0{,}2Q + 10 \\Rightarrow 0{,}2Q = 20 \\Rightarrow Q^* = 100$.'
    }
  },
  {
    id: 'm5-lrs',
    shortTitle: '5. Industri & LRS',
    badge: 'KURVA INTI 5/7 • BAB 11',
    title: 'Keseimbangan Industri & Kurva LRS',
    graph: 'lrs',
    summaryHtml: `
      <p>Keseimbangan jangka panjang pasar kompetitif ditandai <em>free entry &amp; exit</em> hingga <strong>$\\pi = 0$ ($P = \\min LAC$)</strong>:</p>
      <ul>
        <li><strong>Penawaran Industri:</strong> Jika ada $n$ perusahaan identik dengan $q_s(P)$, maka $Q_S(P) = n \\cdot q_s(P)$.</li>
        <li><strong>Constant Cost Industry:</strong> Harga input tetap saat industri ekspansi → kurva $LRS$ <strong>horizontal</strong>.</li>
        <li><strong>Increasing Cost Industry:</strong> Ekspansi industri menaikkan harga input → kurva $LAC$ naik → $P$ jangka panjang lebih tinggi → kurva $LRS$ <strong>miring ke atas (positif)</strong>.</li>
        <li><strong>Decreasing Cost Industry:</strong> Ekspansi menurunkan harga input → kurva $LRS$ <strong>miring ke bawah (negatif)</strong>.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Pada Increasing Cost Industry, ketika permintaan pasar meningkat, dalam jangka panjang harga keseimbangan baru akan:',
      options: [
        'Kembali persis ke harga awal',
        'Lebih tinggi dari harga awal karena kenaikan biaya input',
        'Lebih rendah dari harga awal',
        'Turun di bawah $\\min AVC$'
      ],
      answer: 1,
      explanation: 'Masuknya perusahaan baru meningkatkan permintaan input, mendorong harga input & kurva $LAC$ naik sehingga $LRS$ miring ke atas.'
    }
  },
  {
    id: 'm6-tax',
    shortTitle: '6. Surplus & Pajak',
    badge: 'KURVA INTI 6/7 • BAB 12',
    title: 'Surplus, Pajak Spesifik & Deadweight Loss',
    graph: 'tax',
    summaryHtml: `
      <p>Aplikasi pasar kompetitif mengukur kesejahteraan melalui <strong>Surplus Konsumen ($CS$)</strong> dan <strong>Surplus Produsen ($PS$)</strong>:</p>
      <ul>
        <li><strong>Keseimbangan Awal:</strong> $Q_d(P^*) = Q_s(P^*)$.</li>
        <li><strong>Pajak Spesifik ($t$ per unit):</strong> Menciptakan selisih harga $P_b - P_s = t$. Output turun dari $Q^*$ ke $Q_t$.</li>
        <li><strong>Penerimaan Pajak:</strong> $T = t \\cdot Q_t$.</li>
        <li><strong>Deadweight Loss (DWL) Pajak:</strong> Luas segitiga efisiensi yang hilang: $$DWL = \\frac{1}{2} \\cdot t \\cdot (Q^* - Q_t)$$</li>
        <li><strong>Beban Pajak (Tax Incidence):</strong> Pihak yang lebih <strong>inelastis</strong> menanggung porsi pajak lebih besar!</li>
      </ul>
    `,
    quiz: {
      prompt: 'Jika pajak spesifik $t = 10$ menurunkan kuantitas keseimbangan dari $100$ menjadi $80$ unit, berapakah Deadweight Loss (DWL)-nya?',
      options: ['$50$', '$100$', '$200$', '$800$'],
      answer: 1,
      explanation: '$DWL = \\frac{1}{2} \\times t \\times \\Delta Q = \\frac{1}{2} \\times 10 \\times (100 - 80) = 100$.'
    }
  },
  {
    id: 'm7-monopoly',
    shortTitle: '7. Monopoli',
    badge: 'KURVA INTI 7/7 • BAB 13',
    title: 'Monopoli: MR = MC, Profit & DWL',
    graph: 'monopoly',
    summaryHtml: `
      <p>Monopolis adalah satu-satunya penjual (<em>price maker</em>) yang menghadapi kurva permintaan pasar $P = a - bQ$:</p>
      <ul>
        <li><strong>Trik Cepat $MR$:</strong> Jika $P = a - bQ$, maka $TR = aQ - bQ^2$, sehingga <strong>$MR = a - 2bQ$</strong> (intersep sama, kemiringan 2× lebih curam!).</li>
        <li><strong>Syarat Optimal:</strong> Set <strong>$MR = MC$</strong> untuk dapat $Q_M$, lalu masukkan $Q_M$ ke kurva <strong>Permintaan $P(Q)$</strong> untuk dapat $P_M$!</li>
        <li><strong>Profit Monopoli:</strong> $\\pi_M = P_M \\cdot Q_M - TC(Q_M)$.</li>
        <li><strong>DWL Monopoli:</strong> Bandingkan dengan output kompetitif $Q_C$ (saat $P = MC$): $$DWL = \\frac{1}{2} (P_M - MC(Q_M))(Q_C - Q_M)$$</li>
      </ul>
    `,
    quiz: {
      prompt: 'Monopolis menghadapi $P = 50 - Q$ dengan $AC = MC = 10$. Berapakah output $Q_M$ dan harga $P_M$?',
      options: [
        '$Q_M = 40,\\; P_M = 10$',
        '$Q_M = 20,\\; P_M = 30$',
        '$Q_M = 25,\\; P_M = 25$',
        '$Q_M = 30,\\; P_M = 20$'
      ],
      answer: 1,
      explanation: '$MR = 50 - 2Q$. Set $MR = MC \\Rightarrow 50 - 2Q = 10 \\Rightarrow Q_M = 20$, lalu $P_M = 50 - 20 = 30$.'
    }
  },
  {
    id: 'm8-discrim',
    shortTitle: '8. Diskriminasi',
    badge: 'KONSEP INTI 8/10 • BAB 13',
    title: 'Diskriminasi Harga (2 Pasar) & Indeks Lerner',
    graph: 'none',
    summaryHtml: `
      <p>Dua rumus wajib UAS untuk Bab 13 (Monopoli lanjutan):</p>
      <ul>
        <li><strong>Indeks Lerner (Kekuatan Pasar):</strong> $$L = \\frac{P - MC}{P} = -\\frac{1}{e_Q}$$ Makin <strong>inelastis</strong> permintaan ($|e_Q|$ kecil), makin besar markup harga monopoli! (Monopolis selalu beroperasi di daerah elastis $|e_Q| > 1$).</li>
        <li><strong>Diskriminasi Harga Derajat 3 (2 Segmen Pasar):</strong>
          <ol>
            <li>Ubah $Q_1(P_1)$ dan $Q_2(P_2)$ menjadi invers $P_1(Q_1)$ dan $P_2(Q_2)$.</li>
            <li>Cari $MR_1$ dan $MR_2$ (kemiringan 2×).</li>
            <li>Set <strong>$MR_1 = MC$</strong> → dapat $Q_1^*, P_1^*$; dan <strong>$MR_2 = MC$</strong> → dapat $Q_2^*, P_2^*$.</li>
            <li>Pasar yang lebih inelastis selalu dikenakan harga lebih tinggi!</li>
          </ol>
        </li>
      </ul>
    `,
    quiz: {
      prompt: 'Pada diskriminasi harga derajat 3 dengan 2 pasar terpisah, syarat maksimisasi profit adalah:',
      options: [
        '$P_1 = P_2 = MC$',
        '$MR_1 = MR_2 = MC$',
        '$Q_1 = Q_2$',
        '$AC_1 = AC_2$'
      ],
      answer: 1,
      explanation: 'Monopolis menyamakan penerimaan marginal di tiap pasar dengan biaya marginal: $MR_1 = MR_2 = MC$.'
    }
  },
  {
    id: 'm9-essay-a',
    shortTitle: '9. Esai Bab 8–11',
    badge: 'KLINIK HITUNGAN ESAI 1/2',
    title: 'Resep Hitungan Esai: Produksi, Biaya & Kompetitif',
    graph: 'none',
    summaryHtml: `
      <p>Template langkah cepat untuk menaklukkan semua soal <strong>Esai Hitungan Bab 8–11</strong> di UAS:</p>
      <ul>
        <li><strong>1. Fungsi Produksi Kubik ($q = -aL^3 + bL^2 - cL$):</strong>
          <br/>$MP_L = dq/dL = -3aL^2 + 2bL - c$; $AP_L = q/L = -aL^2 + bL - c$.
          <br/>Titik maks $MP_L$: $dMP_L/dL = 0$. Titik maks $AP_L$: $dAP_L/dL = 0$ (atau $MP_L = AP_L$).</li>
        <li><strong>2. Biaya Minimum &amp; Supply Jangka Pendek ($TC = F + bQ + cQ^2$):</strong>
          <br/>$MC = b + 2cQ$; $AC = F/Q + b + cQ$.
          <br/>Minimum $AC$: set $MC = AC \\Rightarrow Q_{\\min} = \\sqrt{F/c}$.</li>
        <li><strong>3. Agregasi $n$ Perusahaan Identik:</strong>
          <br/>Dari $P = MC(q) \\Rightarrow$ nyatakan $q_s$ dalam $P$, lalu kalikan $n$: $Q_S = n \\cdot q_s(P)$.</li>
        <li><strong>4. Mencari Fungsi Permintaan Linear dari 2 Titik:</strong>
          <br/>Gunakan $\\text{slope } b = \\frac{\\Delta Q}{\\Delta P}$, lalu substitusi ke $Q = a + bP$.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Jika $TC(Q) = 200 + 2Q^2$, pada output $Q$ berapakah Biaya Rata-rata ($AC$) mencapai minimum?',
      options: ['$Q = 5$', '$Q = 10$', '$Q = 20$', '$Q = 100$'],
      answer: 1,
      explanation: 'Set $MC = AC \\Rightarrow 4Q = \\frac{200}{Q} + 2Q \\Rightarrow 2Q = \\frac{200}{Q} \\Rightarrow Q^2 = 100 \\Rightarrow Q = 10$.'
    }
  },
  {
    id: 'm10-essay-b',
    shortTitle: '10. Esai Bab 12–13',
    badge: 'KLINIK HITUNGAN ESAI 2/2',
    title: 'Resep Hitungan Esai: Pajak, Monopoli & DWL',
    graph: 'none',
    summaryHtml: `
      <p>Template langkah cepat untuk menaklukkan semua soal <strong>Esai Hitungan Bab 12–13</strong> di UAS:</p>
      <ul>
        <li><strong>1. Keseimbangan &amp; Pajak ($Q_d = a - bP,\\; Q_s = c + dP$):</strong>
          <br/>Awal: $Q_d = Q_s \\Rightarrow P^*, Q^*$.
          <br/>Setelah pajak $t$: substitusi $P_s = P_b - t$ ke $Q_s$, set $Q_d(P_b) = Q_s(P_b - t)$ → dapat $P_b, P_s, Q_t$, lalu $DWL = \\frac{1}{2} t (Q^* - Q_t)$.</li>
        <li><strong>2. Monopoli $TC$ Kuadratik ($P = a - bQ,\\; TC = F + cQ + dQ^2$):</strong>
          <br/>$MR = a - 2bQ$, $MC = c + 2dQ$.
          <br/>Set $MR = MC \\Rightarrow Q_M = \\frac{a - c}{2(b + d)}$, lalu $P_M = a - bQ_M$, dan $\\pi = P_M Q_M - TC(Q_M)$.</li>
        <li><strong>3. Bandingkan dengan Kompetitif ($P = MC$):</strong>
          <br/>Set $a - bQ_C = c + 2dQ_C \\Rightarrow Q_C$, lalu hitung $DWL = \\frac{1}{2}(P_M - MC(Q_M))(Q_C - Q_M)$.</li>
      </ul>
    `,
    quiz: {
      prompt: 'Monopolis menghadapi $P = 190 - 5Q$ dan $TC = 60 + 70Q + 5Q^2$. Output optimal $Q_M$ adalah:',
      options: ['$Q_M = 4$', '$Q_M = 6$', '$Q_M = 8$', '$Q_M = 12$'],
      answer: 1,
      explanation: '$MR = 190 - 10Q$ dan $MC = 70 + 10Q$. Set $MR = MC \\Rightarrow 190 - 10Q = 70 + 10Q \\Rightarrow 20Q = 120 \\Rightarrow Q_M = 6$.'
    }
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
        currentPage: typeof p.currentPage === 'number' ? Math.min(MIKRO_PAGES.length - 1, Math.max(0, p.currentPage)) : 0,
        completedPages: Array.isArray(p.completedPages) ? p.completedPages : [],
        correctPages: Array.isArray(p.correctPages) ? p.correctPages : [],
        startedAt: typeof p.startedAt === 'number' ? p.startedAt : Date.now(),
        relatedAnswers: p.relatedAnswers && typeof p.relatedAnswers === 'object' ? p.relatedAnswers : {}
      };
    }
  } catch {
    // ignore
  }
  return { currentPage: 0, completedPages: [], correctPages: [], startedAt: Date.now(), relatedAnswers: {} };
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
  const done = p.completedPages.length;
  if (done > 0 || p.currentPage > 0) {
    badge.textContent = `⏳ Lanjutkan Hal. ${p.currentPage + 1}/${MIKRO_PAGES.length} (${done}/${MIKRO_PAGES.length} mini-tes selesai)`;
  } else {
    badge.textContent = `10 Halaman Interaktif • Grafik Live & Klinik Esai (104 Soal Terkait)`;
  }
}

let progress: MikroCourseProgress = loadMikroProgress();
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

function getRelatedQuestionsForMikroPage(pageId: string, allQs: Question[]): Question[] {
  const byChap = (ch: string): Question[] => allQs.filter((q) => q.chapterId === ch);
  const nonEssay = (qs: Question[]): Question[] => qs.filter((q) => q.type !== 'essay');
  const onlyEssay = (qs: Question[]): Question[] => qs.filter((q) => q.type === 'essay');

  switch (pageId) {
    case 'm1-prod':
      return nonEssay(byChap('mik-bab-8')).slice(0, 10);
    case 'm2-isoquant':
      return nonEssay(byChap('mik-bab-8')).slice(10);
    case 'm3-cost':
      return nonEssay(byChap('mik-bab-9'));
    case 'm4-profit':
      return nonEssay(byChap('mik-bab-10'));
    case 'm5-lrs':
      return nonEssay(byChap('mik-bab-11'));
    case 'm6-tax':
      return nonEssay(byChap('mik-bab-12'));
    case 'm7-monopoly':
      return nonEssay(byChap('mik-bab-13')).slice(0, 7);
    case 'm8-discrim':
      return nonEssay(byChap('mik-bab-13')).slice(7);
    case 'm9-essay-a':
      return onlyEssay(allQs.filter((q) => ['mik-bab-8', 'mik-bab-9', 'mik-bab-10', 'mik-bab-11'].includes(q.chapterId)));
    case 'm10-essay-b':
      return onlyEssay(allQs.filter((q) => ['mik-bab-12', 'mik-bab-13'].includes(q.chapterId)));
    default:
      return [];
  }
}

async function renderRelatedQuestions(pageId: string): Promise<void> {
  const allQs = await ensureMikroUasBank();
  const relQs = getRelatedQuestionsForMikroPage(pageId, allQs);
  const card = getEl('lab-related-card');
  if (!relQs.length) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');

  if (!progress.relatedAnswers[pageId]) {
    progress.relatedAnswers[pageId] = {};
  }
  const pageAns = progress.relatedAnswers[pageId];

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
  let curIdx = relatedIndexMap[pageId] ?? 0;
  if (curIdx < 0 || curIdx >= relQs.length) curIdx = 0;

  const renderSingleRelated = (): void => {
    relatedIndexMap[pageId] = curIdx;
    const q = relQs[curIdx];
    listEl.innerHTML = '';

    const navBar = document.createElement('div');
    navBar.className = 'lab-rel-nav';
    navBar.innerHTML = `
      <button type="button" class="btn-collapse-fb" id="btn-rel-prev" ${curIdx === 0 ? 'disabled' : ''}>← Prev</button>
      <span class="lab-rel-counter">Soal ${curIdx + 1} / ${relQs.length}</span>
      <button type="button" class="btn-collapse-fb" id="btn-rel-next" ${curIdx >= relQs.length - 1 ? 'disabled' : ''}>Next →</button>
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
      selfWrap.className = 'row-inline hidden';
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

// ==================== INTERACTIVE SVG GRAPH ENGINE (MIKRO) ====================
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

  const baseAxes = (yLabel: string, xLabel: string): string => `
    <line x1="48" y1="18" x2="48" y2="210" stroke="#777" stroke-width="2" />
    <line x1="48" y1="210" x2="340" y2="210" stroke="#777" stroke-width="2" />
    <text x="16" y="118" fill="#555" font-size="11" font-weight="800" transform="rotate(-90 16 118)" text-anchor="middle">${yLabel}</text>
    <text x="195" y="234" fill="#555" font-size="11" font-weight="800" text-anchor="middle">${xLabel}</text>
  `;

  if (kind === 'prod') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Tenaga Kerja ($L$): <strong id="lbl-s1">${(5 + s1).toFixed(0)}</strong></label>
        <input id="inp-s1" type="range" min="-4" max="5" step="1" value="${s1}" />
      </div>
    `;
    const L = 5 + s1; // 1 to 10
    const px = 48 + L * 27;
    const ap = -0.5 * L * L + 5 * L + 2;
    const mp = -1.5 * L * L + 10 * L + 2;
    const yAP = Math.max(24, Math.min(206, 200 - ap * 7.5));
    const yMP = Math.max(24, Math.min(206, 200 - mp * 7.5));
    const stage = L < 5 ? 'Tahap I (AP naik)' : mp >= 0 ? 'Tahap II (Rasional!)' : 'Tahap III (MP negatif)';

    svg.innerHTML = `
      ${baseAxes('AP / MP', 'Tenaga Kerja (L)')}
      <path d="M 75 152 Q 183 60 318 195" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="M 75 128 Q 140 28 240 205" fill="none" stroke="#58CC02" stroke-width="3" />
      <line x1="${px}" y1="20" x2="${px}" y2="210" stroke="#CBD5E1" stroke-dasharray="4 4" stroke-width="1.5" />
      <circle cx="${px}" cy="${yAP}" r="5.5" fill="#2F9E44" stroke="#FFF" stroke-width="2" />
      <circle cx="${px}" cy="${yMP}" r="5.5" fill="#58CC02" stroke="#FFF" stroke-width="2" />
      <text x="295" y="165" fill="#2F9E44" font-size="11" font-weight="900">AP</text>
      <text x="235" y="185" fill="#58CC02" font-size="11" font-weight="900">MP</text>
    `;
    badges.innerHTML = `
      <span class="lab-badge">L = ${L}</span>
      <span class="lab-badge">${stage}</span>
    `;
    insight.textContent =
      L === 5
        ? 'Titik Kritis! Di L = 5, MP memotong AP tepat di puncak AP (MP = AP).'
        : mp < 0
          ? 'Tahap III: MP negatif! Menambah tenaga kerja justru menurunkan total output.'
          : 'Geser slider L ke L = 5 untuk melihat titik potong MP = AP (awal Tahap II).';
  } else if (kind === 'isoquant') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Geser Rasio Input ($L$): <strong id="lbl-s1">${s1 >= 0 ? `+${s1}` : s1}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const Lx = 180 + s1 * 32;
    const Ky = 115 - s1 * 24 + s1 * s1 * 6;
    const rts = (1.5 - s1 * 0.45).toFixed(2);
    svg.innerHTML = `
      ${baseAxes('Modal (K)', 'Tenaga Kerja (L)')}
      <path d="M 85 38 Q 145 155 310 185" fill="none" stroke="#58CC02" stroke-width="3" />
      <line x1="75" y1="55" x2="295" y2="195" stroke="#2F9E44" stroke-width="2.5" stroke-dasharray="6 4" />
      <circle cx="${Lx}" cy="${Ky}" r="6" fill="#1E293B" stroke="#FFF" stroke-width="2" />
      <text x="290" y="175" fill="#58CC02" font-size="11" font-weight="900">Isoquant</text>
      <text x="260" y="203" fill="#2F9E44" font-size="11" font-weight="900">Isocost</text>
    `;
    badges.innerHTML = `
      <span class="lab-badge">RTS ≈ ${rts}</span>
      <span class="lab-badge">${s1 === 0 ? 'Biaya Minimum (RTS = w/v)' : 'Belum Optimal'}</span>
    `;
    insight.textContent =
      s1 === 0
        ? 'Titik singgung (tangency): RTS = MP_L/MP_K = w/v → kombinasi input berbiaya paling murah!'
        : s1 > 0
          ? 'Terlalu banyak L → RTS menurun (Diminishing RTS), lebih murah substitusi ke K.'
          : 'Terlalu banyak K → RTS tinggi, lebih murah substitusi ke L.';
  } else if (kind === 'cost') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Biaya Tetap ($FC$): <strong id="lbl-s1">${s1 === 0 ? 'Normal' : s1 > 0 ? 'Naik' : 'Turun'}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const dy = -s1 * 12;
    svg.innerHTML = `
      ${baseAxes('Biaya / Unit', 'Output (Q)')}
      <path d="M 80 185 Q 150 175 280 42" fill="none" stroke="#58CC02" stroke-width="3" />
      <path d="M 75 ${105 + dy} Q 185 ${155 + dy} 310 ${85 + dy}" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="M 80 155 Q 165 182 310 120" fill="none" stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="5 4" />
      <text x="275" y="36" fill="#58CC02" font-size="11" font-weight="900">MC</text>
      <text x="305" y="${80 + dy}" fill="#2F9E44" font-size="11" font-weight="900">AC</text>
      <text x="305" y="116" fill="#64748B" font-size="11" font-weight="900">AVC</text>
    `;
    badges.innerHTML = `
      <span class="lab-badge">MC: Tetap!</span>
      <span class="lab-badge">AC: ${s1 === 0 ? 'Normal' : s1 > 0 ? 'Naik ↑' : 'Turun ↓'}</span>
    `;
    insight.textContent =
      s1 === 0
        ? 'Perhatikan: MC selalu memotong AC dan AVC tepat di titik minimumnya!'
        : 'Perubahan Biaya Tetap (FC) menggeser kurva AC, tetapi TIDAK PERNAH menggeser MC maupun AVC!';
  } else if (kind === 'profit') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Harga Pasar ($P$): <strong id="lbl-s1">${30 + s1 * 10}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const P = 30 + s1 * 10;
    const yP = 115 - s1 * 28;
    const xQ = 195 + s1 * 32;
    const status = P > 30 ? 'Laba Supernormal (π > 0)' : P === 30 ? 'Breakeven (π = 0)' : P >= 20 ? 'Rugi tapi Tetap Produksi' : 'SHUTDOWN (P < min AVC)!';
    const pColor = P >= 30 ? '#58CC02' : P >= 20 ? '#D97706' : '#FF4B4B';

    svg.innerHTML = `
      ${baseAxes('Harga / Biaya', 'Output (Q)')}
      <path d="M 85 185 Q 155 170 295 36" fill="none" stroke="#2F9E44" stroke-width="3" />
      <path d="M 80 75 Q 195 145 315 80" fill="none" stroke="#64748B" stroke-width="2.5" />
      <path d="M 85 135 Q 165 168 315 122" fill="none" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 4" />
      <line x1="48" y1="${yP}" x2="335" y2="${yP}" stroke="${pColor}" stroke-width="2.8" />
      <circle cx="${xQ}" cy="${yP}" r="6" fill="${pColor}" stroke="#FFF" stroke-width="2" />
      <text x="295" y="34" fill="#2F9E44" font-size="11" font-weight="900">MC</text>
      <text x="315" y="76" fill="#64748B" font-size="11" font-weight="800">AC</text>
      <text x="315" y="118" fill="#94A3B8" font-size="11" font-weight="800">AVC</text>
      <text x="60" y="${yP - 6}" fill="${pColor}" font-size="11" font-weight="900">P = ${P}</text>
    `;
    badges.innerHTML = `<span class="lab-badge">${status}</span>`;
    insight.textContent =
      P < 20
        ? 'Harga di bawah min AVC → perusahaan tutup usaha jangka pendek (Q = 0) agar rugi tidak melebihi FC.'
        : P === 30
          ? 'Titik Breakeven (P = min AC): laba ekonomi nol (normal profit).'
          : P > 30
            ? 'P > AC di titik P = MC → perusahaan meraih laba ekonomi positif (π > 0)!'
            : 'P di antara min AVC dan min AC: rugi, tapi tetap produksi karena masih menutup sebagian FC.';
  } else if (kind === 'lrs') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Permintaan Industri ($D$): <strong id="lbl-s1">${s1 >= 0 ? `+${s1}` : s1}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const dx = s1 * 26;
    const eqX = 195 + dx * 0.7;
    const eqY = 120 - dx * 0.25;
    svg.innerHTML = `
      ${baseAxes('Harga (P)', 'Output Industri (Q)')}
      <line x1="75" y1="150" x2="315" y2="90" stroke="#58CC02" stroke-width="3" />
      <line x1="${105 + dx}" y1="45" x2="${265 + dx}" y2="195" stroke="#2F9E44" stroke-width="3" />
      <line x1="125" y1="190" x2="265" y2="50" stroke="#94A3B8" stroke-width="2" stroke-dasharray="5 4" />
      <circle cx="${eqX}" cy="${eqY}" r="6" fill="#1E293B" stroke="#FFF" stroke-width="2" />
      <text x="305" y="84" fill="#58CC02" font-size="11" font-weight="900">LRS</text>
      <text x="${258 + dx}" y="192" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="260" y="46" fill="#94A3B8" font-size="10" font-weight="800">SRS</text>
    `;
    badges.innerHTML = `
      <span class="lab-badge">Increasing Cost Industry</span>
      <span class="lab-badge">LRS Miring Positif ↗</span>
    `;
    insight.textContent =
      s1 > 0
        ? 'Permintaan naik → profit jangka pendek menarik perusahaan baru → harga input naik → keseimbangan jangka panjang di P lebih tinggi sepanjang LRS!'
        : 'Pada Increasing Cost Industry, kurva LRS menghubungkan titik-titik keseimbangan jangka panjang dan miring ke atas.';
  } else if (kind === 'tax') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Pajak Spesifik ($t$): <strong id="lbl-s1">${(s1 + 2) * 5}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const t = (s1 + 2) * 5; // 0, 5, 10, 15, 20
    const shift = t * 2.2;
    const qtX = 195 - shift * 0.5;
    const pbY = 115 - shift * 0.5;
    const psY = 115 + shift * 0.5;
    const dwl = Math.round(0.5 * t * (t * 0.8));

    svg.innerHTML = `
      ${baseAxes('Harga (P)', 'Kuantitas (Q)')}
      <line x1="85" y1="45" x2="305" y2="185" stroke="#2F9E44" stroke-width="3" />
      <line x1="85" y1="185" x2="305" y2="45" stroke="#94A3B8" stroke-width="2.5" stroke-dasharray="5 4" />
      ${t > 0 ? `<line x1="85" y1="${185 - shift}" x2="305" y2="${45 - shift}" stroke="#58CC02" stroke-width="3" />` : ''}
      ${t > 0 ? `<polygon points="${qtX},${pbY} 195,115 ${qtX},${psY}" fill="#FF4B4B" fill-opacity="0.35" stroke="#FF4B4B" stroke-width="1.5" />` : ''}
      <circle cx="195" cy="115" r="5" fill="#64748B" />
      ${t > 0 ? `<circle cx="${qtX}" cy="${pbY}" r="5.5" fill="#58CC02" stroke="#FFF" stroke-width="1.5" />` : ''}
      <text x="295" y="180" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="295" y="42" fill="#94A3B8" font-size="11" font-weight="900">S</text>
      ${t > 0 ? `<text x="${qtX + 8}" y="118" fill="#B81D1D" font-size="10" font-weight="900">DWL</text>` : ''}
    `;
    badges.innerHTML = `
      <span class="lab-badge">Pajak t = ${t}</span>
      <span class="lab-badge">DWL ≈ ${dwl}</span>
    `;
    insight.textContent =
      t === 0
        ? 'Tanpa pajak (t = 0): keseimbangan pasar efisien dan Deadweight Loss = 0.'
        : `Pajak t = ${t} menggeser S ke atas, menurunkan kuantitas, dan menciptakan segitiga merah DWL = ½·t·ΔQ!`;
  } else if (kind === 'monopoly') {
    controls.innerHTML = `
      <div class="lab-slider-row">
        <label>Biaya Marginal ($MC$): <strong id="lbl-s1">${15 + s1 * 4}</strong></label>
        <input id="inp-s1" type="range" min="-2" max="2" step="1" value="${s1}" />
      </div>
    `;
    const mcY = 145 - s1 * 18;
    const qmX = 48 + (mcY - 35) * 0.85;
    const pmY = 35 + (qmX - 48) * 0.58;
    const qcX = 48 + (mcY - 35) * 1.72;

    svg.innerHTML = `
      ${baseAxes('Harga / Biaya', 'Output (Q)')}
      <line x1="48" y1="35" x2="335" y2="202" stroke="#2F9E44" stroke-width="3" />
      <line x1="48" y1="35" x2="195" y2="205" stroke="#58CC02" stroke-width="2.8" />
      <line x1="48" y1="${mcY}" x2="335" y2="${mcY}" stroke="#1E293B" stroke-width="2.5" />
      <polygon points="${qmX},${pmY} ${qcX},${mcY} ${qmX},${mcY}" fill="#FF4B4B" fill-opacity="0.32" stroke="#FF4B4B" stroke-width="1.5" />
      <rect x="48" y="${pmY}" width="${qmX - 48}" height="${mcY - pmY}" fill="#58CC02" fill-opacity="0.16" />
      <circle cx="${qmX}" cy="${mcY}" r="5" fill="#58CC02" />
      <circle cx="${qmX}" cy="${pmY}" r="5.5" fill="#2F9E44" stroke="#FFF" stroke-width="1.5" />
      <text x="315" y="195" fill="#2F9E44" font-size="11" font-weight="900">D</text>
      <text x="198" y="202" fill="#58CC02" font-size="11" font-weight="900">MR</text>
      <text x="315" y="${mcY - 5}" fill="#1E293B" font-size="11" font-weight="900">MC</text>
      <text x="${qmX + 6}" y="${mcY - 6}" fill="#B81D1D" font-size="10" font-weight="900">DWL</text>
    `;
    badges.innerHTML = `
      <span class="lab-badge">MR = MC → Q_M</span>
      <span class="lab-badge">P_M > MC (Ada DWL)</span>
    `;
    insight.textContent =
      'Monopolis menetapkan Q_M di MR = MC, lalu menarik ke kurva D untuk harga P_M. Area hijau = Profit, segitiga merah = DWL Monopoli!';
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

function renderMikroPage(): void {
  const idx = progress.currentPage;
  const page = MIKRO_PAGES[idx];
  s1 = 0;
  saveMikroProgress(progress);
  updateMikroCourseLandingBadge();

  const pct = Math.round(((idx + 1) / MIKRO_PAGES.length) * 100);
  getEl('lab-progress-fill').style.width = `${pct}%`;
  getEl('lab-page-counter').textContent = `Hal. ${idx + 1} / ${MIKRO_PAGES.length}`;
  getEl('lab-page-badge').textContent = page.badge;
  getEl('lab-page-title').textContent = page.title;

  const pillsEl = getEl('lab-page-pills');
  pillsEl.innerHTML = '';
  MIKRO_PAGES.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isDone = progress.completedPages.includes(i);
    btn.className = `browse-ch-chip${i === idx ? ' active' : ''}`;
    btn.textContent = `${isDone ? '✓ ' : ''}${p.shortTitle}`;
    btn.addEventListener('click', () => {
      sound.playClick();
      progress.currentPage = i;
      renderMikroPage();
    });
    pillsEl.appendChild(btn);
  });

  renderMikroGraph(page.graph);

  const summaryEl = getEl('lab-page-summary');
  summaryEl.innerHTML = page.summaryHtml;
  renderMathSafe(summaryEl);

  getEl('lab-drill-prompt').textContent = page.quiz.prompt;
  const fb = getEl('lab-drill-feedback');
  fb.className = 'lab-drill-feedback hidden';
  fb.textContent = '';

  const optsEl = getEl('lab-drill-options');
  optsEl.innerHTML = '';
  let answered = false;

  page.quiz.options.forEach((opt, oIdx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.innerHTML = `<span class="choice-key">${['A', 'B', 'C', 'D'][oIdx]}</span><span>${opt}</span>`;
    btn.addEventListener('click', () => {
      if (answered) return;
      answered = true;
      const isRight = oIdx === page.quiz.answer;
      optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b, bIdx) => {
        b.disabled = true;
        if (bIdx === page.quiz.answer) b.classList.add('correct');
        else if (bIdx === oIdx && !isRight) b.classList.add('wrong');
      });

      if (isRight) sound.playCorrect();
      else sound.playWrong();

      recordAttempt(loadStore(), 'lab-mikro', `lab-${page.id}`, isRight);

      if (!progress.completedPages.includes(idx)) progress.completedPages.push(idx);
      if (isRight && !progress.correctPages.includes(idx)) progress.correctPages.push(idx);
      saveMikroProgress(progress);
      updateMikroCourseLandingBadge();

      fb.textContent = `${isRight ? '✅ Benar! ' : '❌ Kurang tepat. '}${page.quiz.explanation}`;
      fb.className = `lab-drill-feedback ${isRight ? 'ok' : 'err'}`;
      renderMathSafe(fb);
    });
    optsEl.appendChild(btn);
  });

  renderMathSafe(getEl('lab-drill-card'));
  void renderRelatedQuestions(page.id);

  const prevBtn = getEl<HTMLButtonElement>('btn-lab-prev');
  const nextBtn = getEl<HTMLButtonElement>('btn-lab-next');
  prevBtn.disabled = idx === 0;
  nextBtn.textContent = idx === MIKRO_PAGES.length - 1 ? '🎉 SELESAI & SIMPAN' : 'SELANJUTNYA →';
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function finishMikroCourseAndRecord(): void {
  const wallSec = Math.max(5, Number(((Date.now() - progress.startedAt) / 1000).toFixed(1)));
  const doneCount = Math.max(1, progress.completedPages.length);
  const correctCount = progress.correctPages.length;
  const rec: SessionRecord = {
    id: `lab-mikro-${Date.now().toString(36)}`,
    deckId: 'mikro1-uas',
    deckTitle: '🎛️ Kursus Interaktif Mikroekonomi (10 Hal.)',
    finishedAt: new Date().toISOString(),
    totalQuestions: doneCount,
    correctCount,
    accuracy: Math.round((correctCount / doneCount) * 100),
    totalDurationSec: wallSec,
    sessionWallSec: wallSec,
    idleDurationSec: 0,
    avgSecPerQuestion: Number((wallSec / doneCount).toFixed(1)),
    byType: {},
    items: []
  };

  appendSessionRecord(rec);
  sound.playComplete();
  alert(`🎉 Keren! Kursus Interaktif Mikroekonomi selesai (${correctCount}/${doneCount} mini-tes benar) dan sudah tercatat di Profil & Analisis!`);
  progress.startedAt = Date.now();
  saveMikroProgress(progress);
  updateMikroCourseLandingBadge();
}

function bindMikroLabControls(): void {
  getEl('btn-lab-reset-graph').onclick = () => {
    sound.playClick();
    s1 = 0;
    renderMikroGraph(MIKRO_PAGES[progress.currentPage].graph);
  };

  getEl('btn-lab-reset-related').onclick = () => {
    const page = MIKRO_PAGES[progress.currentPage];
    if (!confirm(`Reset progress latihan soal terkait di halaman "${page.shortTitle}"?`)) return;
    sound.playClick();
    progress.relatedAnswers[page.id] = {};
    relatedIndexMap[page.id] = 0;
    saveMikroProgress(progress);
    void renderRelatedQuestions(page.id);
  };

  getEl('btn-lab-prev').onclick = () => {
    if (progress.currentPage > 0) {
      sound.playClick();
      progress.currentPage--;
      renderMikroPage();
    }
  };

  getEl('btn-lab-next').onclick = () => {
    sound.playClick();
    if (progress.currentPage < MIKRO_PAGES.length - 1) {
      progress.currentPage++;
      renderMikroPage();
    } else {
      finishMikroCourseAndRecord();
    }
  };
}

export function openMikroLabCourse(): void {
  progress = loadMikroProgress();
  bindMikroLabControls();
  renderMikroPage();
}
