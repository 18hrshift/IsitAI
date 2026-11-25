// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { usePuzzle } from './usePuzzle';
import { useMinesweeper } from './useMinesweeper';
import * as api from '../lib/api';
vi.mock('../lib/api', () => ({
  startSession: vi.fn(),
  fetchPracticeRound: vi.fn(),
  answerPractice: vi.fn(),
}));
const images = [
  { id: 'real', url: '/real', row: 0, col: 0 },
  { id: 'ai1', url: '/ai1', row: 0, col: 1 },
  { id: 'ai2', url: '/ai2', row: 0, col: 2 },
];
const board = {
  id: 'board-1',
  mode: 'grid-puzzle' as const,
  images,
  rows: 1,
  cols: 3,
  rowCounts: [2],
  colCounts: [0, 1, 1],
  mineCount: 2,
  roundNumber: 1,
  completed: false,
  correct: null,
  delta: null,
  score: { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 },
};
const partial = {
  ...board,
  completed: true,
  correct: false,
  images: images.map((i, n) => ({ ...i, isAi: n > 0 })),
  delta: { points: 100, streakChange: 0, breakdown: '1 found. 1 missed' },
  score: { totalScore: 100, streak: 0, correctCount: 0, totalRounds: 1, accuracy: 0 },
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.startSession).mockResolvedValue({
    sessionId: 'board-session',
    mode: 'grid-puzzle',
  });
  vi.mocked(api.fetchPracticeRound)
    .mockResolvedValueOnce(board)
    .mockResolvedValue({ ...board, id: 'board-2', roundNumber: 2 });
  vi.mocked(api.answerPractice).mockResolvedValue(partial);
});
afterEach(cleanup);
function useStartedPuzzle() {
  const game = usePuzzle();
  useEffect(() => {
    void game.startGame('easy', 'small');
  }, []);
  return game;
}
function useStartedMines() {
  const game = useMinesweeper();
  useEffect(() => {
    void game.startGame('easy', 'small');
  }, []);
  return game;
}

it('initializes Puzzle once in StrictMode, reports partial credit honestly, and clears flags next round', async () => {
  const { result } = renderHook(useStartedPuzzle, {
    wrapper: ({ children }) => <React.StrictMode>{children}</React.StrictMode>,
  });
  await waitFor(() => expect(result.current.phase).toBe('playing'));
  expect(api.startSession).toHaveBeenCalledTimes(1);
  act(() => result.current.toggleFlag('ai1'));
  await act(async () => {
    await Promise.all([result.current.submitPuzzle(), result.current.submitPuzzle()]);
  });
  expect(api.answerPractice).toHaveBeenCalledTimes(1);
  expect(result.current.lastCorrect).toBe(false);
  expect(result.current.score.totalScore).toBe(100);
  await act(async () => {
    await result.current.loadNextRound();
  });
  expect(result.current.flagged.size).toBe(0);
  expect(result.current.roundNumber).toBe(2);
});

it('preserves a Minesweeper cell after failed submission and blocks repeated terminal actions', async () => {
  const { result } = renderHook(useStartedMines);
  await waitFor(() => expect(result.current.phase).toBe('playing'));
  vi.mocked(api.answerPractice).mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    await result.current.revealCell(images[1]);
  });
  expect(result.current.cellStatus.get('ai1')).toBe('unopened');
  expect(result.current.phase).toBe('playing');
  expect(result.current.error).toContain('Try again');
  await act(async () => {
    await Promise.all([result.current.revealCell(images[1]), result.current.revealCell(images[1])]);
  });
  expect(api.answerPractice).toHaveBeenCalledTimes(2);
  expect(result.current.phase).toBe('revealing');
  expect(result.current.cellStatus.get('ai1')).toBe('exploded');
});

it('does not clear a flagged Minesweeper image', async () => {
  const { result } = renderHook(useStartedMines);
  await waitFor(() => expect(result.current.phase).toBe('playing'));
  act(() => result.current.toggleFlag('ai1'));
  await act(async () => {
    await result.current.revealCell(images[1]);
  });
  expect(api.answerPractice).not.toHaveBeenCalled();
  expect(result.current.cellStatus.get('ai1')).toBe('flagged');
});
