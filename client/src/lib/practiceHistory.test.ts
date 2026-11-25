// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  clearPracticeHistory,
  deletePracticeRun,
  practiceResultState,
  practiceSettings,
  practiceTrends,
  readPracticeHistory,
  savePracticeRun,
  type PracticeRun,
} from './practiceHistory';

const run = (id = 'one', replayUrl = '/game/single-guess?diff=easy'): PracticeRun => ({
  id,
  finishedAt: '2026-09-28T12:00:00Z',
  replayUrl,
  score: {
    totalScore: 100,
    correctCount: 1,
    totalRounds: 2,
    accuracy: 50,
    streak: 1,
    bestStreak: 1,
  },
});
beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it('stores summaries only and deduplicates a finished run across repeated calls', () => {
  const first = run();
  expect(savePracticeRun({ ...first, photos: ['/private-photo'] } as PracticeRun)).toBe(true);
  expect(savePracticeRun({ ...first, finishedAt: '2026-09-29T00:00:00Z' })).toBe(true);
  expect(readPracticeHistory().runs).toEqual([first]);
  expect(localStorage.getItem('spotslop-practice-history-v1')).not.toContain('private-photo');
});
it('keeps subjects in replay links and separates subject trends from all-subject history', () => {
  savePracticeRun(run('subject', '/game/single-guess?diff=easy&category=portrait'));
  savePracticeRun(run('all'));
  const history = readPracticeHistory().runs;
  expect(history.find((r) => r.id === 'subject')?.replayUrl).toContain('category=portrait');
  expect(practiceTrends(history)).toHaveLength(2);
  expect(practiceSettings('/game/single-guess?category=unknown')).toBeNull();
});
it('records an answered finish but skips empty runs', () => {
  const score = run().score;
  expect(
    practiceResultState(score, '/puzzle?diff=hard&size=large', 'session-one', []).historySaved,
  ).toBe(true);
  expect(
    practiceResultState({ ...score, totalRounds: 0 }, '/puzzle', 'empty', []).historySaved,
  ).toBeUndefined();
  expect(readPracticeHistory().runs).toHaveLength(1);
  expect(readPracticeHistory().runs[0].replayUrl).toBe('/puzzle?diff=hard&size=large');
});
it('bounds history to the latest 100 runs', () => {
  for (let i = 0; i < 105; i++)
    savePracticeRun({
      ...run(String(i)),
      finishedAt: new Date(Date.UTC(2026, 8, 28, 0, i)).toISOString(),
    });
  const saved = readPracticeHistory().runs;
  expect(saved).toHaveLength(100);
  expect(saved[0].id).toBe('104');
  expect(saved.at(-1)?.id).toBe('5');
});
it('rejects corrupt records and unsafe replay links without losing valid records', () => {
  localStorage.setItem('spotslop-practice-history-v1', '{broken');
  expect(readPracticeHistory()).toEqual({ available: true, runs: [] });
  localStorage.setItem(
    'spotslop-practice-history-v1',
    JSON.stringify([
      run(),
      { ...run('bad'), replayUrl: 'https://example.com/game/single-guess' },
      { ...run('bad-count'), score: { ...run().score, correctCount: 99 } },
      { ...run('bad-date'), finishedAt: 'not-a-date' },
    ]),
  );
  expect(readPracticeHistory().runs.map((r) => r.id)).toEqual(['one']);
  for (const url of [
    '//example.com/game/single-guess',
    '/\\example.com',
    '/admin',
    '/game/unknown',
    '/puzzle?size=giant',
  ])
    expect(practiceSettings(url)).toBeNull();
});
it('reports denied reads and quota failures without interrupting results', () => {
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Quota');
  });
  expect(practiceResultState(run().score, run().replayUrl, 'run', []).historySaved).toBe(false);
  write.mockRestore();
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Denied');
  });
  expect(readPracticeHistory().available).toBe(false);
  expect(savePracticeRun(run())).toBe(false);
  expect(deletePracticeRun('one')).toBe(false);
});
it('deletes practice data without removing daily history or theme', () => {
  localStorage.setItem('spotslop-daily-history', '{"2026-09-28":4}');
  localStorage.setItem('isitai-theme', 'dark');
  savePracticeRun(run('one'));
  savePracticeRun(run('two'));
  expect(deletePracticeRun('one')).toBe(true);
  expect(readPracticeHistory().runs.map((r) => r.id)).toEqual(['two']);
  expect(clearPracticeHistory()).toBe(true);
  expect(readPracticeHistory().runs).toEqual([]);
  expect(localStorage.getItem('spotslop-daily-history')).toContain('2026-09-28');
  expect(localStorage.getItem('isitai-theme')).toBe('dark');
});
it('compares matching settings with round-weighted accuracy across groups of five', () => {
  const runs = Array.from({ length: 10 }, (_, i) => ({
    ...run(String(i)),
    finishedAt: new Date(Date.UTC(2026, 8, i + 1)).toISOString(),
    score: { ...run().score, correctCount: i >= 5 ? 2 : 0, totalRounds: 2 },
  }));
  runs.push(run('other-difficulty', '/game/single-guess?diff=hard'));
  runs.push(run('endless', '/game/single-guess?diff=easy&endless=true'));
  const groups = practiceTrends(runs);
  expect(groups).toHaveLength(3);
  expect(groups.find((g) => g.count === 10)).toMatchObject({ recent: 100, change: 100 });
  expect(groups.filter((g) => g.count === 1).every((g) => g.change === null)).toBe(true);
  const weighted = practiceTrends([
    run('short'),
    { ...run('long'), score: { ...run().score, correctCount: 0, totalRounds: 8 } },
  ]);
  expect(weighted[0].recent).toBe(10);
  expect(practiceSettings('/minesweeper?diff=hard&size=large')?.key).not.toBe(
    practiceSettings('/minesweeper?diff=hard&size=small')?.key,
  );
});
