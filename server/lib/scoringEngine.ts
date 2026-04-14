import type { ScoreDelta } from '../../shared/types';

const BASE_CORRECT = 100;
const BASE_WRONG = -25;
const SIDE_BY_SIDE_CORRECT = 150;
const SIDE_BY_SIDE_WRONG = -50;
const GRID_PERFECT_BONUS = 200;
const GRID_PER_CORRECT = 50;
const GRID_FALSE_POSITIVE_PENALTY = -30;

const STREAK_MULTIPLIERS: Record<number, number> = {
  0: 1,
  1: 1,
  2: 1.5,
  3: 2,
};
const MAX_STREAK_MULTIPLIER = 3;

export function applyStreak(baseScore: number, streak: number): number {
  if (baseScore <= 0) return baseScore;
  const multiplier =
    streak >= 4 ? MAX_STREAK_MULTIPLIER : (STREAK_MULTIPLIERS[streak] ?? MAX_STREAK_MULTIPLIER);
  return Math.round(baseScore * multiplier);
}

export function calculateSingleGuess(
  correct: boolean,
  streakCount: number,
  _timeRemaining?: number,
): ScoreDelta {
  if (!correct) {
    return {
      points: BASE_WRONG,
      streakChange: -streakCount,
      breakdown: `Wrong! ${BASE_WRONG} points. Streak reset.`,
    };
  }

  const base = BASE_CORRECT;
  const withStreak = applyStreak(base, streakCount + 1);

  return {
    points: withStreak,
    streakChange: 1,
    breakdown: `Correct! +${withStreak} points (streak: ${streakCount + 1})`,
  };
}

export function calculateSideBySide(correct: boolean, streakCount: number): ScoreDelta {
  if (!correct) {
    return {
      points: SIDE_BY_SIDE_WRONG,
      streakChange: -streakCount,
      breakdown: `Wrong! ${SIDE_BY_SIDE_WRONG} points. Streak reset.`,
    };
  }

  const base = SIDE_BY_SIDE_CORRECT;
  const withStreak = applyStreak(base, streakCount + 1);

  return {
    points: withStreak,
    streakChange: 1,
    breakdown: `Correct! +${withStreak} points (streak: ${streakCount + 1})`,
  };
}

export function calculateGridScore(selectedIds: string[], actualAiIds: string[]): ScoreDelta {
  const actualSet = new Set(actualAiIds);
  const selectedSet = new Set(selectedIds);

  let correctSelections = 0;
  let falsePositives = 0;

  for (const id of selectedSet) {
    if (actualSet.has(id)) {
      correctSelections++;
    } else {
      falsePositives++;
    }
  }

  const missedAi = actualSet.size - correctSelections;
  const isPerfect = correctSelections === actualSet.size && falsePositives === 0;

  let points = correctSelections * GRID_PER_CORRECT;
  points += falsePositives * GRID_FALSE_POSITIVE_PENALTY;

  if (isPerfect) {
    points += GRID_PERFECT_BONUS;
  }

  const parts: string[] = [];
  if (correctSelections > 0) parts.push(`${correctSelections} correct (+${correctSelections * GRID_PER_CORRECT})`);
  if (falsePositives > 0) parts.push(`${falsePositives} false positives (${falsePositives * GRID_FALSE_POSITIVE_PENALTY})`);
  if (missedAi > 0) parts.push(`${missedAi} missed`);
  if (isPerfect) parts.push(`Perfect! +${GRID_PERFECT_BONUS} bonus`);

  return {
    points,
    streakChange: isPerfect ? 1 : 0,
    breakdown: parts.join('. ') || 'No selections made.',
  };
}
