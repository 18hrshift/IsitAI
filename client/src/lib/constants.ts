export const POINTS = {
  SINGLE_CORRECT: 100,
  SINGLE_WRONG: -25,
  SIDE_BY_SIDE_CORRECT: 150,
  SIDE_BY_SIDE_WRONG: -50,
  GRID_PER_CORRECT: 50,
  GRID_FALSE_POSITIVE: -30,
  GRID_PERFECT_BONUS: 200,
} as const;

export const TIMER_DURATION_MS = 15_000;
export const ROUNDS_PER_GAME = 10;
export const GRID_SIZE = 6;
export const PUZZLE_ROUNDS = 5;
export const MINESWEEPER_ROUNDS = 5;
export const PUZZLE_GRID_SIZE: Record<string, number> = {
  easy: 4,
  medium: 6,
  hard: 8,
  random: 6,
};
