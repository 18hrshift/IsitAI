// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FriendAttempt } from '@shared/challenge';
import SendChallengeResult from './SendChallengeResult';
import { shareFriendResult } from '../lib/api';
vi.mock('../lib/api', () => ({ shareFriendResult: vi.fn() }));
const attempt: FriendAttempt = {
  challengeId: 'public-challenge',
  attemptId: 'private-attempt',
  totalRounds: 5,
  expiresAt: '2026-10-05T12:00:00Z',
  isHost: false,
  completed: true,
  correctCount: 2,
  answers: [],
  current: null,
  challengerResults: [true, false, true, false, true],
};
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
});
it('creates a result only on request, guards duplicate clicks, and copies a public reply', async () => {
  let resolve!: (value: { resultId: string }) => void;
  vi.mocked(shareFriendResult).mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const copy = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: copy } });
  render(<SendChallengeResult attempt={attempt} />);
  expect(shareFriendResult).not.toHaveBeenCalled();
  const button = screen.getByRole('button', { name: 'Send my result back' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(shareFriendResult).toHaveBeenCalledExactlyOnceWith('public-challenge', 'private-attempt');
  await act(async () => resolve({ resultId: 'public-result' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy result reply' }));
  await screen.findByText('Result copied. Paste it into your reply.');
  const text = copy.mock.calls[0][0];
  expect(text).toContain('My score: 2/5. Yours: 3/5.');
  expect(text).toContain('/challenge/public-challenge/result/public-result');
  expect(text).not.toContain('private-attempt');
});
it('allows save retry and leaves selectable text if clipboard access fails', async () => {
  vi.mocked(shareFriendResult)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ resultId: 'public-result' });
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
  });
  render(<SendChallengeResult attempt={attempt} />);
  fireEvent.click(screen.getByRole('button', { name: 'Send my result back' }));
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Offline You can try again.',
  );
  fireEvent.click(screen.getByRole('button', { name: 'Send my result back' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Copy result reply' }));
  await screen.findByText('Copy the reply below to send your result.');
  expect((screen.getByLabelText('Result reply') as HTMLTextAreaElement).value).toContain(
    'public-result',
  );
});
