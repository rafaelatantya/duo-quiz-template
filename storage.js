// LocalStorage persistence (per-deck separated) + JSON Export / Import for quiz.atantya.com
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

export function exportStoreToFile(store) {
  const payload = {
    app: 'quiz.atantya.com',
    exportedAt: new Date().toISOString(),
    ...store
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `quiz-atantya-progress-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedStore(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Format file progress tidak valid.');
  }

  const clean = getDefaultStore();
  clean.muted = Boolean(parsed.muted);

  if (parsed.decks && typeof parsed.decks === 'object') {
    for (const [deckId, deckObj] of Object.entries(parsed.decks)) {
      if (!deckObj || typeof deckObj !== 'object') continue;
      const dp = getEmptyDeckProgress();
      dp.xp = Number.isFinite(deckObj.xp) ? deckObj.xp : 0;
      dp.streak = Number.isFinite(deckObj.streak) ? deckObj.streak : 0;
      if (deckObj.records && typeof deckObj.records === 'object') {
        for (const [qId, rec] of Object.entries(deckObj.records)) {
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
      clean.decks[deckId] = dp;
    }
  } else {
    throw new Error('Data deck tidak ditemukan di file JSON.');
  }

  return clean;
}

export function resetAllProgress() {
  const fresh = getDefaultStore();
  saveStore(fresh);
  return fresh;
}

export function resetDeckProgress(store, deckId) {
  store.decks[deckId] = getEmptyDeckProgress();
  saveStore(store);
  return store;
}
