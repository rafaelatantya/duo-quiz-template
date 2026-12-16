import { sound } from './audio';
import type { EssayQuestion, QuestionBank } from './types';

export type EssaySubject = 'makro' | 'mikro' | 'bocoran';

interface EssayEntry {
  subject: EssaySubject;
  courseBadge: string;
  question: EssayQuestion;
  steps: string[];
  animKind: 'adas_tight' | 'mf_float' | 'monopoly' | 'formula';
}

const ESSAY_PLAYER_KEY = 'quiz_atantya_essay_player_v2';

const cache: Record<EssaySubject, EssayEntry[]> = { makro: [], mikro: [], bocoran: [] };
let activeSubject: EssaySubject = 'makro';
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
  if (txt.includes('uang ketat') || (txt.includes('ad') && txt.includes('jangka panjang'))) return 'adas_tight';
  if (txt.includes('mundell') || txt.includes('mengambang')) return 'mf_float';
  if (txt.includes('monopoli') || txt.includes('mr = mc')) return 'monopoly';
  return 'formula';
}

function splitSteps(q: EssayQuestion): string[] {
  const lines = (q.explanation || '')
    .trim()
    .split('\n')
    .map((l) => l.trim().replace(/^\d+\.\s*/, ''))
    .filter(Boolean);
  const steps: string[] = [];
  lines.forEach((l) => steps.push(l));
  if (q.sampleAnswer) {
    steps.push(`✅ Jawaban Akhir: ${q.sampleAnswer}`);
  }
  return steps;
}

function getEntries(): EssayEntry[] {
  return cache[activeSubject];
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
  const entry = getEntries()[currentPage];
  if (!entry) return;
  if (currentStep >= entry.steps.length - 1) {
    currentStep = 0;
    updateStepAnimation();
  }
  getEl('btn-ep-play').textContent = '⏸ Pause';
  playTimer = window.setInterval(() => {
    const cur = getEntries()[currentPage];
    if (!cur) {
      stopPlayback();
      return;
    }
    if (currentStep < cur.steps.length - 1) {
      currentStep++;
      sound.playClick();
      updateStepAnimation();
    } else {
      stopPlayback();
      sound.playCorrect();
    }
  }, 2800);
}

