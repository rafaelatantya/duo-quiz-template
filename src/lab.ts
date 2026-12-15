import { sound } from './audio';
import { appendSessionRecord, loadStore, recordAttempt } from './storage';
import type { Question, QuestionBank, SessionRecord } from './types';

const COURSE_KEY = 'quiz_atantya_course_makro_v1';

type GraphKind = 'is' | 'lm' | 'islm' | 'mf_float' | 'mf_fixed' | 'adas' | 'phillips' | 'none';

interface MiniQuiz {
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

interface CoursePage {
  id: string;
  shortTitle: string;
  title: string;
  badge: string;
  graph: GraphKind;
  summaryHtml: string;
  quiz: MiniQuiz;
}

interface CourseProgress {
  currentPage: number;
  completedPages: number[];
  correctPages: number[];
  relatedAnswers: Record<string, Record<string, { chosen: number | boolean; isCorrect: boolean }>>;
  startedAt: number;
}

const PAGES: CoursePage[] = [
  {
    id: 'p1-is',
    shortTitle: '1. IS',
    title: 'Kurva IS — Keseimbangan Pasar Barang',
    badge: 'KURVA INTI 1/7',
    graph: 'is',
    summaryHtml: `
      <p class="lab-text"><strong>Persamaan:</strong> $Y = C(Y-T) + I(r) + G$ &nbsp;|&nbsp; Syarat: $I = S$.</p>
      <p class="lab-text"><strong>Kenapa miring ke bawah?</strong> Saat suku bunga turun ($r \\downarrow$), biaya kredit murah $\\implies$ investasi naik ($I \\uparrow$) $\\implies$ output naik ($Y \\uparrow$).</p>
      <p class="lab-text"><strong>Penggeser IS (Fiskal):</strong> $G \\uparrow$ atau $T \\downarrow$ (atau $TR \\uparrow$) menggeser IS ke <strong>KANAN</strong>. Sebaliknya $G \\downarrow$ atau $T \\uparrow$ menggeser IS ke <strong>KIRI</strong>.</p>
    `,
    quiz: {
      prompt: 'Jika pemerintah menaikkan transfer payment ($TR \\uparrow$) atau menurunkan pajak ($T \\downarrow$), ke mana kurva IS bergeser?',
      options: [
        'Bergeser ke kanan (output terdorong naik)',
        'Bergeser ke kiri (output turun)',
        'Tidak bergeser, hanya bergerak sepanjang kurva',
        'Kurva LM yang bergeser ke kanan'
      ],
      answer: 0,
      explanation: 'Kenaikan $TR$ atau penurunan $T$ meningkatkan pendapatan disposabel $Y_d$ dan konsumsi $C$, menggeser kurva IS ke kanan.'
    }
  },
  {
    id: 'p2-lm',
    shortTitle: '2. LM',
    title: 'Kurva LM — Keseimbangan Pasar Uang',
    badge: 'KURVA INTI 2/7',
    graph: 'lm',
    summaryHtml: `
      <p class="lab-text"><strong>Persamaan:</strong> $\\frac{M^s}{P} = L(r, Y)$.</p>
      <p class="lab-text"><strong>Kenapa miring ke atas?</strong> Saat pendapatan naik ($Y \\uparrow$), kebutuhan uang transaksi naik ($L \\uparrow$). Karena $M^s/P$ tetap, suku bunga harus naik ($r \\uparrow$) agar pasar uang kembali seimbang.</p>
      <p class="lab-text"><strong>Penggeser LM (Moneter):</strong> $M^s \\uparrow$ (beli SBN / turun GWM / turun suku bunga acuan) atau $P \\downarrow$ menggeser LM ke <strong>KANAN/BAWAH</strong>.</p>
    `,
    quiz: {
      prompt: 'Pembelian SBN oleh Bank Indonesia dan penurunan Giro Wajib Minimum (GWM) akan menggeser kurva LM ke:',
      options: [
        'Kiri atas ($r$ naik)',
        'Kanan bawah ($M^s$ naik, $r$ turun)',
        'Tidak menggeser LM, melainkan menggeser IS',
        'Membuat kurva LM menjadi vertikal'
      ],
      answer: 1,
      explanation: 'Keduanya adalah instrumen moneter ekspansif yang menambah jumlah uang beredar ($M^s \\uparrow$) dan menggeser LM ke kanan bawah.'
    }
  },
  {
    id: 'p3-islm',
    shortTitle: '3. IS–LM',
    title: 'Keseimbangan IS–LM & Efek Crowding Out',
    badge: 'KURVA INTI 3/7',
    graph: 'islm',
    summaryHtml: `
      <p class="lab-text"><strong>Fiskal Ekspansif ($G \\uparrow$):</strong> IS geser kanan $\\implies Y^* \\uparrow$ dan $r^* \\uparrow$. Kenaikan $r^*$ menekan sebagian investasi swasta (<strong>Crowding Out</strong>). Makin sensitif $I$ terhadap $r$, makin besar crowding out!</p>
      <p class="lab-text"><strong>Moneter Ekspansif ($M^s \\uparrow$):</strong> LM geser kanan $\\implies r^* \\downarrow \\implies I \\uparrow \\implies Y^* \\uparrow$.</p>
      <p class="lab-text"><strong>Policy Mix ($G \\uparrow + M^s \\uparrow$):</strong> IS & LM sama-sama ke kanan $\\implies Y^*$ naik tajam ($\\uparrow\\uparrow$), $r^*$ stabil!</p>
    `,
    quiz: {
      prompt: 'Jika investasi sangat responsif terhadap suku bunga, maka efek crowding out akan ____ sehingga kebijakan fiskal ekspansif menjadi ____.',
      options: [
        'Lebih besar; kurang efektif menaikkan PDB',
        'Lebih kecil; sangat efektif menaikkan PDB',
        'Nol; tidak memengaruhi suku bunga',
        'Negatif; menurunkan suku bunga'
      ],
      answer: 0,
      explanation: 'Karena $I = \\bar{I} - br$ dengan $b$ besar, kenaikan $r$ memangkas $I$ lebih tajam (crowding out besar) sehingga tambahan $Y$ mengecil.'
    }
  },
  {
    id: 'p4-mf-float',
    shortTitle: '4. MF Float',
    title: 'Mundell-Fleming: Kurs Mengambang (Floating)',
    badge: 'KURVA INTI 4/7',
    graph: 'mf_float',
    summaryHtml: `
      <p class="lab-text"><strong>Asumsi Small Open Economy:</strong> $r = r^*$ sehingga kurva $LM^*$ berbentuk <strong>VERTIKAL</strong> pada $Y$ tertentu ($M/P = L(r^*, Y)$).</p>
      <p class="lab-text"><strong>Moneter Ekspansif ($M \\uparrow$):</strong> $LM^*$ geser kanan $\\implies$ capital outflow $\\implies$ kurs depresiasi ($e \\downarrow$) $\\implies NX \\uparrow \\implies Y \\uparrow$ (<strong>SANGAT EFEKTIF</strong>).</p>
      <p class="lab-text"><strong>Fiskal Ekspansif ($G \\uparrow$) / Tarif Impor:</strong> $IS^*$ geser kanan $\\implies$ kurs apresiasi ($e \\uparrow$) $\\implies NX \\downarrow$ persis sebesar dorongan awal $\\implies \\Delta Y = 0$ (<strong>TIDAK EFEKTIF</strong>).</p>
    `,
    quiz: {
      prompt: 'Pada model Mundell-Fleming dengan kurs MENGAMBANG, kebijakan mana yang efektif meningkatkan output ($Y$)?',
      options: [
        'Kebijakan fiskal ekspansif ($G \\uparrow$)',
        'Kebijakan moneter ekspansif ($M \\uparrow$) karena mendepresiasi kurs dan menaikkan $NX$',
        'Pembatasan impor / tarif',
        'Kenaikan pajak'
      ],
      answer: 1,
      explanation: 'Pada kurs mengambang ($LM^*$ vertikal), hanya kebijakan moneter yang menggeser $LM^*$ ke kanan sehingga $e \\downarrow, NX \\uparrow, Y \\uparrow$.'
    }
  },
  {
    id: 'p5-mf-fixed',
    shortTitle: '5. MF Fixed',
    title: 'Mundell-Fleming: Kurs Tetap (Fixed)',
    badge: 'KURVA INTI 5/7',
    graph: 'mf_fixed',
    summaryHtml: `
      <p class="lab-text"><strong>Aturan Kurs Tetap:</strong> Bank Sentral wajib menjaga $e = \\bar{e}$ dengan membeli/menjual valas (mengubah $M^s$ secara otomatis).</p>
      <p class="lab-text"><strong>Fiskal Ekspansif ($G \\uparrow$):</strong> $IS^*$ geser kanan $\\implies$ tekanan apresiasi $\\implies$ pialang jual dolar ke BI $\\implies M^s \\uparrow$ ($LM^*$ geser kanan) $\\implies Y \\uparrow$ (<strong>SANGAT EFEKTIF</strong>).</p>
      <p class="lab-text"><strong>Penurunan Tarif Impor:</strong> $NX \\downarrow \\implies IS^*$ geser kiri $\\implies$ tekanan depresiasi $\\implies$ BI serap rupiah ($M^s \\downarrow$) $\\implies Y \\downarrow$.</p>
    `,
    quiz: {
      prompt: 'Pada perekonomian terbuka kecil dengan KURS TETAP, ekspansi fiskal menyebabkan pendapatan nasional ($Y$) meningkat karena:',
      options: [
        'Kurs dibiarkan menguat tajam',
        'Para pialang menjual dolar kepada BI ketika kurs tertekan menguat sehingga money supply ($M^s$) ikut meningkat',
        'BI mengurangi jumlah uang beredar',
        'Ekspor netto langsung turun drastis'
      ],
      answer: 1,
      explanation: 'Untuk menahan apresiasi kurs, BI membeli dolar dari pialang dan melepas rupiah ($M^s \\uparrow$), menggeser $LM^*$ ke kanan sehingga $Y$ meningkat.'
    }
  },
  {
    id: 'p6-adas',
    shortTitle: '6. AD–AS',
    title: 'Model AD–AS & Guncangan Penawaran (Stagflasi)',
    badge: 'KURVA INTI 6/7',
    graph: 'adas',
    summaryHtml: `
      <p class="lab-text"><strong>Kurva AD (Slope Negatif):</strong> Dari $MV = PY$, jika $P \\downarrow$ dengan $M$ tetap $\\implies \\frac{M}{P} \\uparrow \\implies Y \\uparrow$. Pergeseran $IS$ atau $LM$ menggeser kurva <strong>AD</strong> (bukan AS!).</p>
      <p class="lab-text"><strong>Adverse Supply Shock (BBM/TDL naik, PPKM):</strong> $SRAS$ bergeser ke <strong>KIRI ATAS</strong> $\\implies Y \\downarrow$ (pengangguran naik) & $P \\uparrow$ (inflasi) = <strong>Stagflasi</strong>.</p>
      <p class="lab-text"><strong>Jangka Panjang:</strong> Harga fleksibel penuh ($LRAS$ vertikal di $\\bar{Y}$). Jika $AD$ ditahan konstan, pengangguran menekan upah turun sehingga $SRAS$ kembali turun ke $\\bar{Y}$ dengan harga lebih rendah.</p>
    `,
    quiz: {
      prompt: 'Kenaikan tarif dasar listrik (TDL) atau BBM merupakan guncangan penawaran negatif yang menggeser kurva $SRAS$ ke:',
      options: [
        'Kanan bawah (output naik, harga turun)',
        'Kiri atas (output turun, harga naik / stagflasi)',
        'Menggeser kurva $AD$ ke kanan',
        'Tidak memengaruhi output maupun harga'
      ],
      answer: 1,
      explanation: 'Kenaikan biaya energi menaikkan biaya produksi sehingga $SRAS$ bergeser ke kiri atas: output turun dan inflasi meningkat (stagflasi).'
    }
  },
  {
    id: 'p7-phillips',
    shortTitle: '7. Phillips',
    title: 'Kurva Phillips & Rasio Pengorbanan',
    badge: 'KURVA INTI 7/7',
    graph: 'phillips',
    summaryHtml: `
      <p class="lab-text"><strong>Persamaan Kurva Phillips:</strong> $\\pi = E[\\pi] - \\beta(u - u^n) + v$.</p>
      <p class="lab-text"><strong>Trade-off Jangka Pendek:</strong> Untuk menurunkan pengangguran ($u \\downarrow$), $AD$ harus digeser ke <strong>KANAN</strong> dengan trade-off <strong>PENINGKATAN</strong> inflasi ($\\pi \\uparrow$).</p>
      <p class="lab-text"><strong>Disinflasi Tanpa Resesi:</strong> Hanya mungkin jika bank sentral kredibel menurunkan ekspektasi inflasi ($E[\\pi] \\downarrow$). <strong>Rasio Pengorbanan</strong> $= \\frac{\\%\\text{PDB hilang}}{\\%\\Delta\\pi}$ (dengan Hukum Okun: $\\Delta Y/Y \\approx -2(u - u^n)$).</p>
    `,
    quiz: {
      prompt: 'Dari Kurva Phillips $\\pi - \\pi_{-1} = -0{,}5(u - 0{,}06)$, berapakah tingkat pengangguran alamiah ($u^n$)?',
      options: ['$6\\%$ ($0{,}06$)', '$5\\%$ ($0{,}05$)', '$10\\%$ ($0{,}10$)', '$50\\%$ ($0{,}5$)'],
      answer: 0,
      explanation: 'Bandingkan dengan bentuk umum $\\pi - \\pi_{-1} = -\\beta(u - u^n)$, terlihat langsung $u^n = 0{,}06$ atau $6\\%$.'
    }
  },
  {
    id: 'p8-math-islm',
    shortTitle: '8. Hitung IS-LM',
    title: 'Multiplier & Hitung Fungsi IS–LM',
    badge: 'KONSEP WAJIB 1/5',
    graph: 'none',
    summaryHtml: `
      <p class="lab-text"><strong>1. Multiplier Belanja Pemerintah:</strong> $k_G = \\frac{1}{1 - MPC} = \\frac{1}{MPS}$. Makin besar $MPC$, makin besar multiplier!</p>
      <p class="lab-text"><strong>2. Menurunkan Kurva IS:</strong> Substitusikan $C$ dan $I$ ke $Y = C + I + G$. Contoh: $C = 40 + 0{,}6Y$, $I = 80 - 4r \\implies 0{,}4Y = 120 - 4r \\implies Y = 300 - 10r$.</p>
      <p class="lab-text"><strong>3. Keseimbangan Pasar Uang (LM):</strong> Samakan $\\frac{M}{P} = L(r, Y)$. Contoh: $\\frac{1000}{2} = 1000 - 100r \\implies 500 = 1000 - 100r \\implies r = 5\\%$.</p>
    `,
    quiz: {
      prompt: 'Jika $MPC = 0{,}8$ (sehingga $MPS = 0{,}2$) dan belanja pemerintah naik $\\Delta G = 10$ tanpa crowding out, berapakah kenaikan pendapatan $\\Delta Y$?',
      options: ['$10$', '$20$', '$50$', '$80$'],
      answer: 2,
      explanation: 'Multiplier $k_G = \\frac{1}{1 - 0{,}8} = 5$. Maka $\\Delta Y = 5 \\times 10 = 50$.'
    }
  },
  {
    id: 'p9-sras-models',
    shortTitle: '9. 3 Teori AS',
    title: '3 Model SRAS Miring ke Atas & Efek Pigou',
    badge: 'KONSEP WAJIB 2/5',
    graph: 'none',
    summaryHtml: `
      <p class="lab-text"><strong>3 Penjelas $Y = \\bar{Y} + \\alpha(P - E[P])$ (Mankiw):</strong></p>
      <p class="lab-text">• <strong>Sticky Wages:</strong> Upah nominal ($W$) kaku $\\implies P \\uparrow$ membuat upah riil $\\frac{W}{P} \\downarrow \\implies$ perusahaan rekrut lebih banyak pekerja ($L \\uparrow$) $\\implies Y \\uparrow$.</p>
      <p class="lab-text">• <strong>Sticky Prices:</strong> Karena <em>menu costs</em> & kontrak, sebagian perusahaan lambat mengubah harga.</p>
      <p class="lab-text">• <strong>Imperfect Information:</strong> Produsen salah mengira kenaikan harga umum sebagai kenaikan harga relatif produknya.</p>
      <p class="lab-text"><strong>Efek Pigou:</strong> $P \\downarrow \\implies \\frac{M}{P} \\uparrow$ (kekayaan riil naik) $\\implies C \\uparrow \\implies AD \\uparrow$.</p>
    `,
    quiz: {
      prompt: 'Pada model Sticky Wage (upah nominal $W$ kaku), kenaikan tingkat harga ($P \\uparrow$) menyebabkan:',
      options: [
        'Upah riil ($W/P$) naik, tenaga kerja turun',
        'Upah riil ($W/P$) turun, perusahaan merekrut lebih banyak pekerja sehingga output ($Y$) meningkat',
        'Upah riil tidak berubah',
        'Output langsung turun'
      ],
      answer: 1,
      explanation: 'Karena $W$ tetap dan $P$ naik, upah riil $W/P$ turun sehingga tenaga kerja lebih murah secara riil $\\implies L \\uparrow, Y \\uparrow$.'
    }
  },
  {
    id: 'p10-risk-capital',
    shortTitle: '10. Premi Risiko',
    title: 'Premi Risiko ($\\theta$) & Arus Modal Internasional',
    badge: 'KONSEP WAJIB 3/5',
    graph: 'none',
    summaryHtml: `
      <p class="lab-text"><strong>1. Selisih Suku Bunga (JIBOR vs LIBOR):</strong> Jika suku bunga domestik lebih tinggi dari dunia ($r > r^*$), investor asing masuk (<strong>capital inflow</strong>).</p>
      <p class="lab-text"><strong>2. Premi Risiko ($\\theta$):</strong> Ketidakpastian politik/ekonomi menaikkan premi risiko sehingga $r = r^* + \\theta$ naik.</p>
      <p class="lab-text"><strong>Dampaknya:</strong> $r \\uparrow$ menurunkan investasi ($IS^*$ geser kiri) dan menurunkan permintaan uang ($LM^*$ geser kanan) $\\implies$ mata uang mengalami <strong>DEPRESIASI</strong> ($e \\downarrow$).</p>
    `,
    quiz: {
      prompt: 'Pada small open economy, kenaikan ketidakpastian / premi risiko ($\\theta \\uparrow$) menyebabkan:',
      options: [
        'Suku bunga domestik turun dan mata uang apresiasi',
        'Suku bunga domestik naik ($r = r^* + \\theta$) dan mata uang terdepresiasi',
        'Tidak berpengaruh pada suku bunga domestik',
        'Investasi langsung melonjak'
      ],
      answer: 1,
      explanation: 'Kenaikan premi risiko menaikkan $r = r^* + \\theta$, menekan investasi dan permintaan uang sehingga kurs terdepresiasi.'
    }
  },
  {
    id: 'p11-growth-cycle',
    shortTitle: '11. Siklus & Solow',
    title: 'Siklus Bisnis, Dikotomi Klasik & Pertumbuhan',
    badge: 'KONSEP WAJIB 4/5',
    graph: 'none',
    summaryHtml: `
      <p class="lab-text"><strong>Dikotomi Klasik:</strong> Di jangka panjang (harga fleksibel), variabel nominal ($M, P$) tidak memengaruhi variabel riil ($Y, L$). Di jangka pendek (harga kaku), dikotomi klasik <strong>tidak berlaku</strong>.</p>
      <p class="lab-text"><strong>Model Solow:</strong> Pertumbuhan standar hidup secara persisten dalam jangka panjang HANYA dapat disebabkan oleh <strong>kemajuan teknologi ($g$)</strong>.</p>
      <p class="lab-text"><strong>Model Endogen AK:</strong> Jika $y = Ak$ ($A > 0$ konstan), maka $MPK = \\frac{dy}{dk} = A$ (<strong>konstan</strong> saat $k$ meningkat).</p>
    `,
    quiz: {
      prompt: 'Menurut Model Pertumbuhan Solow, peningkatan standar hidup masyarakat secara PERSISTEN dalam jangka panjang hanya dapat disebabkan oleh:',
      options: ['Tingkat tabungan ($s$)', 'Pertumbuhan populasi ($n$)', 'Akumulasi modal fisik saja', 'Kemajuan teknologi ($g$)'],
      answer: 3,
      explanation: 'Kenaikan tabungan hanya memberi pertumbuhan temporer menuju steady state baru; hanya kemajuan teknologi ($g$) yang memberi pertumbuhan persisten.'
    }
  },
  {
    id: 'p12-summary',
    shortTitle: '12. Siap Ujian!',
    title: 'Cheat Sheet Final — Siap Taklukkan 92 Soal UAS!',
    badge: 'SELESAI 12/12',
    graph: 'islm',
    summaryHtml: `
      <p class="lab-text"><strong>✅ Ringkasan Pamungkas:</strong></p>
      <p class="lab-text">• <strong>Tertutup (IS-LM):</strong> Fiskal geser IS ($Y\\uparrow, r\\uparrow$); Moneter geser LM ($Y\\uparrow, r\\downarrow$).</p>
      <p class="lab-text">• <strong>Terbuka Floating:</strong> Moneter efektif ($e\\downarrow, NX\\uparrow, Y\\uparrow$); Fiskal tidak efektif ($e\\uparrow, NX\\downarrow, \\Delta Y = 0$).</p>
      <p class="lab-text">• <strong>Terbuka Fixed:</strong> Fiskal sangat efektif ($M$ otomatis ikut naik); Moneter tidak independen.</p>
      <p class="lab-text">• <strong>AD-AS & Phillips:</strong> IS/LM menggeser AD; biaya energi/PPKM menggeser SRAS kiri atas (stagflasi); jangka panjang LRAS vertikal.</p>
    `,
    quiz: {
      prompt: 'Tes Terakhir: Di bawah sistem kurs TETAP vs MENGAMBANG (Mundell-Fleming), pasangan kebijakan yang EFEKTIF menaikkan output $Y$ adalah:',
      options: [
        'Kurs Tetap → Fiskal efektif; Kurs Mengambang → Moneter efektif',
        'Kurs Tetap → Moneter efektif; Kurs Mengambang → Fiskal efektif',
        'Keduanya hanya efektif pakai kebijakan fiskal',
        'Keduanya tidak bisa memengaruhi output'
      ],
      answer: 0,
      explanation: 'Tepat sekali! Kamu sudah menguasai inti besar seluruh materi UAS Makroekonomi I. Klik Selesai di bawah untuk mencatat record belajarmu!'
    }
  }
];

function getEl<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing Lab element: #${id}`);
  return el as unknown as T;
}

