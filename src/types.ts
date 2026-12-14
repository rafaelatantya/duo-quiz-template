export type QuestionStatus = 'unanswered' | 'correct' | 'wrong';

export interface DeckConfig {
  id: string;
  course: string;
  code: string;
  examType: 'UTS' | 'UAS' | string;
  badge: string;
  title: string;
  subtitle: string;
  dataFile: string;
  accent?: 'green' | 'blue' | string;
}

export interface CourseCatalog {
  siteTitle: string;
  siteSubtitle: string;
  decks: DeckConfig[];
}

export interface Chapter {
  id: string;
  title: string;
  description?: string;
}

interface BaseQuestion {
  id: string;
  chapterId: string;
  source?: string;
  context?: string;
  prompt: string;
  hint?: string;
  explanation?: string;
  detailedExplanation?: string;
  explanationImage?: string;
}

export interface TrueFalseQuestion extends BaseQuestion {
  type: 'true_false';
  answer: boolean;
}

export interface SingleChoiceQuestion extends BaseQuestion {
  type: 'single_choice';
  options: string[];
  answer: number;
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'multiple_choice';
  options: string[];
  answers: number[];
}

export interface MatchingPair {
  left: string;
  right: string;
}

export interface MatchingQuestion extends BaseQuestion {
  type: 'matching';
  pairs: MatchingPair[];
}

export interface EssayQuestion extends BaseQuestion {
  type: 'essay';
  sampleAnswer?: string;
}

export type Question =
  | TrueFalseQuestion
  | SingleChoiceQuestion
  | MultipleChoiceQuestion
  | MatchingQuestion
  | EssayQuestion;

export interface QuestionBank {
  meta: {
    id: string;
    title: string;
    subtitle: string;
  };
  chapters: Chapter[];
  questions: Question[];
}

export interface QuestionRecord {
  status: 'correct' | 'wrong';
  attempts: number;
  correctCount?: number;
  wrongCount: number;
  evaluated?: 0 | 1;
  lastAttemptAt: string;
}

export interface DeckProgress {
  xp: number;
  streak: number;
  records: Record<string, QuestionRecord>;
}

export interface ProgressStore {
  version: number;
  muted: boolean;
  decks: Record<string, DeckProgress>;
  updatedAt: string;
}

export interface OngoingSession {
  deckId: string;
  queueIds: string[];
  index: number;
  correctCount: number;
  wrongIds: string[];
  sessionXp: number;
  items?: SessionItemLog[];
  sessionElapsedBeforeSec?: number;
  savedAt?: string;
}

export interface SessionItemLog {
  qId: string;
  type: Question['type'];
  isCorrect: boolean;
  durationSec: number;
}

export interface TypeTimingStat {
  count: number;
  correct: number;
  totalSec: number;
  avgSec: number;
}

export interface SessionRecord {
  id: string;
  deckId: string;
  deckTitle: string;
  finishedAt: string;
  totalQuestions: number;
  correctCount: number;
  accuracy: number;
  totalDurationSec: number;
  sessionWallSec?: number;
  idleDurationSec?: number;
  avgSecPerQuestion: number;
  byType: Partial<Record<Question['type'], TypeTimingStat>>;
  items: SessionItemLog[];
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
    renderMathInElement?: (
      el: HTMLElement,
      options?: {
        delimiters?: Array<{ left: string; right: string; display: boolean }>;
        throwOnError?: boolean;
      }
    ) => void;
  }
}
