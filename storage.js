// LocalStorage persistence (per-deck separated) + single-deck .quiz_atantya Export / Import
const STORAGE_KEY = 'quiz_atantya_progress_v2';

export function getEmptyDeckProgress() {
  return {
    xp: 0,
    streak: 0,
    records: {}
  };
}

export function getDefaultStore() {
  return {
    version: 2,
    muted: false,
    decks: {},
    updatedAt: new Date().toISOString()
  };
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultStore();
    const parsed = JSON.parse(raw);
    return {
      ...getDefaultStore(),
      ...parsed,
      decks: parsed && typeof parsed.decks === 'object' && parsed.decks !== null ? parsed.decks : {}
    };
  } catch {
    return getDefaultStore();
  }
}

export function saveStore(store) {
  store.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('Failed to save progress to localStorage:', err);
  }
}

export function getDeckProgress(store, deckId) {
  if (!store.decks[deckId]) {
    store.decks[deckId] = getEmptyDeckProgress();
  }
  return store.decks[deckId];
}

export function recordAttempt(store, deckId, questionId, isCorrect) {
  const dp = getDeckProgress(store, deckId);
  const prev = dp.records[questionId] || {
    status: 'unanswered',
    attempts: 0,
    wrongCount: 0,
    lastAttemptAt: null
  };

  dp.records[questionId] = {
    status: isCorrect ? 'correct' : 'wrong',
    attempts: prev.attempts + 1,
    wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
    lastAttemptAt: new Date().toISOString()
  };

  if (isCorrect) {
    dp.xp = (dp.xp || 0) + 10;
    dp.streak = (dp.streak || 0) + 1;
  } else {
    dp.streak = 0;
  }

  saveStore(store);
  return dp;
}

export function getQuestionStatus(store, deckId, questionId) {
  const dp = store.decks[deckId];
  if (!dp || !dp.records || !dp.records[questionId]) return 'unanswered';
  return dp.records[questionId].status === 'correct' ? 'correct' : 'wrong';
}

function getLocalDateString() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getShortUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }
  return Math.random().toString(16).slice(2, 10).padEnd(8, '0');
}

// Export ONLY a single deck to [YYYY-MM-DD]_[short_uuid].quiz_atantya
export function exportSingleDeckToFile(store, deckId, deckTitle = '') {
  const dp = getDeckProgress(store, deckId);
  const payload = {
    app: 'quiz.atantya.com',
    format: 'single-deck-v1',
    deckId,
    deckTitle,
    exportedAt: new Date().toISOString(),
    progress: {
      xp: dp.xp || 0,
      streak: dp.streak || 0,
      records: dp.records || {}
    }
  };

  const filename = `${getLocalDateString()}_${getShortUuid()}.quiz_atantya`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return filename;
}

// Import a single-deck .quiz_atantya file into store (only updates that deckId)
export function importSingleDeckIntoStore(store, jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || !parsed.deckId || !parsed.progress) {
    throw new Error('File bukan format .quiz_atantya yang valid.');
  }

  const dp = getEmptyDeckProgress();
  dp.xp = Number.isFinite(parsed.progress.xp) ? parsed.progress.xp : 0;
  dp.streak = Number.isFinite(parsed.progress.streak) ? parsed.progress.streak : 0;

  if (parsed.progress.records && typeof parsed.progress.records === 'object') {
    for (const [qId, rec] of Object.entries(parsed.progress.records)) {
      if (rec && (rec.status === 'correct' || rec.status === 'wrong')) {
        dp.records[qId] = {
          status: rec.status,
          attempts: Number.isFinite(rec.attempts) ? rec.attempts : 1,
          wrongCount: Number.isFinite(rec.wrongCount) ? rec.wrongCount : (rec.status === 'wrong' ? 1 : 0),
          lastAttemptAt: rec.lastAttemptAt || new Date().toISOString()
        };
      }
    }
  }

  store.decks[parsed.deckId] = dp;
  saveStore(store);
  return {
    deckId: parsed.deckId,
    deckTitle: parsed.deckTitle || parsed.deckId
  };
}

export function resetDeckProgress(store, deckId) {
  store.decks[deckId] = getEmptyDeckProgress();
  saveStore(store);
  return store;
}

// ==================== ONGOING SESSION (RESUME) ====================
const ONGOING_KEY = 'quiz_atantya_ongoing_v1';

export function saveOngoingSession(sessionData) {
  try {
    localStorage.setItem(ONGOING_KEY, JSON.stringify({
      ...sessionData,
      savedAt: new Date().toISOString()
    }));
  } catch (err) {
    console.warn('Failed to save ongoing session:', err);
  }
}

export function loadOngoingSession() {
  try {
    const raw = localStorage.getItem(ONGOING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.deckId || !Array.isArray(parsed.queueIds) || !parsed.queueIds.length) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearOngoingSession() {
  try {
    localStorage.removeItem(ONGOING_KEY);
  } catch {
    // ignore
  }
}
