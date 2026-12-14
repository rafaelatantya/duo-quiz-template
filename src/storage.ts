import type {
  DeckProgress,
  OngoingSession,
  ProgressStore,
  QuestionStatus,
  SessionRecord
} from './types';

const STORAGE_KEY = 'quiz_atantya_progress_v2';
const ONGOING_KEY = 'quiz_atantya_ongoing_v1';

export function getEmptyDeckProgress(): DeckProgress {
  return {
    xp: 0,
    streak: 0,
    records: {}
  };
}

export function getDefaultStore(): ProgressStore {
  return {
    version: 2,
    muted: false,
    decks: {},
    updatedAt: new Date().toISOString()
  };
}

export function loadStore(): ProgressStore {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultStore();
    const parsed = JSON.parse(raw) as Partial<ProgressStore>;
    return {
      ...getDefaultStore(),
      ...parsed,
      decks: parsed && typeof parsed.decks === 'object' && parsed.decks !== null ? parsed.decks : {}
    };
  } catch {
    return getDefaultStore();
  }
}

export function saveStore(store: ProgressStore): void {
  store.updatedAt = new Date().toISOString();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch (err) {
    console.warn('Failed to save progress to localStorage:', err);
  }
}

export function getDeckProgress(store: ProgressStore, deckId: string): DeckProgress {
  if (!store.decks[deckId]) {
    store.decks[deckId] = getEmptyDeckProgress();
  }
  return store.decks[deckId];
}

export function recordAttempt(
  store: ProgressStore,
  deckId: string,
  questionId: string,
  isCorrect: boolean,
  isEvaluationMode = false
): DeckProgress {
  const dp = getDeckProgress(store, deckId);
  const prev = dp.records[questionId] || {
    status: 'wrong' as const,
    attempts: 0,
    correctCount: 0,
    wrongCount: 0,
    evaluated: 0 as 0 | 1,
    lastAttemptAt: ''
  };

  const prevCorrect =
    typeof prev.correctCount === 'number'
      ? prev.correctCount
      : Math.max(0, (prev.attempts || 0) - (prev.wrongCount || 0));

  const nextEvaluated: 0 | 1 = !isCorrect
    ? 0
    : isEvaluationMode
      ? 1
      : (prev.evaluated ?? 0);

  dp.records[questionId] = {
    status: isCorrect ? 'correct' : 'wrong',
    attempts: prev.attempts + 1,
    correctCount: prevCorrect + (isCorrect ? 1 : 0),
    wrongCount: prev.wrongCount + (isCorrect ? 0 : 1),
    evaluated: nextEvaluated,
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

export function getQuestionStatus(
  store: ProgressStore,
  deckId: string,
  questionId: string
): QuestionStatus {
  const dp = store.decks[deckId];
  if (!dp || !dp.records || !dp.records[questionId]) return 'unanswered';
  return dp.records[questionId].status === 'correct' ? 'correct' : 'wrong';
}

function getLocalDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getShortUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  }
  return Math.random().toString(16).slice(2, 10).padEnd(8, '0');
}

export function exportSingleDeckToFile(
  store: ProgressStore,
  deckId: string,
  deckTitle = ''
): string {
  const dp = getDeckProgress(store, deckId);
  const deckSessions = loadSessionHistory().filter((s) => s.deckId === deckId);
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
    },
    sessions: deckSessions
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

