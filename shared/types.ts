export type GameMode = 'single-guess' | 'side-by-side' | 'side-by-side-mixed' | 'grid-hunt' | 'grid-puzzle' | 'minesweeper';

export type ImageCategory =
  | 'landscape'
  | 'portrait'
  | 'architecture'
  | 'nature'
  | 'food'
  | 'animals'
  | 'urban'
  | 'sports'
  | 'travel'
  | 'street'
  | 'weather'
  | 'underwater'
  | 'aerial'
  | 'night'
  | 'fashion'
  | 'macro';

export type Difficulty = 'easy' | 'medium' | 'hard';
export type GameDifficultySelector = Difficulty | 'random';

export interface PixabayMeta {
  pixabayId: number;
  photographer: string;
  photographerUrl: string;
  pageURL: string;
  tags: string;
}

export interface AiMeta {
  provider: string;
  model: string;
  denoise: number;
  prompt: string;
  /** Hard pairs: the spot Flux redrew at high strength to leave a deliberate tell. */
  planted?: { x: number; y: number; r: number; denoise: number };
}

/** A region where the AI visibly changed the photo. Coordinates are normalized 0..1. */
export interface Clue {
  x: number;
  y: number;
  r: number;
  /** 0..1 — how strongly this spot stands out from the rest of the image. */
  strength: number;
  /** What a player should notice here, e.g. "Sign text is garbled". Set by review. */
  label?: string;
}

/** Outcome of a reviewer (human or agent) checking an AI image for visible tells. */
export interface TellReview {
  /** 'tells' = clues are confirmed visible tells; 'none' = nothing a player could spot. */
  status: 'tells' | 'none';
  reviewer: string;
  reviewedAt: string;
}

export interface ImagePair {
  id: string;
  /** Where to look on the AI image. Empty = analysed, nothing stood out; missing = not analysed. */
  clues?: Clue[];
  cluesVersion?: number;
  tellReview?: TellReview;
  /** Regenerations after failing review (survives the review being cleared). */
  regenAttempts?: number;
  /** Hard pairs: rounds of planted-tell variants tried. */
  plantAttempts?: number;
  realImageUrl: string;
  aiImageUrl: string;
  category: ImageCategory;
  difficulty: Difficulty;
  isAiActuallyGenerated: boolean;
  generatedAt?: string;
  pixabayMeta?: PixabayMeta;
  aiMeta?: AiMeta;
}

// Admin API types

export interface CategoryCount {
  category: ImageCategory;
  count: number;
}

export interface DifficultyStatus {
  count: number;
  target: number;
  isGenerating: boolean;
  isStopped: boolean;
  byCategory: Partial<Record<ImageCategory, number>>;
}

export interface AdminStatus {
  difficulties: Record<Difficulty, DifficultyStatus>;
  totalPairs: number;
  providerName: string;
}

export interface AdminStartRequest {
  difficulty: Difficulty;
  category?: ImageCategory;
  batchSize?: number;
}

export interface AdminStopRequest {
  difficulty: Difficulty;
}

export interface BrowsePair {
  index: number;
  realUrl: string;
  aiUrl: string;
  difficulty: Difficulty;
  category: ImageCategory;
  generatedAt?: string;
  pixabayMeta?: PixabayMeta;
  aiMeta?: AiMeta;
}

export interface AdminBrowseResponse {
  pairs: BrowsePair[];
  total: number;
}

export interface RoundResult {
  correct: boolean;
  pointsEarned: number;
  streakCount: number;
  totalScore: number;
}

export interface ScoreState {
  bestStreak?: number;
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

export interface PuzzleImage {
  id: string;
  url: string;
  isAi: boolean;
  row: number;
  col: number;
}

export interface PuzzleResponse {
  images: PuzzleImage[];
  rowCounts: number[];
  colCounts: number[];
  rows: number;
  cols: number;
  roundNumber: number;
}

export interface PuzzleResultRequest {
  sessionId: string;
  flaggedIds: string[];
  actualAiIds: string[];
}

export interface MinesweeperImage {
  id: string;
  url: string;
  isAi: boolean;
  row: number;
  col: number;
  adjacentAi: number;
}

export interface MinesweeperResponse {
  images: MinesweeperImage[];
  rows: number;
  cols: number;
  mineCount: number;
  roundNumber: number;
}

export interface MinesweeperResultRequest {
  sessionId: string;
  won: boolean;
  cellsRevealed: number;
  totalSafe: number;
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
