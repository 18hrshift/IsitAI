import { useState, useCallback } from 'react';
import type { GameMode } from '@shared/types';
import { useRound } from './useRound';
import { useScore } from './useScore';
import { startSession, submitResult, submitGridResult } from '../lib/api';
import { ROUNDS_PER_GAME, GRID_SIZE } from '../lib/constants';

interface UseGameReturn {
  round: ReturnType<typeof useRound>;
  score: ReturnType<typeof useScore>;
  sessionId: string | null;
  isGameOver: boolean;
  startGame: (mode: GameMode, difficulty?: string) => Promise<void>;
  answerSingle: (guessedAi: boolean, actualIsAi: boolean) => Promise<void>;
  answerSideBySide: (pickedCorrectly: boolean) => Promise<void>;
  answerGrid: (selectedIds: string[], actualAiIds: string[]) => Promise<void>;
  loadNextRound: () => void;
  currentMode: GameMode | null;
  currentDifficulty: string | null;
}

export function useGame(): UseGameReturn {
  const round = useRound();
  const score = useScore();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [currentMode, setCurrentMode] = useState<GameMode | null>(null);
  const [currentDifficulty, setCurrentDifficulty] = useState<string | null>(null);
  const [isGameOver, setIsGameOver] = useState(false);

  const startGame = useCallback(
    async (mode: GameMode, difficulty?: string) => {
      const session = await startSession(mode);
      setSessionId(session.sessionId);
      setCurrentMode(mode);
      setCurrentDifficulty(difficulty || null);
      setIsGameOver(false);
      score.reset();
      await round.loadRound(mode, GRID_SIZE, difficulty);
    },
    [round, score],
  );

  const checkGameOver = useCallback(() => {
    if (round.roundNumber >= ROUNDS_PER_GAME) {
      setIsGameOver(true);
    }
  }, [round.roundNumber]);

  const answerSingle = useCallback(
    async (guessedAi: boolean, actualIsAi: boolean) => {
      if (!sessionId) return;
      const correct = guessedAi === actualIsAi;
      const result = await submitResult(sessionId, correct);
      score.applyDelta(result.delta);
      round.reveal(correct, result.delta.breakdown);
    },
    [sessionId, score, round],
  );

  const answerSideBySide = useCallback(
    async (pickedCorrectly: boolean) => {
      if (!sessionId) return;
      const result = await submitResult(sessionId, pickedCorrectly);
      score.applyDelta(result.delta);
      round.reveal(pickedCorrectly, result.delta.breakdown);
    },
    [sessionId, score, round],
  );

  const answerGrid = useCallback(
    async (selectedIds: string[], actualAiIds: string[]) => {
      if (!sessionId) return;
      const result = await submitGridResult(sessionId, selectedIds, actualAiIds);
      const correct = result.delta.points > 0;
      score.applyDelta(result.delta);
      round.reveal(correct, result.delta.breakdown);
    },
    [sessionId, score, round],
  );

  const loadNextRound = useCallback(() => {
    checkGameOver();
    if (round.roundNumber < ROUNDS_PER_GAME && currentMode) {
      round.nextRound();
      round.loadRound(currentMode, GRID_SIZE, currentDifficulty || undefined);
    }
  }, [checkGameOver, round, currentMode, currentDifficulty]);

  return {
    round,
    score,
    sessionId,
    isGameOver,
    startGame,
    answerSingle,
    answerSideBySide,
    answerGrid,
    loadNextRound,
    currentMode,
    currentDifficulty,
  };
}
