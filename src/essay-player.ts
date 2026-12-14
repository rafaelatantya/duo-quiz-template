import { sound } from './audio';
import type { EssayQuestion, QuestionBank } from './types';

interface EssayEntry {
  courseBadge: string;
  question: EssayQuestion;
  steps: string[];
  animKind: 'adas_tight' | 'mf_float' | 'phillips' | 'monopoly' | 'supply_inc' | 'surplus' | 'formula';
}

const ESSAY_PLAYER_KEY = 'quiz_atantya_essay_player_v1';

let entries: EssayEntry[] = [];
let currentPage = 0;
let currentStep = 0;
let playTimer: number | null = null;

function getEl<T extends Element = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing Essay Player element: #${id}`);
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

function detectAnimKind(q: EssayQuestion): EssayEntry['animKind'] {
  const txt = `${q.id} ${q.prompt} ${q.explanation || ''}`.toLowerCase();
  if (txt.includes('uang ketat') || txt.includes('ad') && txt.includes('jangka panjang')) return 'adas_tight';
  if (txt.includes('mundell') || txt.includes('mengambang')) return 'mf_float';
  if (txt.includes('phillips')) return 'phillips';
  if (txt.includes('increasing cost') || txt.includes('penawaran jangka panjang')) return 'supply_inc';
  if (txt.includes('monopoli') || txt.includes('mr = mc')) return 'monopoly';
  if (txt.includes('surplus konsumen') || txt.includes('brokoli')) return 'surplus';
  return 'formula';
}

function splitSteps(q: EssayQuestion): string[] {
  const raw = (q.explanation || '').trim();
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const steps = [`🎯 Pahami Soal: ${q.prompt}`];
  lines.forEach((l) => steps.push(l));
  if (q.sampleAnswer) {
    steps.push(`✅ Kesimpulan / Jawaban Akhir: ${q.sampleAnswer}`);
  }
  return steps;
}

function stopPlayback(): void {
  if (playTimer !== null) {
    window.clearInterval(playTimer);
    playTimer = null;
  }
  const btn = document.getElementById('btn-ep-play');
  if (btn) btn.textContent = '▶ Play';
}

function togglePlayback(): void {
  if (playTimer !== null) {
    stopPlayback();
    return;
  }
  const entry = entries[currentPage];
  if (!entry) return;
  if (currentStep >= entry.steps.length - 1) {
    currentStep = 0;
    renderStepState();
  }
  getEl('btn-ep-play').textContent = '⏸ Pause';
  playTimer = window.setInterval(() => {
    const cur = entries[currentPage];
    if (!cur) {
      stopPlayback();
      return;
    }
    if (currentStep < cur.steps.length - 1) {
      currentStep++;
      sound.playClick();
      renderStepState();
    } else {
      stopPlayback();
      sound.playCorrect();
    }
  }, 3000);
}