function renderMathSafe(el: HTMLElement): void {
  if (typeof window.renderMathInElement !== 'function') return;
  window.renderMathInElement(el, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false }
    ],
    throwOnError: false
  });
}

function loadCourseProgress(): CourseProgress {
  try {
    const raw = localStorage.getItem(COURSE_KEY);
    if (!raw) {
      return { currentPage: 0, completedPages: [], correctPages: [], relatedAnswers: {}, startedAt: Date.now() };
    }
    const p = JSON.parse(raw) as Partial<CourseProgress>;
    return {
      currentPage: typeof p.currentPage === 'number' ? Math.max(0, Math.min(PAGES.length - 1, p.currentPage)) : 0,
      completedPages: Array.isArray(p.completedPages) ? p.completedPages : [],
      correctPages: Array.isArray(p.correctPages) ? p.correctPages : [],
      relatedAnswers: p.relatedAnswers && typeof p.relatedAnswers === 'object' ? p.relatedAnswers : {},
      startedAt: typeof p.startedAt === 'number' ? p.startedAt : Date.now()
    };
  } catch {
    return { currentPage: 0, completedPages: [], correctPages: [], relatedAnswers: {}, startedAt: Date.now() };
  }
}

function saveCourseProgress(cp: CourseProgress): void {
  try {
    localStorage.setItem(COURSE_KEY, JSON.stringify(cp));
  } catch {
    // ignore
  }
}

