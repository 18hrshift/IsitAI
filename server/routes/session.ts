import { Router } from 'express';
import { v4 } from '../lib/uuid';
import type { GameSession, ScoreState, SessionStartRequest, SessionResultRequest, GridResultRequest, PuzzleResultRequest, MinesweeperResultRequest } from '../../shared/types';
import { calculateSingleGuess, calculateSideBySide, calculateGridScore, calculatePuzzleScore, calculateMinesweeperScore } from '../lib/scoringEngine';

const router = Router();
const sessions = new Map<string, GameSession>();

function freshScore(): ScoreState {
  return { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 };
}

export function isExactIdMatch(submittedIds: string[], actualIds: string[]): boolean {
  const submitted = new Set(submittedIds);
  const actual = new Set(actualIds);

  return (
    submittedIds.length === submitted.size &&
    actualIds.length === actual.size &&
    submitted.size === actual.size &&
    [...actual].every(id => submitted.has(id))
  );
}

export function isRoundCorrect(
  body: SessionResultRequest | GridResultRequest | PuzzleResultRequest | MinesweeperResultRequest,
): boolean {
  if ('won' in body && 'cellsRevealed' in body) {
    return body.won;
  }

  if ('flaggedIds' in body && 'actualAiIds' in body) {
    return isExactIdMatch(body.flaggedIds, body.actualAiIds);
  }

  if ('selectedIds' in body && 'actualAiIds' in body) {
    return isExactIdMatch(body.selectedIds, body.actualAiIds);
  }

  if ('correct' in body) {
    return body.correct;
  }

  return false;
}

router.post('/start', (req, res) => {
  const { mode } = req.body as SessionStartRequest;

  if (!mode || !['single-guess', 'side-by-side', 'side-by-side-mixed', 'grid-hunt', 'grid-puzzle', 'minesweeper'].includes(mode)) {
    res.status(400).json({ error: 'Invalid game mode', code: 'INVALID_MODE' });
    return;
  }

  const session: GameSession = {
    id: v4(),
    mode,
    rounds: [],
    score: freshScore(),
    startedAt: Date.now(),
  };

  sessions.set(session.id, session);
  res.json({ sessionId: session.id, mode: session.mode });
});

router.post('/result', (req, res) => {
  const body = req.body as SessionResultRequest | GridResultRequest;
  const session = sessions.get(body.sessionId);

  if (!session) {
    res.status(404).json({ error: 'Session not found', code: 'SESSION_NOT_FOUND' });
    return;
  }

  let delta;
  let roundCorrect = false;

  if ('won' in body && 'cellsRevealed' in body) {
    const b = body as unknown as MinesweeperResultRequest;
    delta = calculateMinesweeperScore(b.won, b.cellsRevealed, b.totalSafe, session.score.streak);
    roundCorrect = isRoundCorrect(b);
  } else if ('flaggedIds' in body && 'actualAiIds' in body) {
    const b = body as PuzzleResultRequest;
    delta = calculatePuzzleScore(b.flaggedIds, b.actualAiIds);
    roundCorrect = isRoundCorrect(b);
  } else if ('selectedIds' in body && 'actualAiIds' in body) {
    delta = calculateGridScore(body.selectedIds, body.actualAiIds);
    roundCorrect = isRoundCorrect(body);
  } else if ('correct' in body) {
    if (session.mode === 'side-by-side' || session.mode === 'side-by-side-mixed') {
      delta = calculateSideBySide(body.correct, session.score.streak);
    } else {
      delta = calculateSingleGuess(body.correct, session.score.streak, body.timeRemaining);
    }
    roundCorrect = isRoundCorrect(body);
  } else {
    res.status(400).json({ error: 'Invalid result payload', code: 'INVALID_PAYLOAD' });
    return;
  }

  session.score.totalScore += delta.points;
  session.score.streak = Math.max(0, session.score.streak + delta.streakChange);
  session.score.totalRounds += 1;

  if (roundCorrect) {
    session.score.correctCount += 1;
  }

  session.score.accuracy =
    session.score.totalRounds > 0
      ? Math.round((session.score.correctCount / session.score.totalRounds) * 100)
      : 0;

  session.rounds.push({
    correct: roundCorrect,
    pointsEarned: delta.points,
    streakCount: session.score.streak,
    totalScore: session.score.totalScore,
  });

  res.json({
    delta,
    score: session.score,
    round: session.rounds.length,
  });
});

export default router;