function renderAnimatedStage(entry: EssayEntry, stepIdx: number): void {
  const stage = getEl('ep-anim-stage');
  const maxStep = Math.max(1, entry.steps.length - 1);
  const prog = stepIdx / maxStep; // 0 .. 1

  if (entry.animKind === 'adas_tight') {
    // Step 0: initial E0; Step 1: AD shifts left (recession); Step 2+: SRAS shifts down to LRAS
    const adShift = stepIdx >= 1 ? -48 : 0;
    const srasShift = stepIdx >= 2 ? 42 : 0;
    const eqX = stepIdx === 0 ? 186 : stepIdx === 1 ? 150 : 186;
    const eqY = stepIdx === 0 ? 115 : stepIdx === 1 ? 130 : 162;
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="186" y1="24" x2="186" y2="196" stroke="#333" stroke-width="2" />
        <text x="192" y="34" font-size="10" font-weight="900" fill="#333">LRAS (Ȳ)</text>
        <line x1="90" y1="36" x2="290" y2="180" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <line x1="90" y1="175" x2="290" y2="45" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <g class="svg-anim-group" style="transform: translate(${adShift}px, 0px)">
          <line x1="90" y1="36" x2="290" y2="180" stroke="#58CC02" stroke-width="3.2" />
          <text x="275" y="172" font-size="11" font-weight="900" fill="#58CC02">AD</text>
        </g>
        <g class="svg-anim-group" style="transform: translate(0px, ${srasShift}px)">
          <line x1="90" y1="175" x2="290" y2="45" stroke="#2F9E44" stroke-width="3.2" />
          <text x="276" y="42" font-size="11" font-weight="900" fill="#2F9E44">SRAS</text>
        </g>
        <circle class="svg-anim-group" cx="${eqX}" cy="${eqY}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Y)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Harga (P)</text>
      </svg>
    `;
    return;
  }

  if (entry.animKind === 'mf_float') {
    const lmShift = stepIdx >= 1 ? 52 : 0;
    const isShift = stepIdx >= 2 ? 42 : 0;
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="160" y1="24" x2="160" y2="196" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <line x1="80" y1="40" x2="280" y2="180" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <g class="svg-anim-group" style="transform: translate(${isShift}px, 0px)">
          <line x1="80" y1="40" x2="280" y2="180" stroke="#58CC02" stroke-width="3.2" />
          <text x="268" y="170" font-size="11" font-weight="900" fill="#58CC02">IS*</text>
        </g>
        <g class="svg-anim-group" style="transform: translate(${lmShift}px, 0px)">
          <line x1="160" y1="24" x2="160" y2="196" stroke="#2F9E44" stroke-width="3.2" />
          <text x="166" y="38" font-size="11" font-weight="900" fill="#2F9E44">LM*</text>
        </g>
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Y)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Kurs (e)</text>
      </svg>
    `;
    return;
  }

  if (entry.animKind === 'monopoly') {
    const showDwl = stepIdx >= 2 ? 0.3 : 0;
    const eqX = stepIdx >= 1 ? 155 : 230;
    const eqY = stepIdx >= 1 ? 82 : 138;
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <polygon points="155,82 230,138 155,138" fill="#FF4B4B" opacity="${showDwl}" class="svg-anim-group" />
        <line x1="65" y1="30" x2="305" y2="188" stroke="#2F9E44" stroke-width="2.8" />
        <line x1="65" y1="30" x2="185" y2="196" stroke="#58CC02" stroke-width="2.5" stroke-dasharray="5 3" />
        <line x1="46" y1="138" x2="320" y2="138" stroke="#FF4B4B" stroke-width="2.6" />
        <circle class="svg-anim-group" cx="${eqX}" cy="${eqY}" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
        <text x="290" y="176" font-size="11" font-weight="900" fill="#2F9E44">D</text>
        <text x="188" y="188" font-size="11" font-weight="900" fill="#58CC02">MR</text>
        <text x="302" y="132" font-size="11" font-weight="900" fill="#FF4B4B">MC</text>
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Q)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Harga (P)</text>
      </svg>
    `;
    return;
  }

  // Formula / Step-by-step animated visual card for algebraic essays
  stage.innerHTML = `
    <div class="ep-formula-stage">
      <div class="ep-stage-badge">Step ${stepIdx + 1} dari ${entry.steps.length} • ${Math.round(prog * 100)}%</div>
      <div class="ep-stage-text">${entry.steps[stepIdx]}</div>
    </div>
  `;
  renderMathSafe(stage);
}

function renderStepState(): void {
  const entry = entries[currentPage];
  if (!entry) return;
  const maxIdx = entry.steps.length - 1;
  if (currentStep > maxIdx) currentStep = maxIdx;

  const scrubber = getEl<HTMLInputElement>('ep-scrubber');
  scrubber.max = String(maxIdx);
  scrubber.value = String(currentStep);
  getEl('ep-step-label').textContent = `Step ${currentStep + 1} / ${entry.steps.length}`;

  renderAnimatedStage(entry, currentStep);

  // Render cumulative step trail (steps 0..currentStep highlighted)
  const trail = getEl('ep-step-trail');
  trail.innerHTML = '';
  entry.steps.forEach((txt, idx) => {
    const row = document.createElement('div');
    row.className = `ep-step-row${idx === currentStep ? ' active' : idx < currentStep ? ' done' : ' locked'}`;
    row.innerHTML = `<span class="ep-step-dot">${idx + 1}</span><span>${txt}</span>`;
    row.addEventListener('click', () => {
      stopPlayback();
      sound.playClick();
      currentStep = idx;
      renderStepState();
    });
    trail.appendChild(row);
  });

  renderMathSafe(trail);
}

function renderEssayPage(): void {
  stopPlayback();
  const entry = entries[currentPage];
  if (!entry) return;
  currentStep = 0;

  try {
    localStorage.setItem(ESSAY_PLAYER_KEY, String(currentPage));
  } catch {
    // ignore
  }

  getEl('ep-page-counter').textContent = `Esai ${currentPage + 1} / ${entries.length}`;
  getEl('ep-progress-fill').style.width = `${Math.round(((currentPage + 1) / entries.length) * 100)}%`;
  getEl('ep-course-badge').textContent = `${entry.courseBadge} • #${entry.question.id.toUpperCase()}`;

  // Page jumper chips
  const bar = getEl('ep-page-pills');
  bar.innerHTML = '';
  entries.forEach((e, i) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `browse-ch-chip${i === currentPage ? ' active' : ''}`;
    chip.textContent = `${i + 1}. ${e.courseBadge.split(' ')[0]}`;
    chip.addEventListener('click', () => {
      sound.playClick();
      currentPage = i;
      renderEssayPage();
    });
    bar.appendChild(chip);
  });

  getEl<HTMLButtonElement>('btn-ep-page-prev').disabled = currentPage === 0;
  getEl<HTMLButtonElement>('btn-ep-page-next').disabled = currentPage >= entries.length - 1;

  renderStepState();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function loadAllEssays(): Promise<void> {
  if (entries.length) return;
  const sources = [
    { url: './data/makro1-uas.json', badge: 'Makro UAS' },
    { url: './data/mikro1-uas.json', badge: 'Mikro UAS' }
  ];

  const loaded: EssayEntry[] = [];
  for (const s of sources) {
    try {
      const res = await fetch(s.url, { cache: 'no-cache' });
      if (!res.ok) continue;
      const bank = (await res.json()) as QuestionBank;
      bank.questions
        .filter((q): q is EssayQuestion => q.type === 'essay')
        .forEach((q) => {
          loaded.push({
            courseBadge: s.badge,
            question: q,
            steps: splitSteps(q),
            animKind: detectAnimKind(q)
          });
        });
    } catch {
      // ignore
    }
  }
  entries = loaded;
  const saved = localStorage.getItem(ESSAY_PLAYER_KEY);
  if (saved && /^\d+$/.test(saved)) {
    currentPage = Math.max(0, Math.min(entries.length - 1, Number(saved)));
  }
}

