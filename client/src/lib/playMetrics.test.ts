// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import type { DailyAttempt } from '@shared/daily';
import { firstHomeVisit, measuredAnswer, sampleGuess, sharedOpen } from './playMetrics';

afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
it('counts each browser milestone once, attributing a fresh daily return to the shared visit day', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-24T12:00:00Z'));
  const send = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('fetch', send);
  const current = {
    date: '2026-11-24',
    serverTime: '2026-11-24T12:00:00Z',
    completed: false,
  } as DailyAttempt;
  firstHomeVisit();
  firstHomeVisit();
  sampleGuess();
  sampleGuess();
  measuredAnswer(current);
  measuredAnswer({ ...current, completed: true });
  const archived = { ...current, date: '2026-11-20' };
  sharedOpen(archived);
  sharedOpen(archived);
  measuredAnswer({ ...archived, completed: true });
  measuredAnswer(current);
  const fresh = { ...current, date: '2026-12-01', serverTime: '2026-12-01T12:00:00Z' };
  measuredAnswer(fresh);
  measuredAnswer(fresh);
  const events = send.mock.calls.map(([, options]) => JSON.parse(options.body));
  expect(events).toEqual(
    [
      'home_visit',
      'sample_guess',
      'home_first_answer',
      'home_finish',
      'shared_open',
      'shared_finish',
      'shared_return_7d',
    ].map((event) => ({ event, day: '2026-11-24' })),
  );
});
