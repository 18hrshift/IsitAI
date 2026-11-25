// @vitest-environment jsdom
import React, { useEffect } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { useGame } from './useGame';
import * as api from '../lib/api';
import { HttpError } from '../lib/httpError';
vi.mock('../lib/api', () => ({
  startSession: vi.fn(),
  fetchPracticeRound: vi.fn(),
  answerPractice: vi.fn(),
}));
const board = {
  id: 'round-1',
  mode: 'single-guess' as const,
  roundNumber: 1,
  rows: 1,
  cols: 1,
  rowCounts: [],
  colCounts: [],
  mineCount: 0,
  completed: false,
  correct: null,
  delta: null,
  images: [{ id: 'photo', url: '/photo', row: 0, col: 0 }],
  score: { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 },
};
const response = {
  ...board,
  completed: true,
  correct: true,
  delta: { points: 100, streakChange: 1, breakdown: 'Correct' },
  score: { totalScore: 100, streak: 1, correctCount: 1, totalRounds: 1, accuracy: 100 },
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.startSession).mockResolvedValue({ sessionId: 'test', mode: 'single-guess' });
  vi.mocked(api.fetchPracticeRound)
    .mockResolvedValueOnce(board)
    .mockResolvedValue({ ...board, id: 'round-2', roundNumber: 2 });
  vi.mocked(api.answerPractice).mockResolvedValue(response);
});
afterEach(cleanup);

it('bounds long-run review, preserves its order on retry, and clears it when restarting', async () => {
  const misses = Array.from({ length: 64 }, (_, i) => ({
    id: `miss-${i}`,
    roundNumber: 1,
    imageNumber: i + 1,
    guessedAi: false,
    isAi: true,
    realImageUrl: '/real',
    aiImageUrl: '/ai',
  }));
  const missed = { ...response, misses };
  vi.mocked(api.answerPractice).mockResolvedValue(missed);
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  await act(async () => result.current.answerSingle(false));
  expect(result.current.misses).toEqual(misses.slice(-40));
  vi.mocked(api.fetchPracticeRound).mockResolvedValueOnce(missed);
  await act(async () => result.current.loadNextRound());
  expect(result.current.misses).toEqual(misses.slice(-40));
  vi.mocked(api.fetchPracticeRound).mockRejectedValueOnce(
    new HttpError('Expired', 404, 'SESSION_EXPIRED'),
  );
  await act(async () => result.current.loadNextRound());
  expect(result.current.misses).toHaveLength(40);
  await act(async () => result.current.retry());
  expect(result.current.misses).toEqual([]);
});

it('retains missed photos across rounds and deduplicates a retried completed response', async () => {
  const missed = {
    ...response,
    correct: false,
    misses: [
      {
        id: 'miss',
        roundNumber: 1,
        imageNumber: 1,
        guessedAi: false,
        isAi: true,
        realImageUrl: '/real',
        aiImageUrl: '/ai',
      },
    ],
  };
  vi.mocked(api.answerPractice).mockResolvedValue(missed);
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  await act(async () => result.current.answerSingle(false));
  expect(result.current.misses).toEqual(missed.misses);
  vi.mocked(api.fetchPracticeRound).mockResolvedValueOnce(missed);
  await act(async () => result.current.loadNextRound());
  expect(result.current.misses).toHaveLength(1);
  await act(async () => result.current.loadNextRound());
  expect(result.current.round.phase).toBe('playing');
  expect(result.current.misses).toEqual(missed.misses);
});