// Mount SVG ONCE per page so CSS transform transitions glide smoothly!
function mountStageOnce(entry: EssayEntry): void {
  const stage = getEl('ep-anim-stage');
  const controlsCard = stage.parentElement;
  const scrubberRow = controlsCard?.querySelector('.ep-scrubber-row') as HTMLElement | null;
  const controlsRow = controlsCard?.querySelector('.ep-controls-row') as HTMLElement | null;
  const trailCard = getEl('ep-step-trail').closest('.lab-card') as HTMLElement | null;

  // For Mikro UAS & Bocoran UAS essays, render flat (no nested cards!) with 480p/720p switcher, toggleable full explanation, and zoomable graph!
  if (activeSubject === 'mikro' || activeSubject === 'bocoran') {
    if (controlsCard) controlsCard.classList.add('ep-flat-stage');
    const sdUrl = `./assets/videos/${entry.question.id}.mp4`;
    const hdUrl = `./assets/videos/hd/${entry.question.id}.mp4`;
    const imgUrl = entry.question.explanationImage || '';
    stage.innerHTML = `
      <video
        id="ep-manim-video"
        class="manim-video"
        src="${sdUrl}"
        controls
        playsinline
        preload="metadata"
      ></video>
      <div class="ep-quality-row">
        <span class="ep-quality-lbl">Resolusi:</span>
        <div class="ep-quality-pills">
          <button type="button" class="browse-ch-chip active" data-q="sd">480p (Default)</button>
          <button type="button" class="browse-ch-chip" data-q="hd">720p HD</button>
        </div>
      </div>
      <button id="btn-ep-toggle-ans" type="button" class="btn-3d btn-outline btn-block" style="margin-top: 12px;">
        📖 TAMPILKAN PEMBAHASAN LENGKAP${imgUrl ? ' & GRAFIK' : ''}
      </button>
      <div id="ep-flat-answer" class="ep-flat-answer hidden">
        <div id="ep-collapsed-steps" class="ep-step-trail"></div>
        ${
          imgUrl
            ? `
          <div style="margin-top: 12px;">
            <img id="ep-static-graph" src="${imgUrl}" class="feedback-image" style="cursor:zoom-in;border:none;padding:0;border-radius:8px;" alt="Grafik pembahasan" loading="lazy" />
            <div class="feedback-image-actions" style="margin-top: 8px;">
              <button id="btn-ep-zoom-img" type="button" class="img-action-btn">🔍 Perbesar</button>
              <a class="img-action-btn" href="${imgUrl}" target="_blank" rel="noopener noreferrer">↗ Tab Baru</a>
            </div>
          </div>
        `
            : ''
        }
        ${entry.question.detailedExplanation ? `<div id="ep-collapsed-reasoning" style="margin-top: 14px;"></div>` : ''}
      </div>
    `;

    const videoEl = stage.querySelector<HTMLVideoElement>('#ep-manim-video');
    stage.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!videoEl) return;
        const targetQ = btn.dataset.q;
        const nextSrc = targetQ === 'hd' ? hdUrl : sdUrl;
        if (videoEl.getAttribute('src') === nextSrc) return;
        sound.playClick();
        const curTime = videoEl.currentTime || 0;
        const wasPlaying = !videoEl.paused;
        stage.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        videoEl.setAttribute('src', nextSrc);
        videoEl.load();
        videoEl.addEventListener(
          'loadedmetadata',
          () => {
            videoEl.currentTime = Math.min(curTime, videoEl.duration || curTime);
            if (wasPlaying) void videoEl.play();
          },
          { once: true }
        );
      });
    });

    const toggleBtn = stage.querySelector<HTMLButtonElement>('#btn-ep-toggle-ans');
    const ansBox = stage.querySelector<HTMLElement>('#ep-flat-answer');
    toggleBtn?.addEventListener('click', () => {
      if (!ansBox) return;
      sound.playClick();
      const isHidden = ansBox.classList.toggle('hidden');
      toggleBtn.textContent = isHidden
        ? `📖 TAMPILKAN PEMBAHASAN LENGKAP${imgUrl ? ' & GRAFIK' : ''}`
        : '🔼 SEMBUNYIKAN PEMBAHASAN';
    });

    if (imgUrl) {
      const openImgLightbox = (): void => {
        sound.playClick();
        const lbImg = document.getElementById('lightbox-img') as HTMLImageElement | null;
        const lbTab = document.getElementById('lightbox-open-tab') as HTMLAnchorElement | null;
        const lbModal = document.getElementById('modal-lightbox');
        if (lbImg) lbImg.src = imgUrl;
        if (lbTab) lbTab.href = imgUrl;
        if (lbModal) lbModal.classList.remove('hidden');
      };
      stage.querySelector('#ep-static-graph')?.addEventListener('click', openImgLightbox);
      stage.querySelector('#btn-ep-zoom-img')?.addEventListener('click', openImgLightbox);
    }

    const colSteps = stage.querySelector<HTMLElement>('#ep-collapsed-steps');
    if (colSteps) {
      entry.steps.forEach((txt, idx) => {
        const row = document.createElement('div');
        row.className = 'ep-flat-step';
        row.innerHTML = `<span class="ep-step-dot">${idx + 1}</span><span>${txt}</span>`;
        colSteps.appendChild(row);
      });
      renderMathSafe(colSteps);
    }

    const colReason = stage.querySelector<HTMLElement>('#ep-collapsed-reasoning');
    if (colReason && entry.question.detailedExplanation) {
      const lines = entry.question.detailedExplanation
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const heading = lines[0] && !lines[0].startsWith('•') ? lines.shift() : 'Reasoning:';
      const itemsHtml = lines
        .map((l) => {
          const clean = l.replace(/^•\s*/, '');
          const colonIdx = clean.indexOf(':');
          if (colonIdx > 0 && colonIdx < 60) {
            return `<li><strong>${clean.slice(0, colonIdx + 1)}</strong>${clean.slice(colonIdx + 1)}</li>`;
          }
          return `<li>${clean}</li>`;
        })
        .join('');
      colReason.innerHTML = `<div class="ep-reason-title">💡 ${heading}</div><ul class="ep-reason-list">${itemsHtml}</ul>`;
      renderMathSafe(colReason);
    }

    if (scrubberRow) scrubberRow.classList.add('hidden');
    if (controlsRow) controlsRow.classList.add('hidden');
    if (trailCard) trailCard.classList.add('hidden');
    return;
  }

  if (controlsCard) controlsCard.classList.remove('ep-flat-stage');

  if (scrubberRow) scrubberRow.classList.remove('hidden');
  if (controlsRow) controlsRow.classList.remove('hidden');
  if (trailCard) trailCard.classList.remove('hidden');

  if (entry.animKind === 'adas_tight') {
    // Baseline AD: (96, 30) -> (276, 180)  [slope +5/6 in SVG]
    // Baseline SRAS: (96, 180) -> (276, 30) [slope -5/6 in SVG]
    // Intersection E0: (186, 105)
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="186" y1="22" x2="186" y2="196" stroke="#333" stroke-width="2" />
        <text x="192" y="34" font-size="10" font-weight="900" fill="#333">LRAS (Ȳ)</text>
        <line x1="96" y1="30" x2="276" y2="180" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <line x1="96" y1="180" x2="276" y2="30" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <g id="ep-g-ad" class="svg-anim-group">
          <line x1="96" y1="30" x2="276" y2="180" stroke="#58CC02" stroke-width="3.2" stroke-linecap="round" />
          <text x="266" y="172" font-size="11" font-weight="900" fill="#58CC02">AD</text>
        </g>
        <g id="ep-g-sras" class="svg-anim-group">
          <line x1="96" y1="180" x2="276" y2="30" stroke="#2F9E44" stroke-width="3.2" stroke-linecap="round" />
          <text x="266" y="42" font-size="11" font-weight="900" fill="#2F9E44">SRAS</text>
        </g>
        <g id="ep-g-eq" class="svg-anim-group">
          <circle cx="186" cy="105" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
        </g>
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Y)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Harga (P)</text>
      </svg>
    `;
  } else if (entry.animKind === 'mf_float') {
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="160" y1="24" x2="160" y2="196" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <line x1="80" y1="40" x2="280" y2="180" stroke="#DDD" stroke-width="2" stroke-dasharray="4 3" />
        <g id="ep-g-is" class="svg-anim-group">
          <line x1="80" y1="40" x2="280" y2="180" stroke="#58CC02" stroke-width="3.2" stroke-linecap="round" />
          <text x="268" y="170" font-size="11" font-weight="900" fill="#58CC02">IS*</text>
        </g>
        <g id="ep-g-lm" class="svg-anim-group">
          <line x1="160" y1="24" x2="160" y2="196" stroke="#2F9E44" stroke-width="3.2" stroke-linecap="round" />
          <text x="166" y="38" font-size="11" font-weight="900" fill="#2F9E44">LM*</text>
        </g>
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Y)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Kurs (e)</text>
      </svg>
    `;
  } else if (entry.animKind === 'monopoly') {
    stage.innerHTML = `
      <svg viewBox="0 0 360 220" class="lab-svg">
        <line x1="46" y1="18" x2="46" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <line x1="46" y1="196" x2="336" y2="196" stroke="#4B4B4B" stroke-width="2" />
        <polygon id="ep-dwl" points="155,89 230,138 155,138" fill="#FF4B4B" opacity="0" class="svg-anim-group" />
        <line x1="65" y1="30" x2="305" y2="188" stroke="#2F9E44" stroke-width="2.8" />
        <line x1="65" y1="30" x2="185" y2="196" stroke="#58CC02" stroke-width="2.5" stroke-dasharray="5 3" />
        <line x1="46" y1="138" x2="320" y2="138" stroke="#FF4B4B" stroke-width="2.6" />
        <g id="ep-g-eq" class="svg-anim-group">
          <circle cx="230" cy="138" r="6" fill="#237A34" stroke="#FFF" stroke-width="2" />
        </g>
        <text x="290" y="176" font-size="11" font-weight="900" fill="#2F9E44">D</text>
        <text x="188" y="188" font-size="11" font-weight="900" fill="#58CC02">MR</text>
        <text x="302" y="132" font-size="11" font-weight="900" fill="#FF4B4B">MC</text>
        <text x="190" y="214" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Output (Q)</text>
        <text x="15" y="110" transform="rotate(-90 15 110)" font-size="10.5" font-weight="800" fill="#4B4B4B" text-anchor="middle">Harga (P)</text>
      </svg>
    `;
  } else {
    // Manim-style dark chalkboard live math stage
    stage.innerHTML = `
      <div class="manim-stage">
        <div class="manim-top-row">
          <span id="ep-formula-badge" class="manim-step-pill">STEP 1 / ${entry.steps.length}</span>
          <span class="manim-live-tag">● LIVE MATH</span>
        </div>
        <div id="ep-manim-board" class="manim-board"></div>
        <div class="manim-progress-track">
          <div id="ep-manim-bar" class="manim-progress-fill" style="width: 0%"></div>
        </div>
      </div>
    `;
  }
}