export function updateCourseLandingBadge(): void {
  const cp = loadCourseProgress();
  const el = document.getElementById('lab-entry-progress');
  if (!el) return;
  const done = cp.completedPages.length;
  el.textContent =
    done > 0
      ? `✅ ${done}/${PAGES.length} halaman selesai • Lanjut Hal. ${cp.currentPage + 1}`
      : `12 halaman interaktif • Grafik + Mini-Tes + Auto-Save`;
}

let progress: CourseProgress = loadCourseProgress();
let s1 = 0; // primary slider (-2..+2)
let s2 = 0; // secondary slider (-2..+2)
let uasBankCache: Question[] | null = null;
const relatedIndexMap: Record<string, number> = {};

async function ensureUasBank(): Promise<Question[]> {
  if (uasBankCache) return uasBankCache;
  try {
    const res = await fetch('./data/makro1-uas.json', { cache: 'no-cache' });
    if (!res.ok) return [];
    const bank = (await res.json()) as QuestionBank;
    uasBankCache = bank.questions.filter((q) => q.type === 'true_false' || q.type === 'single_choice');
    return uasBankCache;
  } catch {
    return [];
  }
}

function getRelatedQuestionsForPage(pageId: string, allQs: Question[]): Question[] {
  switch (pageId) {
    case 'p1-is':
      return allQs.filter((q) => q.chapterId === 'bab-10' && /IS|pajak|tabungan|konsumsi|belanja|transfer/i.test(q.prompt));
    case 'p2-lm':
      return allQs.filter((q) => (q.chapterId === 'bab-10' || q.chapterId === 'bab-11') && /LM|money|uang|GWM|SBN|obligasi|BI/i.test(q.prompt));
    case 'p3-islm':
      return allQs.filter((q) => q.chapterId === 'bab-11');
    case 'p4-mf-float':
      return allQs.filter((q) => q.chapterId === 'bab-12' && /mengambang|floating|Mundell|pencetakan|reserve|pembatasan impor/i.test(q.prompt));
    case 'p5-mf-fixed':
      return allQs.filter((q) => q.chapterId === 'bab-12' && /tetap|fixed|tarif|pialang/i.test(q.prompt));
    case 'p6-adas':
      return allQs.filter((q) => q.chapterId === 'bab-9' || (q.chapterId === 'bab-13' && /AS|listrik|BBM|jangka panjang|guncangan/i.test(q.prompt)));
    case 'p7-phillips':
      return allQs.filter((q) => q.chapterId === 'bab-13' && /Phillips|inflasi|pengangguran|disinflasi|hysteresis/i.test(q.prompt));
    case 'p8-math-islm':
      return allQs.filter((q) => q.chapterId === 'bab-10');
    case 'p9-sras-models':
      return allQs.filter((q) => q.chapterId === 'bab-13' && /kaku|sticky|informasi|Pigou|SRAS/i.test(q.prompt));
    case 'p10-risk-capital':
      return allQs.filter((q) => q.chapterId === 'bab-12' && /risiko|JIBOR|LIBOR|politik|modal|rupiah|kurs/i.test(q.prompt));
    case 'p11-growth-cycle':
      return allQs.filter((q) => q.chapterId === 'bab-9' && /Solow|Ak|retail|dikotomi|resesi|teknologi/i.test(q.prompt));
    default:
      return allQs.slice(0, 10);
  }
}

