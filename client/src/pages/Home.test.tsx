// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Home from './Home';
vi.mock('../components/DailyEntry', () => ({ default: () => null }));
vi.mock('../components/PhotoExample', () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const subjects = [
  { category: 'nature', sources: 3, difficulties: { easy: 0, medium: 3, hard: 0 } },
  { category: 'portrait', sources: 0, difficulties: { easy: 0, medium: 0, hard: 0 } },
];
function Destination() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}
function show() {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: /Practice & other games/ }));
}
it('shows eligible counts and a within-subject difficulty fallback before starting focused play', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => subjects }));
  show();
  await screen.findByRole('option', { name: 'nature — 3 source photos' });
  expect((screen.getByRole('option', { name: /portrait — 0/ }) as HTMLOptionElement).disabled).toBe(
    true,
  );
  fireEvent.change(screen.getByLabelText('Practice subject'), { target: { value: 'nature' } });
  expect(screen.getByText(/other difficulty levels within nature/)).toBeTruthy();
  expect(screen.getByText(/Small collection: photos may repeat/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /Start playing/ }));
  expect(screen.getByText('/game/single-guess?diff=easy&category=nature')).toBeTruthy();
});
it('blocks an undersized subject after switching to a larger board and allows all-subject play', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => subjects }));
  show();
  await screen.findByRole('option', { name: 'nature — 3 source photos' });
  fireEvent.change(screen.getByLabelText('Practice subject'), { target: { value: 'nature' } });
  fireEvent.click(screen.getByRole('button', { name: /AI Puzzle/ }));
  expect(screen.getByText(/This mode needs 16/)).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: /Start playing/ }) as HTMLButtonElement).disabled,
  ).toBe(true);
  fireEvent.change(screen.getByLabelText('Practice subject'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: /Start playing/ }));
  expect(screen.getByText('/puzzle?diff=easy&size=small')).toBeTruthy();
});
it('keeps ordinary practice available when subject counts fail and offers retry', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Offline')));
  show();
  await screen.findByRole('button', { name: 'Retry subject counts' });
  expect(
    (screen.getByRole('button', { name: /Start playing/ }) as HTMLButtonElement).disabled,
  ).toBe(false);
});
