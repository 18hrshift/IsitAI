import { describe, expect, it } from 'vitest';
import { isExactIdMatch, isRoundCorrect } from './session';

describe('session round correctness', () => {
  it('treats single-answer payloads as correct only when the answer is correct', () => {
    expect(isRoundCorrect({ sessionId: 's1', correct: true })).toBe(true);
    expect(isRoundCorrect({ sessionId: 's1', correct: false })).toBe(false);
  });

  it('requires a perfect Grid Hunt match for a correct round', () => {
    expect(isRoundCorrect({ sessionId: 's1', selectedIds: ['a', 'b'], actualAiIds: ['b', 'a'] })).toBe(true);
    expect(isRoundCorrect({ sessionId: 's1', selectedIds: ['a'], actualAiIds: ['a', 'b'] })).toBe(false);
    expect(isRoundCorrect({ sessionId: 's1', selectedIds: ['a', 'c'], actualAiIds: ['a', 'b'] })).toBe(false);
  });

  it('requires a perfect Puzzle match for a correct round', () => {
    expect(isRoundCorrect({ sessionId: 's1', flaggedIds: ['a', 'b'], actualAiIds: ['a', 'b'] })).toBe(true);
    expect(isRoundCorrect({ sessionId: 's1', flaggedIds: ['a'], actualAiIds: ['a', 'b'] })).toBe(false);
  });

  it('counts Minesweeper as correct only when the board was won', () => {
    expect(isRoundCorrect({ sessionId: 's1', won: true, cellsRevealed: 10, totalSafe: 10 })).toBe(true);
    expect(isRoundCorrect({ sessionId: 's1', won: false, cellsRevealed: 9, totalSafe: 10 })).toBe(false);
  });

  it('does not let duplicate submitted ids satisfy an exact match', () => {
    expect(isExactIdMatch(['a', 'a'], ['a', 'b'])).toBe(false);
    expect(isExactIdMatch(['a', 'a'], ['a'])).toBe(false);
  });
});
