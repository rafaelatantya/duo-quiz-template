import { sound } from './audio';

interface DynamicScenario {
  prompt: string;
  fiscal: number;
  monetary: number;
  options: string[];
  answer: number;
  explanation: string;
}

const DYNAMIC_SCENARIOS: DynamicScenario[] = [
  {
    prompt: 'Pemerintah menaikkan belanja infrastruktur ($G \\uparrow$) tanpa mengubah jumlah uang beredar ($M^s$). Apa dampaknya pada $(Y^*, r^*)$?',
    fiscal: 2,
    monetary: 0,
    options: [
      'IS geser kanan → Y* naik, r* naik (crowding out)',
      'IS geser kiri → Y* turun, r* turun',
      'LM geser kanan → Y* naik, r* turun',
      'LM geser kiri → Y* turun, r* naik'
    ],
    answer: 0,
    explanation: 'Ekspansi fiskal ($G \\uparrow$) menggeser kurva IS ke kanan. Output ($Y^*$) naik, permintaan uang transaksi naik sehingga $r^*$ ikut naik (crowding out).'
  },
  {
    prompt: 'Bank Indonesia menurunkan suku bunga acuan & membeli SBN ($M^s \\uparrow$). Apa dampaknya pada $(Y^*, r^*)$?',
    fiscal: 0,
    monetary: 2,
    options: [
      'IS geser kanan → Y* naik, r* naik',
      'LM geser kanan/bawah → Y* naik, r* turun (I↑)',
      'LM geser kiri/atas → Y* turun, r* naik',
      'IS geser kiri → Y* turun, r* turun'
    ],
    answer: 1,
    explanation: 'Ekspansi moneter ($M^s \\uparrow$) menambah likuiditas sehingga LM bergeser ke kanan/bawah: $r^*$ turun, mendorong investasi ($I \\uparrow$) dan $Y^*$ naik.'
  },
  {
    prompt: 'Pemerintah menaikkan tarif PPN / pajak ($T \\uparrow$) untuk menekan defisit anggaran. Apa dampaknya pada $(Y^*, r^*)$?',
    fiscal: -2,
    monetary: 0,
    options: [
      'IS geser kanan → Y* naik, r* naik',
      'LM geser kiri → Y* turun, r* naik',
      'IS geser kiri → Y* turun, r* turun',
      'LM geser kanan → Y* naik, r* turun'
    ],
    answer: 2,
    explanation: 'Kontraksi fiskal ($T \\uparrow$) menurunkan konsumsi ($C \\downarrow$) sehingga kurva IS bergeser ke kiri: $Y^*$ turun dan $r^*$ ikut turun.'
  },
  {
    prompt: 'Untuk mengerem inflasi, Bank Sentral menaikkan Giro Wajib Minimum ($M^s \\downarrow$). Apa dampaknya pada $(Y^*, r^*)$?',
    fiscal: 0,
    monetary: -2,
    options: [
      'LM geser kiri/atas → Y* turun, r* naik',
      'LM geser kanan/bawah → Y* naik, r* turun',
      'IS geser kiri → Y* turun, r* turun',
      'IS geser kanan → Y* naik, r* naik'
    ],
    answer: 0,
    explanation: 'Pengetatan moneter ($M^s \\downarrow$) menggeser LM ke kiri/atas: $r^*$ naik sehingga investasi turun dan $Y^*$ melambat.'
  },
  {
    prompt: 'Policy Mix: Pemerintah menaikkan belanja ($G \\uparrow$) BERSAMAAN dengan Bank Sentral menambah uang beredar ($M^s \\uparrow$). Apa dampaknya?',
    fiscal: 2,
    monetary: 2,
    options: [
      'Y* turun tajam, r* stabil',
      'Y* naik tajam (↑↑), r* relatif stabil/ambigu',
      'Y* stabil, r* naik tajam',
      'Y* naik sedikit, r* turun tajam'
    ],
    answer: 1,
    explanation: 'IS geser kanan ($Y \\uparrow, r \\uparrow$) + LM geser kanan ($Y \\uparrow, r \\downarrow$) membuat $Y^*$ naik tajam tanpa crowding out karena efek pada $r^*$ saling menetralkan!'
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

let fiscalShift = 0; // -2 .. +2
let monetaryShift = 0; // -2 .. +2
let currentScenarioIdx = 0;
let scenarioAnswered = false;

function updateISLMGraph(): void {
  // Coordinate space: Y in [0..10], r in [0..10]
  // Baseline IS0: r = 10 - Y; shifted IS: r = (10 + fiscalShift) - Y
  // Baseline LM0: r = Y;      shifted LM: r = Y - monetaryShift
  // Intersection: Y* = 5 + (fiscalShift + monetaryShift)/2, r* = 5 + (fiscalShift - monetaryShift)/2
  const yStar = 5 + (fiscalShift + monetaryShift) / 2;
  const rStar = 5 + (fiscalShift - monetaryShift) / 2;

  // Map data [0..10] -> SVG [48..328] for X, [212..24] for Y
  const toX = (y: number): number => 48 + (y / 10) * 276;
  const toY = (r: number): number => 212 - (r / 10) * 188;

  // Compute clipped endpoints for shifted IS: r = 10 + f - Y
  const isY1 = Math.max(0.8, 10 + fiscalShift - 9.2);
  const isR1 = 10 + fiscalShift - isY1;
  const isY2 = Math.min(9.2, 10 + fiscalShift - 0.8);
  const isR2 = 10 + fiscalShift - isY2;

  // Compute clipped endpoints for shifted LM: r = Y - m
  const lmY1 = Math.max(0.8, 0.8 + monetaryShift);
  const lmR1 = lmY1 - monetaryShift;
  const lmY2 = Math.min(9.2, 9.2 + monetaryShift);
  const lmR2 = lmY2 - monetaryShift;

  const isLine = getEl<SVGLineElement>('svg-is-active');
  isLine.setAttribute('x1', String(toX(isY1)));
  isLine.setAttribute('y1', String(toY(isR1)));
  isLine.setAttribute('x2', String(toX(isY2)));
  isLine.setAttribute('y2', String(toY(isR2)));

  const lmLine = getEl<SVGLineElement>('svg-lm-active');
  lmLine.setAttribute('x1', String(toX(lmY1)));
  lmLine.setAttribute('y1', String(toY(lmR1)));
  lmLine.setAttribute('x2', String(toX(lmY2)));
  lmLine.setAttribute('y2', String(toY(lmR2)));

  const ex = toX(yStar);
  const ey = toY(rStar);

  const dot = getEl<SVGCircleElement>('svg-eq-dot');
  dot.setAttribute('cx', String(ex));
  dot.setAttribute('cy', String(ey));

  const dropX = getEl<SVGLineElement>('svg-drop-x');
  dropX.setAttribute('x1', String(ex));
  dropX.setAttribute('y1', String(ey));
  dropX.setAttribute('x2', String(ex));
  dropX.setAttribute('y2', '212');

  const dropY = getEl<SVGLineElement>('svg-drop-y');
  dropY.setAttribute('x1', '48');
  dropY.setAttribute('y1', String(ey));
  dropY.setAttribute('x2', String(ex));
  dropY.setAttribute('y2', String(ey));

  const eqLabel = getEl<SVGTextElement>('svg-eq-label');
  eqLabel.setAttribute('x', String(Math.min(285, ex + 8)));
  eqLabel.setAttribute('y', String(Math.max(24, ey - 8)));

  // Live delta badges & explanation
  const dy = yStar - 5;
  const dr = rStar - 5;
  const fmt = (d: number): string => (d > 0.05 ? 'Naik ↑' : d < -0.05 ? 'Turun ↓' : 'Tetap •');

  getEl('lab-y-status').textContent = `Output (Y*): ${fmt(dy)}`;
  getEl('lab-r-status').textContent = `Suku Bunga (r*): ${fmt(dr)}`;

  const insight = getEl('lab-live-insight');
  if (fiscalShift === 0 && monetaryShift === 0) {
    insight.textContent = 'Kondisi awal E₀(Y₀, r₀). Geser slider Fiskal (IS) atau Moneter (LM) di bawah untuk melihat pergeseran kurva secara langsung!';
  } else if (fiscalShift > 0 && monetaryShift === 0) {
    insight.textContent = 'Fiskal Ekspansif (G↑ / T↓): IS geser ke kanan → Output Y* naik, permintaan uang naik → Suku bunga r* naik (memicu crowding out investasi swasta).';
  } else if (fiscalShift < 0 && monetaryShift === 0) {
    insight.textContent = 'Fiskal Kontraktif (G↓ / T↑): IS geser ke kiri → Output Y* turun dan suku bunga r* turun (membantu investasi swasta).';
  } else if (monetaryShift > 0 && fiscalShift === 0) {
    insight.textContent = 'Moneter Ekspansif (Mˢ↑): LM geser ke kanan/bawah → Suku bunga r* turun → Investasi (I↑) terangsang sehingga Output Y* meningkat.';
  } else if (monetaryShift < 0 && fiscalShift === 0) {
    insight.textContent = 'Moneter Kontraktif (Mˢ↓): LM geser ke kiri/atas → Suku bunga r* naik → Investasi (I↓) melambat dan Output Y* turun.';
  } else if (fiscalShift > 0 && monetaryShift > 0) {
    insight.textContent = 'Policy Mix Ekspansif (G↑ + Mˢ↑): IS & LM sama-sama geser ke kanan → Output Y* melonjak tajam (↑↑) sementara r* relatif stabil!';
  } else {
    insight.textContent = `Kombinasi kebijakan: IS geser ${fiscalShift > 0 ? 'kanan' : 'kiri'} dan LM geser ${monetaryShift > 0 ? 'kanan' : 'kiri'} → Output Y* ${fmt(dy)}, Suku bunga r* ${fmt(dr)}.`;
  }
}

function setSliders(f: number, m: number): void {
  fiscalShift = f;
  monetaryShift = m;
  getEl<HTMLInputElement>('slider-fiscal').value = String(f);
  getEl<HTMLInputElement>('slider-monetary').value = String(m);
  updateISLMGraph();
}

function renderDynamicDrill(): void {
  const sc = DYNAMIC_SCENARIOS[currentScenarioIdx];
  scenarioAnswered = false;
  getEl('lab-drill-prompt').textContent = sc.prompt;
  const fb = getEl('lab-drill-feedback');
  fb.classList.add('hidden');
  fb.textContent = '';

  const optsEl = getEl('lab-drill-options');
  optsEl.innerHTML = '';
  sc.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.innerHTML = `<span class="choice-key">${['A', 'B', 'C', 'D'][idx]}</span><span>${opt}</span>`;
    btn.addEventListener('click', () => {
      if (scenarioAnswered) return;
      scenarioAnswered = true;
      const isRight = idx === sc.answer;
      optsEl.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((b, bIdx) => {
        b.disabled = true;
        if (bIdx === sc.answer) b.classList.add('correct');
        else if (bIdx === idx && !isRight) b.classList.add('wrong');
      });

      if (isRight) sound.playCorrect();
      else sound.playWrong();

      // Animate the live IS-LM graph to match the scenario!
      setSliders(sc.fiscal, sc.monetary);

      fb.textContent = `${isRight ? '✅ Tepat! ' : '❌ Belum tepat. '}${sc.explanation} (Lihat grafik di atas yang otomatis bergeser!)`;
      fb.className = `lab-drill-feedback ${isRight ? 'ok' : 'err'}`;
      renderMathSafe(fb);
    });
    optsEl.appendChild(btn);
  });

  renderMathSafe(getEl('lab-drill-card'));
}

export function initLab(): void {
  const fSlider = getEl<HTMLInputElement>('slider-fiscal');
  const mSlider = getEl<HTMLInputElement>('slider-monetary');

  fSlider.addEventListener('input', () => {
    fiscalShift = parseFloat(fSlider.value);
    updateISLMGraph();
  });

  mSlider.addEventListener('input', () => {
    monetaryShift = parseFloat(mSlider.value);
    updateISLMGraph();
  });

  document.querySelectorAll<HTMLButtonElement>('.lab-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playClick();
      const f = parseFloat(btn.dataset.f || '0');
      const m = parseFloat(btn.dataset.m || '0');
      setSliders(f, m);
    });
  });

  getEl('btn-lab-next-drill').addEventListener('click', () => {
    sound.playClick();
    currentScenarioIdx = (currentScenarioIdx + 1) % DYNAMIC_SCENARIOS.length;
    setSliders(0, 0);
    renderDynamicDrill();
  });

  updateISLMGraph();
  renderDynamicDrill();
  renderMathSafe(getEl('screen-lab'));
}