export async function openEssayPlayer(): Promise<void> {
  await loadAllEssays();
  if (!entries.length) return;
  renderEssayPage();
}

export function initEssayPlayer(): void {
  getEl('btn-ep-play').addEventListener('click', () => {
    sound.playClick();
    togglePlayback();
  });

  getEl('btn-ep-step-prev').addEventListener('click', () => {
    stopPlayback();
    if (currentStep > 0) {
      sound.playClick();
      currentStep--;
      renderStepState();
    }
  });

  getEl('btn-ep-step-next').addEventListener('click', () => {
    stopPlayback();
    const entry = entries[currentPage];
    if (entry && currentStep < entry.steps.length - 1) {
      sound.playClick();
      currentStep++;
      renderStepState();
    }
  });

  getEl('btn-ep-replay').addEventListener('click', () => {
    stopPlayback();
    sound.playClick();
    currentStep = 0;
    renderStepState();
  });

  const scrubber = getEl<HTMLInputElement>('ep-scrubber');
  scrubber.addEventListener('input', () => {
    stopPlayback();
    currentStep = parseInt(scrubber.value, 10) || 0;
    renderStepState();
  });

  getEl('btn-ep-page-prev').addEventListener('click', () => {
    if (currentPage > 0) {
      sound.playClick();
      currentPage--;
      renderEssayPage();
    }
  });

  getEl('btn-ep-page-next').addEventListener('click', () => {
    if (currentPage < entries.length - 1) {
      sound.playClick();
      currentPage++;
      renderEssayPage();
    }
  });
}