function useStartedGame() {
  const game = useGame();
  useEffect(() => {
    void game.startGame('single-guess', 'easy');
  }, [game.startGame]);
  return game;
}
it('starts at round one under StrictMode and ignores rapid repeated submissions', async () => {
  const { result } = renderHook(useStartedGame, {
    wrapper: ({ children }) => <React.StrictMode>{children}</React.StrictMode>,
  });
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  expect(api.startSession).toHaveBeenCalledTimes(1);
  expect(api.fetchPracticeRound).toHaveBeenCalledTimes(1);
  expect(result.current.round.roundNumber).toBe(1);
  let resolve!: (value: typeof response) => void;
  vi.mocked(api.answerPractice).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  let pending!: Promise<void>;
  act(() => {
    pending = result.current.answerSingle(true);
    void result.current.answerSingle(true);
  });
  expect(api.answerPractice).toHaveBeenCalledTimes(1);
  expect(result.current.busy).toBe(true);
  await act(async () => {
    resolve(response);
    await pending;
  });
  expect(result.current.score.score.totalRounds).toBe(1);
  await act(async () => {
    await result.current.answerSingle(true);
  });
  expect(api.answerPractice).toHaveBeenCalledTimes(1);
  await act(async () => {
    await Promise.all([result.current.loadNextRound(), result.current.loadNextRound()]);
  });
  expect(result.current.round.roundNumber).toBe(2);
  expect(api.fetchPracticeRound).toHaveBeenCalledTimes(2);
});
it('shows a loading error and retries without skipping a round', async () => {
  vi.mocked(api.fetchPracticeRound)
    .mockReset()
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue(board);
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.error).toContain('load'));
  expect(result.current.round.roundNumber).toBe(0);
  await act(async () => {
    await result.current.retry();
  });
  expect(result.current.round.roundNumber).toBe(1);
  expect(result.current.error).toBeNull();
});
it('keeps the board playable after submission failure', async () => {
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  vi.mocked(api.answerPractice).mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    await result.current.answerSingle(false);
  });
  expect(result.current.round.phase).toBe('playing');
  expect(result.current.error).toContain('picks are still here');
  expect(result.current.busy).toBe(false);
  await act(async () => {
    await result.current.answerSingle(false);
  });
  expect(result.current.round.phase).toBe('revealing');
});

it('preserves the score after expiry and starts fresh only when restart is chosen', async () => {
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  await act(async () => {
    await result.current.answerSingle(true);
  });
  vi.mocked(api.fetchPracticeRound).mockRejectedValueOnce(
    new HttpError('Expired', 404, 'SESSION_EXPIRED'),
  );
  await act(async () => {
    await result.current.loadNextRound();
  });
  expect(result.current.restartRequired).toBe(true);
  expect(result.current.round.phase).toBe('loading');
  expect(result.current.score.score.totalScore).toBe(100);
  expect(api.startSession).toHaveBeenCalledTimes(1);
  vi.mocked(api.startSession).mockResolvedValue({ sessionId: 'new-session', mode: 'single-guess' });
  vi.mocked(api.fetchPracticeRound).mockResolvedValue({ ...board, id: 'new-round' });
  await act(async () => {
    await Promise.all([result.current.retry(), result.current.retry()]);
  });
  expect(api.startSession).toHaveBeenCalledTimes(2);
  expect(api.fetchPracticeRound).toHaveBeenLastCalledWith(
    'new-session',
    expect.objectContaining({
      difficulty: 'easy',
      afterRoundId: undefined,
    }),
  );
  expect(result.current.round.roundNumber).toBe(1);
  expect(result.current.score.score.totalScore).toBe(0);
  expect(result.current.restartRequired).toBe(false);
});

it('offers recovery when the server disappears during an answer and blocks further old answers', async () => {
  const { result } = renderHook(useStartedGame);
  await waitFor(() => expect(result.current.round.phase).toBe('playing'));
  vi.mocked(api.answerPractice).mockRejectedValueOnce(
    new HttpError('Expired', 404, 'SESSION_EXPIRED'),
  );
  await act(async () => {
    await result.current.answerSingle(true);
  });
  expect(result.current.restartRequired).toBe(true);
  await act(async () => {
    await result.current.answerSingle(false);
  });
  expect(api.answerPractice).toHaveBeenCalledTimes(1);
});
