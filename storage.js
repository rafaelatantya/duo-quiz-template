// LocalStorage persistence + JSON Export / Import for DuoMacro
const STORAGE_KEY = 'duomacro_progress_v1';

export function getDefaultProgress() {
  return {
    version: 1,
    xp: 0,
    streak: 0,
    muted: false,
    // Map of questionId -> { status: 'correct' | 'wrong', attempts: number, wrongCount: number, lastAttemptAt: string }
    records: {},
    updatedAt: new Date().toISOString()
  };
}

export function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw);
    return {
      ...getDefaultProgress(),
      ...parsed,
      records: parsed && typeof parsed.records === 'object' && parsed.records !== null ? parsed.records : {}
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress) {
  progress.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch (err) {
    console.warn('Failed to save progress to localStorage:', err);
  }
}

export function recordAttempt(progress, questionId, isCorrect) {
  const prev = progress.records[questionId] || {
    status: 'unanswered',
    attempts: 0,
    wrongCount: 0,
    lastAttemptAt: null
  };

  progress.records[questionId] = {
    status: isCorrect ? 'correct' : 'wrong',
    attempts: prev.attempts + 1,
    wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
    lastAttemptAt: new Date().toISOString()
  };

  if (isCorrect) {
    progress.xp = (progress.xp || 0) + 10;
    progress.streak = (progress.streak || 0) + 1;
  } else {
    progress.streak = 0;
  }

  saveProgress(progress);
  return progress;
}

export function getQuestionStatus(progress, questionId) {
  const rec = progress.records[questionId];
  if (!rec) return 'unanswered';
  return rec.status === 'correct' ? 'correct' : 'wrong';
}

export function exportProgressToFile(progress) {
  const payload = {
    app: 'DuoMacro',
    exportedAt: new Date().toISOString(),
    ...progress
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `duomacro-progress-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseImportedProgress(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.records !== 'object') {
    throw new Error('Format file progress tidak valid.');
  }
  const clean = getDefaultProgress();
  clean.xp = Number.isFinite(parsed.xp) ? parsed.xp : 0;
  clean.streak = Number.isFinite(parsed.streak) ? parsed.streak : 0;
  clean.muted = Boolean(parsed.muted);
  clean.records = {};

  for (const [qId, rec] of Object.entries(parsed.records)) {
    if (rec && (rec.status === 'correct' || rec.status === 'wrong')) {
      clean.records[qId] = {
        status: rec.status,
        attempts: Number.isFinite(rec.attempts) ? rec.attempts : 1,
        wrongCount: Number.isFinite(rec.wrongCount) ? rec.wrongCount : (rec.status === 'wrong' ? 1 : 0),
        lastAttemptAt: rec.lastAttemptAt || new Date().toISOString()
      };
    }
  }
  return clean;
}

export function resetProgress() {
  const fresh = getDefaultProgress();
  saveProgress(fresh);
  return fresh;
}
