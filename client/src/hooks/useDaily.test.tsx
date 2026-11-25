// @vitest-environment jsdom
import React, { StrictMode } from 'react';
import { act, renderHook, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useDaily } from './useDaily';
import { startDaily, answerDaily } from '../lib/api';
import type { DailyAttempt } from '@shared/daily';

vi.mock('../lib/api', () => ({ startDaily: vi.fn(), answerDaily: vi.fn() }));
const initial: DailyAttempt = {
  date: '2026-09-26',
  totalRounds: 5,
  resetsAt: '2026-09-27T00:00:00Z',
  serverTime: '2026-09-26T12:00:00Z',
  attemptId: 'test',
  answers: [],
  current: { index: 0, imageUrl: '/photo' },
  completed: false,
  correctCount: 0,
};
const answered: DailyAttempt = {
  ...initial,
  current: { index: 1, imageUrl: '/next-photo' },
  correctCount: 1,
  answers: [
    {
      index: 0,
      guessedAi: true,
      isAi: true,
      correct: true,
      realImageUrl: '/real',
      aiImageUrl: '/ai',
      explanation: 'You saw the AI image.',
    },
  ],
};
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.mocked(startDaily).mockResolvedValue(initial);
});
afterEach(cleanup);

it('starts once in StrictMode, locks duplicate submissions, and requires review before the next guess', async () => {
  let resolve!: (run: DailyAttempt) => void;
  vi.mocked(answerDaily).mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      }),
  );
  const { result } = renderHook(useDaily, {
    wrapper: ({ children }) => <StrictMode>{children}</StrictMode>,
  });
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(startDaily).toHaveBeenCalledTimes(1);
  act(() => {
    void result.current.answer(true);
    void result.current.answer(false);
  });
  expect(answerDaily).toHaveBeenCalledTimes(1);
  await act(async () => resolve(answered));
  expect(result.current.review?.correct).toBe(true);
  await act(async () => result.current.answer(false));
  expect(answerDaily).toHaveBeenCalledTimes(1);
  act(() => result.current.next());
  expect(result.current.review).toBeNull();
  expect(localStorage.getItem('spotslop-daily-reviewed:test')).toBe('1');
});

it('resumes an unreviewed answer after refresh', async () => {
  vi.mocked(startDaily).mockResolvedValue(answered);
  const { result } = renderHook(useDaily);
  await waitFor(() => expect(result.current.loading).toBe(false));
  expect(result.current.review?.index).toBe(0);
  act(() => result.current.next());
  expect(result.current.attempt?.current?.index).toBe(1);
});

it('keeps the photo available after a failed submission and allows a retry', async () => {
  vi.mocked(answerDaily)
    .mockRejectedValueOnce(new Error('Connection lost'))
    .mockResolvedValueOnce(answered);
  const { result } = renderHook(useDaily);
  await waitFor(() => expect(result.current.loading).toBe(false));
  await act(async () => result.current.answer(true));
  expect(result.current.error).toBe('Connection lost');
  expect(result.current.attempt?.current?.index).toBe(0);
  expect(result.current.busy).toBe(false);
  await act(async () => result.current.answer(true));
  expect(result.current.error).toBeNull();
  expect(result.current.review?.correct).toBe(true);
});
