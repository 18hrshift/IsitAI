// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import DownloadResultCard from './DownloadResultCard';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it('downloads a PNG only after a click and releases the temporary object URL', async () => {
  vi.useFakeTimers();
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response('png', { headers: { 'Content-Type': 'image/png' } }));
  vi.stubGlobal('fetch', fetcher);
  const create = vi.fn(() => 'blob:scorecard');
  const revoke = vi.fn();
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = create;
      static revokeObjectURL = revoke;
    },
  );
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    expect(this.href).toBe('blob:scorecard');
    expect(this.download).toBe('spotslop-friend-results.png');
  });
  render(<DownloadResultCard challengeId="public-challenge" resultId="public-result" />);
  expect(fetcher).not.toHaveBeenCalled();
  await act(async () => {
    const button = screen.getByRole('button', { name: 'Download result image' });
    fireEvent.click(button);
    fireEvent.click(button);
  });
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe(
    '/api/challenges/public-challenge/results/public-result/download.png',
  );
  expect(click).toHaveBeenCalledTimes(1);
  expect(document.querySelector('a[download]')).toBeNull();
  expect(revoke).not.toHaveBeenCalled();
  await act(async () => vi.advanceTimersByTime(60000));
  expect(revoke).toHaveBeenCalledWith('blob:scorecard');
});
it.each([410, 200])(
  'reports an expired or non-image response instead of downloading it (%s)',
  async (status) => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response('Unavailable', { status, headers: { 'Content-Type': 'text/html' } }),
        ),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    render(<DownloadResultCard challengeId="challenge" resultId="result" />);
    fireEvent.click(screen.getByRole('button', { name: 'Download result image' }));
    await screen.findByText(
      'Could not download the result image. Try again; the link may have expired.',
    );
    expect(click).not.toHaveBeenCalled();
    expect(
      (screen.getByRole('button', { name: 'Download result image' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  },
);
