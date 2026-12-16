import './styles.css';
import { sound } from './audio';
import { initLab, openLabCourse, updateCourseLandingBadge } from './lab';
import { handleMikroLabBack, openMikroLabCourse, updateMikroCourseLandingBadge } from './lab-mikro';
import { initEssayPlayer, openEssayPlayer } from './essay-player';
import {
  loadStore,
  saveStore,
  getDeckProgress,
  recordAttempt,
  getQuestionStatus,
  exportSingleDeckToFile,
  importSingleDeckIntoStore,
  resetDeckProgress,
  saveOngoingSession,
  loadOngoingSession,
  clearOngoingSession,
  loadSessionHistory,
  appendSessionRecord,
  deleteSessionRecord,
  clearSessionHistory,
  estimateStorageUsageKB
} from './storage';
import type {
  CourseCatalog,
  DeckConfig,
  EssayQuestion,
  MatchingQuestion,
  MultipleChoiceQuestion,
  ProgressStore,
  Question,
  QuestionBank,
  QuestionStatus,
  SessionItemLog,
  SessionRecord,
  SingleChoiceQuestion,
  TrueFalseQuestion,
  TypeTimingStat
} from './types';

type UserAnswer = boolean | number | Set<number> | string[] | string | null;

interface QuizSessionState {
  queue: Question[];
  index: number;
  correctCount: number;
  wrongIds: string[];
  sessionXp: number;
  checked: boolean;
  userAnswer: UserAnswer;
  matchingChoices: string[];
  items: SessionItemLog[];
  questionStartedAt: number;
  sessionStartedAt: number;
  sessionElapsedBeforeSec: number;
  isEvaluationMode?: boolean;
}

interface AppState {
  catalog: CourseCatalog | null;
  deckCache: Record<string, QuestionBank>;
  activeDeckId: string | null;
  bank: QuestionBank | null;
  store: ProgressStore;
  selectedChapters: Set<string>;
  session: QuizSessionState;
  lastNonProfileScreen: 'courses' | 'home';
}

let questionTimerHandle: number | null = null;
let browseChapterFilter = 'all';
let homeSubjectFilter: 'all' | 'mikro' | 'makro' = 'all';

const state: AppState = {
  catalog: null,
  deckCache: {},
  activeDeckId: null,
  bank: null,
  store: loadStore(),
  selectedChapters: new Set<string>(),
  lastNonProfileScreen: 'courses',
  session: {
    queue: [],
    index: 0,
    correctCount: 0,
    wrongIds: [],
    sessionXp: 0,
    checked: false,
    userAnswer: null,
    matchingChoices: [],
    items: [],
    questionStartedAt: 0,
    sessionStartedAt: 0,
    sessionElapsedBeforeSec: 0
  }
};

const TYPE_LABELS: Record<Question['type'], string> = {
  true_false: 'Benar / Salah',
  single_choice: 'Pilihan Ganda (1 Jawaban)',
  multiple_choice: 'Multiple Choice (Pilih Semua)',
  matching: 'Menjodohkan (Dropdown)',
  essay: 'Esai (Self-Check)'
};

const CORRECT_PRAISES = [
  'Luar biasa!',
  'Mantap sekali!',
  'Tepat sekali!',
  'Keren, lanjutkan!',
  'Sempurna!'
];

// ==================== DOM HELPERS ====================
function getEl<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element: #${id}`);
  return el as T;
}

const screens = {
  courses: getEl('screen-courses'),
  home: getEl('screen-home'),
  quiz: getEl('screen-quiz'),
  summary: getEl('screen-summary'),
  profile: getEl('screen-profile'),
  wrongStats: getEl('screen-wrong-stats'),
  browse: getEl('screen-browse'),
  lab: getEl('screen-lab'),
  essayPlayer: getEl('screen-essay-player')
};

type ScreenName = keyof typeof screens;

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderMath(el: HTMLElement | null): void {
  if (!el || typeof window.renderMathInElement !== 'function') return;
  window.renderMathInElement(el, {
    delimiters: [
      { left: '$$', right: '$$', display: true },
      { left: '$', right: '$', display: false },
      { left: '\\(', right: '\\)', display: false },
      { left: '\\[', right: '\\]', display: true }
    ],
    throwOnError: false
  });
}

