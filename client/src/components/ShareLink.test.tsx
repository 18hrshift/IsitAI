// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChallengeLink } from './ChallengeInvite';

const originals = ['share', 'canShare', 'clipboard'].map(
  (key) => [key, Object.getOwnPropertyDescriptor(navigator, key)] as const,
);
function set(key: string, value: unknown) {
  Object.defineProperty(navigator, key, { configurable: true, value });
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(navigator, key, descriptor);
    else Reflect.deleteProperty(navigator, key);
  }
});
it('opens native sharing directly on click and guards a pending share', async () => {
  let done!: () => void;
  const share = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        done = resolve;
      }),
  );
  const copy = vi.fn();
  set('share', share);
  set(
    'canShare',
    vi.fn(() => true),
  );
  set('clipboard', { writeText: copy });
  render(<ChallengeLink id="public-invite" score={3} />);
  expect(share).not.toHaveBeenCalled();
  const button = screen.getByRole('button', { name: 'Share challenge' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(share).toHaveBeenCalledExactlyOnceWith({
    title: 'SpotSlop — Can you beat my score?',
    text: 'Can you spot the fakes? I scored 3/5. Play the same five photos:',
    url: `${window.location.origin}/challenge/public-invite`,
  });
  expect(copy).not.toHaveBeenCalled();
  await act(async () => done());
  await screen.findByText('Share dialog closed. You can share again or copy the link.');
});
it('treats cancellation as cancellation without copying or claiming delivery', async () => {
  set('share', vi.fn().mockRejectedValue(new DOMException('Canceled', 'AbortError')));
  const copy = vi.fn();
  set('clipboard', { writeText: copy });
  render(<ChallengeLink id="public-invite" />);
  fireEvent.click(screen.getByRole('button', { name: 'Share challenge' }));
  await screen.findByText('Sharing canceled.');
  expect(copy).not.toHaveBeenCalled();
});
it('leaves explicit copy and selectable text available when native sharing fails', async () => {
  set('share', vi.fn().mockRejectedValue(new DOMException('Blocked', 'NotAllowedError')));
  const copy = vi.fn().mockResolvedValue(undefined);
  set('clipboard', { writeText: copy });
  render(<ChallengeLink id="public-invite" />);
  fireEvent.click(screen.getByRole('button', { name: 'Share challenge' }));
  await screen.findByText('Sharing is unavailable. Use the copy button or select the text below.');
  expect(copy).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Copy challenge invitation' }));
  await screen.findByText('Challenge copied. Paste it into a message to a friend.');
  expect(copy.mock.calls[0][0]).toContain('/challenge/public-invite');
});
it.each([
  undefined,
  () => false,
  () => {
    throw new Error('Policy');
  },
])('keeps copy-only sharing usable when native sharing is unavailable (%s)', (canShare) => {
  set('share', canShare ? vi.fn() : undefined);
  set('canShare', canShare);
  render(<ChallengeLink id="public-invite" />);
  expect(screen.queryByRole('button', { name: 'Share challenge' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Copy challenge invitation' })).toBeTruthy();
  expect(screen.getByLabelText('Invitation')).toBeTruthy();
});
