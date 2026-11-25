import { describe, expect, it, vi } from 'vitest';
import { PracticeService } from './practice';
import type { GameMode, ImagePair } from '../../shared/types';

const pool = {
  getRandomPairs: vi.fn(
    async (count: number): Promise<ImagePair[]> =>
      Array.from({ length: count }, (_, i) => ({
        id: `pair-${i}`,
        realImageUrl: `/api/images/local/demo/${i}_real.webp`,
        aiImageUrl: `/api/images/local/demo/${i}_ai.webp`,
        category: 'nature',
        difficulty: 'easy',
        isAiActuallyGenerated: true,
      })),
  ),
};

describe('server-owned practice', () => {
  it('validates subjects, forwards the filter, and reports an undersized collection', async () => {
    const getRandomPairs = vi.fn(pool.getRandomPairs);
    const service = new PracticeService({ getRandomPairs });
    const { sessionId } = service.start('grid-puzzle');
    await expect(service.next(sessionId, { category: 'unknown' })).rejects.toMatchObject({
      status: 400,
    });
    getRandomPairs.mockRejectedValueOnce(new Error('Not enough distinct photos'));
    await expect(service.next(sessionId, { category: 'nature', size: 4 })).rejects.toThrow(
      'Choose a smaller board or another subject',
    );
    await service.next(sessionId, { category: 'nature', difficulty: 'hard', size: 3 });
    expect(getRandomPairs).toHaveBeenLastCalledWith(9, 'hard', 'nature');
  });
  it('uses saved review notes and freezes them once a missed decision is returned', async () => {
    const getReview = vi.fn(() => ({
      status: 'include' as const,
      title: 'Saved editor note',
      details: ['Look at the leaves.'],
    }));
    const service = new PracticeService({ ...pool, getReview });
    const { sessionId } = service.start('single-guess');
    const round = await service.next(sessionId);
    const isAi = service.image(sessionId, round.id, round.images[0].id).includes('_ai');
    const result = service.answer(sessionId, round.id, { guessedAi: !isAi });
    expect(result.misses![0].comparisonNote?.title).toBe('Saved editor note');
    getReview.mockReturnValue({ status: 'include', title: 'Later edit', details: [] });
    expect(service.answer(sessionId, round.id, { guessedAi: !isAi }).misses).toEqual(result.misses);
  });
  it.each([
    'single-guess',
    'side-by-side',
    'side-by-side-mixed',
    'grid-hunt',
    'grid-puzzle',
    'minesweeper',
  ] as GameMode[])('reviews only mistaken decisions after completion in %s', async (mode) => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start(mode);
    const round = await service.next(sessionId, { size: 3 });
    expect(round.misses).toBeUndefined();
    const isAi = (id: string) => service.image(sessionId, round.id, id).includes('_ai');
    const input =
      mode === 'single-guess'
        ? { guessedAi: !isAi(round.images[0].id) }
        : mode === 'minesweeper'
          ? { cellId: round.images.find((i) => isAi(i.id))!.id, flaggedIds: [] }
          : {
              selectedIds: mode.startsWith('side-by-side')
                ? [round.images.find((i) => !isAi(i.id))!.id]
                : [],
            };
    const result = service.answer(sessionId, round.id, input);
    expect(result.completed).toBe(true);
    expect(result.misses!.length).toBeGreaterThan(0);
    for (const miss of result.misses!) {
      expect(miss.guessedAi).not.toBe(miss.isAi);
      expect(miss.roundNumber).toBe(1);
      expect(miss.realImageUrl).toContain('_real.webp');
      expect(miss.aiImageUrl).toContain('_ai.webp');
      expect(miss.isAi).toBe(isAi(miss.id));
    }
    if (mode === 'minesweeper') expect(result.misses).toHaveLength(1);
    expect(service.answer(sessionId, round.id, input).misses).toEqual(result.misses);
    const next = await service.next(sessionId, { afterRoundId: round.id });
    expect(next.misses).toBeUndefined();
  });

  it('includes existing editorial notes and routes external comparisons through the image proxy', async () => {
    const service = new PracticeService({
      getRandomPairs: async () => [
        {
          ...(await pool.getRandomPairs(1))[0],
          id: 'demo-comfy-1776601915260-0',
          realImageUrl: 'https://cdn.pixabay.com/example.webp',
        },
      ],
    });
    const { sessionId } = service.start('single-guess');
    const round = await service.next(sessionId);
    const isAi = service.image(sessionId, round.id, round.images[0].id).includes('_ai');
    const result = service.answer(sessionId, round.id, { guessedAi: !isAi });
    expect(result.misses![0].comparisonNote?.title).toBe('The missing hiking companion');
    expect(result.misses![0].realImageUrl).toBe(
      '/api/images/proxy?url=https%3A%2F%2Fcdn.pixabay.com%2Fexample.webp',
    );
  });

  it.each([
    'single-guess',
    'side-by-side',
    'side-by-side-mixed',
    'grid-hunt',
    'grid-puzzle',
    'minesweeper',
  ] as GameMode[])('hides answers and source filenames in %s', async (mode) => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start(mode);
    const round = await service.next(sessionId);
    expect(round.images.length).toBeGreaterThan(0);
    expect(round.images.every((i) => !('isAi' in i) && !('adjacentAi' in i))).toBe(true);
    expect(JSON.stringify(round)).not.toMatch(/_real|_ai|pair-/);
    expect(() =>
      service.answer(sessionId, round.id, { correct: true, won: true, actualAiIds: [] }),
    ).toThrow();
  });

  it('deduplicates answers and concurrent loads, and rejects stale or foreign round IDs', async () => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start('single-guess');
    const [round, duplicate] = await Promise.all([
      service.next(sessionId),
      service.next(sessionId),
    ]);
    expect(duplicate.id).toBe(round.id);
    const isAi = service.image(sessionId, round.id, round.images[0].id).includes('_ai');
    const first = service.answer(sessionId, round.id, { guessedAi: isAi });
    expect(first.correct).toBe(true);
    expect(first.misses).toEqual([]);
    expect(first.score.totalScore).toBe(100);
    expect(service.answer(sessionId, round.id, { guessedAi: !isAi })).toEqual(first);
    const next = await service.next(sessionId, { afterRoundId: round.id });
    expect((await service.next(sessionId, { afterRoundId: round.id })).id).toBe(next.id);
    expect(next.roundNumber).toBe(2);
    expect(() => service.answer(sessionId, round.id, { guessedAi: true })).toThrow(
      'no longer active',
    );
    const other = service.start('single-guess').sessionId;
    expect(() => service.answer(other, next.id, { guessedAi: true })).toThrow();
    expect(() => service.image(other, next.id, next.images[0].id)).toThrow();
  });

  it('validates IDs and computes puzzle partial credit without trusting client answers', async () => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start('grid-puzzle');
    const round = await service.next(sessionId, { size: 3 });
    const ai = round.images.filter((i) => service.image(sessionId, round.id, i.id).includes('_ai'));
    expect(() => service.answer(sessionId, round.id, { selectedIds: ['foreign'] })).toThrow();
    expect(() =>
      service.answer(sessionId, round.id, { selectedIds: [ai[0].id, ai[0].id] }),
    ).toThrow();
    const result = service.answer(sessionId, round.id, {
      selectedIds: [ai[0].id],
      actualAiIds: [ai[0].id],
    });
    expect(result.correct).toBe(false);
    expect(result.score.correctCount).toBe(0);
    expect(result.delta?.points).toBe(100);
    expect(result.images.every((i) => typeof i.isAi === 'boolean')).toBe(true);
  });

  it('owns Minesweeper reveals, adjacency, terminal scoring, and retries', async () => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start('minesweeper');
    let round = await service.next(sessionId, { size: 4 });
    const safe = round.images.filter((i) =>
      service.image(sessionId, round.id, i.id).includes('_real'),
    );
    const mine = round.images.find((i) =>
      service.image(sessionId, round.id, i.id).includes('_ai'),
    )!;
    expect(() =>
      service.answer(sessionId, round.id, { cellId: safe[0].id, flaggedIds: [safe[0].id] }),
    ).toThrow();
    round = service.answer(sessionId, round.id, { cellId: safe[0].id, flaggedIds: [] });
    expect(round.images.find((i) => i.id === safe[0].id)?.opened).toBe(true);
    if (!round.completed) {
      expect(round.score.totalRounds).toBe(0);
      expect(round.images.find((i) => i.id === mine.id)?.adjacentAi).toBeUndefined();
      round = service.answer(sessionId, round.id, { cellId: mine.id, flaggedIds: [] });
      expect(round.correct).toBe(false);
    }
    expect(round.score.totalRounds).toBe(1);
    expect(service.answer(sessionId, round.id, { cellId: mine.id, flaggedIds: [] })).toEqual(round);
  });

  it('wins only after all safe cells have actually been cleared', async () => {
    const service = new PracticeService(pool);
    const { sessionId } = service.start('minesweeper');
    let round = await service.next(sessionId, { size: 3 });
    const safe = round.images.filter((i) =>
      service.image(sessionId, round.id, i.id).includes('_real'),
    );
    for (const cell of safe)
      round = service.answer(sessionId, round.id, { cellId: cell.id, flaggedIds: [] });
    expect(round.correct).toBe(true);
    expect(round.score.totalScore).toBe(600);
    expect(round.score.totalRounds).toBe(1);
  });

  it('bounds sessions and expires old runs, with validated board settings', async () => {
    let now = 0;
    const service = new PracticeService(pool, () => now, 1, 100);
    const { sessionId } = service.start('single-guess');
    expect(() => service.start('single-guess')).toThrow('busy');
    await expect(service.next(sessionId, { size: 999 })).rejects.toThrow('size');
    await expect(service.next(sessionId, { difficulty: 'garbage' })).rejects.toThrow('difficulty');
    now = 100;
    await expect(service.next(sessionId)).rejects.toThrow('expired');
    expect(service.start('grid-hunt').sessionId).toBeTruthy();
  });
});
