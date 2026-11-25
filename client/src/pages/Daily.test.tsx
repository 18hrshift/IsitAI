// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DailyAttempt } from '@shared/daily';
import Daily, { DatedDaily } from './Daily';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useDaily } from '../hooks/useDaily';

vi.mock('../hooks/useDaily', () => ({ useDaily: vi.fn() }));
vi.mock('../components/SiteHeader', () => ({ default: () => null }));

const attempt: DailyAttempt = {
  date: '2026-09-28',
  totalRounds: 5,
  resetsAt: '2026-09-29T00:00:00Z',
  serverTime: '2026-09-28T12:00:00Z',
  attemptId: 'loading-test',
  answers: [],
  current: { index: 0, imageUrl: '/daily-photo' },
  completed: false,
  correctCount: 0,
};
let images: Array<{ onload: (() => void) | null; onerror: (() => void) | null }>;
const answer = vi.fn();
const realButton = () => screen.getByRole('button', { name: 'Real photo' }) as HTMLButtonElement;

beforeEach(() => {
  vi.useFakeTimers();
  images = [];
  answer.mockReset();
  vi.stubGlobal(
    'Image',
    class {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      src = '';
      constructor() {
        images.push(this);
      }
    },
  );
  vi.mocked(useDaily).mockReturnValue({
    attempt,
    saved: true,
    loading: false,
    busy: false,
    error: null,
    complete: false,
    review: null,
    answer,
    next: vi.fn(),
    reload: vi.fn(),
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('recovers from a stalled photo without answering or accepting an abandoned load', () => {
  render(<Daily />);
  expect(realButton().disabled).toBe(true);
  const oldLoad = images[0].onload!;
  act(() => vi.advanceTimersByTime(15000));
  expect(screen.getByRole('alert').textContent).toContain('your answer hasn’t been submitted');
  fireEvent.click(screen.getByRole('button', { name: 'Retry photo' }));
  expect(images).toHaveLength(2);
  act(() => oldLoad());
  expect(realButton().disabled).toBe(true);
  expect(answer).not.toHaveBeenCalled();
  act(() => images[1].onload?.());
  expect(realButton().disabled).toBe(false);
  act(() => vi.advanceTimersByTime(15000));
  expect(screen.queryByRole('alert')).toBeNull();
  fireEvent.click(realButton());
  expect(answer).toHaveBeenCalledExactlyOnceWith(false);
});

it('offers retry immediately after an image error and keeps answers disabled', () => {
  const clearTimer = vi.spyOn(window, 'clearTimeout');
  render(<Daily />);
  act(() => images[0].onerror?.());
  expect(screen.getByRole('button', { name: 'Retry photo' })).toBeTruthy();
  expect(realButton().disabled).toBe(true);
  expect(clearTimer).toHaveBeenCalled();
  fireEvent.click(realButton());
  expect(answer).not.toHaveBeenCalled();
});

it('cleans up pending photo loading when leaving the page', () => {
  const startTimer = vi.spyOn(window, 'setTimeout');
  const clearTimer = vi.spyOn(window, 'clearTimeout');
  const { unmount } = render(<Daily />);
  const timeoutIndex = startTimer.mock.calls.findIndex((call) => call[1] === 15000);
  expect(timeoutIndex).toBeGreaterThanOrEqual(0);
  const timer = startTimer.mock.results[timeoutIndex].value;
  unmount();
  expect(clearTimer).toHaveBeenCalledWith(timer);
  expect(images[0].onload).toBeNull();
  expect(images[0].onerror).toBeNull();
});

it('shows the shared score before play and compares both scores on an archived result', () => {
  const path = '/daily/2026-09-28?score=4';
  const route = (
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/daily/:date" element={<DatedDaily />} />
      </Routes>
    </MemoryRouter>
  );
  const page = render(route);
  expect(screen.getByText(/Your friend scored 4.*Can you beat it/)).toBeTruthy();
  expect(useDaily).toHaveBeenCalledWith('2026-09-28', true);
  page.unmount();
  const state = vi.mocked(useDaily).mock.results.at(-1)!.value;
  vi.mocked(useDaily).mockReturnValue({
    ...state,
    complete: true,
    attempt: {
      ...attempt,
      serverTime: '2026-09-29T12:00:00Z',
      completed: true,
      correctCount: 3,
      current: null,
    },
  });
  render(route);
  expect(screen.getByText(/You scored 3.*Your friend scored 4/)).toBeTruthy();
  expect(screen.getByRole('link', { name: "Play today's five" }).getAttribute('href')).toBe(
    '/daily',
  );
});
