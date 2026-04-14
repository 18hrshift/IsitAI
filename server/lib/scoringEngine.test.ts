import { describe, it, expect } from 'vitest';
import {
  calculateSingleGuess,
  calculateSideBySide,
  calculateGridScore,
  applyStreak,
} from './scoringEngine';

describe('scoringEngine', () => {
  describe('applyStreak', () => {
    it('returns base score with no streak', () => {
      expect(applyStreak(100, 0)).toBe(100);
      expect(applyStreak(100, 1)).toBe(100);
    });

    it('applies 1.5x at streak 2', () => {
      expect(applyStreak(100, 2)).toBe(150);
    });

    it('applies 2x at streak 3', () => {
      expect(applyStreak(100, 3)).toBe(200);
    });

    it('caps at 3x for streaks >= 4', () => {
      expect(applyStreak(100, 4)).toBe(300);
      expect(applyStreak(100, 10)).toBe(300);
    });

    it('does not apply multiplier to negative scores', () => {
      expect(applyStreak(-25, 5)).toBe(-25);
    });
  });

  describe('calculateSingleGuess', () => {
    it('awards correct guess with streak multiplier', () => {
      const result = calculateSingleGuess(true, 2);
      // streak becomes 3 (2 + 1), so 2x multiplier
      expect(result.points).toBe(200);
      expect(result.streakChange).toBe(1);
      expect(result.breakdown).toContain('Correct');
    });

    it('penalizes wrong guess and resets streak', () => {
      const result = calculateSingleGuess(false, 5);
      expect(result.points).toBe(-25);
      expect(result.streakChange).toBe(-5);
      expect(result.breakdown).toContain('Wrong');
    });

    it('awards base 100 for first correct guess (no prior streak)', () => {
      const result = calculateSingleGuess(true, 0);
      // streak becomes 1, multiplier is 1x
      expect(result.points).toBe(100);
    });
  });

  describe('calculateSideBySide', () => {
    it('awards 150 base for correct', () => {
      const result = calculateSideBySide(true, 0);
      expect(result.points).toBe(150);
    });

    it('penalizes -50 for wrong', () => {
      const result = calculateSideBySide(false, 0);
      expect(result.points).toBe(-50);
    });
  });

  describe('calculateGridScore', () => {
    it('awards perfect score with bonus', () => {
      const result = calculateGridScore(['a', 'b'], ['a', 'b']);
      // 2 correct * 50 + 200 bonus = 300
      expect(result.points).toBe(300);
      expect(result.streakChange).toBe(1);
      expect(result.breakdown).toContain('Perfect');
    });

    it('handles partial selection (some correct, some missed)', () => {
      const result = calculateGridScore(['a'], ['a', 'b']);
      // 1 correct * 50 = 50, no bonus (missed 1)
      expect(result.points).toBe(50);
      expect(result.streakChange).toBe(0);
      expect(result.breakdown).toContain('1 missed');
    });

    it('penalizes false positives', () => {
      const result = calculateGridScore(['a', 'c'], ['a', 'b']);
      // 1 correct * 50 = 50, 1 false positive * -30 = -30, total = 20
      expect(result.points).toBe(20);
      expect(result.breakdown).toContain('false positive');
    });

    it('handles empty selection', () => {
      const result = calculateGridScore([], ['a', 'b']);
      expect(result.points).toBe(0);
      expect(result.breakdown).toBe('2 missed');
    });

    it('handles all wrong selections', () => {
      const result = calculateGridScore(['c', 'd'], ['a', 'b']);
      // 0 correct, 2 false positives * -30 = -60
      expect(result.points).toBe(-60);
    });
  });
});
