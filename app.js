import { sound } from './audio.js';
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
  clearOngoingSession
} from './storage.js';

// ==================== STATE ====================
const state = {
  catalog: null,
  deckCache: {}, // deckId -> loaded question bank JSON
  activeDeckId: null,
  bank: null,
  store: loadStore(),
  selectedChapters: new Set(),
  session: {
    queue: [],
    index: 0,
    correctCount: 0,
    wrongIds: [],
    sessionXp: 0,
    checked: false,
    userAnswer: null,
    matchingChoices: []
  }
};

const TYPE_LABELS = {
  true_false: 'Benar / Salah',
  single_choice: 'Pilihan Ganda (1 Jawaban)',
  multiple_choice: 'Multiple Choice (Pilih Semua)',
  matching: 'Menjodohkan (Dropdown)'
};

const CORRECT_PRAISES = [
  'Luar biasa!',
  'Mantap sekali!',
  'Tepat sekali!',
  'Keren, lanjutkan!',
  'Sempurna!'
];

// ==================== DOM REFS ====================
const $ = (id) => document.getElementById(id);

const screens = {
  courses: $('screen-courses'),
  home: $('screen-home'),
  quiz: $('screen-quiz'),
  summary: $('screen-summary')
};

// ==================== HELPERS ====================
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function renderMath(el) {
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

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function syncSoundIcons() {
  const icon = sound.isMuted() ? '🔇' : '🔊';
  $('btn-sound-courses').textContent = icon;
  $('btn-sound-home').textContent = icon;
  $('btn-sound-quiz').textContent = icon;
}

function toggleMute() {
  const next = !sound.isMuted();
  sound.setMuted(next);
  state.store.muted = next;
  saveStore(state.store);
  syncSoundIcons();
  if (!next) sound.playClick();
}

// ==================== COURSE / EXAM SELECTOR ====================
async function loadDeckBank(deck) {
  if (state.deckCache[deck.id]) return state.deckCache[deck.id];
  const res = await fetch(deck.dataFile, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  state.deckCache[deck.id] = data;
  return data;
}

function renderResumeBanner() {
  const banner = $('resume-banner');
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
  $('resume-meta').textContent = `${deck.title} • Soal ${currentNum}/${ongoing.queueIds.length} • ⚡${ongoing.sessionXp || 0}`;
  banner.classList.remove('hidden');
}

async function resumeOngoingSession() {
  const ongoing = loadOngoingSession();
  if (!ongoing || !state.catalog) return;
  const deck = state.catalog.decks.find((d) => d.id === ongoing.deckId);
  if (!deck) {
    clearOngoingSession();
    return;
  }

  const bank = await loadDeckBank(deck);
  const qMap = new Map(bank.questions.map((q) => [q.id, q]));
  const queue = ongoing.queueIds.map((id) => qMap.get(id)).filter(Boolean);
  if (!queue.length || ongoing.index >= queue.length) {
    clearOngoingSession();
    renderResumeBanner();
    return;
  }

  state.activeDeckId = deck.id;
  state.bank = bank;
  window.location.hash = deck.id;
  $('app-title').textContent = deck.title;
  $('app-subtitle').textContent = `${deck.code} • ${deck.examType} (${bank.questions.length} soal)`;
  state.selectedChapters = new Set(bank.chapters.map((c) => c.id));

  state.session = {
    queue,
    index: ongoing.index,
    correctCount: ongoing.correctCount || 0,
    wrongIds: Array.isArray(ongoing.wrongIds) ? ongoing.wrongIds : [],
    sessionXp: ongoing.sessionXp || 0,
    checked: false,
    userAnswer: null,
    matchingChoices: []
  };

  showScreen('quiz');
  renderCurrentQuestion();
}

function persistCurrentSession() {
  if (!state.activeDeckId || !state.session.queue.length) return;
  saveOngoingSession({
    deckId: state.activeDeckId,
    queueIds: state.session.queue.map((q) => q.id),
    index: state.session.index,
    correctCount: state.session.correctCount,
    wrongIds: state.session.wrongIds,
    sessionXp: state.session.sessionXp
  });
}

async function renderCoursesScreen() {
  const listEl = $('course-deck-list');
  listEl.innerHTML = '';
  renderResumeBanner();

  if (state.catalog.siteTitle) $('site-title').textContent = state.catalog.siteTitle;
  if (state.catalog.siteSubtitle) $('site-subtitle').textContent = state.catalog.siteSubtitle;

  // Preload deck question counts so we can show accurate progress bars on each card
  await Promise.all(
    state.catalog.decks.map((d) => loadDeckBank(d).catch(() => null))
  );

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
      openDeck(deck.id);
    });

    listEl.appendChild(card);
  });

  showScreen('courses');
}