async function renderRelatedQuestions(pageId: string): Promise<void> {
  const allQs = await ensureUasBank();
  const relQs = getRelatedQuestionsForPage(pageId, allQs);
  const card = getEl('lab-related-card');
  if (!relQs.length) {
    card.classList.add('hidden');
    return;
  }
  card.classList.remove('hidden');

  if (!progress.relatedAnswers[pageId]) progress.relatedAnswers[pageId] = {};
  const ansMap = progress.relatedAnswers[pageId];

  const updateHeaderStats = (): void => {
    const total = relQs.length;
    let answered = 0;
    let correct = 0;
    let wrong = 0;
    relQs.forEach((q) => {
      const rec = ansMap[q.id];
      if (rec) {
        answered++;
        if (rec.isCorrect) correct++;
        else wrong++;
      }
    });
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
  listEl.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D', 'E'];

  let curIdx = relatedIndexMap[pageId] ?? 0;
  if (curIdx < 0 || curIdx >= relQs.length) curIdx = 0;
  relatedIndexMap[pageId] = curIdx;

  const q = relQs[curIdx];
  const saved = ansMap[q.id];
  const item = document.createElement('div');
  item.className = `lab-rel-item${saved ? (saved.isCorrect ? ' is-correct' : ' is-wrong') : ''}`;

  const header = document.createElement('div');
  header.className = 'question-meta';
  header.innerHTML = `
    <span class="pill pill-code">#${q.id.toUpperCase()}</span>
    <span class="pill pill-type">${q.type === 'true_false' ? 'Benar / Salah' : 'Pilihan Ganda'}</span>
    <span class="q-counter">Soal ${curIdx + 1} / ${relQs.length}</span>
  `;

  const promptP = document.createElement('p');
  promptP.className = 'lab-rel-prompt';
  promptP.textContent = q.prompt;

  const optsWrap = document.createElement('div');
  optsWrap.className = 'lab-rel-opts';

  const expEl = document.createElement('div');
  expEl.className = `lab-rel-exp${saved ? '' : ' hidden'}`;
  if (saved) expEl.textContent = q.explanation || '';

  const handlePick = (chosen: number | boolean): void => {
    if (ansMap[q.id]) return;
    const isCorrect =
      q.type === 'true_false' ? chosen === q.answer : q.type === 'single_choice' ? chosen === q.answer : false;
    ansMap[q.id] = { chosen, isCorrect };
    saveCourseProgress(progress);
    // Sync with global progress store (makro1-uas) so status, XP, correctCount & wrongCount stay unified!
    const globalStore = loadStore();
    recordAttempt(globalStore, 'makro1-uas', q.id, isCorrect);

    if (isCorrect) sound.playCorrect();
    else sound.playWrong();

    item.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
    expEl.textContent = q.explanation || '';
    expEl.classList.remove('hidden');
    renderMathSafe(expEl);

    optsWrap.querySelectorAll<HTMLButtonElement>('.lab-rel-opt').forEach((b) => {
      b.disabled = true;
      const bVal = b.dataset.val;
      const correctVal = q.type === 'true_false' ? String(q.answer) : q.type === 'single_choice' ? String(q.answer) : '';
      if (bVal === correctVal) b.classList.add('correct');
      else if (bVal === String(chosen) && !isCorrect) b.classList.add('wrong');
    });

    updateHeaderStats();
  };

  if (q.type === 'true_false') {
    [
      { label: '👍 BENAR', val: true },
      { label: '👎 SALAH', val: false }
    ].forEach((o) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-rel-opt';
      b.dataset.val = String(o.val);
      b.textContent = o.label;
      if (saved) {
        b.disabled = true;
        if (o.val === q.answer) b.classList.add('correct');
        else if (o.val === saved.chosen && !saved.isCorrect) b.classList.add('wrong');
      }
      b.addEventListener('click', () => handlePick(o.val));
      optsWrap.appendChild(b);
    });
  } else if (q.type === 'single_choice') {
    q.options.forEach((optText, oIdx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-rel-opt';
      b.dataset.val = String(oIdx);
      b.textContent = `${letters[oIdx] || oIdx + 1}. ${optText}`;
      if (saved) {
        b.disabled = true;
        if (oIdx === q.answer) b.classList.add('correct');
        else if (oIdx === saved.chosen && !saved.isCorrect) b.classList.add('wrong');
      }
      b.addEventListener('click', () => handlePick(oIdx));
      optsWrap.appendChild(b);
    });
  }

  const navRow = document.createElement('div');
  navRow.className = 'resume-actions';
  const prevRel = document.createElement('button');
  prevRel.type = 'button';
  prevRel.className = 'btn-3d btn-outline btn-sm';
  prevRel.textContent = '← Prev';
  prevRel.disabled = curIdx === 0;
  prevRel.addEventListener('click', () => {
    sound.playClick();
    relatedIndexMap[pageId] = Math.max(0, curIdx - 1);
    void renderRelatedQuestions(pageId);
  });

  const nextRel = document.createElement('button');
  nextRel.type = 'button';
  nextRel.className = 'btn-3d btn-green btn-sm';
  nextRel.textContent = 'Next →';
  nextRel.disabled = curIdx >= relQs.length - 1;
  nextRel.addEventListener('click', () => {
    sound.playClick();
    relatedIndexMap[pageId] = Math.min(relQs.length - 1, curIdx + 1);
    void renderRelatedQuestions(pageId);
  });

  navRow.appendChild(prevRel);
  navRow.appendChild(nextRel);

  item.appendChild(header);
  item.appendChild(promptP);
  item.appendChild(optsWrap);
  item.appendChild(expEl);
  listEl.appendChild(item);
  listEl.appendChild(navRow);

  updateHeaderStats();
  renderMathSafe(listEl);
}

