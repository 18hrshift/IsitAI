export const DAILY_ROUNDS = 5;

export interface DailySummary {
  date: string;
  totalRounds: number;
  resetsAt: string;
  serverTime: string;
}

export interface DailyReveal {
  index: number;
  guessedAi: boolean;
  isAi: boolean;
  correct: boolean;
  realImageUrl: string;
  aiImageUrl: string;
  explanation: string;
  comparisonNote?: { title: string; details: string[]; focus?: { x: number; y: number } };
  photographer?: string;
  sourceUrl?: string;
}

export interface DailyAttempt extends DailySummary {
  theme?: string;
  tomorrowTheme?: string;
  attemptId: string;
  answers: DailyReveal[];
  current: { index: number; imageUrl: string } | null;
  completed: boolean;
  correctCount: number;
}
