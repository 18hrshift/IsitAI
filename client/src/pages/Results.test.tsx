// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Results from './Results';
import type { ScoreState } from '@shared/types';
import type { PracticeMiss } from '@shared/practice';

afterEach(cleanup);
const empty: ScoreState = {
  totalScore: 0,
  streak: 0,
  correctCount: 0,
  totalRounds: 0,
  accuracy: 0,
};
function Destination() {
  const location = useLocation();
  return <p>{location.pathname + location.search}</p>;
}
function show(score?: ScoreState, misses?: PracticeMiss[]) {
  return render(
    <MemoryRouter
      initialEntries={[
        {
          pathname: '/results',
          state: score
            ? {
                score,
                misses,
                replayUrl: '/game/grid-hunt?diff=hard',
              }
            : null,
        },
      ]}
    >
      <Routes>
        <Route path="/results" element={<Results />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

it('reviews missed photos, opens inspection, and keeps replay available', () => {
  const miss: PracticeMiss = {
    id: 'miss-1',
    roundNumber: 1,
    imageNumber: 2,
    guessedAi: false,
    isAi: true,
    realImageUrl: '/real.webp',
    aiImageUrl: '/ai.webp',
    comparisonNote: { title: 'Compare the branches', details: ['Look at the branch on the left.'] },
  };
  show({ ...empty, totalRounds: 2 }, [
    miss,
    { ...miss, id: 'miss-2', roundNumber: 2, comparisonNote: undefined },
  ]);
  expect(screen.getByText('Compare the branches')).toBeTruthy();
  expect(screen.getByText('Your answer: Real photo. Actual: AI-generated.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Inspect real photo from round 1' }));
  expect(screen.getByRole('dialog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Back to board' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next miss' }));
  expect(screen.getByText('Round 2 · Image 2')).toBeTruthy();
  expect(screen.queryByText('Compare the branches')).toBeNull();
  expect(screen.getByText(/No specific comparison notes/)).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Next miss' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  fireEvent.click(screen.getByRole('button', { name: 'PLAY AGAIN' }));
  expect(screen.getByText('/game/grid-hunt?diff=hard')).toBeTruthy();
});

it('gives an unanswered run a neutral result and replays the same settings', () => {
  show(empty);
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'NO ANSWERS YET' }));
  expect(screen.queryByLabelText(/^Grade /)).toBeNull();
  expect(screen.queryByText('ACCURACY')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'PLAY AGAIN' }));
  expect(screen.getByText('/game/grid-hunt?diff=hard')).toBeTruthy();
});

it('still grades an answered run with no correct answers and shows its best streak', () => {
  show({ ...empty, totalRounds: 2, totalScore: -50, bestStreak: 0 });
  expect(screen.getByLabelText('Grade D')).toBeTruthy();
  expect(screen.getByText('0/2')).toBeTruthy();
  expect(screen.getByText('-50')).toBeTruthy();
  expect(screen.getByText('BEST STREAK')).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'RUN COMPLETE' }));
});

it('offers a focused empty state and home navigation when opened without a run', () => {
  show();
  expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'No run to show yet.' }));
  fireEvent.click(screen.getByRole('button', { name: 'GO HOME' }));
  expect(screen.getByText('/')).toBeTruthy();
});
