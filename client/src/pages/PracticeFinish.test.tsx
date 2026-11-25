// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Game from './Game';
import Results from './Results';
import * as api from '../lib/api';
import { readPracticeHistory } from '../lib/practiceHistory';
import type { PracticeRound } from '@shared/practice';

vi.mock('../lib/api', () => ({
  startSession: vi.fn(),
  fetchPracticeRound: vi.fn(),
  answerPractice: vi.fn(),
}));
const board: PracticeRound = {
  id: 'round',
  mode: 'single-guess',
  roundNumber: 1,
  rows: 1,
  cols: 1,
  rowCounts: [],
  colCounts: [],
  mineCount: 0,
  completed: false,
  correct: null,
  delta: null,
  images: [{ id: 'image', url: '/photo', row: 0, col: 0 }],
  score: { totalScore: 0, totalRounds: 0, correctCount: 0, accuracy: 0, streak: 0 },
};
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  window.history.replaceState({}, '', '/game/single-guess?diff=hard&category=nature');
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      set src(_value: string) {
        queueMicrotask(() => this.onload?.());
      }
    },
  );
  vi.mocked(api.startSession).mockResolvedValue({
    sessionId: 'saved-session',
    mode: 'single-guess',
  });
  vi.mocked(api.fetchPracticeRound).mockResolvedValue(board);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it.each(['manual', 'automatic'])('saves a run through the %s finish flow', async (finish) => {
  const totalRounds = finish === 'automatic' ? 10 : 1;
  vi.mocked(api.answerPractice).mockResolvedValue({
    ...board,
    completed: true,
    correct: true,
    roundNumber: totalRounds,
    delta: { points: 100, streakChange: 1, breakdown: 'Correct' },
    score: {
      totalScore: 100 * totalRounds,
      totalRounds,
      correctCount: totalRounds,
      accuracy: 100,
      streak: totalRounds,
    },
  });
  render(
    <React.StrictMode>
      <MemoryRouter initialEntries={['/game/single-guess?diff=hard&category=nature']}>
        <Routes>
          <Route path="/game/:mode" element={<Game />} />
          <Route path="/results" element={<Results />} />
        </Routes>
      </MemoryRouter>
    </React.StrictMode>,
  );
  await waitFor(() =>
    expect((screen.getByRole('button', { name: 'Real photo' }) as HTMLButtonElement).disabled).toBe(
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Real photo' }));
  await screen.findByText('Well spotted!');
  fireEvent.click(
    screen.getByRole('button', { name: finish === 'automatic' ? 'See results' : 'Finish' }),
  );
  await screen.findByRole('heading', { name: 'RUN COMPLETE' });
  expect(readPracticeHistory().runs).toHaveLength(1);
  expect(readPracticeHistory().runs[0]).toMatchObject({
    id: 'saved-session',
    replayUrl: '/game/single-guess?diff=hard&category=nature',
    score: { totalRounds },
  });
  expect(screen.getByText('This run was saved to practice history on this browser.')).toBeTruthy();
  expect(api.fetchPracticeRound).toHaveBeenCalledWith(
    'saved-session',
    expect.objectContaining({ category: 'nature' }),
  );
});
