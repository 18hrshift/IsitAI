// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { fetchSharedResult } from '../lib/api';
import ChallengeResult from './ChallengeResult';
vi.mock('../lib/api', () => ({ fetchSharedResult: vi.fn() }));
vi.mock('../components/SiteHeader', () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const result = {
  challengeId: 'challenge',
  resultId: 'result',
  expiresAt: '2026-10-05T12:00:00Z',
  challengerResults: [true, false, true, false, true],
  friendResults: [true, false, false, true, false],
};
function show() {
  render(
    <MemoryRouter initialEntries={['/challenge/challenge/result/result']}>
      <Routes>
        <Route path="/challenge/:id/result/:resultId" element={<ChallengeResult />} />
      </Routes>
    </MemoryRouter>,
  );
}
it('shows both scores and shared misses without any photo assets', async () => {
  vi.mocked(fetchSharedResult).mockResolvedValue(result);
  show();
  await screen.findByRole('heading', { name: 'The challenger takes this round.' });
  expect(screen.getByRole('heading', { name: 'Challenger: 3/5' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Friend: 2/5' })).toBeTruthy();
  expect(screen.getByText('Both missed photo 2.')).toBeTruthy();
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
  expect(screen.queryByRole('img')).toBeNull();
  expect(
    screen.getByRole('link', { name: 'Open the original challenge' }).getAttribute('href'),
  ).toBe('/challenge/challenge');
  expect(screen.getByRole('link', { name: 'Start a fresh rematch' }).getAttribute('href')).toBe(
    '/challenge/new',
  );
});
it('offers retry and a fresh challenge when a result is unavailable', async () => {
  vi.mocked(fetchSharedResult)
    .mockRejectedValueOnce(new Error('This challenge has expired.'))
    .mockResolvedValueOnce(result);
  show();
  await screen.findByText('This challenge has expired.');
  expect(screen.queryByRole('table')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await screen.findByRole('table');
});
