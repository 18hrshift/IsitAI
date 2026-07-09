import { useState, useCallback } from 'react';
import type { ScoreState, ScoreDelta } from '@shared/types';

interface UseScoreReturn {
  score: ScoreState;
  applyDelta: (delta: ScoreDelta, correct?: boolean) => void;
  reset: () => void;
}

const INITIAL_SCORE: ScoreState = {
  totalScore: 0,
  streak: 0,
  correctCount: 0,
  totalRounds: 0,
  accuracy: 0,
};

export function useScore(): UseScoreReturn {
  const [score, setScore] = useState<ScoreState>({ ...INITIAL_SCORE });

  const applyDelta = useCallback((delta: ScoreDelta, correct = delta.points > 0) => {
    setScore((prev) => {
      const newStreak = Math.max(0, prev.streak + delta.streakChange);
      const newCorrect = correct ? prev.correctCount + 1 : prev.correctCount;
      const newRounds = prev.totalRounds + 1;

      return {
        totalScore: prev.totalScore + delta.points,
        streak: newStreak,
        correctCount: newCorrect,
        totalRounds: newRounds,
        accuracy: newRounds > 0 ? Math.round((newCorrect / newRounds) * 100) : 0,
      };
    });
  }, []);

  const reset = useCallback(() => {
    setScore({ ...INITIAL_SCORE });
  }, []);

  return { score, applyDelta, reset };
}