// Smoothly animate existing SVG groups without destroying DOM!
function updateStepAnimation(): void {
  if (activeSubject === 'mikro' || activeSubject === 'bocoran') return;
  const entry = getEntries()[currentPage];
  if (!entry) return;
  const maxIdx = entry.steps.length - 1;
  if (currentStep > maxIdx) currentStep = maxIdx;

  const scrubber = getEl<HTMLInputElement>('ep-scrubber');
  scrubber.max = String(maxIdx);
  scrubber.value = String(currentStep);
  getEl('ep-step-label').textContent = `Step ${currentStep + 1} / ${entry.steps.length}`;

  if (entry.animKind === 'adas_tight') {
    const adDx = currentStep >= 1 ? -48 : 0;
    const srasDy = currentStep >= 2 ? 40 : 0;
    // Exact intersections:
    // Step 0: (186, 105) -> delta (0, 0)
    // Step 1 (AD left 48px): intersection shifts (-24, +20)
    // Step 2+ (SRAS down 40px): intersection returns to LRAS at (0, +40)
    const eqDx = currentStep === 1 ? -24 : 0;
    const eqDy = currentStep === 0 ? 0 : currentStep === 1 ? 20 : 40;
    (document.getElementById('ep-g-ad') as HTMLElement | null)!.style.transform = `translate(${adDx}px, 0px)`;
    (document.getElementById('ep-g-sras') as HTMLElement | null)!.style.transform = `translate(0px, ${srasDy}px)`;
    (document.getElementById('ep-g-eq') as HTMLElement | null)!.style.transform = `translate(${eqDx}px, ${eqDy}px)`;
  } else if (entry.animKind === 'mf_float') {
    const lmDx = currentStep >= 1 ? 52 : 0;
    const isDx = currentStep >= 2 ? 40 : 0;
    (document.getElementById('ep-g-lm') as HTMLElement | null)!.style.transform = `translate(${lmDx}px, 0px)`;
    (document.getElementById('ep-g-is') as HTMLElement | null)!.style.transform = `translate(${isDx}px, 0px)`;
  } else if (entry.animKind === 'monopoly') {
    const eqDx = currentStep >= 1 ? -75 : 0;
    const eqDy = currentStep >= 1 ? -49 : 0;
    (document.getElementById('ep-g-eq') as HTMLElement | null)!.style.transform = `translate(${eqDx}px, ${eqDy}px)`;
    (document.getElementById('ep-dwl') as HTMLElement | null)!.style.opacity = currentStep >= 2 ? '0.32' : '0';
  } else {
    const badge = document.getElementById('ep-formula-badge');
    const board = document.getElementById('ep-manim-board');
    const bar = document.getElementById('ep-manim-bar');
    if (badge && board) {
      badge.textContent = `STEP ${currentStep + 1} / ${entry.steps.length}`;
      if (bar) {
        bar.style.width = `${Math.round(((currentStep + 1) / entry.steps.length) * 100)}%`;
      }
      board.innerHTML = '';
      // Show previous step (dimmed context) + current step (Manim animated highlight)
      const startIdx = Math.max(0, currentStep - 1);
      for (let i = startIdx; i <= currentStep; i++) {
        const line = document.createElement('div');
        line.className = i === currentStep ? 'manim-line active' : 'manim-line prev';
        line.textContent = entry.steps[i];
        board.appendChild(line);
      }
      renderMathSafe(board);
    }
  }

  // Highlight active step in trail
  const trail = getEl('ep-step-trail');
  trail.querySelectorAll<HTMLElement>('.ep-step-row').forEach((row, idx) => {
    row.className = `ep-step-row${idx === currentStep ? ' active' : idx < currentStep ? ' done' : ' locked'}`;
  });
}