function renderGraph(kind: GraphKind): void {
  const wrap = getEl('lab-graph-wrap');
  if (kind === 'none') {
    wrap.classList.add('hidden');
    return;
  }
  wrap.classList.remove('hidden');

  const svg = getEl('lab-svg-canvas');
  const controls = getEl('lab-slider-controls');
  const statusEl = getEl('lab-status-badges');
  const insightEl = getEl('lab-live-insight');

  const toX = (v: number): number => 48 + (v / 10) * 276;
  const toY = (v: number): number => 212 - (v / 10) * 188;
  const fmt = (d: number): string => (d > 0.05 ? 'Naik ↑' : d < -0.05 ? 'Turun ↓' : 'Tetap •');

  let svgInner = '';
  let xAxis = 'Output Nasional (Y)';
  let yAxis = 'Suku Bunga (r)';
  let s1Label = 'Fiskal (IS): G↑ / T↓';
  let s2Label = 'Moneter (LM): Mˢ↑';
  let showS2 = true;
  let badge1 = '';
  let badge2 = '';
  let insight = '';

  if (kind === 'is' || kind === 'lm' || kind === 'islm') {
    const f = kind === 'lm' ? 0 : s1;
    const m = kind === 'is' ? 0 : (kind === 'lm' ? s1 : s2);
    showS2 = kind === 'islm';
    if (kind === 'lm') s1Label = 'Moneter (LM): Mˢ↑ / P↓';

    const yStar = 5 + (f + m) / 2;
    const rStar = 5 + (f - m) / 2;
    const isY1 = Math.max(0.8, 10 + f - 9.2), isR1 = 10 + f - isY1;
    const isY2 = Math.min(9.2, 10 + f - 0.8), isR2 = 10 + f - isY2;
    const lmY1 = Math.max(0.8, 0.8 + m), lmR1 = lmY1 - m;
    const lmY2 = Math.min(9.2, 9.2 + m), lmR2 = lmY2 - m;

    svgInner = `
      <line x1="${toX(0.8)}" y1="${toY(9.2)}" x2="${toX(9.2)}" y2="${toY(0.8)}" stroke="#D5D5D5" stroke-width="2" stroke-dasharray="5 4" />
      <line x1="${toX(0.8)}" y1="${toY(0.8)}" x2="${toX(9.2)}" y2="${toY(9.2)}" stroke="#D5D5D5" stroke-width="2" stroke-dasharray="5 4" />
      <line x1="${toX(isY1)}" y1="${toY(isR1)}" x2="${toX(isY2)}" y2="${toY(isR2)}" stroke="#58CC02" stroke-width="3.2" stroke-linecap="round" />
      <line x1="${toX(lmY1)}" y1="${toY(lmR1)}" x2="${toX(lmY2)}" y2="${toY(lmR2)}" stroke="#2F9E44" stroke-width="3.2" stroke-linecap="round" />
      <line x1="${toX(yStar)}" y1="${toY(rStar)}" x2="${toX(yStar)}" y2="212" stroke="#89E219" stroke-width="1.5" stroke-dasharray="4 3" />
      <line x1="48" y1="${toY(rStar)}" x2="${toX(yStar)}" y2="${toY(rStar)}" stroke="#89E219" stroke-width="1.5" stroke-dasharray="4 3" />
      <circle cx="${toX(yStar)}" cy="${toY(rStar)}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
      <text x="${toX(isY2) - 18}" y="${toY(isR2) - 6}" font-size="11" font-weight="900" fill="#58CC02">IS</text>
      <text x="${toX(lmY2) - 22}" y="${toY(lmR2) + 14}" font-size="11" font-weight="900" fill="#2F9E44">LM</text>
      <text x="${Math.min(295, toX(yStar) + 8)}" y="${Math.max(24, toY(rStar) - 8)}" font-size="11" font-weight="900" fill="#237A34">E*</text>
    `;
    badge1 = `Output (Y*): ${fmt(yStar - 5)}`;
    badge2 = `Suku Bunga (r*): ${fmt(rStar - 5)}`;
    insight =
      f === 0 && m === 0
        ? 'Kondisi awal E₀. Geser slider di bawah untuk melihat pergeseran kurva, atau klik Reset kapan saja.'
        : `IS geser ${f > 0 ? 'kanan' : f < 0 ? 'kiri' : 'tetap'}, LM geser ${m > 0 ? 'kanan' : m < 0 ? 'kiri' : 'tetap'} → Y* ${fmt(yStar - 5)}, r* ${fmt(rStar - 5)}.`;
  } else if (kind === 'mf_float' || kind === 'mf_fixed') {
    yAxis = 'Nilai Tukar (e)';
    const f = s1;
    const m = kind === 'mf_fixed' ? f : s2; // in fixed, BI shifts LM* to match IS*!
    showS2 = kind === 'mf_float';
    s1Label = 'Fiskal / Tarif (IS*): G↑';
    s2Label = 'Moneter (LM*): Mˢ↑';

    const yStar = 5 + m;
    const eStar = 10 + f - yStar;
    const isY1 = Math.max(0.8, 10 + f - 9.2), isE1 = 10 + f - isY1;
    const isY2 = Math.min(9.2, 10 + f - 0.8), isE2 = 10 + f - isY2;

    svgInner = `
      <line x1="${toX(0.8)}" y1="${toY(9.2)}" x2="${toX(9.2)}" y2="${toY(0.8)}" stroke="#D5D5D5" stroke-width="2" stroke-dasharray="5 4" />
      <line x1="${toX(5)}" y1="${toY(9.2)}" x2="${toX(5)}" y2="${toY(0.8)}" stroke="#D5D5D5" stroke-width="2" stroke-dasharray="5 4" />
      ${kind === 'mf_fixed' ? `<line x1="48" y1="${toY(5)}" x2="328" y2="${toY(5)}" stroke="#FF9600" stroke-width="1.6" stroke-dasharray="4 3" />` : ''}
      <line x1="${toX(isY1)}" y1="${toY(isE1)}" x2="${toX(isY2)}" y2="${toY(isE2)}" stroke="#58CC02" stroke-width="3.2" />
      <line x1="${toX(yStar)}" y1="${toY(9.2)}" x2="${toX(yStar)}" y2="${toY(0.8)}" stroke="#2F9E44" stroke-width="3.2" />
      <circle cx="${toX(yStar)}" cy="${toY(eStar)}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
      <text x="${toX(isY2) - 22}" y="${toY(isE2) - 6}" font-size="11" font-weight="900" fill="#58CC02">IS*</text>
      <text x="${toX(yStar) + 6}" y="${toY(8.8)}" font-size="11" font-weight="900" fill="#2F9E44">LM*</text>
    `;
    badge1 = `Output (Y*): ${fmt(yStar - 5)}`;
    badge2 = `Kurs (e*): ${fmt(eStar - 5)}`;
    insight =
      kind === 'mf_fixed'
        ? f === 0
          ? 'Kurs tetap ē. Geser Fiskal (IS*) untuk melihat BI otomatis menggeser LM* agar kurs tetap!'
          : `Fiskal ${f > 0 ? 'ekspansif' : 'kontraktif'} menggeser IS*, lalu BI otomatis ${f > 0 ? 'menambah' : 'mengurangi'} Mˢ (LM* ikut geser) sehingga kurs tetap & Y* ${fmt(yStar - 5)}!`
        : f === 0 && m === 0
          ? 'Kurs mengambang (LM* vertikal). Coba geser Fiskal (Y tetap!) lalu coba Moneter (Y berubah!).'
          : `Kurs mengambang: Y* ${fmt(yStar - 5)}, Kurs e* ${fmt(eStar - 5)} (${eStar > 5.05 ? 'Apresiasi' : eStar < 4.95 ? 'Depresiasi' : 'Tetap'}).`;
  } else if (kind === 'adas') {
    yAxis = 'Tingkat Harga (P)';
    s1Label = 'Demand Shock (AD): M↑ / G↑';
    s2Label = 'Supply Shock (SRAS): Biaya↑ (geser kiri)';
    const ad = s1;
    const asUp = s2; // positive = adverse supply shock (SRAS shifts up/left)
    const yStar = 5 + (ad - asUp) / 2;
    const pStar = 5 + (ad + asUp) / 2;

    svgInner = `
      <line x1="${toX(5)}" y1="${toY(9.2)}" x2="${toX(5)}" y2="${toY(0.8)}" stroke="#333333" stroke-width="2.2" />
      <text x="${toX(5) + 5}" y="${toY(8.8)}" font-size="10" font-weight="900" fill="#333">LRAS (Ȳ)</text>
      <line x1="${toX(1)}" y1="${toY(9 + ad)}" x2="${toX(9)}" y2="${toY(1 + ad)}" stroke="#58CC02" stroke-width="3.2" />
      <line x1="${toX(1)}" y1="${toY(1 + asUp)}" x2="${toX(9)}" y2="${toY(9 + asUp)}" stroke="${asUp > 0 ? '#FF4B4B' : '#2F9E44'}" stroke-width="3.2" />
      <circle cx="${toX(yStar)}" cy="${toY(pStar)}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
      <text x="${toX(8.2)}" y="${toY(Math.max(1.2, 1.8 + ad))}" font-size="11" font-weight="900" fill="#58CC02">AD</text>
      <text x="${toX(7.5)}" y="${toY(Math.min(9.0, 8.2 + asUp))}" font-size="11" font-weight="900" fill="${asUp > 0 ? '#FF4B4B' : '#2F9E44'}">SRAS</text>
    `;
    badge1 = `Output (Y): ${fmt(yStar - 5)}`;
    badge2 = `Harga (P): ${fmt(pStar - 5)}`;
    insight =
      asUp > 0 && ad === 0
        ? 'Adverse Supply Shock (biaya energi/PPKM naik): SRAS geser kiri atas → Y turun & P naik (Stagflasi)!'
        : `Hasil AD–AS jangka pendek: Output Y ${fmt(yStar - 5)}, Tingkat Harga P ${fmt(pStar - 5)}.`;
  } else if (kind === 'phillips') {
    xAxis = 'Tingkat Pengangguran (u)';
    yAxis = 'Inflasi (π)';
    s1Label = 'Posisi Pengangguran (u vs uⁿ)';
    s2Label = 'Ekspektasi Inflasi E[π] / Shock (v)';
    const uVal = 5 + s1 * 1.5; // 2..8
    const expShift = s2; // -2..+2
    const piVal = Math.max(0.8, Math.min(9.2, 5 + expShift - 0.7 * (uVal - 5)));

    svgInner = `
      <line x1="${toX(5)}" y1="${toY(9.2)}" x2="${toX(5)}" y2="${toY(0.8)}" stroke="#333333" stroke-width="2" stroke-dasharray="4 3" />
      <text x="${toX(5) + 5}" y="${toY(8.8)}" font-size="10" font-weight="900" fill="#333">LRPC (uⁿ)</text>
      <line x1="${toX(1.5)}" y1="${toY(Math.min(9.4, 7.45 + expShift))}" x2="${toX(8.5)}" y2="${toY(Math.max(0.6, 2.55 + expShift))}" stroke="#58CC02" stroke-width="3.2" />
      <circle cx="${toX(uVal)}" cy="${toY(piVal)}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
      <text x="${toX(7.5)}" y="${toY(Math.max(1.2, 3.2 + expShift))}" font-size="11" font-weight="900" fill="#58CC02">SRPC</text>
    `;
    badge1 = `Pengangguran (u): ${fmt(uVal - 5)}`;
    badge2 = `Inflasi (π): ${fmt(piVal - 5)}`;
    insight = `Trade-off Kurva Phillips: u ${fmt(uVal - 5)} dan E[π] ${fmt(expShift)} → Inflasi π ${fmt(piVal - 5)}.`;
  }

  svg.innerHTML = `
    <line x1="48" y1="20" x2="48" y2="212" stroke="#4B4B4B" stroke-width="2.2" />
    <line x1="48" y1="212" x2="338" y2="212" stroke="#4B4B4B" stroke-width="2.2" />
    <text x="16" y="120" transform="rotate(-90 16 120)" font-size="11" font-weight="800" fill="#4B4B4B" text-anchor="middle">${yAxis}</text>
    <text x="193" y="236" font-size="11" font-weight="800" fill="#4B4B4B" text-anchor="middle">${xAxis}</text>
    ${svgInner}
  `;

  statusEl.innerHTML = `<span class="session-chip">${badge1}</span><span class="session-chip">${badge2}</span>`;
  insightEl.textContent = insight;

  controls.innerHTML = `
    <label class="lab-slider-row">
      <span>${s1Label}</span>
      <input id="lab-s1" type="range" min="-2" max="2" step="0.5" value="${s1}" />
    </label>
    ${
      showS2
        ? `<label class="lab-slider-row">
            <span>${s2Label}</span>
            <input id="lab-s2" type="range" min="-2" max="2" step="0.5" value="${s2}" />
          </label>`
        : ''
    }
  `;

  const el1 = document.getElementById('lab-s1') as HTMLInputElement | null;
  if (el1) {
    el1.addEventListener('input', () => {
      s1 = parseFloat(el1.value);
      renderGraph(kind);
    });
  }
  const el2 = document.getElementById('lab-s2') as HTMLInputElement | null;
  if (el2) {
    el2.addEventListener('input', () => {
      s2 = parseFloat(el2.value);
      renderGraph(kind);
    });
  }
}

