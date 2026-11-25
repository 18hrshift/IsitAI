import type { Clue, GameMode, ScoreDelta, ScoreState } from './types';

export const PRACTICE_REVIEW_LIMIT = 40;
export interface PracticeMiss {
  id: string;
  roundNumber: number;
  imageNumber: number;
  guessedAi: boolean;
  isAi: boolean;
  realImageUrl: string;
  aiImageUrl: string;
  /** Where the AI changed the photo, on the AI image. */
  clues?: Clue[];
  comparisonNote?: { title: string; details: string[] };
  photographer?: string;
  sourceUrl?: string;
}

export interface PracticeImage {
  id: string;
  url: string;
  row: number;
  col: number;
  isAi?: boolean;
  /** Only sent after the round completes, for AI images. */
  clues?: Clue[];
  /** Only sent after the round completes: both versions of this photo, for the compare slider. */
  compare?: {
    realUrl: string;
    aiUrl: string;
    /** AI images only: POST {x, y} here to mark what gave it away. */
    tellUrl?: string;
  };
  adjacentAi?: number;
  opened?: boolean;
}

export interface PracticeRound {
  id: string;
  mode: GameMode;
  roundNumber: number;
  images: PracticeImage[];
  rows: number;
  cols: number;
  rowCounts: number[];
  colCounts: number[];
  mineCount: number;
  completed: boolean;
  correct: boolean | null;
  delta: ScoreDelta | null;
  score: ScoreState;
  misses?: PracticeMiss[];
}

export type PracticeAnswer =
  | { guessedAi: boolean }
  | { selectedIds: string[] }
  | { cellId: string; flaggedIds: string[] };