function renderEssayPage(): void {
  stopPlayback();
  const list = getEntries();
  const entry = list[currentPage];
  if (!entry) return;
  currentStep = 0;

  try {
    localStorage.setItem(`${ESSAY_PLAYER_KEY}_${activeSubject}`, String(currentPage));
  } catch {
    // ignore
  }

  getEl('ep-page-counter').textContent = `Esai ${currentPage + 1} / ${list.length}`;
  getEl('ep-progress-fill').style.width = `${Math.round(((currentPage + 1) / list.length) * 100)}%`;
  getEl('ep-course-badge').textContent = `${entry.courseBadge} • #${entry.question.id.toUpperCase()}`;

  const qPromptEl = getEl('ep-question-prompt');
  qPromptEl.textContent = entry.question.prompt;
  renderMathSafe(qPromptEl);

  // Clean compact dropdown selector instead of 20-chip clutter!
  const sel = getEl<HTMLSelectElement>('ep-page-select');
  sel.innerHTML = '';
  list.forEach((e, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    const shortQ = e.question.prompt.replace(/\$/g, '').slice(0, 48);
    opt.textContent = `Esai ${i + 1}: ${shortQ}...`;
    sel.appendChild(opt);
  });
  sel.value = String(currentPage);

  mountStageOnce(entry);

  const trail = getEl('ep-step-trail');
  trail.innerHTML = '';
  entry.steps.forEach((txt, idx) => {
    const row = document.createElement('div');
    row.className = 'ep-step-row';
    row.innerHTML = `<span class="ep-step-dot">${idx + 1}</span><span>${txt}</span>`;
    row.addEventListener('click', () => {
      stopPlayback();
      sound.playClick();
      currentStep = idx;
      updateStepAnimation();
    });
    trail.appendChild(row);
  });
  renderMathSafe(trail);

  getEl<HTMLButtonElement>('btn-ep-page-prev').disabled = currentPage === 0;
  getEl<HTMLButtonElement>('btn-ep-page-next').disabled = currentPage >= list.length - 1;

  updateStepAnimation();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

async function loadSubjectEssays(subject: EssaySubject): Promise<void> {
  if (cache[subject].length) return;
  const url =
    subject === 'makro'
      ? './data/makro1-uas.json'
      : subject === 'bocoran'
        ? './data/mikro1-bocoran.json'
        : './data/mikro1-uas.json';
  const badge =
    subject === 'makro'
      ? 'Makroekonomi I UAS'
      : subject === 'bocoran'
        ? '🔥 Bocoran UAS Mikro'
        : 'Mikroekonomi I UAS';
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return;
    const bank = (await res.json()) as QuestionBank;
    cache[subject] = bank.questions
      .filter((q): q is EssayQuestion => q.type === 'essay')
      .map((q) => ({
        subject,
        courseBadge: badge,
        question: q,
        steps: splitSteps(q),
        animKind: detectAnimKind(q)
      }));
  } catch {
    // ignore
  }
}