async function openDeck(deckId) {
  const deck = state.catalog.decks.find((d) => d.id === deckId);
  if (!deck) return;

  try {
    const bank = await loadDeckBank(deck);
    state.activeDeckId = deck.id;
    state.bank = bank;
    window.location.hash = deck.id;

    $('app-title').textContent = deck.title;
    $('app-subtitle').textContent = `${deck.code} • ${deck.examType} (${bank.questions.length} soal)`;

    // Select all chapters of this deck by default
    state.selectedChapters = new Set(bank.chapters.map((c) => c.id));
    $('filter-unanswered').checked = true;
    $('filter-wrong').checked = true;
    $('filter-correct').checked = true;

    renderHome();
  } catch (err) {
    alert(`Gagal memuat soal ${deck.title}: ${err.message}`);
  }
}

// ==================== DECK HOME & FILTERING ====================
function getActiveStatusSet() {
  const set = new Set();
  if ($('filter-unanswered').checked) set.add('unanswered');
  if ($('filter-wrong').checked) set.add('wrong');
  if ($('filter-correct').checked) set.add('correct');
  return set;
}

function getFilteredQuestions() {
  if (!state.bank || !state.activeDeckId) return [];
  const statuses = getActiveStatusSet();
  return state.bank.questions.filter((q) => {
    if (!state.selectedChapters.has(q.chapterId)) return false;
    const st = getQuestionStatus(state.store, state.activeDeckId, q.id);
    return statuses.has(st);
  });
}

function updateStatsAndCounts() {
  if (!state.bank || !state.activeDeckId) return;
  const allQs = state.bank.questions;
  const dp = getDeckProgress(state.store, state.activeDeckId);
  const mastered = allQs.filter((q) => getQuestionStatus(state.store, state.activeDeckId, q.id) === 'correct').length;

  $('stat-streak').textContent = dp.streak || 0;
  $('stat-xp').textContent = dp.xp || 0;
  $('stat-mastered').textContent = `${mastered}/${allQs.length}`;

  const inChapters = allQs.filter((q) => state.selectedChapters.has(q.chapterId));
  let cUnanswered = 0;
  let cWrong = 0;
  let cCorrect = 0;

  inChapters.forEach((q) => {
    const st = getQuestionStatus(state.store, state.activeDeckId, q.id);
    if (st === 'unanswered') cUnanswered++;
    else if (st === 'wrong') cWrong++;
    else if (st === 'correct') cCorrect++;
  });

  $('count-unanswered').textContent = cUnanswered;
  $('count-wrong').textContent = cWrong;
  $('count-correct').textContent = cCorrect;

  const matched = getFilteredQuestions();
  const count = matched.length;
  $('match-count-text').textContent =
    count > 0
      ? `${count} soal siap dikerjakan`
      : 'Tidak ada soal yang cocok dengan filter ini';
  $('btn-start-quiz').disabled = count === 0;
}

