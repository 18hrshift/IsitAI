import { useState, useCallback, useRef } from 'react';
import type { PuzzleResponse, ScoreState } from '@shared/types';
import { startSession, fetchPuzzle, submitPuzzleResult } from '../lib/api';
import { BOARD_SIZES } from '../lib/constants';

export type PuzzlePhase = 'loading' | 'playing' | 'revealing';

function freshScore(): ScoreState {
  return { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 };
}

export function usePuzzle() {
  const sessionIdRef = useRef<string | null>(null);
  const difficultyRef = useRef<string | undefined>(undefined);
  const sizeRef = useRef<string>('medium');

  const [phase, setPhase] = useState<PuzzlePhase>('loading');
  const [puzzle, setPuzzle] = useState<PuzzleResponse | null>(null);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState(false);
  const [roundNumber, setRoundNumber] = useState(0);
  const [lastBreakdown, setLastBreakdown] = useState('');
  const [lastDelta, setLastDelta] = useState(0);
  const [score, setScore] = useState<ScoreState>(freshScore());

  const loadRound = useCallback(async (sessionId: string, diff?: string, size?: string) => {
    setPhase('loading');
    setFlagged(new Set());
    setRevealed(false);
    try {
      const n = BOARD_SIZES[size ?? 'medium'] ?? 5;
      const data = await fetchPuzzle(n, n, diff);
      setPuzzle(data);
      setPhase('playing');
    } catch (err) {
      console.error('[usePuzzle] Failed to load puzzle:', err);
    }
  }, []);

  const startGame = useCallback(async (difficulty?: string, size?: string) => {
    difficultyRef.current = difficulty;
    sizeRef.current = size ?? 'medium';
    setScore(freshScore());
    setRoundNumber(0);
    try {
      const { sessionId } = await startSession('grid-puzzle');
      sessionIdRef.current = sessionId;
      setRoundNumber(1);
      await loadRound(sessionId, difficulty, size);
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
    setRoundNumber(n => n + 1);
    await loadRound(sessionIdRef.current!, difficultyRef.current, sizeRef.current);
  }, [loadRound]);

  return {
    phase,
    puzzle,
    flagged,
    revealed,
    roundNumber,
    lastBreakdown,
    lastDelta,
    score,
    startGame,
    toggleFlag,
    submitPuzzle,
    loadNextRound,
  };
}