export async function openEssayPlayer(subject: EssaySubject): Promise<void> {
  activeSubject = subject;
  await loadSubjectEssays(subject);
  const list = getEntries();
  if (!list.length) return;
  const saved = localStorage.getItem(`${ESSAY_PLAYER_KEY}_${subject}`);
  currentPage = saved && /^\d+$/.test(saved) ? Math.max(0, Math.min(list.length - 1, Number(saved))) : 0;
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
      updateStepAnimation();
    }
  });

  getEl('btn-ep-step-next').addEventListener('click', () => {
    stopPlayback();
    const entry = getEntries()[currentPage];
    if (entry && currentStep < entry.steps.length - 1) {
      sound.playClick();
      currentStep++;
      updateStepAnimation();
    }
  });

  getEl('btn-ep-replay').addEventListener('click', () => {
    stopPlayback();
    sound.playClick();
    currentStep = 0;
    updateStepAnimation();
  });

  getEl<HTMLInputElement>('ep-scrubber').addEventListener('input', (e) => {
    stopPlayback();
    currentStep = parseInt((e.target as HTMLInputElement).value, 10) || 0;
    updateStepAnimation();
  });

  getEl<HTMLSelectElement>('ep-page-select').addEventListener('change', (e) => {
    sound.playClick();
    currentPage = parseInt((e.target as HTMLSelectElement).value, 10) || 0;
    renderEssayPage();
  });

  getEl('btn-ep-page-prev').addEventListener('click', () => {
    if (currentPage > 0) {
      sound.playClick();
      currentPage--;
      renderEssayPage();
    }
  });

  getEl('btn-ep-page-next').addEventListener('click', () => {
    if (currentPage < getEntries().length - 1) {
      sound.playClick();
      currentPage++;
      renderEssayPage();
    }
  });
}
