import { useState, useCallback, useEffect } from 'react';
import type { GameMode } from '@shared/types';
import { useRound } from './useRound';
import { useScore } from './useScore';
import { useTimer } from './useTimer';
import { startSession, submitResult, submitGridResult } from '../lib/api';
import { ROUNDS_PER_GAME, GRID_SIZE } from '../lib/constants';

interface UseGameReturn {
  round: ReturnType<typeof useRound>;
  score: ReturnType<typeof useScore>;
  timer: ReturnType<typeof useTimer>;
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
  const timer = useTimer();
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
      timer.reset();
      timer.start();
    },
    [round, score, timer],
  );

  const checkGameOver = useCallback(() => {
    if (round.roundNumber >= ROUNDS_PER_GAME) {
      setIsGameOver(true);
      timer.pause();
    }
  }, [round.roundNumber, timer]);

  const answerSingle = useCallback(
    async (guessedAi: boolean, actualIsAi: boolean) => {
      if (!sessionId) return;
      timer.pause();
      const correct = guessedAi === actualIsAi;
      const result = await submitResult(sessionId, correct, timer.timeRemaining);
      score.applyDelta(result.delta);
      round.reveal(correct, result.delta.breakdown);
    },
    [sessionId, timer, score, round],
  );

  const answerSideBySide = useCallback(
    async (pickedCorrectly: boolean) => {
      if (!sessionId) return;
      timer.pause();
      const result = await submitResult(sessionId, pickedCorrectly, timer.timeRemaining);
      score.applyDelta(result.delta);
      round.reveal(pickedCorrectly, result.delta.breakdown);
    },
    [sessionId, timer, score, round],
  );

  const answerGrid = useCallback(
    async (selectedIds: string[], actualAiIds: string[]) => {
      if (!sessionId) return;
      timer.pause();
      const result = await submitGridResult(sessionId, selectedIds, actualAiIds);
      const correct = result.delta.points > 0;
      score.applyDelta(result.delta);
      round.reveal(correct, result.delta.breakdown);
    },
    [sessionId, timer, score, round],
  );

  const loadNextRound = useCallback(() => {
    checkGameOver();
    if (round.roundNumber < ROUNDS_PER_GAME && currentMode) {
      round.nextRound();
      round.loadRound(currentMode, GRID_SIZE, currentDifficulty || undefined);
      timer.reset();
      timer.start();
    }
  }, [checkGameOver, round, currentMode, currentDifficulty, timer]);

  useEffect(() => {
    if (timer.timeRemaining === 0 && timer.isRunning === false && round.phase === 'playing') {
      if (currentMode === 'grid-hunt') {
        answerGrid([], []);
      } else if (sessionId) {
        submitResult(sessionId, false).then((result) => {
          score.applyDelta(result.delta);
          round.reveal(false, 'Time\'s up!');
        });
      }
    }
  }, [timer.timeRemaining, timer.isRunning, round.phase, currentMode, sessionId, answerGrid, score, round]);

  return {
    round,
    score,
    timer,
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