function formatDurationMMSS(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatShortSec(sec: number): string {
  if (sec < 60) return `${sec.toFixed(1)}d`;
  const m = Math.floor(sec / 60);
  const r = Math.round(sec % 60);
  return `${m}m ${r}d`;
}

function getCurrentSessionWallSec(): number {
  const base = state.session.sessionElapsedBeforeSec || 0;
  if (!state.session.sessionStartedAt) return base;
  return base + Math.max(0, (Date.now() - state.session.sessionStartedAt) / 1000);
}

function stopQuestionTimer(): void {
  if (questionTimerHandle !== null) {
    window.clearInterval(questionTimerHandle);
    questionTimerHandle = null;
  }
}

function startQuestionTimer(): void {
  stopQuestionTimer();
  state.session.questionStartedAt = Date.now();
  getEl('quiz-q-timer').textContent = '00:00';
  getEl('quiz-session-timer').textContent = formatDurationMMSS(getCurrentSessionWallSec());
  questionTimerHandle = window.setInterval(() => {
    if (!state.session.checked) {
      const qElapsed = (Date.now() - state.session.questionStartedAt) / 1000;
      getEl('quiz-q-timer').textContent = formatDurationMMSS(qElapsed);
    }
    getEl('quiz-session-timer').textContent = formatDurationMMSS(getCurrentSessionWallSec());
  }, 500);
}

function showScreen(name: ScreenName): void {
  if (name !== 'quiz') stopQuestionTimer();
  if (name === 'courses' || name === 'home') {
    state.lastNonProfileScreen = name;
  }
  (Object.entries(screens) as Array<[ScreenName, HTMLElement]>).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function syncSoundIcons(): void {
  const icon = sound.isMuted() ? '🔇' : '🔊';
  getEl('btn-sound-courses').textContent = icon;
  getEl('btn-sound-home').textContent = icon;
  getEl('btn-sound-quiz').textContent = icon;
}

function toggleMute(): void {
  const next = !sound.isMuted();
  sound.setMuted(next);
  state.store.muted = next;
  saveStore(state.store);
  syncSoundIcons();
  if (!next) sound.playClick();
}

// ==================== COURSE / EXAM SELECTOR ====================
async function loadDeckBank(deck: DeckConfig): Promise<QuestionBank> {
  if (state.deckCache[deck.id]) return state.deckCache[deck.id];
  const res = await fetch(deck.dataFile, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as QuestionBank;
  state.deckCache[deck.id] = data;
  return data;
}

function renderResumeBanner(): void {
  const banner = getEl('resume-banner');
  const ongoing = loadOngoingSession();
  if (!ongoing || !state.catalog) {
    banner.classList.add('hidden');
    return;
  }
  const deck = state.catalog.decks.find((d) => d.id === ongoing.deckId);
  if (!deck) {
    banner.classList.add('hidden');
    return;
  }
  const currentNum = Math.min(ongoing.index + 1, ongoing.queueIds.length);
  getEl('resume-meta').textContent = `${deck.title} • Soal ${currentNum}/${ongoing.queueIds.length} • ⚡${ongoing.sessionXp || 0}`;
  banner.classList.remove('hidden');
}

async function resumeOngoingSession(): Promise<void> {
  const ongoing = loadOngoingSession();
  if (!ongoing || !state.catalog) return;
  const deck = state.catalog.decks.find((d) => d.id === ongoing.deckId);
  if (!deck) {
    clearOngoingSession();
    return;
  }

  const bank = await loadDeckBank(deck);
  const qMap = new Map<string, Question>(bank.questions.map((q) => [q.id, q]));
  const queue = ongoing.queueIds
    .map((id) => qMap.get(id))
    .filter((q): q is Question => Boolean(q));

  if (!queue.length || ongoing.index >= queue.length) {
    clearOngoingSession();
    renderResumeBanner();
    return;
  }

  state.activeDeckId = deck.id;
  state.bank = bank;
  window.location.hash = deck.id;
  getEl('app-title').textContent = deck.title;
  getEl('app-subtitle').textContent = `${deck.code} • ${deck.examType} (${bank.questions.length} soal)`;
  state.selectedChapters = new Set(bank.chapters.map((c) => c.id));

  state.session = {
    queue,
    index: ongoing.index,
    correctCount: ongoing.correctCount || 0,
    wrongIds: Array.isArray(ongoing.wrongIds) ? ongoing.wrongIds : [],
    sessionXp: ongoing.sessionXp || 0,
    checked: false,
    userAnswer: null,
    matchingChoices: [],
    items: Array.isArray(ongoing.items) ? ongoing.items : [],
    questionStartedAt: Date.now(),
    sessionStartedAt: Date.now(),
    sessionElapsedBeforeSec: typeof ongoing.sessionElapsedBeforeSec === 'number' ? ongoing.sessionElapsedBeforeSec : 0
  };

  showScreen('quiz');
  renderCurrentQuestion();
}

function persistCurrentSession(): void {
  if (!state.activeDeckId || !state.session.queue.length) return;
  saveOngoingSession({
    deckId: state.activeDeckId,
    queueIds: state.session.queue.map((q) => q.id),
    index: state.session.index,
    correctCount: state.session.correctCount,
    wrongIds: state.session.wrongIds,
    sessionXp: state.session.sessionXp,
    items: state.session.items,
    sessionElapsedBeforeSec: Number(getCurrentSessionWallSec().toFixed(1))
  });
}

function applyHomeSearchFilter(): void {
  const input = document.getElementById('home-search-input') as HTMLInputElement | null;
  const clearBtn = document.getElementById('btn-clear-search');
  if (!input) return;
  const q = input.value.trim().toLowerCase();
  if (clearBtn) clearBtn.classList.toggle('hidden', q.length === 0);

  const listEl = getEl('course-deck-list');
  const cards = Array.from(listEl.querySelectorAll<HTMLElement>('.deck-card, .lab-entry-card'));
  let visibleCount = 0;

  cards.forEach((card) => {
    const text = (card.textContent || '').toLowerCase();
    const subj = card.dataset.subject || 'all';
    // Search applies GLOBALLY across all subjects; chips filter only when search is empty
    const match = q.length > 0 ? text.includes(q) : homeSubjectFilter === 'all' || subj === homeSubjectFilter;
    card.classList.toggle('hidden', !match);
    if (match) visibleCount++;
  });

  let emptyEl = document.getElementById('home-search-empty');
  if (visibleCount === 0 && q.length > 0) {
    if (!emptyEl) {
      emptyEl = document.createElement('div');
      emptyEl.id = 'home-search-empty';
      emptyEl.className = 'empty-state';
      listEl.appendChild(emptyEl);
    }
    emptyEl.textContent = `Tidak ditemukan materi atau ujian untuk "${input.value.trim()}".`;
  } else if (emptyEl) {
    emptyEl.remove();
  }
}

async function renderCoursesScreen(): Promise<void> {
  if (!state.catalog) return;
  state.store = loadStore();
  const listEl = getEl('course-deck-list');
  listEl.innerHTML = '';
  renderResumeBanner();

  if (state.catalog.siteTitle) getEl('site-title').textContent = state.catalog.siteTitle;
  if (state.catalog.siteSubtitle) getEl('site-subtitle').textContent = state.catalog.siteSubtitle;

  await Promise.all(state.catalog.decks.map((d) => loadDeckBank(d).catch(() => null)));

  state.catalog.decks.forEach((deck) => {
    const bank = state.deckCache[deck.id];
    const totalQs = bank ? bank.questions.length : 0;
    const mastered = bank
      ? bank.questions.filter((q) => getQuestionStatus(state.store, deck.id, q.id) === 'correct').length
      : 0;
    const pct = totalQs ? Math.round((mastered / totalQs) * 100) : 0;
    const dp = getDeckProgress(state.store, deck.id);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `deck-card accent-${deck.accent || 'green'}`;
    card.dataset.subject = deck.id.startsWith('mikro') ? 'mikro' : 'makro';
    card.innerHTML = `
      <div class="deck-card-top">
        <span class="deck-course-code">${deck.code} • ${deck.course}</span>
        <span class="deck-exam-badge">${deck.badge}</span>
      </div>
      <h3 class="deck-title">${deck.title}</h3>
      <p class="deck-sub">${deck.subtitle}</p>
      <div class="deck-footer-row">
        <div class="deck-bar"><div class="deck-bar-fill" style="width:${pct}%"></div></div>
        <span class="deck-stats-text">${mastered}/${totalQs} benar • ⚡${dp.xp || 0}</span>
      </div>
    `;

    card.addEventListener('click', () => {
      sound.playClick();
      void openDeck(deck.id);
    });

    listEl.appendChild(card);

    if (deck.id === 'mikro1-bocoran') {
      const epBocBtn = document.createElement('button');
      epBocBtn.type = 'button';
      epBocBtn.className = 'lab-entry-card';
      epBocBtn.dataset.subject = 'mikro';
      epBocBtn.innerHTML = `
        <div class="lab-entry-badge">🎬 ANIMASI 3B1B BOCORAN UAS MIKRO</div>
        <div class="lab-entry-title">Video Manim 3 Esai Prediksi (FOC/SOC, PW=30, Inelastis vs Elastis)</div>
        <div class="lab-entry-sub">Tonton animasi Manim MathTex (480p / 720p HD) + langkah pembahasan teks!</div>
      `;
      epBocBtn.addEventListener('click', () => {
        sound.playClick();
        showScreen('essayPlayer');
        void openEssayPlayer('bocoran');
      });
      listEl.appendChild(epBocBtn);
    }

    if (deck.id === 'makro1-uas') {
      const labBtn = document.createElement('button');
      labBtn.type = 'button';
      labBtn.id = 'btn-open-lab';
      labBtn.className = 'lab-entry-card';
      labBtn.dataset.subject = 'makro';
      labBtn.innerHTML = `
        <div class="lab-entry-badge">🎛️ KURSUS INTERAKTIF MAKROEKONOMI</div>
        <div class="lab-entry-title">Belajar 12 Halaman: IS–LM, Mundell-Fleming, AD–AS &amp; Phillips</div>
        <div class="lab-entry-sub">Grafik interaktif (+ tombol Reset), mini-tes tiap halaman, auto-save &amp; masuk record Profil!</div>
        <div id="lab-entry-progress" class="lab-entry-progress">12 halaman interaktif • Grafik + Mini-Tes + Auto-Save</div>
      `;
      labBtn.addEventListener('click', () => {
        sound.playClick();
        showScreen('lab');
        openLabCourse();
      });
      listEl.appendChild(labBtn);
      updateCourseLandingBadge();

      const epBtn = document.createElement('button');
      epBtn.type = 'button';
      epBtn.className = 'lab-entry-card';
      epBtn.dataset.subject = 'makro';
      epBtn.innerHTML = `
        <div class="lab-entry-badge">🎬 ANIMASI ESAI MAKROEKONOMI</div>
        <div class="lab-entry-title">Walkthrough Animasi 17 Soal Esai Makro UAS</div>
        <div class="lab-entry-sub">Play animasi kurva &amp; langkah hitung step-by-step (Play/Pause &amp; Scrub timeline).</div>
      `;
      epBtn.addEventListener('click', () => {
        sound.playClick();
        showScreen('essayPlayer');
        void openEssayPlayer('makro');
      });
      listEl.appendChild(epBtn);
    }

    if (deck.id === 'mikro1-uas') {
      const labMikBtn = document.createElement('button');
      labMikBtn.type = 'button';
      labMikBtn.id = 'btn-open-lab-mikro';
      labMikBtn.className = 'lab-entry-card';
      labMikBtn.dataset.subject = 'mikro';
      labMikBtn.innerHTML = `
        <div class="lab-entry-badge">🎛️ KURSUS INTERAKTIF MIKROEKONOMI</div>
        <div class="lab-entry-title">Pilih Bab (Bab 8–13): Walkthrough Step-by-Step A → B → C → D</div>
        <div class="lab-entry-sub">Belajar bertahap per bab + mini-tes singkat di tiap langkah + grafik interaktif &amp; latihan 104 soal!</div>
        <div id="lab-mikro-landing-progress" class="lab-entry-progress">6 Bab Step-by-Step (24 Langkah) • Grafik Live &amp; 104 Soal Terkait</div>
      `;
      labMikBtn.addEventListener('click', () => {
        sound.playClick();
        showScreen('lab');
        openMikroLabCourse();
      });
      listEl.appendChild(labMikBtn);
      updateMikroCourseLandingBadge();

      const epMikBtn = document.createElement('button');
      epMikBtn.type = 'button';
      epMikBtn.className = 'lab-entry-card';
      epMikBtn.dataset.subject = 'mikro';
      epMikBtn.innerHTML = `
        <div class="lab-entry-badge">🎬 ANIMASI ESAI MIKROEKONOMI</div>
        <div class="lab-entry-title">Walkthrough Animasi 15 Soal Esai Mikro UAS</div>
        <div class="lab-entry-sub">Play animasi kurva Monopoli/Biaya &amp; langkah hitung step-by-step (Play/Pause &amp; Scrub).</div>
      `;
      epMikBtn.addEventListener('click', () => {
        sound.playClick();
        showScreen('essayPlayer');
        void openEssayPlayer('mikro');
      });
      listEl.appendChild(epMikBtn);
    }
  });

  applyHomeSearchFilter();
  showScreen('courses');
}

async function openDeck(deckId: string): Promise<void> {
  if (!state.catalog) return;
  state.store = loadStore();
  const deck = state.catalog.decks.find((d) => d.id === deckId);
  if (!deck) return;

  try {
    const bank = await loadDeckBank(deck);
    state.activeDeckId = deck.id;
    state.bank = bank;
    window.location.hash = deck.id;

    getEl('app-title').textContent = deck.title;
    getEl('app-subtitle').textContent = `${deck.code} • ${deck.examType} (${bank.questions.length} soal)`;

    state.selectedChapters = new Set(bank.chapters.map((c) => c.id));
    getEl<HTMLInputElement>('filter-unanswered').checked = true;
    getEl<HTMLInputElement>('filter-wrong').checked = true;
    getEl<HTMLInputElement>('filter-correct').checked = true;
    getEl<HTMLInputElement>('filter-type-mc').checked = true;
    getEl<HTMLInputElement>('filter-type-tf').checked = true;
    getEl<HTMLInputElement>('filter-type-essay').checked = true;

    if (deck.id === 'mikro1-bocoran') {
      browseChapterFilter = 'all';
      getEl<HTMLInputElement>('toggle-browse-answers').checked = false;
      renderBrowseScreen();
      return;
    }

    renderHome();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    alert(`Gagal memuat soal ${deck.title}: ${msg}`);
  }
}

// ==================== DECK HOME & FILTERING ====================
function getActiveStatusSet(): Set<QuestionStatus> {
  const set = new Set<QuestionStatus>();
  if (getEl<HTMLInputElement>('filter-unanswered').checked) set.add('unanswered');
  if (getEl<HTMLInputElement>('filter-wrong').checked) set.add('wrong');
  if (getEl<HTMLInputElement>('filter-correct').checked) set.add('correct');
  return set;
}

function isCalculationQuestion(q: Question): boolean {
  const txt = `${q.prompt} ${q.context || ''}`;
  return /(\d[\d.,]*\s*(%|juta|miliar|milyar|triliun|unit|rupiah|rb)|\b(hitung|berapakah|berapa\s+(besar|nilai|harga|output|pendapatan|biaya|laba|tingkat|multiplier|elastisitas|persen)|tentukan\s+(nilai|fungsi|besar|harga|output|pendapatan|keseimbangan))|\b[A-Za-z_]+\s*=\s*[-+]?\d|\bRp\s*\d|\$\d)/i.test(
    txt
  );
}

function getSelectedCategoryFilter(): 'both' | 'calc' | 'theory' {
  const checked = document.querySelector<HTMLInputElement>('input[name="filter-category"]:checked');
  const val = checked?.value;
  if (val === 'calc' || val === 'theory') return val;
  return 'both';
}

function matchesTypeFilter(type: Question['type']): boolean {
  if (type === 'true_false') return getEl<HTMLInputElement>('filter-type-tf').checked;
  if (type === 'essay') return getEl<HTMLInputElement>('filter-type-essay').checked;
  return getEl<HTMLInputElement>('filter-type-mc').checked;
}

function getFilteredQuestions(): Question[] {
  if (!state.bank || !state.activeDeckId) return [];
  const deckId = state.activeDeckId;
  const statuses = getActiveStatusSet();
  const cat = getSelectedCategoryFilter();
  return state.bank.questions.filter((q) => {
    if (!state.selectedChapters.has(q.chapterId)) return false;
    if (!matchesTypeFilter(q.type)) return false;
    if (cat === 'calc' && !isCalculationQuestion(q)) return false;
    if (cat === 'theory' && isCalculationQuestion(q)) return false;
    const st = getQuestionStatus(state.store, deckId, q.id);
    return statuses.has(st);
  });
}

function getRequestedLimit(): { valid: boolean; limit: number | null; error?: string } {
  const selectVal = getEl<HTMLSelectElement>('opt-limit').value;
  if (selectVal === 'all') {
    return { valid: true, limit: null };
  }
  if (selectVal === 'custom') {
    const raw = getEl<HTMLInputElement>('opt-limit-custom').value.trim();
    if (!raw || !/^\d+$/.test(raw)) {
      return { valid: false, limit: null, error: 'Masukkan angka bulat antara 1 sampai 1000.' };
    }
    const num = Number(raw);
    if (!Number.isInteger(num) || num < 1 || num > 1000) {
      return { valid: false, limit: null, error: 'Jumlah soal tidak valid. Masukkan angka antara 1 sampai 1000.' };
    }
    return { valid: true, limit: num };
  }
  const num = parseInt(selectVal, 10);
  return { valid: Number.isFinite(num) && num >= 1 && num <= 1000, limit: num };
}

function updateStatsAndCounts(): void {
  if (!state.bank || !state.activeDeckId) return;
  const deckId = state.activeDeckId;
  const allQs = state.bank.questions;
  const dp = getDeckProgress(state.store, deckId);
  const mastered = allQs.filter((q) => getQuestionStatus(state.store, deckId, q.id) === 'correct').length;

  getEl('stat-streak').textContent = String(dp.streak || 0);
  getEl('stat-xp').textContent = String(dp.xp || 0);
  getEl('stat-mastered').textContent = `${mastered}/${allQs.length}`;

  const inChapters = allQs.filter((q) => state.selectedChapters.has(q.chapterId));
  let cUnanswered = 0;
  let cWrong = 0;
  let cCorrect = 0;
  let cTypeMc = 0;
  let cTypeTf = 0;
  let cTypeEssay = 0;
  let cCatCalc = 0;
  let cCatTheory = 0;

  inChapters.forEach((q) => {
    const st = getQuestionStatus(state.store, deckId, q.id);
    if (st === 'unanswered') cUnanswered++;
    else if (st === 'wrong') cWrong++;
    else if (st === 'correct') cCorrect++;

    if (q.type === 'true_false') cTypeTf++;
    else if (q.type === 'essay') cTypeEssay++;
    else cTypeMc++;

    if (isCalculationQuestion(q)) cCatCalc++;
    else cCatTheory++;
  });

  getEl('count-unanswered').textContent = String(cUnanswered);
  getEl('count-wrong').textContent = String(cWrong);
  getEl('count-correct').textContent = String(cCorrect);
  getEl('count-type-mc').textContent = String(cTypeMc);
  getEl('count-type-tf').textContent = String(cTypeTf);
  getEl('count-type-essay').textContent = String(cTypeEssay);
  getEl('count-cat-both').textContent = String(inChapters.length);
  getEl('count-cat-calc').textContent = String(cCatCalc);
  getEl('count-cat-theory').textContent = String(cCatTheory);

  const cat = getSelectedCategoryFilter();
  getEl('cat-filter-badge').textContent =
    cat === 'calc' ? 'Hitungan' : cat === 'theory' ? 'Teori' : 'Keduanya';

  const matched = getFilteredQuestions();
  const available = matched.length;
  const req = getRequestedLimit();
  const warnEl = getEl('limit-warning');
  warnEl.className = 'limit-warning hidden';

  if (!req.valid) {
    warnEl.textContent = `❌ ${req.error}`;
    warnEl.className = 'limit-warning error';
    getEl('match-count-text').textContent = 'Perbaiki jumlah soal terlebih dahulu';
    getEl<HTMLButtonElement>('btn-start-quiz').disabled = true;
    return;
  }

  if (available > 0 && req.limit !== null && req.limit > available) {
    warnEl.textContent = `⚠️ Total soal dari bab & filter yang kamu pilih hanya ${available} soal, sedangkan kamu memilih ${req.limit} soal. Sistem hanya akan menampilkan ${available} soal.`;
    warnEl.className = 'limit-warning warn';
  }

  const effectiveCount = req.limit !== null ? Math.min(available, req.limit) : available;
  getEl('match-count-text').textContent =
    available > 0
      ? `${effectiveCount} soal siap dikerjakan (dari ${available} tersedia)`
      : 'Tidak ada soal yang cocok dengan filter ini';
  getEl<HTMLButtonElement>('btn-start-quiz').disabled = available === 0;
  getEl<HTMLButtonElement>('btn-browse-questions').disabled = available === 0;
}

function renderChapters(): void {
  if (!state.bank || !state.activeDeckId) return;
  const deckId = state.activeDeckId;
  const container = getEl('chapter-list');
  container.innerHTML = '';

  state.bank.chapters.forEach((ch) => {
    const chQs = state.bank!.questions.filter((q) => q.chapterId === ch.id);
    const doneCorrect = chQs.filter((q) => getQuestionStatus(state.store, deckId, q.id) === 'correct').length;
    const pct = chQs.length ? Math.round((doneCorrect / chQs.length) * 100) : 0;
    const isSelected = state.selectedChapters.has(ch.id);

    const card = document.createElement('label');
    card.className = `chapter-card${isSelected ? ' selected' : ''}`;
    card.innerHTML = `
      <input type="checkbox" class="chapter-check" ${isSelected ? 'checked' : ''} />
      <div class="chapter-info">
        <div class="chapter-title">${ch.title}</div>
        ${ch.description ? `<div class="chapter-desc">${ch.description}</div>` : ''}
        <div class="chapter-progress-row">
          <div class="chapter-bar"><div class="chapter-bar-fill" style="width:${pct}%"></div></div>
          <span class="chapter-count">${doneCorrect}/${chQs.length} benar</span>
        </div>
      </div>
    `;

    const checkbox = card.querySelector('.chapter-check') as HTMLInputElement;
    checkbox.addEventListener('change', () => {
      sound.playClick();
      if (checkbox.checked) {
        state.selectedChapters.add(ch.id);
        card.classList.add('selected');
      } else {
        state.selectedChapters.delete(ch.id);
        card.classList.remove('selected');
      }
      updateStatsAndCounts();
    });

    container.appendChild(card);
  });
}

function renderHome(): void {
  renderChapters();
  updateStatsAndCounts();
  showScreen('home');
}

// ==================== QUIZ ENGINE ====================
function startSession(
  questionsList: Question[],
  options?: { isEvaluationMode?: boolean }
): void {
  if (!questionsList.length) return;
  const isEvaluationMode = Boolean(options?.isEvaluationMode);
  let queue = [...questionsList];
  if (!isEvaluationMode) {
    if (getEl<HTMLInputElement>('opt-shuffle').checked) {
      queue = shuffleArray(queue);
    }
    const req = getRequestedLimit();
    if (!req.valid) return;
    if (req.limit !== null) {
      queue = queue.slice(0, req.limit);
    }
  }

  state.session = {
    queue,
    index: 0,
    correctCount: 0,
    wrongIds: [],
    sessionXp: 0,
    checked: false,
    userAnswer: null,
    matchingChoices: [],
    items: [],
    questionStartedAt: Date.now(),
    sessionStartedAt: Date.now(),
    sessionElapsedBeforeSec: 0,
    isEvaluationMode
  };

  showScreen('quiz');
  persistCurrentSession();
  renderCurrentQuestion();
}

function getChapterTitle(chapterId: string): string {
  const ch = state.bank?.chapters.find((c) => c.id === chapterId);
  return ch ? ch.title.split(':')[0] : chapterId;
}

function resetFooterUI(): void {
  const footer = getEl('quiz-footer');
  footer.classList.remove('state-correct', 'state-wrong', 'state-essay');
  getEl('feedback-banner').classList.add('hidden');
  getEl('feedback-body').classList.remove('hidden');
  getEl('btn-collapse-feedback').textContent = '⌄ Sembunyikan';
  getEl('feedback-correct-ans').classList.add('hidden');
  getEl('feedback-image-wrap').classList.add('hidden');
  const fbImg = getEl<HTMLImageElement>('feedback-image');
  fbImg.removeAttribute('src');
  getEl('feedback-detail-wrap').classList.add('hidden');
  getEl('feedback-detail').classList.add('hidden');
  getEl('btn-detail-label').textContent = 'Penjelasan Lengkap';
  getEl('essay-grade-actions').classList.add('hidden');
  const checkBtn = getEl<HTMLButtonElement>('btn-check');
  checkBtn.classList.remove('hidden');
  checkBtn.textContent = 'PERIKSA';
  checkBtn.disabled = true;
  const nextBtn = getEl<HTMLButtonElement>('btn-next');
  nextBtn.classList.add('hidden');
  nextBtn.className = 'btn-3d btn-green btn-block hidden';
}

function renderCurrentQuestion(): void {
  const { queue, index, sessionXp } = state.session;
  const q = queue[index];
  if (!q) return;

  state.session.checked = false;
  state.session.userAnswer = null;

  const pct = Math.round((index / queue.length) * 100);
  getEl('quiz-progress-fill').style.width = `${pct}%`;
  getEl('quiz-session-xp').textContent = String(sessionXp);
  getEl('q-code-badge').textContent = `#${q.id.toUpperCase()}`;
  getEl('q-chapter-badge').textContent = getChapterTitle(q.chapterId);
  getEl('q-type-badge').textContent = TYPE_LABELS[q.type];
  const srcBadge = getEl('q-source-badge');
  if (q.source) {
    srcBadge.textContent = `📄 ${q.source}`;
    srcBadge.classList.remove('hidden');
  } else {
    srcBadge.classList.add('hidden');
  }
  const ctxBox = getEl('q-context-box');
  if (q.context) {
    ctxBox.textContent = q.context;
    ctxBox.classList.remove('hidden');
  } else {
    ctxBox.classList.add('hidden');
  }

  getEl('q-counter').textContent = `${index + 1} / ${queue.length}`;
  getEl('q-prompt').textContent = q.prompt;
  startQuestionTimer();

  const hintWrapper = getEl('hint-wrapper');
  const hintBox = getEl('hint-box');
  hintBox.classList.add('hidden');
  getEl('btn-hint-label').textContent = 'Lihat Hint';
  if (q.hint) {
    hintWrapper.classList.remove('hidden');
    getEl('hint-text').textContent = q.hint;
  } else {
    hintWrapper.classList.add('hidden');
  }

  resetFooterUI();

  const area = getEl('answer-area');
  area.innerHTML = '';

  if (q.type === 'true_false') {
    renderTrueFalse(q, area);
  } else if (q.type === 'single_choice') {
    renderSingleChoice(q, area);
  } else if (q.type === 'multiple_choice') {
    renderMultipleChoice(q, area);
  } else if (q.type === 'matching') {
    renderMatching(q, area);
  } else if (q.type === 'essay') {
    renderEssay(q, area);
  }

  renderMath(getEl('q-context-box'));
  renderMath(getEl('q-prompt'));
  renderMath(getEl('hint-text'));
  renderMath(area);
}

function renderTrueFalse(_q: TrueFalseQuestion, area: HTMLElement): void {
  const grid = document.createElement('div');
  grid.className = 'tf-grid';

  [
    { label: 'BENAR', value: true, emoji: '👍' },
    { label: 'SALAH', value: false, emoji: '👎' }
  ].forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn tf-btn';
    btn.dataset.val = String(item.value);
    btn.innerHTML = `<span style="font-size:28px">${item.emoji}</span><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      if (state.session.checked) return;
      sound.playClick();
      state.session.userAnswer = item.value;
      grid.querySelectorAll('.choice-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      getEl<HTMLButtonElement>('btn-check').disabled = false;
    });
    grid.appendChild(btn);
  });

  area.appendChild(grid);
}

function renderSingleChoice(q: SingleChoiceQuestion, area: HTMLElement): void {
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  q.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn';
    btn.dataset.idx = String(idx);
    btn.innerHTML = `<span class="choice-key">${letters[idx] || idx + 1}</span><span>${optText}</span>`;
    btn.addEventListener('click', () => {
      if (state.session.checked) return;
      sound.playClick();
      state.session.userAnswer = idx;
      area.querySelectorAll('.choice-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      getEl<HTMLButtonElement>('btn-check').disabled = false;
    });
    area.appendChild(btn);
  });
}

function renderMultipleChoice(q: MultipleChoiceQuestion, area: HTMLElement): void {
  const selectedSet = new Set<number>();
  state.session.userAnswer = selectedSet;

  q.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn multi-choice';
    btn.dataset.idx = String(idx);
    btn.innerHTML = `<span class="choice-key">✓</span><span>${optText}</span>`;
    btn.addEventListener('click', () => {
      if (state.session.checked) return;
      sound.playClick();
      if (selectedSet.has(idx)) {
        selectedSet.delete(idx);
        btn.classList.remove('selected');
      } else {
        selectedSet.add(idx);
        btn.classList.add('selected');
      }
      getEl<HTMLButtonElement>('btn-check').disabled = selectedSet.size === 0;
    });
    area.appendChild(btn);
  });
}

function renderMatching(q: MatchingQuestion, area: HTMLElement): void {
  const list = document.createElement('div');
  list.className = 'matching-list';

  const rightOptions = shuffleArray(q.pairs.map((p) => p.right));
  const answersArr = new Array<string>(q.pairs.length).fill('');
  state.session.matchingChoices = rightOptions;
  state.session.userAnswer = answersArr;

  q.pairs.forEach((pair, idx) => {
    const row = document.createElement('div');
    row.className = 'matching-row';
    row.dataset.idx = String(idx);

    const leftEl = document.createElement('div');
    leftEl.className = 'matching-left';
    leftEl.textContent = `${idx + 1}. ${pair.left}`;

    const select = document.createElement('select');
    select.className = 'matching-select';
    select.innerHTML =
      `<option value="">-- Pilih pasangan yang tepat --</option>` +
      rightOptions
        .map((opt) => `<option value="${opt.replace(/"/g, '&quot;')}">${opt}</option>`)
        .join('');

    select.addEventListener('change', () => {
      if (state.session.checked) return;
      sound.playClick();
      answersArr[idx] = select.value;
      const allFilled = answersArr.every((v) => v !== '');
      getEl<HTMLButtonElement>('btn-check').disabled = !allFilled;
    });

    row.appendChild(leftEl);
    row.appendChild(select);
    list.appendChild(row);
  });

  area.appendChild(list);
}

