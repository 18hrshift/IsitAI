// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ChallengeInvite, { ChallengeLink } from './ChallengeInvite';
import { createFriendChallenge } from '../lib/api';
vi.mock('../lib/api', () => ({ createFriendChallenge: vi.fn() }));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
it('creates a daily invitation using the same request identity after a retry', async () => {
  vi.mocked(createFriendChallenge)
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ challengeId: 'invite' });
  render(
    <MemoryRouter>
      <ChallengeInvite dailyAttemptId={'a'.repeat(64)} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Challenge a friend to these five' }));
  await screen.findByText('Offline');
  fireEvent.click(screen.getByRole('button', { name: 'Challenge a friend to these five' }));
  await screen.findByRole('button', { name: 'Copy challenge invitation' });
  expect(vi.mocked(createFriendChallenge).mock.calls[0]).toEqual(
    vi.mocked(createFriendChallenge).mock.calls[1],
  );
  expect((screen.getByLabelText('Invitation') as HTMLTextAreaElement).value).toContain(
    '/challenge/invite',
  );
  expect((screen.getByLabelText('Invitation') as HTMLTextAreaElement).value).not.toContain(
    'a'.repeat(64),
  );
});
it('provides a copyable invitation even when clipboard permission is denied', async () => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
  });
  render(<ChallengeLink id="public-id" score={3} />);
  fireEvent.click(screen.getByRole('button', { name: 'Copy challenge invitation' }));
  await screen.findByText('Copy the invitation below to share it.');
  expect((screen.getByLabelText('Invitation') as HTMLTextAreaElement).value).toContain(
    'I scored 3/5.',
  );
});
