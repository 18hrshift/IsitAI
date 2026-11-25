// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  dailyHistory,
  dailyPlayer,
  dailyShare,
  dailyStats,
  saveDailyResult,
} from './dailyProgress';
import type { DailyAttempt } from '@shared/daily';

describe('daily browser progress', () => {
  beforeEach(() => localStorage.clear());
  it('keeps a stable browser identity across visits', () => {
    expect(dailyPlayer()).toEqual(dailyPlayer());
    expect(dailyPlayer().saved).toBe(true);
  });
  it('keeps one in-memory identity when browser storage is denied', () => {
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Denied');
    });
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Denied');
    });
    try {
      const first = dailyPlayer();
      expect(first.saved).toBe(false);
      expect(dailyPlayer()).toEqual(first);
    } finally {
      read.mockRestore();
      write.mockRestore();
    }
  });
  it('creates a UUID without relying on secure-context randomUUID', () => {
    const unavailable = vi.spyOn(crypto, 'randomUUID').mockImplementation(() => {
      throw new Error('Unavailable on HTTP');
    });
    try {
      expect(dailyPlayer().id).toMatch(
        /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
      );
      expect(unavailable).not.toHaveBeenCalled();
    } finally {
      unavailable.mockRestore();
    }
  });
  it('removes a stale local score when the server has an unfinished run', () => {
    localStorage.setItem(
      'spotslop-daily-history',
      JSON.stringify({ '2026-09-26': 2, '2026-09-25': 4 }),
    );
    saveDailyResult({ date: '2026-09-26', completed: false } as DailyAttempt);
    expect(dailyHistory()).toEqual({ '2026-09-25': 4 });
  });
  it('ignores corrupt history and invalid scores', () => {
    localStorage.setItem('spotslop-daily-history', 'broken');
    expect(dailyHistory()).toEqual({});
    localStorage.setItem(
      'spotslop-daily-history',
      JSON.stringify({ '2026-09-26': 3, bad: 4, '2026-09-25': 99 }),
    );
    expect(dailyHistory()).toEqual({ '2026-09-26': 3 });
  });
  it('counts consecutive days across month boundaries without requiring a perfect score', () => {
    const history = { '2026-08-31': 0, '2026-09-01': 2 };
    expect(dailyStats(history, '2026-09-02')).toEqual({ streak: 2, played: 2, best: 2 });
    expect(dailyStats(history, '2026-09-03').streak).toBe(0);
  });
  it('keeps archive finishes out of the streak and preserves prior earned scores', () => {
    const old = { date: '2026-09-25', completed: true, correctCount: 4 } as DailyAttempt;
    saveDailyResult({ ...old, serverTime: '2026-09-27T01:00:00Z' });
    expect(dailyHistory()).toEqual({});
    saveDailyResult({ ...old, serverTime: '2026-09-25T12:00:00Z' });
    saveDailyResult({ ...old, completed: false, serverTime: '2026-09-27T01:00:00Z' });
    expect(dailyHistory()).toEqual({ '2026-09-25': 4 });
  });
  it('saves completed days once and shares only result squares', () => {
    const run = {
      date: '2026-09-26',
      completed: true,
      correctCount: 3,
      answers: [true, false, true, false, true].map((correct, index) => ({
        correct,
        index,
        realImageUrl: '/secret-photo',
      })),
    } as DailyAttempt;
    saveDailyResult(run);
    saveDailyResult(run);
    expect(dailyStats(dailyHistory(), run.date).played).toBe(1);
    expect(dailyShare(run, 'https://example.com')).toBe(
      'SpotSlop Daily Five\n2026-09-26 · 3/5\n🟩⬜🟩⬜🟩\nCan you beat my 3/5?\nhttps://example.com/daily/2026-09-26?score=3',
    );
    saveDailyResult({ ...run, date: '2026-09-27', completed: false });
    expect(Object.keys(dailyHistory())).toHaveLength(1);
  });
});