function renderPage(): void {
  const idx = progress.currentPage;
  const page = PAGES[idx];
  s1 = 0;
  s2 = 0;

  saveCourseProgress(progress);
  updateCourseLandingBadge();

  getEl('lab-page-counter').textContent = `Hal. ${idx + 1} / ${PAGES.length}`;
  getEl('lab-progress-fill').style.width = `${Math.round(((idx + 1) / PAGES.length) * 100)}%`;
  getEl('lab-page-badge').textContent = page.badge;
  getEl('lab-page-title').textContent = page.title;

  // Render page jumper pills
  const pillsEl = getEl('lab-page-pills');
  pillsEl.innerHTML = '';
  PAGES.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isDone = progress.completedPages.includes(i);
    btn.className = `browse-ch-chip${i === idx ? ' active' : ''}`;
    btn.textContent = `${isDone ? '✓ ' : ''}${p.shortTitle}`;
    btn.addEventListener('click', () => {
      sound.playClick();
      progress.currentPage = i;
      renderPage();
    });
    pillsEl.appendChild(btn);
  });

  // Graph
  renderGraph(page.graph);

  // Summary
  const sumEl = getEl('lab-page-summary');
  sumEl.innerHTML = page.summaryHtml;
  renderMathSafe(sumEl);

  // Mini-quiz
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

      // Sync Mini-Tes Pemahaman with global progress counter too
      recordAttempt(loadStore(), 'lab-makro', `lab-${page.id}`, isRight);

      if (!progress.completedPages.includes(idx)) progress.completedPages.push(idx);
      if (isRight && !progress.correctPages.includes(idx)) progress.correctPages.push(idx);
      saveCourseProgress(progress);
      updateCourseLandingBadge();

      fb.textContent = `${isRight ? '✅ Benar! ' : '❌ Kurang tepat. '}${page.quiz.explanation}`;
      fb.className = `lab-drill-feedback ${isRight ? 'ok' : 'err'}`;
      renderMathSafe(fb);
    });
    optsEl.appendChild(btn);
  });

  renderMathSafe(getEl('lab-drill-card'));
  void renderRelatedQuestions(page.id);

  // Prev / Next buttons
  const prevBtn = getEl<HTMLButtonElement>('btn-lab-prev');
  const nextBtn = getEl<HTMLButtonElement>('btn-lab-next');
  prevBtn.disabled = idx === 0;
  nextBtn.textContent = idx === PAGES.length - 1 ? '🎉 SELESAI & SIMPAN RECORD' : 'SELANJUTNYA →';

  window.scrollTo({ top: 0, behavior: 'instant' });
}