function renderChapters() {
  const container = $('chapter-list');
  container.innerHTML = '';

  state.bank.chapters.forEach((ch) => {
    const chQs = state.bank.questions.filter((q) => q.chapterId === ch.id);
    const doneCorrect = chQs.filter((q) => getQuestionStatus(state.store, state.activeDeckId, q.id) === 'correct').length;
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

    const checkbox = card.querySelector('.chapter-check');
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

function renderHome() {
  renderChapters();
  updateStatsAndCounts();
  showScreen('home');
}

// ==================== QUIZ ENGINE ====================
function startSession(questionsList) {
  if (!questionsList.length) return;
  let queue = [...questionsList];
  if ($('opt-shuffle').checked) {
    queue = shuffleArray(queue);
  }
  const limitVal = $('opt-limit').value;
  if (limitVal !== 'all') {
    const limitNum = parseInt(limitVal, 10);
    if (Number.isFinite(limitNum) && limitNum > 0) {
      queue = queue.slice(0, limitNum);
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
    matchingChoices: []
  };

  showScreen('quiz');
  persistCurrentSession();
  renderCurrentQuestion();
}

function getChapterTitle(chapterId) {
  const ch = state.bank.chapters.find((c) => c.id === chapterId);
  return ch ? ch.title.split(':')[0] : chapterId;
}

function resetFooterUI() {
  const footer = $('quiz-footer');
  footer.classList.remove('state-correct', 'state-wrong');
  $('feedback-banner').classList.add('hidden');
  $('feedback-correct-ans').classList.add('hidden');
  $('feedback-image').classList.add('hidden');
  $('feedback-image').removeAttribute('src');
  $('feedback-detail-wrap').classList.add('hidden');
  $('feedback-detail').classList.add('hidden');
  $('btn-detail-label').textContent = 'Penjelasan Lengkap';
  $('btn-check').classList.remove('hidden');
  $('btn-check').disabled = true;
  $('btn-next').classList.add('hidden');
  $('btn-next').className = 'btn-3d btn-green btn-block hidden';
}

function renderCurrentQuestion() {
  const { queue, index, sessionXp } = state.session;
  const q = queue[index];
  state.session.checked = false;
  state.session.userAnswer = null;

  const pct = Math.round((index / queue.length) * 100);
  $('quiz-progress-fill').style.width = `${pct}%`;
  $('quiz-session-xp').textContent = sessionXp;
  $('q-chapter-badge').textContent = getChapterTitle(q.chapterId);
  $('q-type-badge').textContent = TYPE_LABELS[q.type] || q.type;
  $('q-counter').textContent = `${index + 1} / ${queue.length}`;
  $('q-prompt').textContent = q.prompt;

  // Hint setup (always hidden initially)
  const hintWrapper = $('hint-wrapper');
  const hintBox = $('hint-box');
  hintBox.classList.add('hidden');
  $('btn-hint-label').textContent = 'Lihat Hint';
  if (q.hint) {
    hintWrapper.classList.remove('hidden');
    $('hint-text').textContent = q.hint;
  } else {
    hintWrapper.classList.add('hidden');
  }

  resetFooterUI();

  const area = $('answer-area');
  area.innerHTML = '';

  if (q.type === 'true_false') {
    renderTrueFalse(q, area);
  } else if (q.type === 'single_choice') {
    renderSingleChoice(q, area);
  } else if (q.type === 'multiple_choice') {
    renderMultipleChoice(q, area);
  } else if (q.type === 'matching') {
    renderMatching(q, area);
  }

  renderMath($('q-prompt'));
  renderMath($('hint-text'));
  renderMath(area);
}

function renderTrueFalse(q, area) {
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
      $('btn-check').disabled = false;
    });
    grid.appendChild(btn);
  });

  area.appendChild(grid);
}

function renderSingleChoice(q, area) {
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
      $('btn-check').disabled = false;
    });
    area.appendChild(btn);
  });
}

function renderMultipleChoice(q, area) {
  state.session.userAnswer = new Set();
  q.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'choice-btn multi-choice';
    btn.dataset.idx = String(idx);
    btn.innerHTML = `<span class="choice-key">✓</span><span>${optText}</span>`;
    btn.addEventListener('click', () => {
      if (state.session.checked) return;
      sound.playClick();
      const sel = state.session.userAnswer;
      if (sel.has(idx)) {
        sel.delete(idx);
        btn.classList.remove('selected');
      } else {
        sel.add(idx);
        btn.classList.add('selected');
      }
      $('btn-check').disabled = sel.size === 0;
    });
    area.appendChild(btn);
  });
}