function renderEssay(_q: EssayQuestion, area: HTMLElement): void {
  const wrap = document.createElement('div');
  wrap.className = 'essay-box';

  const ta = document.createElement('textarea');
  ta.className = 'essay-textarea';
  ta.placeholder = 'Tulis jawaban atau coret-coretanmu di sini (opsional jika mengerjakan di kertas)...';
  ta.addEventListener('input', () => {
    state.session.userAnswer = ta.value;
  });

  const note = document.createElement('div');
  note.className = 'essay-note';
  note.textContent = 'Klik "LIHAT PEMBAHASAN" setelah selesai mengerjakan, lalu tandai sendiri apakah jawabanmu benar atau salah.';

  wrap.appendChild(ta);
  wrap.appendChild(note);
  area.appendChild(wrap);

  const checkBtn = getEl<HTMLButtonElement>('btn-check');
  checkBtn.textContent = 'LIHAT PEMBAHASAN';
  checkBtn.disabled = false;
}

let pendingEssayDurationSec = 0;

function gradeEssay(isCorrect: boolean): void {
  if (!state.activeDeckId) return;
  const q = state.session.queue[state.session.index];
  if (!q || q.type !== 'essay') return;

  state.session.items.push({
    qId: q.id,
    type: 'essay',
    isCorrect,
    durationSec: pendingEssayDurationSec
  });
  recordAttempt(state.store, state.activeDeckId, q.id, isCorrect, Boolean(state.session.isEvaluationMode));

  if (isCorrect) {
    state.session.correctCount++;
    state.session.sessionXp += 10;
    getEl('quiz-session-xp').textContent = String(state.session.sessionXp);
    sound.playCorrect();
  } else {
    state.session.wrongIds.push(q.id);
    sound.playWrong();
  }

  goNextQuestion();
}