function finishCourseAndRecord(): void {
  const elapsedSec = Math.max(5, Math.round((Date.now() - progress.startedAt) / 1000));
  const doneCount = Math.max(1, progress.completedPages.length);
  const correctCount = progress.correctPages.length;

  const rec: SessionRecord = {
    id: `lab-${Date.now().toString(36)}`,
    deckId: 'lab-makro-interaktif',
    deckTitle: 'Kursus Interaktif Makroekonomi (12 Hal.)',
    finishedAt: new Date().toISOString(),
    totalQuestions: doneCount,
    correctCount,
    accuracy: Math.round((correctCount / doneCount) * 100),
    totalDurationSec: elapsedSec,
    sessionWallSec: elapsedSec,
    idleDurationSec: 0,
    avgSecPerQuestion: Number((elapsedSec / doneCount).toFixed(1)),
    byType: {
      single_choice: {
        count: doneCount,
        correct: correctCount,
        totalSec: elapsedSec,
        avgSec: Number((elapsedSec / doneCount).toFixed(1))
      }
    },
    items: []
  };

  appendSessionRecord(rec);
  sound.playComplete();
  alert(`🎉 Keren! Kursus Interaktif selesai (${correctCount}/${doneCount} mini-tes benar) dan sudah tercatat di Profil & Analisis!`);
  // Reset startedAt for next run, keep completedPages
  progress.startedAt = Date.now();
  saveCourseProgress(progress);
  updateCourseLandingBadge();
}