function renderMatching(q, area) {
  const list = document.createElement('div');
  list.className = 'matching-list';

  const rightOptions = shuffleArray(q.pairs.map((p) => p.right));
  state.session.matchingChoices = rightOptions;
  state.session.userAnswer = new Array(q.pairs.length).fill('');

  q.pairs.forEach((pair, idx) => {
    const row = document.createElement('div');
    row.className = 'matching-row';
    row.dataset.idx = String(idx);

    const leftEl = document.createElement('div');
    leftEl.className = 'matching-left';
    leftEl.textContent = `${idx + 1}. ${pair.left}`;

    const select = document.createElement('select');
    select.className = 'matching-select';
    select.innerHTML = `<option value="">-- Pilih pasangan yang tepat --</option>` +
      rightOptions.map((opt) => `<option value="${opt.replace(/"/g, '&quot;')}">${opt}</option>`).join('');

    select.addEventListener('change', () => {
      if (state.session.checked) return;
      sound.playClick();
      state.session.userAnswer[idx] = select.value;
      const allFilled = state.session.userAnswer.every((v) => v !== '');
      $('btn-check').disabled = !allFilled;
    });

    row.appendChild(leftEl);
    row.appendChild(select);
    list.appendChild(row);
  });

  area.appendChild(list);
}