function checkCurrentAnswer(): void {
  if (state.session.checked || !state.activeDeckId) return;
  const q = state.session.queue[state.session.index];
  if (!q) return;

  if (q.type === 'essay') {
    state.session.checked = true;
    const ta = getEl('answer-area').querySelector('textarea');
    if (ta) ta.disabled = true;

    pendingEssayDurationSec = Math.max(
      0.5,
      Number(((Date.now() - state.session.questionStartedAt) / 1000).toFixed(1))
    );
    getEl('quiz-q-timer').textContent = formatDurationMMSS(pendingEssayDurationSec);
    sound.playClick();

    const footer = getEl('quiz-footer');
    footer.classList.add('state-essay');
    getEl('btn-check').classList.add('hidden');
    getEl('btn-next').classList.add('hidden');
    getEl('essay-grade-actions').classList.remove('hidden');
    getEl('feedback-banner').classList.remove('hidden');
    getEl('feedback-icon').textContent = '📖';
    getEl('feedback-title').textContent = 'Pembahasan Esai (Self-Check)';
    if (q.sampleAnswer) {
      getEl('feedback-correct-ans').textContent = `Ringkasan Jawaban: ${q.sampleAnswer}`;
      getEl('feedback-correct-ans').classList.remove('hidden');
    } else {
      getEl('feedback-correct-ans').classList.add('hidden');
    }
    getEl('feedback-explanation').textContent = q.explanation || '';

    const fbImgWrap = getEl('feedback-image-wrap');
    const fbImg = getEl<HTMLImageElement>('feedback-image');
    const openImgLink = getEl<HTMLAnchorElement>('link-open-image');
    if (q.explanationImage) {
      fbImg.src = q.explanationImage;
      openImgLink.href = q.explanationImage;
      fbImgWrap.classList.remove('hidden');
    } else {
      fbImgWrap.classList.add('hidden');
    }

    const detailWrap = getEl('feedback-detail-wrap');
    const detailBox = getEl('feedback-detail');
    if (q.detailedExplanation) {
      detailBox.textContent = q.detailedExplanation;
      detailBox.classList.add('hidden');
      getEl('btn-detail-label').textContent = 'Penjelasan Lengkap';
      detailWrap.classList.remove('hidden');
    } else {
      detailWrap.classList.add('hidden');
    }

    renderMath(getEl('feedback-banner'));
    return;
  }

  const ans = state.session.userAnswer;
  let isCorrect = false;
  let correctSummary = '';
  const area = getEl('answer-area');

  if (q.type === 'true_false') {
    isCorrect = ans === q.answer;
    correctSummary = `Jawaban benar: ${q.answer ? 'BENAR' : 'SALAH'}`;
    area.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const val = btn.dataset.val === 'true';
      if (val === q.answer) btn.classList.add('correct');
      else if (val === ans && !isCorrect) btn.classList.add('wrong');
    });
  } else if (q.type === 'single_choice') {
    isCorrect = ans === q.answer;
    correctSummary = `Jawaban benar: ${q.options[q.answer]}`;
    area.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const idx = parseInt(btn.dataset.idx || '-1', 10);
      if (idx === q.answer) btn.classList.add('correct');
      else if (idx === ans && !isCorrect) btn.classList.add('wrong');
    });
  } else if (q.type === 'multiple_choice' && ans instanceof Set) {
    const expected = [...q.answers].sort((a, b) => a - b);
    const chosen = [...ans].sort((a, b) => a - b);
    isCorrect = expected.length === chosen.length && expected.every((v, i) => v === chosen[i]);
    correctSummary = `Jawaban benar: ${expected.map((i) => q.options[i]).join('; ')}`;

    const expectedSet = new Set(expected);
    area.querySelectorAll<HTMLButtonElement>('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const idx = parseInt(btn.dataset.idx || '-1', 10);
      if (expectedSet.has(idx)) btn.classList.add('correct');
      else if (ans.has(idx)) btn.classList.add('wrong');
    });
  } else if (q.type === 'matching' && Array.isArray(ans)) {
    let allRight = true;
    const rows = area.querySelectorAll<HTMLElement>('.matching-row');
    q.pairs.forEach((pair, idx) => {
      const row = rows[idx];
      const select = row.querySelector('select') as HTMLSelectElement;
      select.disabled = true;
      if (ans[idx] === pair.right) {
        row.classList.add('correct');
      } else {
        row.classList.add('wrong');
        allRight = false;
      }
    });
    isCorrect = allRight;
    if (!isCorrect) {
      correctSummary = 'Pasangan benar: ' + q.pairs.map((p) => `${p.left} → ${p.right}`).join(' | ');
    }
  }

  state.session.checked = true;
  const durationSec = Math.max(0.5, Number(((Date.now() - state.session.questionStartedAt) / 1000).toFixed(1)));
  getEl('quiz-q-timer').textContent = formatDurationMMSS(durationSec);
  state.session.items.push({
    qId: q.id,
    type: q.type,
    isCorrect,
    durationSec
  });
  recordAttempt(state.store, state.activeDeckId, q.id, isCorrect, Boolean(state.session.isEvaluationMode));

  const footer = getEl('quiz-footer');
  const nextBtn = getEl<HTMLButtonElement>('btn-next');
  getEl('btn-check').classList.add('hidden');
  nextBtn.classList.remove('hidden');
  getEl('feedback-banner').classList.remove('hidden');

  if (isCorrect) {
    state.session.correctCount++;
    state.session.sessionXp += 10;
    getEl('quiz-session-xp').textContent = String(state.session.sessionXp);
    sound.playCorrect();
    footer.classList.add('state-correct');
    getEl('feedback-icon').textContent = '✓';
    getEl('feedback-title').textContent =
      CORRECT_PRAISES[Math.floor(Math.random() * CORRECT_PRAISES.length)];
    nextBtn.className = 'btn-3d btn-green btn-block';
  } else {
    state.session.wrongIds.push(q.id);
    sound.playWrong();
    footer.classList.add('state-wrong');
    getEl('feedback-icon').textContent = '✕';
    getEl('feedback-title').textContent = 'Kurang tepat';
    getEl('feedback-correct-ans').textContent = correctSummary;
    getEl('feedback-correct-ans').classList.remove('hidden');
    nextBtn.className = 'btn-3d btn-red btn-block';
  }

  getEl('feedback-explanation').textContent = q.explanation || '';
  const fbImgWrap = getEl('feedback-image-wrap');
  const fbImg = getEl<HTMLImageElement>('feedback-image');
  const openImgLink = getEl<HTMLAnchorElement>('link-open-image');
  if (q.explanationImage) {
    fbImg.src = q.explanationImage;
    openImgLink.href = q.explanationImage;
    fbImgWrap.classList.remove('hidden');
  } else {
    fbImgWrap.classList.add('hidden');
  }

  const detailWrap = getEl('feedback-detail-wrap');
  const detailBox = getEl('feedback-detail');
  if (q.detailedExplanation) {
    detailBox.textContent = q.detailedExplanation;
    detailBox.classList.add('hidden');
    getEl('btn-detail-label').textContent = 'Penjelasan Lengkap';
    detailWrap.classList.remove('hidden');
  } else {
    detailWrap.classList.add('hidden');
  }

  renderMath(getEl('feedback-banner'));
}