function bindMakroLabControls(): void {
  getEl('btn-lab-reset-graph').onclick = () => {
    sound.playClick();
    s1 = 0;
    s2 = 0;
    renderGraph(PAGES[progress.currentPage].graph);
  };

  getEl('btn-lab-reset-related').onclick = () => {
    const page = PAGES[progress.currentPage];
    if (!confirm(`Reset progress latihan soal terkait di halaman "${page.shortTitle}"?`)) return;
    sound.playClick();
    progress.relatedAnswers[page.id] = {};
    relatedIndexMap[page.id] = 0;
    saveCourseProgress(progress);
    void renderRelatedQuestions(page.id);
  };

  getEl('btn-lab-prev').onclick = () => {
    if (progress.currentPage > 0) {
      sound.playClick();
      progress.currentPage--;
      renderPage();
    }
  };

  getEl('btn-lab-next').onclick = () => {
    sound.playClick();
    if (progress.currentPage < PAGES.length - 1) {
      progress.currentPage++;
      renderPage();
    } else {
      finishCourseAndRecord();
    }
  };
}

export function openLabCourse(): void {
  progress = loadCourseProgress();
  document.getElementById('mikro-inline-stack')?.remove();
  document.querySelector('#screen-lab .bottom-cta-bar')?.classList.remove('hidden');
  getEl('btn-back-from-lab').onclick = null;
  getEl('lab-drill-card').classList.remove('hidden');
  const summaryCard = getEl('lab-page-summary').closest('.lab-card') as HTMLElement | null;
  if (summaryCard) summaryCard.classList.remove('hidden');
  bindMakroLabControls();
  renderPage();
}

export function initLab(): void {
  updateCourseLandingBadge();
}