function checkCurrentAnswer() {
  if (state.session.checked) return;
  const q = state.session.queue[state.session.index];
  const ans = state.session.userAnswer;
  let isCorrect = false;
  let correctSummary = '';

  const area = $('answer-area');

  if (q.type === 'true_false') {
    isCorrect = ans === q.answer;
    correctSummary = `Jawaban benar: ${q.answer ? 'BENAR' : 'SALAH'}`;
    area.querySelectorAll('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const val = btn.dataset.val === 'true';
      if (val === q.answer) btn.classList.add('correct');
      else if (val === ans && !isCorrect) btn.classList.add('wrong');
    });
  } else if (q.type === 'single_choice') {
    isCorrect = ans === q.answer;
    correctSummary = `Jawaban benar: ${q.options[q.answer]}`;
    area.querySelectorAll('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const idx = parseInt(btn.dataset.idx, 10);
      if (idx === q.answer) btn.classList.add('correct');
      else if (idx === ans && !isCorrect) btn.classList.add('wrong');
    });
  } else if (q.type === 'multiple_choice') {
    const expected = [...q.answers].sort((a, b) => a - b);
    const chosen = [...ans].sort((a, b) => a - b);
    isCorrect =
      expected.length === chosen.length &&
      expected.every((v, i) => v === chosen[i]);
    correctSummary = `Jawaban benar: ${expected.map((i) => q.options[i]).join('; ')}`;

    const expectedSet = new Set(expected);
    area.querySelectorAll('.choice-btn').forEach((btn) => {
      btn.disabled = true;
      const idx = parseInt(btn.dataset.idx, 10);
      if (expectedSet.has(idx)) btn.classList.add('correct');
      else if (ans.has(idx)) btn.classList.add('wrong');
    });
  } else if (q.type === 'matching') {
    let allRight = true;
    const rows = area.querySelectorAll('.matching-row');
    q.pairs.forEach((pair, idx) => {
      const row = rows[idx];
      const select = row.querySelector('select');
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
  recordAttempt(state.store, state.activeDeckId, q.id, isCorrect);

  const footer = $('quiz-footer');
  const nextBtn = $('btn-next');
  $('btn-check').classList.add('hidden');
  nextBtn.classList.remove('hidden');
  $('feedback-banner').classList.remove('hidden');

  if (isCorrect) {
    state.session.correctCount++;
    state.session.sessionXp += 10;
    $('quiz-session-xp').textContent = state.session.sessionXp;
    sound.playCorrect();
    footer.classList.add('state-correct');
    $('feedback-icon').textContent = '✓';
    $('feedback-title').textContent =
      CORRECT_PRAISES[Math.floor(Math.random() * CORRECT_PRAISES.length)];
    nextBtn.className = 'btn-3d btn-green btn-block';
  } else {
    state.session.wrongIds.push(q.id);
    sound.playWrong();
    footer.classList.add('state-wrong');
    $('feedback-icon').textContent = '✕';
    $('feedback-title').textContent = 'Kurang tepat';
    $('feedback-correct-ans').textContent = correctSummary;
    $('feedback-correct-ans').classList.remove('hidden');
    nextBtn.className = 'btn-3d btn-red btn-block';
  }

  $('feedback-explanation').textContent = q.explanation || '';
  const fbImg = $('feedback-image');
  if (q.explanationImage) {
    fbImg.src = q.explanationImage;
    fbImg.classList.remove('hidden');
  } else {
    fbImg.classList.add('hidden');
  }
  const detailWrap = $('feedback-detail-wrap');
  const detailBox = $('feedback-detail');
  if (q.detailedExplanation) {
    detailBox.textContent = q.detailedExplanation;
    detailBox.classList.add('hidden');
    $('btn-detail-label').textContent = 'Penjelasan Lengkap';
    detailWrap.classList.remove('hidden');
  } else {
    detailWrap.classList.add('hidden');
  }
  renderMath($('feedback-banner'));
}

function goNextQuestion() {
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

function finishSession() {
  clearOngoingSession();
  $('quiz-progress-fill').style.width = '100%';
  sound.playComplete();

  const total = state.session.queue.length;
  const correct = state.session.correctCount;
  const acc = total ? Math.round((correct / total) * 100) : 0;

  $('sum-xp-val').textContent = `+${state.session.sessionXp}`;
  $('sum-acc-val').textContent = `${acc}%`;
  $('sum-score-val').textContent = `${correct}/${total}`;

  if (acc === 100) {
    $('summary-subtitle').textContent = 'Sempurna! Semua soal berhasil kamu taklukkan!';
  } else if (acc >= 70) {
    $('summary-subtitle').textContent = 'Mantap! Pemahaman materi ujian kamu makin kuat.';
  } else {
    $('summary-subtitle').textContent = 'Terus berlatih! Ulangi soal yang salah agar makin paham.';
  }

  const retryBtn = $('btn-retry-wrong');
  if (state.session.wrongIds.length > 0) {
    retryBtn.classList.remove('hidden');
    retryBtn.textContent = `ULANGI ${state.session.wrongIds.length} SOAL YANG SALAH`;
  } else {
    retryBtn.classList.add('hidden');
  }

  showScreen('summary');
}

// ==================== EVENT LISTENERS ====================
function bindEvents() {
  $('btn-sound-courses').addEventListener('click', toggleMute);
  $('btn-sound-home').addEventListener('click', toggleMute);
  $('btn-sound-quiz').addEventListener('click', toggleMute);

  $('btn-back-courses').addEventListener('click', () => {
    sound.playClick();
    state.activeDeckId = null;
    history.replaceState(null, '', window.location.pathname);
    renderCoursesScreen();
  });

  // Chapter select all / none
  $('btn-chapters-all').addEventListener('click', () => {
    sound.playClick();
    state.bank.chapters.forEach((c) => state.selectedChapters.add(c.id));
    renderChapters();
    updateStatsAndCounts();
  });

  $('btn-chapters-none').addEventListener('click', () => {
    sound.playClick();
    state.selectedChapters.clear();
    renderChapters();
    updateStatsAndCounts();
  });

  // Status filter checkboxes
  ['filter-unanswered', 'filter-wrong', 'filter-correct'].forEach((id) => {
    $(id).addEventListener('change', () => {
      sound.playClick();
      updateStatsAndCounts();
    });
  });

  // Quick presets
  document.querySelectorAll('.preset-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      sound.playClick();
      const p = chip.dataset.preset;
      $('filter-unanswered').checked = p === 'all' || p === 'unanswered_wrong' || p === 'unanswered_only';
      $('filter-wrong').checked = p === 'all' || p === 'unanswered_wrong' || p === 'wrong_only' || p === 'done_only';
      $('filter-correct').checked = p === 'all' || p === 'done_only';
      updateStatsAndCounts();
    });
  });

  // Start quiz
  $('btn-start-quiz').addEventListener('click', () => {
    sound.playClick();
    startSession(getFilteredQuestions());
  });

  $('btn-resume-session').addEventListener('click', () => {
    sound.playClick();
    resumeOngoingSession();
  });

  $('btn-discard-session').addEventListener('click', () => {
    if (!confirm('Progress saat ini akan tercatat permanen dan sesi ini tidak bisa di-resume lagi. Akhiri sesi?')) return;
    sound.playClick();
    clearOngoingSession();
    renderResumeBanner();
  });

  // Quiz controls
  $('btn-exit-quiz').addEventListener('click', () => {
    if (!confirm('Progress saat ini akan tercatat dan tidak bisa di-resume. Yakin ingin keluar dari latihan?')) return;
    sound.playClick();
    clearOngoingSession();
    renderHome();
  });

  $('btn-toggle-hint').addEventListener('click', () => {
    const box = $('hint-box');
    const isHidden = box.classList.contains('hidden');
    box.classList.toggle('hidden');
    $('btn-hint-label').textContent = isHidden ? 'Sembunyikan Hint' : 'Lihat Hint';
    if (isHidden) sound.playHint();
    else sound.playClick();
  });

  $('btn-toggle-detail').addEventListener('click', () => {
    const box = $('feedback-detail');
    const isHidden = box.classList.contains('hidden');
    box.classList.toggle('hidden');
    $('btn-detail-label').textContent = isHidden ? 'Sembunyikan Penjelasan Lengkap' : 'Penjelasan Lengkap';
    sound.playClick();
    if (isHidden) renderMath(box);
  });

  $('btn-check').addEventListener('click', checkCurrentAnswer);
  $('btn-next').addEventListener('click', goNextQuestion);

  // Summary controls
  $('btn-retry-wrong').addEventListener('click', () => {
    sound.playClick();
    const wrongSet = new Set(state.session.wrongIds);
    const wrongQs = state.bank.questions.filter((q) => wrongSet.has(q.id));
    startSession(wrongQs);
  });

  $('btn-back-home').addEventListener('click', () => {
    sound.playClick();
    renderHome();
  });

  // Progress Modal (Export / Import / Reset)
  const modal = $('modal-progress');
  const statusMsg = $('modal-status-msg');

  const openModal = () => {
    sound.playClick();
    statusMsg.classList.add('hidden');
    const picker = $('select-progress-deck');
    picker.innerHTML = '';
    if (state.catalog && state.catalog.decks) {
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

  $('btn-open-progress-courses').addEventListener('click', openModal);
  $('btn-open-progress').addEventListener('click', openModal);

  $('btn-close-modal').addEventListener('click', () => {
    sound.playClick();
    modal.classList.add('hidden');
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  $('btn-export-json').addEventListener('click', () => {
    sound.playClick();
    const deckId = $('select-progress-deck').value;
    const deck = state.catalog?.decks.find((d) => d.id === deckId);
    if (!deck) return;
    const filename = exportSingleDeckToFile(state.store, deck.id, deck.title);
    statusMsg.textContent = `✅ Berhasil export: ${filename}`;
    statusMsg.style.color = 'var(--duo-green-dark)';
    statusMsg.classList.remove('hidden');
  });

  $('input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { deckTitle } = importSingleDeckIntoStore(state.store, text);
      if (state.activeDeckId) renderHome();
      else renderCoursesScreen();
      sound.playCorrect();
      statusMsg.textContent = `✅ Progress "${deckTitle}" berhasil di-import!`;
      statusMsg.style.color = 'var(--duo-green-dark)';
      statusMsg.classList.remove('hidden');
    } catch (err) {
      sound.playWrong();
      statusMsg.textContent = `❌ Gagal import: ${err.message}`;
      statusMsg.style.color = 'var(--duo-red-dark)';
      statusMsg.classList.remove('hidden');
    } finally {
      e.target.value = '';
    }
  });

  $('btn-reset-progress').addEventListener('click', () => {
    const deckId = $('select-progress-deck').value;
    const deck = state.catalog?.decks.find((d) => d.id === deckId);
    if (!deck) return;
    if (!confirm(`Yakin ingin menghapus progress untuk "${deck.title}"?`)) return;
    resetDeckProgress(state.store, deck.id);
    sound.playClick();
    if (state.activeDeckId) renderHome();
    else renderCoursesScreen();
    statusMsg.textContent = `🗑️ Progress "${deck.title}" telah direset.`;
    statusMsg.style.color = 'var(--text-muted)';
    statusMsg.classList.remove('hidden');
  });
}

// ==================== INIT ====================
async function init() {
  sound.setMuted(Boolean(state.store.muted));
  syncSoundIcons();
  bindEvents();

  try {
    const res = await fetch('./courses.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    state.catalog = await res.json();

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
    $('course-deck-list').innerHTML = `
      <div style="padding:16px;border-radius:14px;background:#FFDFE0;color:#A81C1C;font-weight:700;font-size:14px;">
        Gagal memuat <code>courses.json</code> (${err.message}).
      </div>
    `;
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
