import { randomInt, randomUUID } from 'node:crypto';
import type {
  Difficulty,
  GameMode,
  ImagePair,
  ImageCategory,
  ScoreDelta,
  ScoreState,
} from '../../shared/types';
import { SUBJECTS } from '../../shared/subjects';
import type { PracticeMiss, PracticeRound } from '../../shared/practice';
import { DAILY_REVIEWS } from '../content/dailyReviews';
import type { PhotoReview } from '../../shared/reviews';
import {
  calculateSingleGuess,
  calculateSideBySide,
  calculateGridScore,
  calculatePuzzleScore,
  calculateMinesweeperScore,
} from '../lib/scoringEngine';
import { inUnit, mergeClues, type TellVoteStore } from './tellVotes';

interface Cell {
  pair: ImagePair;
  id: string;
  source: string;
  isAi: boolean;
  row: number;
  col: number;
  adjacentAi: number;
}
interface Round {
  misses?: PracticeMiss[];
  id: string;
  cells: Cell[];
  rows: number;
  cols: number;
  opened: Set<string>;
  completed: boolean;
  correct: boolean | null;
  delta: ScoreDelta | null;
}
interface Session {
  id: string;
  mode: GameMode;
  score: ScoreState;
  touched: number;
  round?: Round;
  previous?: Round;
  loading?: Promise<PracticeRound>;
}
// Same-origin URL for a pair image, so the review and compare views can load (and read) it.
const reviewUrl = (source: string) =>
  source.startsWith('/api/images/')
    ? source
    : `/api/images/proxy?url=${encodeURIComponent(source)}`;

