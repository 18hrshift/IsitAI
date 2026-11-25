// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Challenge from './Challenge';
import { startFriendChallenge, answerFriendChallenge } from '../lib/api';
import type { FriendAttempt } from '@shared/challenge';
vi.mock('../lib/api', () => ({
  startFriendChallenge: vi.fn(),
  answerFriendChallenge: vi.fn(),
  createFriendChallenge: vi.fn(),
  shareFriendResult: vi.fn(),
}));
vi.mock('../components/SiteHeader', () => ({ default: () => null }));
const id = 'c'.repeat(64);
const run = (answered = 0): FriendAttempt => ({
  challengeId: id,
  attemptId: 'a'.repeat(64),
  expiresAt: '2026-10-05T12:00:00Z',
  isHost: false,
  totalRounds: 5,
  completed: answered === 5,
  correctCount: Math.floor(answered / 2),
  current: answered === 5 ? null : { index: answered, imageUrl: `/image/${answered}` },
  answers: Array.from({ length: answered }, (_, index) => ({
    index,
    guessedAi: false,
    isAi: index % 2 === 0,
    correct: index % 2 !== 0,
    realImageUrl: `/real/${index}`,
    aiImageUrl: `/ai/${index}`,
    explanation: 'Compare both versions.',
  })),
  ...(answered === 5 ? { challengerResults: [true, false, true, false, true] } : {}),
});
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  vi.mocked(startFriendChallenge).mockResolvedValue(run());
  vi.mocked(answerFriendChallenge).mockImplementation(async (_id, _token, index) => run(index + 1));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function show() {
  render(
    <React.StrictMode>
      <MemoryRouter initialEntries={[`/challenge/${id}`]}>
        <Routes>
          <Route path="/challenge/:id" element={<Challenge />} />
        </Routes>
      </MemoryRouter>
    </React.StrictMode>,
  );
}
it('plays five with explicit reviews before showing the challenger comparison', async () => {
  show();
  for (let i = 0; i < 5; i++) {
    await waitFor(() =>
      expect(
        (screen.getByRole('button', { name: 'Real photo' }) as HTMLButtonElement).disabled,
      ).toBe(false),
    );
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Real photo' }));
    await screen.findByText('Compare both versions.');
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: i === 4 ? 'Compare results' : 'Next photo' }),
    );
  }
  expect(screen.getByRole('heading', { name: 'Your challenger spotted more.' })).toBeTruthy();
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
  expect(startFriendChallenge).toHaveBeenCalledTimes(1);
  expect(answerFriendChallenge).toHaveBeenCalledTimes(5);
  expect(screen.getByRole('link', { name: 'Start a fresh rematch' }).getAttribute('href')).toBe(
    '/challenge/new',
  );
});
it('keeps the current photo and lets the player retry a failed answer', async () => {
  vi.mocked(answerFriendChallenge).mockRejectedValueOnce(new Error('Connection lost'));
  show();
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Real photo' }) as HTMLButtonElement).disabled).toBe(
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Real photo' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Connection lost');
  fireEvent.click(screen.getByRole('button', { name: 'Real photo' }));
  await screen.findByText('Compare both versions.');
  expect(answerFriendChallenge).toHaveBeenCalledTimes(2);
});
it('offers recovery for expired or missing links and resumes completed results', async () => {
  vi.mocked(startFriendChallenge)
    .mockRejectedValueOnce(new Error('This challenge has expired.'))
    .mockResolvedValueOnce(run(5));
  show();
  await screen.findByText('This challenge has expired.');
  expect(screen.getByRole('link', { name: 'Start a new challenge' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByRole('table');
  expect(answerFriendChallenge).not.toHaveBeenCalled();
});
