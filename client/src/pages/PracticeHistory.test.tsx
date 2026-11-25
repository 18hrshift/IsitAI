// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import PracticeHistory from './PracticeHistory';
import { readPracticeHistory, savePracticeRun } from '../lib/practiceHistory';

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
function Destination() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}
function show() {
  render(
    <MemoryRouter initialEntries={['/history']}>
      <Routes>
        <Route path="/history" element={<PracticeHistory />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}
function seed() {
  savePracticeRun({
    id: 'run',
    replayUrl: '/puzzle?diff=hard&size=large',
    finishedAt: '2026-09-28T12:00:00Z',
    score: { totalScore: 100, totalRounds: 2, correctCount: 1, accuracy: 50, streak: 1 },
  });
}
it('opens saved settings through Practice again', () => {
  seed();
  show();
  expect(document.activeElement).toBe(
    screen.getByRole('heading', { name: 'Your practice history' }),
  );
  fireEvent.click(screen.getByRole('link', { name: 'Practice again' }));
  expect(screen.getByText('/puzzle?diff=hard&size=large')).toBeTruthy();
});
it('requires an explicit clear action, preserves daily records, and displays the empty state', () => {
  seed();
  localStorage.setItem('spotslop-daily-history', '{}');
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Clear practice history' }));
  expect(readPracticeHistory().runs).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(readPracticeHistory().runs).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Clear practice history' }));
  fireEvent.click(screen.getByRole('button', { name: 'Delete all practice history' }));
  expect(screen.getByText('No saved runs yet')).toBeTruthy();
  expect(localStorage.getItem('spotslop-daily-history')).toBe('{}');
});
it('keeps a run visible when deletion fails', () => {
  seed();
  show();
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Denied');
  });
  fireEvent.click(screen.getByRole('button', { name: 'Delete run' }));
  expect(screen.getByRole('alert').textContent).toContain('Could not delete this run');
  expect(screen.getByRole('link', { name: 'Practice again' })).toBeTruthy();
});