export class PracticeError extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = 'INVALID_REQUEST',
  ) {
    super(message);
  }
}
const MODES: GameMode[] = [
  'single-guess',
  'side-by-side',
  'side-by-side-mixed',
  'grid-hunt',
  'grid-puzzle',
  'minesweeper',
];
const freshScore = (): ScoreState => ({
  bestStreak: 0,
  totalScore: 0,
  streak: 0,
  correctCount: 0,
  totalRounds: 0,
  accuracy: 0,
});
function shuffle<T>(values: T[]): T[] {
  for (let i = values.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export class PracticeService {
  private sessions = new Map<string, Session>();
  constructor(
    private pool: {
      getRandomPairs(
        count: number,
        difficulty?: Difficulty,
        category?: ImageCategory,
      ): Promise<ImagePair[]>;
      getReview?(pair: ImagePair): PhotoReview | undefined;
    },
    private now = () => Date.now(),
    private maxSessions = 1000,
    private ttl = 6 * 60 * 60 * 1000,
    private tells?: TellVoteStore,
  ) {}

  private clues(pair: ImagePair) {
    return mergeClues(this.tells?.clues(pair.id) ?? [], pair.clues);
  }

  start(mode: unknown) {
    if (!MODES.includes(mode as GameMode)) throw new PracticeError('Invalid game mode');
    for (const [id, s] of this.sessions)
      if (this.now() - s.touched >= this.ttl) this.sessions.delete(id);
    if (this.sessions.size >= this.maxSessions)
      throw new PracticeError('Practice is busy. Please try again shortly.', 503);
    const session: Session = {
      id: randomUUID(),
      mode: mode as GameMode,
      score: freshScore(),
      touched: this.now(),
    };
    this.sessions.set(session.id, session);
    return { sessionId: session.id, mode: session.mode };
  }

  private session(id: string): Session {
    const session = this.sessions.get(id);
    if (!session || this.now() - session.touched >= this.ttl) {
      this.sessions.delete(id);
      throw new PracticeError(
        'This practice session expired. Start a new game from the menu.',
        404,
        'SESSION_EXPIRED',
      );
    }
    session.touched = this.now();
    return session;
  }

  async next(
    id: string,
    input: {
      difficulty?: unknown;
      size?: unknown;
      afterRoundId?: unknown;
      category?: unknown;
    } = {},
  ): Promise<PracticeRound> {
    const session = this.session(id);
    const { difficulty, afterRoundId, category } = input;
    if (category !== undefined && !SUBJECTS.includes(category as ImageCategory))
      throw new PracticeError('Invalid subject');
    if (
      difficulty !== undefined &&
      !['easy', 'medium', 'hard', 'random'].includes(difficulty as string)
    )
      throw new PracticeError('Invalid difficulty');
    const size = input.size ?? 4;
    if (!Number.isInteger(size) || Number(size) < 3 || Number(size) > 8)
      throw new PracticeError('Invalid board size');
    // A retry carries the previous identity, so a lost response never skips a board.
    if (session.loading) return session.loading;
    if (session.round && (!session.round.completed || afterRoundId !== session.round.id))
      return this.view(session);
    if (session.score.totalRounds >= 1000)
      throw new PracticeError(
        'This run is complete. Start a new game from the menu.',
        409,
        'RUN_COMPLETE',
      );
    session.loading = this.createRound(
      session,
      difficulty === 'random' ? undefined : (difficulty as Difficulty | undefined),
      Number(size),
      category as ImageCategory | undefined,
    );
    try {
      return await session.loading;
    } finally {
      session.loading = undefined;
    }
  }

  private async createRound(
    session: Session,
    difficulty: Difficulty | undefined,
    size: number,
    category?: ImageCategory,
  ): Promise<PracticeRound> {
    const mode = session.mode;
    const board = mode === 'grid-puzzle' || mode === 'minesweeper';
    const rows = board ? size : 1;
    const cols = board ? size : mode === 'grid-hunt' ? 6 : mode === 'single-guess' ? 1 : 2;
    const total = rows * cols;
    let pairs: ImagePair[];
    try {
      pairs = await this.pool.getRandomPairs(
        mode === 'side-by-side' ? 1 : total,
        difficulty,
        category,
      );
    } catch (error) {
      if (category)
        throw new PracticeError(
          'This subject cannot fill this board right now. Choose a smaller board or another subject.',
          503,
        );
      throw error;
    }
    if (!pairs.length || pairs.some((p) => !p.isAiActuallyGenerated))
      throw new PracticeError('No generated photo pairs are available.', 503);
    const aiCount =
      mode === 'single-guess'
        ? randomInt(2)
        : mode.startsWith('side-by-side')
          ? 1
          : mode === 'minesweeper'
            ? Math.max(
                2,
                Math.round(
                  total * (difficulty === 'easy' ? 0.19 : difficulty === 'hard' ? 0.3 : 0.25),
                ),
              )
            : Math.max(2, Math.round(total * (mode === 'grid-hunt' ? 0.5 : 0.35)));
    const aiPositions = new Set(
      shuffle(Array.from({ length: total }, (_, i) => i)).slice(0, aiCount),
    );
    const cells: Cell[] = Array.from({ length: total }, (_, i) => {
      const pair = pairs[mode === 'side-by-side' ? 0 : i];
      const isAi = aiPositions.has(i);
      return {
        pair,
        id: randomUUID(),
        source: isAi ? pair.aiImageUrl : pair.realImageUrl,
        isAi,
        row: Math.floor(i / cols),
        col: i % cols,
        adjacentAi: 0,
      };
    });
    for (const cell of cells)
      cell.adjacentAi = cells.filter(
        (c) =>
          c.id !== cell.id &&
          c.isAi &&
          Math.abs(c.row - cell.row) <= 1 &&
          Math.abs(c.col - cell.col) <= 1,
      ).length;
    session.previous = session.round;
    session.round = {
      id: randomUUID(),
      cells,
      rows,
      cols,
      opened: new Set(),
      completed: false,
      correct: null,
      delta: null,
    };
    return this.view(session);
  }

  private ids(value: unknown, round: Round): string[] {
    if (
      !Array.isArray(value) ||
      value.length > round.cells.length ||
      new Set(value).size !== value.length ||
      value.some((id) => typeof id !== 'string' || !round.cells.some((c) => c.id === id))
    )
      throw new PracticeError('Choose only images from this round');
    return value;
  }

  answer(id: string, roundId: string, input: unknown): PracticeRound {
    const session = this.session(id);
    const round = session.round;
    if (!round || round.id !== roundId)
      throw new PracticeError('This round is no longer active', 409);
    if (round.completed) return this.view(session);
    if (!input || typeof input !== 'object' || Array.isArray(input))
      throw new PracticeError('Invalid answer');
    const body = input as Record<string, unknown>;
    const actual = round.cells.filter((c) => c.isAi).map((c) => c.id);
    let correct: boolean;
    let delta: ScoreDelta;
    let guesses: Array<{ cell: Cell; guessedAi: boolean }> = [];
    if (session.mode === 'single-guess') {
      if (typeof body.guessedAi !== 'boolean') throw new PracticeError('Choose real or AI');
      correct = body.guessedAi === round.cells[0].isAi;
      guesses = [{ cell: round.cells[0], guessedAi: body.guessedAi }];
      delta = calculateSingleGuess(correct, session.score.streak);
    } else if (session.mode === 'minesweeper') {
      const cell = round.cells.find((c) => c.id === body.cellId);
      const flagged = new Set(this.ids(body.flaggedIds, round));
      if (!cell || flagged.has(cell.id))
        throw new PracticeError('Choose an unmarked image from this board');
      if (round.opened.has(cell.id)) return this.view(session);
      if (!cell.isAi) {
        const queue = [cell];
        while (queue.length) {
          const current = queue.pop()!;
          if (current.isAi || flagged.has(current.id) || round.opened.has(current.id)) continue;
          round.opened.add(current.id);
          if (current.adjacentAi === 0)
            queue.push(
              ...round.cells.filter(
                (c) =>
                  Math.abs(c.row - current.row) <= 1 &&
                  Math.abs(c.col - current.col) <= 1 &&
                  !round.opened.has(c.id),
              ),
            );
        }
      }
      const safe = round.cells.length - actual.length;
      correct = round.opened.size === safe;
      if (!cell.isAi && !correct) return this.view(session);
      // Only the detonated photo was a wrong decision; untouched cells aren't guesses.
      if (cell.isAi) guesses = [{ cell, guessedAi: false }];
      delta = calculateMinesweeperScore(correct, round.opened.size, safe, session.score.streak);
    } else {
      const selected = this.ids(body.selectedIds, round);
      if (session.mode.startsWith('side-by-side') && selected.length !== 1)
        throw new PracticeError('Choose one image');
      correct = selected.length === actual.length && actual.every((id) => selected.includes(id));
      guesses = round.cells.map((cell) => ({ cell, guessedAi: selected.includes(cell.id) }));
      delta =
        session.mode === 'grid-hunt'
          ? calculateGridScore(selected, actual)
          : session.mode === 'grid-puzzle'
            ? calculatePuzzleScore(selected, actual)
            : calculateSideBySide(correct, session.score.streak);
      if (!correct) delta.streakChange = -session.score.streak;
    }
    round.completed = true;
    round.misses = guesses
      .filter(({ cell, guessedAi }) => cell.isAi !== guessedAi)
      .map(({ cell, guessedAi }) => {
        const pair = cell.pair;
        const review = this.pool.getReview
          ? this.pool.getReview(pair)
          : (DAILY_REVIEWS[pair.id] ?? DAILY_REVIEWS[pair.id.replace(/^demo-/, '')]);
        const sourceUrl = pair.pixabayMeta?.pageURL;
        return {
          id: cell.id,
          roundNumber: session.score.totalRounds + 1,
          imageNumber: round.cells.indexOf(cell) + 1,
          guessedAi,
          isAi: cell.isAi,
          realImageUrl: reviewUrl(pair.realImageUrl),
          aiImageUrl: reviewUrl(pair.aiImageUrl),
          ...(cell.isAi && this.clues(pair).length ? { clues: this.clues(pair) } : {}),
          comparisonNote: review?.details.length
            ? { title: review.title, details: [...review.details] }
            : undefined,
          photographer: pair.pixabayMeta?.photographer,
          sourceUrl: sourceUrl?.startsWith('https://pixabay.com/') ? sourceUrl : undefined,
        };
      });
    round.correct = correct;
    round.delta = delta;
    const score = session.score;
    score.totalScore += delta.points;
    score.streak = Math.max(0, score.streak + delta.streakChange);
    score.bestStreak = Math.max(score.bestStreak ?? 0, score.streak);
    score.totalRounds++;
    if (correct) score.correctCount++;
    score.accuracy = Math.round((score.correctCount / score.totalRounds) * 100);
    return this.view(session);
  }

  /** "What gave it away?" — a player marks the spot on a finished round's AI image. */
  async markTell(
    id: string,
    roundId: string,
    imageId: string,
    voter: string,
    input: unknown,
  ): Promise<{ agreed: number }> {
    const session = this.session(id);
    const round = [session.round, session.previous].find((r) => r?.id === roundId);
    const cell = round?.cells.find((c) => c.id === imageId);
    if (!round?.completed || !cell?.isAi || !this.tells)
      throw new PracticeError('Only AI photos from finished rounds can be marked', 404);
    const { x, y } = (input ?? {}) as { x?: unknown; y?: unknown };
    if (!inUnit(x) || !inUnit(y)) throw new PracticeError('Invalid spot');
    return this.tells.add(cell.pair.id, voter, x, y);
  }

  image(id: string, roundId: string, imageId: string): string {
    const session = this.session(id);
    const round = [session.round, session.previous].find((r) => r?.id === roundId);
    const cell = round?.cells.find((c) => c.id === imageId);
    if (!cell) throw new PracticeError('Image not found', 404);
    return cell.source;
  }

  private view(session: Session): PracticeRound {
    const round = session.round!;
    return {
      id: round.id,
      mode: session.mode,
      roundNumber: session.score.totalRounds + (round.completed ? 0 : 1),
      rows: round.rows,
      cols: round.cols,
      rowCounts:
        session.mode === 'grid-puzzle'
          ? Array.from(
              { length: round.rows },
              (_, row) => round.cells.filter((c) => c.row === row && c.isAi).length,
            )
          : [],
      colCounts:
        session.mode === 'grid-puzzle'
          ? Array.from(
              { length: round.cols },
              (_, col) => round.cells.filter((c) => c.col === col && c.isAi).length,
            )
          : [],
      mineCount: session.mode === 'minesweeper' ? round.cells.filter((c) => c.isAi).length : 0,
      completed: round.completed,
      correct: round.correct,
      delta: round.delta ? { ...round.delta } : null,
      score: { ...session.score },
      ...(round.completed ? { misses: structuredClone(round.misses ?? []) } : {}),
      images: round.cells.map((c) => ({
        id: c.id,
        row: c.row,
        col: c.col,
        url: `/api/session/${session.id}/round/${round.id}/image/${c.id}`,
        ...(round.completed ? { isAi: c.isAi } : {}),
        ...(round.completed && c.isAi && this.clues(c.pair).length
          ? { clues: this.clues(c.pair) }
          : {}),
        ...(round.completed
          ? {
              compare: {
                realUrl: reviewUrl(c.pair.realImageUrl),
                aiUrl: reviewUrl(c.pair.aiImageUrl),
                ...(c.isAi && this.tells
                  ? { tellUrl: `/api/session/${session.id}/round/${round.id}/tell/${c.id}` }
                  : {}),
              },
            }
          : {}),
        ...(round.opened.has(c.id) ? { opened: true, adjacentAi: c.adjacentAi } : {}),
      })),
    };
  }
}