function goNextQuestion(): void {
  sound.playClick();
  const { queue, index } = state.session;
  if (index + 1 < queue.length) {
    state.session.index++;
    persistCurrentSession();
    renderCurrentQuestion();
  } else {
    finishSession();
  }
}

function saveCompletedSessionRecord(): void {
  if (!state.activeDeckId || !state.session.items.length) return;
  const items = state.session.items;
  const deck = state.catalog?.decks.find((d) => d.id === state.activeDeckId);
  const totalQuestions = items.length;
  const correctCount = items.filter((i) => i.isCorrect).length;
  const totalDurationSec = Number(items.reduce((acc, i) => acc + i.durationSec, 0).toFixed(1));
  const sessionWallSec = Number(Math.max(totalDurationSec, getCurrentSessionWallSec()).toFixed(1));
  const idleDurationSec = Number(Math.max(0, sessionWallSec - totalDurationSec).toFixed(1));
  const avgSecPerQuestion = Number((totalDurationSec / totalQuestions).toFixed(1));

  const byType: Partial<Record<Question['type'], TypeTimingStat>> = {};
  items.forEach((it) => {
    const cur = byType[it.type] || { count: 0, correct: 0, totalSec: 0, avgSec: 0 };
    cur.count += 1;
    cur.correct += it.isCorrect ? 1 : 0;
    cur.totalSec = Number((cur.totalSec + it.durationSec).toFixed(1));
    cur.avgSec = Number((cur.totalSec / cur.count).toFixed(1));
    byType[it.type] = cur;
  });

  const record: SessionRecord = {
    id: `sess-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    deckId: state.activeDeckId,
    deckTitle: deck?.title || state.activeDeckId,
    finishedAt: new Date().toISOString(),
    totalQuestions,
    correctCount,
    accuracy: Math.round((correctCount / totalQuestions) * 100),
    totalDurationSec,
    sessionWallSec,
    idleDurationSec,
    avgSecPerQuestion,
    byType,
    items
  };

  appendSessionRecord(record);
}

function renderBrowseScreen(): void {
  if (!state.bank || !state.activeDeckId) return;
  const baseQs = getFilteredQuestions();
  const qs =
    browseChapterFilter === 'all'
      ? baseQs
      : baseQs.filter((q) => q.chapterId === browseChapterFilter);
  const showAnswers = getEl<HTMLInputElement>('toggle-browse-answers').checked;
  const deck = state.catalog?.decks.find((d) => d.id === state.activeDeckId);

  getEl('browse-title').textContent = deck ? `Baca: ${deck.title}` : 'Mode Baca Soal';
  getEl('browse-subtitle').textContent = `${qs.length} soal ditampilkan`;

  // Render chapter filter chips
  const bar = getEl('browse-chapter-bar');
  bar.innerHTML = '';
  const allChip = document.createElement('button');
  allChip.type = 'button';
  allChip.className = `browse-ch-chip${browseChapterFilter === 'all' ? ' active' : ''}`;
  allChip.textContent = `Semua (${baseQs.length})`;
  allChip.addEventListener('click', () => {
    sound.playClick();
    browseChapterFilter = 'all';
    renderBrowseScreen();
  });
  bar.appendChild(allChip);

  state.bank.chapters.forEach((ch) => {
    const cnt = baseQs.filter((q) => q.chapterId === ch.id).length;
    if (cnt === 0) return;
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `browse-ch-chip${browseChapterFilter === ch.id ? ' active' : ''}`;
    chip.textContent = `${ch.title.split(':')[0]} (${cnt})`;
    chip.addEventListener('click', () => {
      sound.playClick();
      browseChapterFilter = ch.id;
      renderBrowseScreen();
    });
    bar.appendChild(chip);
  });

  const listEl = getEl('browse-list');
  listEl.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

  qs.forEach((q, i) => {
    const card = document.createElement('article');
    card.className = 'browse-card';

    let optionsHtml = '';
    if (q.type === 'true_false') {
      optionsHtml = `
        <div class="browse-options">
          <div class="browse-opt${showAnswers && q.answer === true ? ' is-correct' : ''}">👍 BENAR</div>
          <div class="browse-opt${showAnswers && q.answer === false ? ' is-correct' : ''}">👎 SALAH</div>
        </div>
      `;
    } else if (q.type === 'single_choice') {
      optionsHtml =
        `<div class="browse-options">` +
        q.options
          .map(
            (opt, idx) =>
              `<div class="browse-opt${showAnswers && idx === q.answer ? ' is-correct' : ''}"><strong>${letters[idx] || idx + 1}.</strong> ${opt}</div>`
          )
          .join('') +
        `</div>`;
    } else if (q.type === 'multiple_choice') {
      const ansSet = new Set(q.answers);
      optionsHtml =
        `<div class="browse-options">` +
        q.options
          .map(
            (opt, idx) =>
              `<div class="browse-opt${showAnswers && ansSet.has(idx) ? ' is-correct' : ''}"><strong>${letters[idx] || idx + 1}.</strong> ${opt}</div>`
          )
          .join('') +
        `</div>`;
    } else if (q.type === 'matching') {
      optionsHtml =
        `<div class="browse-options">` +
        q.pairs
          .map(
            (p, idx) =>
              `<div class="browse-opt${showAnswers ? ' is-correct' : ''}">${idx + 1}. ${p.left}${showAnswers ? ` → <strong>${p.right}</strong>` : ''}</div>`
          )
          .join('') +
        `</div>`;
    }

    const innerAnswerHtml = `
      ${q.explanation ? `<div>${q.explanation}</div>` : ''}
      ${q.explanationImage ? `<img src="${q.explanationImage}" class="feedback-image" alt="Grafik penjelasan" loading="lazy" />` : ''}
      ${q.detailedExplanation ? `<div class="browse-detail-text">${q.detailedExplanation}</div>` : ''}
    `;

    const answerBlockHtml = showAnswers
      ? `<div class="browse-answer-block">${innerAnswerHtml}</div>`
      : state.activeDeckId === 'mikro1-bocoran'
        ? `
          <details class="extra-filter-details" style="margin-top: 10px;">
            <summary class="extra-filter-summary">
              <span>📖 Lihat Pembahasan Lengkap &amp; Grafik</span>
              <span class="hint-tag">Buka</span>
            </summary>
            <div class="browse-answer-block" style="margin-top: 10px;">${innerAnswerHtml}</div>
          </details>
        `
        : '';

    card.innerHTML = `
      <div class="question-meta">
        <span class="pill pill-code">#${q.id.toUpperCase()}</span>
        <span class="pill pill-chapter">${getChapterTitle(q.chapterId)}</span>
        <span class="pill pill-type">${TYPE_LABELS[q.type]}</span>
        ${q.source ? `<span class="pill pill-source">📄 ${q.source}</span>` : ''}
        <span class="q-counter">${i + 1} / ${qs.length}</span>
      </div>
      ${q.context ? `<div class="q-context-box">${q.context}</div>` : ''}
      <p class="browse-prompt">${q.prompt}</p>
      ${optionsHtml}
      ${answerBlockHtml}
    `;

    listEl.appendChild(card);
  });

  renderMath(listEl);
  showScreen('browse');
}

function renderProfileScreen(): void {
  // Reload latest store (in case Lab updated global progress)
  state.store = loadStore();
  const history = loadSessionHistory();
  getEl('profile-storage-usage').textContent = estimateStorageUsageKB();
  getEl('prof-total-sessions').textContent = String(history.length);

  let totalQ = 0;
  let totalCorrect = 0;
  let totalSec = 0;
  const aggByType: Record<Question['type'], TypeTimingStat> = {
    true_false: { count: 0, correct: 0, totalSec: 0, avgSec: 0 },
    single_choice: { count: 0, correct: 0, totalSec: 0, avgSec: 0 },
    multiple_choice: { count: 0, correct: 0, totalSec: 0, avgSec: 0 },
    matching: { count: 0, correct: 0, totalSec: 0, avgSec: 0 },
    essay: { count: 0, correct: 0, totalSec: 0, avgSec: 0 }
  };

  history.forEach((sess) => {
    totalQ += sess.totalQuestions;
    totalCorrect += sess.correctCount;
    totalSec += sess.totalDurationSec;
    (Object.keys(aggByType) as Array<Question['type']>).forEach((t) => {
      const st = sess.byType?.[t];
      if (st) {
        aggByType[t].count += st.count;
        aggByType[t].correct += st.correct;
        aggByType[t].totalSec += st.totalSec;
      }
    });
  });

  getEl('prof-avg-time').textContent = totalQ ? formatShortSec(totalSec / totalQ) : '0d';
  getEl('prof-avg-acc').textContent = totalQ ? `${Math.round((totalCorrect / totalQ) * 100)}%` : '0%';

  const typeGrid = getEl('profile-type-stats');
  typeGrid.innerHTML = '';
  (Object.keys(aggByType) as Array<Question['type']>).forEach((t) => {
    const st = aggByType[t];
    const avg = st.count ? formatShortSec(st.totalSec / st.count) : '—';
    const acc = st.count ? `${Math.round((st.correct / st.count) * 100)}% benar` : 'Belum ada data';
    const card = document.createElement('div');
    card.className = 'type-stat-card';
    card.innerHTML = `
      <div class="type-stat-name">${TYPE_LABELS[t]}</div>
      <div class="type-stat-val">${avg} / soal</div>
      <div class="type-stat-sub">${st.count} soal • ${acc}</div>
    `;
    typeGrid.appendChild(card);
  });

  // Update summary badge on the dedicated Most-Wrong analytics card
  let totalWrongQuestions = 0;
  let totalWrongHits = 0;
  Object.values(state.store.decks || {}).forEach((dp) => {
    Object.values(dp.records || {}).forEach((rec) => {
      if (rec && rec.wrongCount > 0) {
        totalWrongQuestions += 1;
        totalWrongHits += rec.wrongCount;
      }
    });
  });
  getEl('profile-wrong-summary').textContent =
    totalWrongQuestions > 0
      ? `${totalWrongQuestions} soal unik • ${totalWrongHits}× salah — Lihat grafik & latih`
      : 'Belum ada soal yang pernah salah. Mantap!';

  const listEl = getEl('profile-session-list');
  listEl.innerHTML = '';
  if (!history.length) {
    listEl.innerHTML = `<div class="empty-state">Belum ada riwayat session. Selesaikan latihan untuk melihat analisis kecepatanmu di sini!</div>`;
  } else {
    history.forEach((sess) => {
      const d = new Date(sess.finishedAt);
      const dateStr = d.toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });

      const typeChips = (Object.entries(sess.byType || {}) as Array<[Question['type'], TypeTimingStat]>)
        .map(([t, st]) => `<span class="session-chip muted">${TYPE_LABELS[t].split(' ')[0]}: ${formatShortSec(st.avgSec)}/soal</span>`)
        .join('');

      const card = document.createElement('div');
      card.className = 'session-card';
      card.innerHTML = `
        <div class="session-card-top">
          <div>
            <div class="session-deck-title">${sess.deckTitle}</div>
            <div class="session-date">${dateStr}</div>
          </div>
          <button type="button" class="btn-delete-session" data-id="${sess.id}">🗑️ Hapus</button>
        </div>
        <div class="session-metrics">
          <span class="session-chip">🎯 ${sess.correctCount}/${sess.totalQuestions} (${sess.accuracy}%)</span>
          <span class="session-chip">⏱ Sesi ${formatShortSec(sess.sessionWallSec ?? sess.totalDurationSec)}</span>
          <span class="session-chip">⚡ Aktif ${formatShortSec(sess.totalDurationSec)} (${formatShortSec(sess.avgSecPerQuestion)}/soal)</span>
          <span class="session-chip muted">⏸ Idle/Baca ${formatShortSec(sess.idleDurationSec ?? 0)}</span>
          ${typeChips}
        </div>
      `;

      const delBtn = card.querySelector('.btn-delete-session') as HTMLButtonElement;
      delBtn.addEventListener('click', () => {
        if (!confirm('Hapus riwayat session ini untuk mengosongkan memori?')) return;
        sound.playClick();
        deleteSessionRecord(sess.id);
        renderProfileScreen();
      });

      listEl.appendChild(card);
    });
  }

  showScreen('profile');
}

async function renderWrongStatsScreen(keepFilter = false): Promise<void> {
  state.store = loadStore();
  const filterSelect = getEl<HTMLSelectElement>('wrong-stats-deck-filter');
  const prevFilter = keepFilter ? filterSelect.value : 'all';

  interface WrongEntry {
    deckId: string;
    deckTitle: string;
    qId: string;
    chapterId: string;
    chapterTitle: string;
    wrongCount: number;
    correctCount: number;
    evaluated: 0 | 1;
  }

  // Load banks for decks that have any wrong records so we can resolve chapter names
  const deckIdsWithWrong = Object.entries(state.store.decks || {})
    .filter(([, dp]) => Object.values(dp.records || {}).some((r) => r && r.wrongCount > 0))
    .map(([deckId]) => deckId);

  if (state.catalog) {
    await Promise.all(
      deckIdsWithWrong.map(async (deckId) => {
        const deck = state.catalog?.decks.find((d) => d.id === deckId);
        if (deck && !state.deckCache[deck.id]) {
          try {
            await loadDeckBank(deck);
          } catch {
            // ignore fetch failure
          }
        }
      })
    );
  }

  const allEntries: WrongEntry[] = [];
  Object.entries(state.store.decks || {}).forEach(([deckId, dp]) => {
    const deck = state.catalog?.decks.find((d) => d.id === deckId);
    const deckTitle = deck?.title || deckId;
    const bank = state.deckCache[deckId];
    const qMap = new Map<string, Question>((bank?.questions || []).map((q) => [q.id, q]));
    const chMap = new Map<string, string>((bank?.chapters || []).map((c) => [c.id, c.title]));

    Object.entries(dp.records || {}).forEach(([qId, rec]) => {
      if (rec && rec.wrongCount > 0) {
        const correctCount =
          typeof rec.correctCount === 'number'
            ? rec.correctCount
            : Math.max(0, (rec.attempts || 0) - rec.wrongCount);
        const qObj = qMap.get(qId);
        const chapterId = qObj?.chapterId || 'other';
        const chapterTitle = chMap.get(chapterId) || (chapterId === 'other' ? 'Lainnya' : chapterId.toUpperCase());
        allEntries.push({
          deckId,
          deckTitle,
          qId,
          chapterId,
          chapterTitle,
          wrongCount: rec.wrongCount,
          correctCount,
          evaluated: rec.evaluated === 1 ? 1 : 0
        });
      }
    });
  });

  // Populate deck filter dropdown
  const uniqueDecks = Array.from(new Map(allEntries.map((e) => [e.deckId, e.deckTitle])).entries());
  filterSelect.innerHTML = `<option value="all">Semua Mata Kuliah (${allEntries.length} soal)</option>`;
  uniqueDecks.forEach(([dId, dTitle]) => {
    const cnt = allEntries.filter((e) => e.deckId === dId).length;
    const opt = document.createElement('option');
    opt.value = dId;
    opt.textContent = `${dTitle} (${cnt} soal)`;
    filterSelect.appendChild(opt);
  });
  filterSelect.value = uniqueDecks.some(([dId]) => dId === prevFilter) ? prevFilter : 'all';
  const activeFilter = filterSelect.value;

  const filtered = activeFilter === 'all' ? allEntries : allEntries.filter((e) => e.deckId === activeFilter);
  filtered.sort((a, b) => b.wrongCount - a.wrongCount || a.correctCount - b.correctCount);

  const totalWrong = filtered.reduce((s, e) => s + e.wrongCount, 0);
  const totalCorrect = filtered.reduce((s, e) => s + e.correctCount, 0);
  getEl('ws-unique-count').textContent = String(filtered.length);
  getEl('ws-total-wrong').textContent = String(totalWrong);
  getEl('ws-total-correct').textContent = String(totalCorrect);

  // Configure Top-10 Evaluation Mode CTA (excludes evaluated === 1)
  const unevaluated = filtered.filter((e) => e.evaluated !== 1);
  const evalBtn = getEl<HTMLButtonElement>('btn-eval-top10');
  const evalHint = getEl('eval-top10-hint');
  if (!unevaluated.length) {
    evalBtn.disabled = true;
    evalBtn.textContent = filtered.length
      ? '✅ SEMUA SOAL SALAH SUDAH TEREVALUASI'
      : '🎯 KERJAKAN TOP 10 SOAL SALAH';
    evalHint.textContent = filtered.length
      ? 'Semua soal salah sudah lulus evaluasi! Jika salah lagi di kuis biasa, soal otomatis masuk kembali ke sini.'
      : 'Belum ada soal yang pernah salah.';
    evalBtn.onclick = null;
  } else {
    const targetDeckId = activeFilter !== 'all' ? activeFilter : unevaluated[0].deckId;
    const deckUneval = unevaluated.filter((e) => e.deckId === targetDeckId);
    const batch = deckUneval.slice(0, 10);
    const targetDeckTitle = batch[0]?.deckTitle || targetDeckId;
    evalBtn.disabled = false;
    evalBtn.textContent = `🎯 KERJAKAN TOP ${batch.length} SOAL SALAH`;
    evalHint.textContent = `Fokus evaluasi: ${targetDeckTitle} (${deckUneval.length} soal belum terevaluasi). Jawab benar = ditandai selesai (evaluated: 1).`;
    evalBtn.onclick = async () => {
      sound.playClick();
      const deck = state.catalog?.decks.find((d) => d.id === targetDeckId);
      if (!deck) return;
      const bank = await loadDeckBank(deck);
      state.activeDeckId = deck.id;
      state.bank = bank;
      const qMap = new Map<string, Question>(bank.questions.map((q) => [q.id, q]));
      const orderedQs = batch
        .map((b) => qMap.get(b.qId))
        .filter((q): q is Question => Boolean(q));
      if (orderedQs.length) {
        startSession(orderedQs, { isEvaluationMode: true });
      }
    };
  }

  // 1. Chapter Distribution Bar Chart
  const chapterChartEl = getEl('wrong-chart-chapter');
  chapterChartEl.innerHTML = '';
  if (!filtered.length) {
    chapterChartEl.innerHTML = `<div class="empty-state">Belum ada data kesalahan.</div>`;
  } else {
    const byChapter = new Map<string, { label: string; wrong: number; uniqueQ: number }>();
    filtered.forEach((e) => {
      const key = `${e.deckId}::${e.chapterId}`;
      const cur = byChapter.get(key) || { label: e.chapterTitle, wrong: 0, uniqueQ: 0 };
      cur.wrong += e.wrongCount;
      cur.uniqueQ += 1;
      byChapter.set(key, cur);
    });
    const chapterRows = Array.from(byChapter.values()).sort((a, b) => b.wrong - a.wrong);
    const maxChWrong = Math.max(1, ...chapterRows.map((r) => r.wrong));

    chapterRows.forEach((r) => {
      const pct = Math.round((r.wrong / maxChWrong) * 100);
      const share = totalWrong ? Math.round((r.wrong / totalWrong) * 100) : 0;
      const row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML = `
        <div class="bar-label-row">
          <span class="bar-label">${r.label}</span>
          <span class="bar-val">${r.wrong}× salah (${share}% • ${r.uniqueQ} soal)</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill-red" style="width: ${pct}%"></div>
        </div>
      `;
      chapterChartEl.appendChild(row);
    });
  }

  // 2. Top-10 Question Distribution Bar Chart (Wrong vs Correct)
  const qChartEl = getEl('wrong-chart-question');
  qChartEl.innerHTML = '';
  const top10 = filtered.slice(0, 10);
  if (!top10.length) {
    qChartEl.innerHTML = `<div class="empty-state">Belum ada data kesalahan.</div>`;
  } else {
    const maxTotal = Math.max(1, ...top10.map((e) => e.wrongCount + e.correctCount));
    top10.forEach((e) => {
      const wPct = Math.round((e.wrongCount / maxTotal) * 100);
      const cPct = Math.round((e.correctCount / maxTotal) * 100);
      const row = document.createElement('div');
      row.className = 'bar-row';
      row.innerHTML = `
        <div class="bar-label-row">
          <span class="bar-label"><strong>#${e.qId.toUpperCase()}</strong> • ${e.chapterTitle}</span>
          <span class="bar-val">❌ ${e.wrongCount} • ✅ ${e.correctCount}</span>
        </div>
        <div class="bar-track bar-track-stacked">
          <div class="bar-fill-red" style="width: ${wPct}%"></div>
          <div class="bar-fill-green" style="width: ${cPct}%"></div>
        </div>
      `;
      qChartEl.appendChild(row);
    });
  }

  // 3. Full List with Targeted Drill Buttons
  const listEl = getEl('wrong-stats-list');
  listEl.innerHTML = '';
  if (!filtered.length) {
    listEl.innerHTML = `<div class="empty-state">Belum ada soal yang pernah salah. Mantap!</div>`;
  } else {
    filtered.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'session-card';
      row.innerHTML = `
        <div class="session-card-top">
          <div style="min-width:0;">
            <div><span class="pill pill-code">#${item.qId.toUpperCase()}</span></div>
            <div class="session-date" style="margin-top:4px;">${item.deckTitle}</div>
          </div>
          <button type="button" class="btn-collapse-fb" data-drill-deck="${item.deckId}" style="flex-shrink:0;">🎯 Latih</button>
        </div>
        <div class="session-metrics">
          <span class="session-chip muted">📘 ${item.chapterTitle}</span>
          <span class="session-chip muted">❌ ${item.wrongCount}× salah</span>
          <span class="session-chip">✅ ${item.correctCount}× benar</span>
          ${item.evaluated === 1 ? '<span class="session-chip">🎓 Terevaluasi</span>' : ''}
        </div>
      `;
      const drillBtn = row.querySelector('[data-drill-deck]') as HTMLButtonElement;
      drillBtn.addEventListener('click', async () => {
        sound.playClick();
        const deck = state.catalog?.decks.find((d) => d.id === item.deckId);
        if (!deck) return;
        const bank = await loadDeckBank(deck);
        state.activeDeckId = deck.id;
        state.bank = bank;
        const singleQ = bank.questions.find((q) => q.id === item.qId);
        if (singleQ) startSession([singleQ], { isEvaluationMode: true });
      });
      listEl.appendChild(row);
    });
  }

  showScreen('wrongStats');
}

function finishSession(): void {
  saveCompletedSessionRecord();
  clearOngoingSession();
  getEl('quiz-progress-fill').style.width = '100%';
  sound.playComplete();

  const total = state.session.queue.length;
  const correct = state.session.correctCount;
  const acc = total ? Math.round((correct / total) * 100) : 0;

  getEl('sum-xp-val').textContent = `+${state.session.sessionXp}`;
  getEl('sum-acc-val').textContent = `${acc}%`;
  getEl('sum-score-val').textContent = `${correct}/${total}`;

  if (acc === 100) {
    getEl('summary-subtitle').textContent = 'Sempurna! Semua soal berhasil kamu taklukkan!';
  } else if (acc >= 70) {
    getEl('summary-subtitle').textContent = 'Mantap! Pemahaman materi ujian kamu makin kuat.';
  } else {
    getEl('summary-subtitle').textContent = 'Terus berlatih! Ulangi soal yang salah agar makin paham.';
  }

  const retryBtn = getEl('btn-retry-wrong');
  if (state.session.wrongIds.length > 0) {
    retryBtn.classList.remove('hidden');
    retryBtn.textContent = `ULANGI ${state.session.wrongIds.length} SOAL YANG SALAH`;
  } else {
    retryBtn.classList.add('hidden');
  }

  showScreen('summary');
}

// ==================== EVENT LISTENERS ====================
function bindEvents(): void {
  getEl('btn-sound-courses').addEventListener('click', toggleMute);
  getEl('btn-sound-home').addEventListener('click', toggleMute);
  getEl('btn-sound-quiz').addEventListener('click', toggleMute);

  getEl('btn-back-from-lab').addEventListener('click', () => {
    sound.playClick();
    if (handleMikroLabBack()) return;
    void renderCoursesScreen();
  });

  getEl('btn-back-from-ep').addEventListener('click', () => {
    sound.playClick();
    void renderCoursesScreen();
  });

  const searchInput = getEl<HTMLInputElement>('home-search-input');
  searchInput.addEventListener('input', applyHomeSearchFilter);
  getEl('btn-clear-search').addEventListener('click', () => {
    sound.playClick();
    searchInput.value = '';
    applyHomeSearchFilter();
    searchInput.focus();
  });

  document.querySelectorAll<HTMLButtonElement>('#home-subject-chips [data-subj]').forEach((chip) => {
    chip.addEventListener('click', () => {
      sound.playClick();
      const val = (chip.dataset.subj as 'all' | 'mikro' | 'makro') || 'all';
      homeSubjectFilter = val;
      document.querySelectorAll<HTMLButtonElement>('#home-subject-chips [data-subj]').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
      applyHomeSearchFilter();
    });
  });

  getEl('btn-back-courses').addEventListener('click', () => {
    sound.playClick();
    state.activeDeckId = null;
    history.replaceState(null, '', window.location.pathname);
    void renderCoursesScreen();
  });

  getEl('btn-chapters-all').addEventListener('click', () => {
    if (!state.bank) return;
    sound.playClick();
    state.bank.chapters.forEach((c) => state.selectedChapters.add(c.id));
    renderChapters();
    updateStatsAndCounts();
  });

  getEl('btn-chapters-none').addEventListener('click', () => {
    sound.playClick();
    state.selectedChapters.clear();
    renderChapters();
    updateStatsAndCounts();
  });

  ['filter-unanswered', 'filter-wrong', 'filter-correct', 'filter-type-mc', 'filter-type-tf', 'filter-type-essay'].forEach((id) => {
    getEl(id).addEventListener('change', () => {
      sound.playClick();
      updateStatsAndCounts();
    });
  });

  document.querySelectorAll<HTMLInputElement>('input[name="filter-category"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      sound.playClick();
      updateStatsAndCounts();
    });
  });

  document.querySelectorAll<HTMLButtonElement>('.preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      sound.playClick();
      const p = chip.dataset.preset;
      getEl<HTMLInputElement>('filter-unanswered').checked =
        p === 'all' || p === 'unanswered_wrong' || p === 'unanswered_only';
      getEl<HTMLInputElement>('filter-wrong').checked =
        p === 'all' || p === 'unanswered_wrong' || p === 'wrong_only' || p === 'done_only';
      getEl<HTMLInputElement>('filter-correct').checked = p === 'all' || p === 'done_only';
      updateStatsAndCounts();
    });
  });

  getEl('btn-start-quiz').addEventListener('click', () => {
    sound.playClick();
    startSession(getFilteredQuestions());
  });

  getEl('btn-browse-questions').addEventListener('click', () => {
    sound.playClick();
    browseChapterFilter = 'all';
    renderBrowseScreen();
  });

  getEl('btn-back-from-browse').addEventListener('click', () => {
    sound.playClick();
    if (state.activeDeckId === 'mikro1-bocoran') {
      state.activeDeckId = null;
      history.replaceState(null, '', window.location.pathname);
      void renderCoursesScreen();
      return;
    }
    renderHome();
  });

  getEl('toggle-browse-answers').addEventListener('change', () => {
    sound.playClick();
    renderBrowseScreen();
  });

  getEl<HTMLSelectElement>('opt-limit').addEventListener('change', (e) => {
    sound.playClick();
    const val = (e.target as HTMLSelectElement).value;
    const customInput = getEl<HTMLInputElement>('opt-limit-custom');
    if (val === 'custom') {
      customInput.classList.remove('hidden');
      if (!customInput.value) customInput.value = '15';
      customInput.focus();
    } else {
      customInput.classList.add('hidden');
    }
    updateStatsAndCounts();
  });

  getEl<HTMLInputElement>('opt-limit-custom').addEventListener('input', () => {
    updateStatsAndCounts();
  });

  getEl('btn-resume-session').addEventListener('click', () => {
    sound.playClick();
    void resumeOngoingSession();
  });

  getEl('btn-discard-session').addEventListener('click', () => {
    if (!confirm('Progress saat ini akan tercatat permanen dan sesi ini tidak bisa di-resume lagi. Akhiri sesi?')) {
      return;
    }
    sound.playClick();
    clearOngoingSession();
    renderResumeBanner();
  });

  getEl('btn-exit-quiz').addEventListener('click', () => {
    if (!confirm('Progress saat ini akan tercatat dan tidak bisa di-resume. Yakin ingin keluar dari latihan?')) {
      return;
    }
    sound.playClick();
    saveCompletedSessionRecord();
    clearOngoingSession();
    renderHome();
  });

  const openProfile = (): void => {
    sound.playClick();
    renderProfileScreen();
  };
  getEl('btn-open-profile-courses').addEventListener('click', openProfile);
  getEl('btn-open-profile-home').addEventListener('click', openProfile);
  getEl('btn-open-wrong-stats').addEventListener('click', () => {
    sound.playClick();
    void renderWrongStatsScreen();
  });
  getEl('btn-back-from-wrong-stats').addEventListener('click', () => {
    sound.playClick();
    renderProfileScreen();
  });
  getEl<HTMLSelectElement>('wrong-stats-deck-filter').addEventListener('change', () => {
    sound.playClick();
    void renderWrongStatsScreen(true);
  });
  getEl('btn-back-from-profile').addEventListener('click', () => {
    sound.playClick();
    if (state.lastNonProfileScreen === 'home' && state.activeDeckId) {
      renderHome();
    } else {
      void renderCoursesScreen();
    }
  });

  getEl('btn-clear-history').addEventListener('click', () => {
    if (!confirm('Hapus SEMUA riwayat session untuk mengosongkan localStorage?')) return;
    sound.playClick();
    clearSessionHistory();
    renderProfileScreen();
  });

  getEl('btn-toggle-hint').addEventListener('click', () => {
    const box = getEl('hint-box');
    const isHidden = box.classList.contains('hidden');
    box.classList.toggle('hidden');
    getEl('btn-hint-label').textContent = isHidden ? 'Sembunyikan Hint' : 'Lihat Hint';
    if (isHidden) sound.playHint();
    else sound.playClick();
  });

  getEl('btn-collapse-feedback').addEventListener('click', () => {
    const body = getEl('feedback-body');
    const isCollapsed = body.classList.toggle('hidden');
    getEl('btn-collapse-feedback').textContent = isCollapsed ? '⌃ Lihat Penjelasan' : '⌄ Sembunyikan';
    sound.playClick();
  });

  getEl('btn-toggle-detail').addEventListener('click', () => {
    const box = getEl('feedback-detail');
    const isHidden = box.classList.contains('hidden');
    box.classList.toggle('hidden');
    getEl('btn-detail-label').textContent = isHidden ? 'Sembunyikan Penjelasan Lengkap' : 'Penjelasan Lengkap';
    sound.playClick();
    if (isHidden) renderMath(box);
  });

  const openLightbox = (): void => {
    const src = getEl<HTMLImageElement>('feedback-image').getAttribute('src');
    if (!src) return;
    sound.playClick();
    getEl<HTMLImageElement>('lightbox-img').src = src;
    getEl<HTMLAnchorElement>('lightbox-open-tab').href = src;
    getEl('modal-lightbox').classList.remove('hidden');
  };

  getEl('feedback-image').addEventListener('click', openLightbox);
  getEl('btn-zoom-image').addEventListener('click', openLightbox);
  getEl('btn-close-lightbox').addEventListener('click', () => {
    sound.playClick();
    getEl('modal-lightbox').classList.add('hidden');
  });
  getEl('modal-lightbox').addEventListener('click', (e) => {
    if (e.target === getEl('modal-lightbox')) {
      getEl('modal-lightbox').classList.add('hidden');
    }
  });

  getEl('btn-check').addEventListener('click', checkCurrentAnswer);
  getEl('btn-essay-correct').addEventListener('click', () => gradeEssay(true));
  getEl('btn-essay-wrong').addEventListener('click', () => gradeEssay(false));
  getEl('btn-next').addEventListener('click', goNextQuestion);

  getEl('btn-retry-wrong').addEventListener('click', () => {
    if (!state.bank) return;
    sound.playClick();
    const wrongSet = new Set(state.session.wrongIds);
    const wrongQs = state.bank.questions.filter((q) => wrongSet.has(q.id));
    startSession(wrongQs);
  });

  getEl('btn-back-home').addEventListener('click', () => {
    sound.playClick();
    renderHome();
  });

  // Progress Modal (Single-deck .quiz_atantya Export / Import / Reset)
  const modal = getEl('modal-progress');
  const statusMsg = getEl('modal-status-msg');

  const openModal = (): void => {
    sound.playClick();
    statusMsg.classList.add('hidden');
    const picker = getEl<HTMLSelectElement>('select-progress-deck');
    picker.innerHTML = '';
    if (state.catalog?.decks) {
      state.catalog.decks.forEach((d) => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = `${d.title} (${d.code})`;
        picker.appendChild(opt);
      });
      if (state.activeDeckId) {
        picker.value = state.activeDeckId;
      }
    }
    modal.classList.remove('hidden');
  };

  getEl('btn-open-progress-courses').addEventListener('click', openModal);
  getEl('btn-open-progress').addEventListener('click', openModal);

  getEl('btn-close-modal').addEventListener('click', () => {
    sound.playClick();
    modal.classList.add('hidden');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  getEl('btn-export-json').addEventListener('click', () => {
    sound.playClick();
    const deckId = getEl<HTMLSelectElement>('select-progress-deck').value;
    const deck = state.catalog?.decks.find((d) => d.id === deckId);
    if (!deck) return;
    const filename = exportSingleDeckToFile(state.store, deck.id, deck.title);
    statusMsg.textContent = `✅ Berhasil export: ${filename}`;
    statusMsg.style.color = 'var(--duo-green-dark)';
    statusMsg.classList.remove('hidden');
  });

  getEl<HTMLInputElement>('input-import-json').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files && input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { deckTitle, importedSessions } = importSingleDeckIntoStore(state.store, text);
      if (state.activeDeckId) renderHome();
      else await renderCoursesScreen();
      sound.playCorrect();
      statusMsg.textContent = `✅ Progress "${deckTitle}" + ${importedSessions} riwayat session berhasil di-import!`;
      statusMsg.style.color = 'var(--duo-green-dark)';
      statusMsg.classList.remove('hidden');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      sound.playWrong();
      statusMsg.textContent = `❌ Gagal import: ${msg}`;
      statusMsg.style.color = 'var(--duo-red-dark)';
      statusMsg.classList.remove('hidden');
    } finally {
      input.value = '';
    }
  });

  getEl('btn-reset-progress').addEventListener('click', () => {
    const deckId = getEl<HTMLSelectElement>('select-progress-deck').value;
    const deck = state.catalog?.decks.find((d) => d.id === deckId);
    if (!deck) return;
    if (!confirm(`Yakin ingin menghapus progress untuk "${deck.title}"?`)) return;
    resetDeckProgress(state.store, deck.id);
    sound.playClick();
    if (state.activeDeckId) renderHome();
    else void renderCoursesScreen();
    statusMsg.textContent = `🗑️ Progress "${deck.title}" telah direset.`;
    statusMsg.style.color = 'var(--text-muted)';
    statusMsg.classList.remove('hidden');
  });
}

async function initChangelog(): Promise<void> {
  const SEEN_KEY = 'quiz_atantya_seen_changelog_v1';
  interface ChangelogRelease {
    version: string;
    date?: string;
    title?: string;
    items: string[];
  }
  try {
    const res = await fetch('./changelog.json', { cache: 'no-cache' });
    if (!res.ok) return;
    const data = (await res.json()) as {
      version: string;
      date?: string;
      title?: string;
      items?: string[];
      releases?: ChangelogRelease[];
    };
    if (!data || !data.version) return;

    const releases: ChangelogRelease[] =
      Array.isArray(data.releases) && data.releases.length > 0
        ? data.releases
        : [{ version: data.version, date: data.date, title: data.title, items: data.items || [] }];

    const openBtn = getEl('btn-open-changelog');
    openBtn.textContent = `✨ v${data.version}`;

    const modal = getEl('modal-changelog');
    const tabsEl = getEl('changelog-version-tabs');
    const listEl = getEl('changelog-list');

    const renderRelease = (rel: ChangelogRelease): void => {
      getEl('changelog-version').textContent = `v${rel.version}${rel.date ? ` • ${rel.date}` : ''}`;
      getEl('changelog-title').textContent = rel.title || `Update v${rel.version}`;
      listEl.innerHTML = rel.items.map((item) => `<li>${item}</li>`).join('');
      tabsEl.querySelectorAll<HTMLButtonElement>('.changelog-ver-tab').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.ver === rel.version);
      });
    };

    tabsEl.innerHTML = '';
    releases.forEach((rel) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'changelog-ver-tab';
      btn.dataset.ver = rel.version;
      btn.textContent = `v${rel.version}`;
      btn.addEventListener('click', () => {
        sound.playClick();
        renderRelease(rel);
      });
      tabsEl.appendChild(btn);
    });

    const openChangelogModal = (): void => {
      renderRelease(releases[0]);
      modal.classList.remove('hidden');
    };

    openBtn.onclick = () => {
      sound.playClick();
      openChangelogModal();
    };

    const dismiss = (): void => {
      sound.playClick();
      localStorage.setItem(SEEN_KEY, data.version);
      modal.classList.add('hidden');
    };

    getEl('btn-close-changelog').onclick = dismiss;
    getEl('btn-ack-changelog').onclick = dismiss;
    modal.onclick = (e) => {
      if (e.target === modal) dismiss();
    };

    const seen = localStorage.getItem(SEEN_KEY);
    if (seen !== data.version) {
      openChangelogModal();
    }
  } catch {
    // fail silently if offline
  }
}

async function initVisitorCounter(): Promise<void> {
  const wrap = getEl('visitor-counter');
  const countEl = getEl('visitor-count');
  const LAST_KEY = 'quiz_atantya_last_visits';
  const SESSION_FLAG = 'quiz_atantya_counted_v1';

  const showCount = (n: number): void => {
    countEl.textContent = n.toLocaleString('id-ID');
    wrap.classList.remove('hidden');
  };

  try {
    const cached = localStorage.getItem(LAST_KEY);
    if (cached && /^\d+$/.test(cached)) {
      showCount(Number(cached));
    }

    const alreadyCounted = sessionStorage.getItem(SESSION_FLAG) === '1';
    const url = alreadyCounted
      ? 'https://abacus.jasoncameron.dev/get/quiz-atantya/visits'
      : 'https://abacus.jasoncameron.dev/hit/quiz-atantya/visits';

    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { value?: number };
    if (typeof data.value === 'number' && Number.isFinite(data.value)) {
      sessionStorage.setItem(SESSION_FLAG, '1');
      localStorage.setItem(LAST_KEY, String(data.value));
      showCount(data.value);
    }
  } catch {
    // Offline or blocked — fail silently
  }
}

// ==================== INIT ====================
async function init(): Promise<void> {
  sound.setMuted(Boolean(state.store.muted));
  syncSoundIcons();
  bindEvents();
  initLab();
  initEssayPlayer();
  void initVisitorCounter();
  void initChangelog();

  try {
    const res = await fetch('./courses.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.catalog = (await res.json()) as CourseCatalog;

    const ongoing = loadOngoingSession();
    const hashDeck = window.location.hash.replace('#', '');
    if (ongoing && (!hashDeck || hashDeck === ongoing.deckId)) {
      await renderCoursesScreen();
    } else if (hashDeck && state.catalog.decks.some((d) => d.id === hashDeck)) {
      await openDeck(hashDeck);
    } else {
      await renderCoursesScreen();
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    getEl('course-deck-list').innerHTML = `
      <div style="padding:16px;border-radius:14px;background:#FFDFE0;color:#A81C1C;font-weight:700;font-size:14px;">
        Gagal memuat <code>courses.json</code> (${msg}).
      </div>
    `;
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

void init();