export function importSingleDeckIntoStore(
  store: ProgressStore,
  jsonText: string
): { deckId: string; deckTitle: string; importedSessions: number } {
  const parsed = JSON.parse(jsonText) as {
    deckId?: string;
    deckTitle?: string;
    progress?: Partial<DeckProgress>;
    sessions?: SessionRecord[];
  };

  if (!parsed || typeof parsed !== 'object' || !parsed.deckId || !parsed.progress) {
    throw new Error('File bukan format .quiz_atantya yang valid.');
  }

  const dp = getEmptyDeckProgress();
  dp.xp = typeof parsed.progress.xp === 'number' && Number.isFinite(parsed.progress.xp) ? parsed.progress.xp : 0;
  dp.streak =
    typeof parsed.progress.streak === 'number' && Number.isFinite(parsed.progress.streak)
      ? parsed.progress.streak
      : 0;

  if (parsed.progress.records && typeof parsed.progress.records === 'object') {
    for (const [qId, rec] of Object.entries(parsed.progress.records)) {
      if (rec && (rec.status === 'correct' || rec.status === 'wrong')) {
        const attempts = typeof rec.attempts === 'number' && Number.isFinite(rec.attempts) ? rec.attempts : 1;
        const wrongCount =
          typeof rec.wrongCount === 'number' && Number.isFinite(rec.wrongCount)
            ? rec.wrongCount
            : rec.status === 'wrong'
              ? 1
              : 0;
        const correctCount =
          typeof rec.correctCount === 'number' && Number.isFinite(rec.correctCount)
            ? rec.correctCount
            : Math.max(0, attempts - wrongCount);
        dp.records[qId] = {
          status: rec.status,
          attempts,
          correctCount,
          wrongCount,
          lastAttemptAt: rec.lastAttemptAt || new Date().toISOString()
        };
      }
    }
  }

  store.decks[parsed.deckId] = dp;
  saveStore(store);

  let importedSessions = 0;
  if (Array.isArray(parsed.sessions)) {
    const validIncoming = parsed.sessions
      .filter((s) => s && typeof s === 'object' && s.id)
      .map((s) => ({ ...s, deckId: parsed.deckId! }));
    const otherDeckSessions = loadSessionHistory().filter((s) => s.deckId !== parsed.deckId);
    const merged = [...validIncoming, ...otherDeckSessions].sort(
      (a, b) => new Date(b.finishedAt).getTime() - new Date(a.finishedAt).getTime()
    );
    saveSessionHistory(merged);
    importedSessions = validIncoming.length;
  }

  return {
    deckId: parsed.deckId,
    deckTitle: parsed.deckTitle || parsed.deckId,
    importedSessions
  };
}

export function resetDeckProgress(store: ProgressStore, deckId: string): ProgressStore {
  store.decks[deckId] = getEmptyDeckProgress();
  saveStore(store);
  return store;
}

export function saveOngoingSession(sessionData: OngoingSession): void {
  try {
    localStorage.setItem(
      ONGOING_KEY,
      JSON.stringify({
        ...sessionData,
        savedAt: new Date().toISOString()
      })
    );
  } catch (err) {
    console.warn('Failed to save ongoing session:', err);
  }
}

export function loadOngoingSession(): OngoingSession | null {
  try {
    const raw = localStorage.getItem(ONGOING_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OngoingSession>;
    if (!parsed || !parsed.deckId || !Array.isArray(parsed.queueIds) || !parsed.queueIds.length) {
      return null;
    }
    return {
      deckId: parsed.deckId,
      queueIds: parsed.queueIds,
      index: typeof parsed.index === 'number' ? parsed.index : 0,
      correctCount: typeof parsed.correctCount === 'number' ? parsed.correctCount : 0,
      wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : [],
      sessionXp: typeof parsed.sessionXp === 'number' ? parsed.sessionXp : 0,
      savedAt: parsed.savedAt
    };
  } catch {
    return null;
  }
}

export function clearOngoingSession(): void {
  try {
    localStorage.removeItem(ONGOING_KEY);
  } catch {
    // ignore
  }
}

// ==================== SESSION HISTORY & ANALYTICS ====================
const HISTORY_KEY = 'quiz_atantya_sessions_v1';

export function loadSessionHistory(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SessionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveSessionHistory(history: SessionRecord[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch (err) {
    console.warn('Failed to save session history:', err);
  }
}

export function appendSessionRecord(record: SessionRecord): SessionRecord[] {
  const history = loadSessionHistory();
  history.unshift(record); // newest first
  saveSessionHistory(history);
  return history;
}

export function deleteSessionRecord(sessionId: string): SessionRecord[] {
  const history = loadSessionHistory().filter((s) => s.id !== sessionId);
  saveSessionHistory(history);
  return history;
}

export function clearSessionHistory(): SessionRecord[] {
  saveSessionHistory([]);
  return [];
}

export function estimateStorageUsageKB(): string {
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k) continue;
      const v = localStorage.getItem(k) || '';
      bytes += (k.length + v.length) * 2;
    }
  } catch {
    // ignore
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}
