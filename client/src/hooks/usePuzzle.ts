import { useState, useCallback, useRef } from 'react';
import type { PuzzleResponse, ScoreState } from '@shared/types';
import { startSession, fetchPuzzle, submitPuzzleResult } from '../lib/api';
import { PUZZLE_ROUNDS, PUZZLE_GRID_SIZE } from '../lib/constants';

export type PuzzlePhase = 'loading' | 'playing' | 'revealing' | 'done';

export interface PuzzleState {
  phase: PuzzlePhase;
  puzzle: PuzzleResponse | null;
  flagged: Set<string>;
  revealed: boolean;
  roundNumber: number;
  lastBreakdown: string;
  lastDelta: number;
  score: ScoreState;
  isGameOver: boolean;
}

function freshScore(): ScoreState {
  return { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 };
}

export function usePuzzle() {
  const sessionIdRef = useRef<string | null>(null);
  const difficultyRef = useRef<string | undefined>(undefined);

  const [phase, setPhase] = useState<PuzzlePhase>('loading');
  const [puzzle, setPuzzle] = useState<PuzzleResponse | null>(null);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [roundNumber, setRoundNumber] = useState(0);
  const [lastBreakdown, setLastBreakdown] = useState('');
  const [lastDelta, setLastDelta] = useState(0);
  const [score, setScore] = useState<ScoreState>(freshScore());
  const [isGameOver, setIsGameOver] = useState(false);

  const loadRound = useCallback(async (sessionId: string, diff?: string) => {
    setPhase('loading');
    setFlagged(new Set());
    setRevealed(false);
    try {
      const size = PUZZLE_GRID_SIZE[diff ?? 'random'] ?? 6;
      const data = await fetchPuzzle(size, size, diff);
      setPuzzle(data);
      setPhase('playing');
    } catch (err) {
      console.error('[usePuzzle] Failed to load puzzle:', err);
    }
  }, []);

  const startGame = useCallback(async (difficulty?: string) => {
    difficultyRef.current = difficulty;
    setScore(freshScore());
    setRoundNumber(0);
    setIsGameOver(false);
    try {
      const { sessionId } = await startSession('grid-puzzle');
      sessionIdRef.current = sessionId;
      setRoundNumber(1);
      await loadRound(sessionId, difficulty);
    } catch (err) {
      console.error('[usePuzzle] Failed to start session:', err);
    }
  }, [loadRound]);

  const toggleFlag = useCallback((id: string) => {
    setFlagged(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const submitPuzzle = useCallback(async () => {
    if (!puzzle || !sessionIdRef.current || phase !== 'playing') return;
    const actualAiIds = puzzle.images.filter(img => img.isAi).map(img => img.id);
    try {
      const result = await submitPuzzleResult(
        sessionIdRef.current,
        Array.from(flagged),
        actualAiIds,
      );
      setLastBreakdown(result.delta.breakdown);
      setLastDelta(result.delta.points);
      setScore(result.score);
      setRevealed(true);
      setPhase('revealing');
    } catch (err) {
      console.error('[usePuzzle] Failed to submit puzzle:', err);
    }
  }, [puzzle, phase, flagged]);

  const loadNextRound = useCallback(async () => {
    if (roundNumber >= PUZZLE_ROUNDS) {
      setIsGameOver(true);
      setPhase('done');
      return;
    }
    setRoundNumber(n => n + 1);
    await loadRound(sessionIdRef.current!, difficultyRef.current);
  }, [roundNumber, loadRound]);

  return {
    phase,
    puzzle,
    flagged,
    revealed,
    roundNumber,
    lastBreakdown,
    lastDelta,
    score,
    isGameOver,
    startGame,
    toggleFlag,
    submitPuzzle,
    loadNextRound,
  };
}
