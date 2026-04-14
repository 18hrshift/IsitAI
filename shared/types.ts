export type GameMode = 'single-guess' | 'side-by-side' | 'grid-hunt';

export type ImageCategory =
  | 'landscape'
  | 'portrait'
  | 'architecture'
  | 'nature'
  | 'abstract'
  | 'food'
  | 'animals'
  | 'urban';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type GameDifficultySelector = Difficulty | 'random';

export interface ImagePair {
  id: string;
  realImageUrl: string;
  aiImageUrl: string;
  category: ImageCategory;
  difficulty: Difficulty;
  isAiActuallyGenerated: boolean;
}

export interface RoundResult {
  correct: boolean;
  pointsEarned: number;
  streakCount: number;
  totalScore: number;
}

export interface ScoreState {
  totalScore: number;
  streak: number;
  correctCount: number;
  totalRounds: number;
  accuracy: number;
}

export interface ScoreDelta {
  points: number;
  streakChange: number;
  breakdown: string;
}

export interface GridSubmission {
  selectedIds: string[];
  actualAiIds: string[];
}

export interface GameSession {
  id: string;
  mode: GameMode;
  rounds: RoundResult[];
  score: ScoreState;
  startedAt: number;
}

export interface ApiError {
  error: string;
  code: string;
}

export interface PairResponse {
  pair: ImagePair;
  roundNumber: number;
}

export interface GridResponse {
  images: Array<{
    id: string;
    url: string;
    isAi: boolean;
  }>;
  roundNumber: number;
}

export interface SessionStartRequest {
  mode: GameMode;
}

export interface SessionResultRequest {
  sessionId: string;
  correct: boolean;
  timeRemaining?: number;
}

export interface GridResultRequest {
  sessionId: string;
  selectedIds: string[];
  actualAiIds: string[];
}
