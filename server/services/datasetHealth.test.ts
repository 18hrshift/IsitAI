import { expect, it } from 'vitest';
import { datasetHealth } from './datasetHealth';
import type { ReviewPair } from '../../shared/reviews';
const entry = (id: string, source = id): ReviewPair => ({
  available: true,
  revision: 0,
  review: null,
  pair: {
    id,
    realImageUrl: `/api/images/local/${source}_real.jpg`,
    aiImageUrl: `/api/images/local/${id}_ai.jpg`,
    difficulty: 'easy',
    category: 'nature',
    isAiActuallyGenerated: true,
  },
});
it('separates pair workload from source variety and honors editorial difficulty', () => {
  const entries = [
    entry('first', 'same'),
    {
      ...entry('variant', 'same'),
      review: {
        status: 'include' as const,
        difficulty: 'hard' as const,
        title: 'Note',
        details: ['An observation'],
      },
    },
  ];
  const report = datasetHealth(entries, new Set(['first', 'variant']));
  expect(report.totals).toMatchObject({
    pairs: 2,
    playablePairs: 2,
    sources: 1,
    unreviewedPlayable: 1,
    missingNotesPlayable: 1,
  });
  expect(report.subjects.find((s) => s.category === 'nature')?.difficulties).toEqual({
    easy: 1,
    medium: 0,
    hard: 1,
  });
  expect(report.subjects).toHaveLength(16);
  expect(report.subjects.find((s) => s.category === 'portrait')?.sources).toBe(0);
});
it('counts blockers without treating unusable pairs as a notes or approval backlog', () => {
  const missing = { ...entry('missing'), available: false };
  const placeholder = entry('placeholder');
  placeholder.pair.isAiActuallyGenerated = false;
  const both = { ...placeholder, available: false, pair: { ...placeholder.pair, id: 'both' } };
  const held = { ...entry('held'), review: { status: 'pending' as const, title: '', details: [] } };
  const sourceHeld = entry('source-held');
  const report = datasetHealth(
    [entry('good'), missing, placeholder, both, held, sourceHeld],
    new Set(['good']),
  );
  expect(report.totals).toEqual({
    pairs: 6,
    playablePairs: 1,
    sources: 1,
    missingImages: 2,
    placeholders: 2,
    held: 2,
    unreviewedPlayable: 1,
    missingNotesPlayable: 1,
  });
});
it('does not double-count global sources assigned to multiple subjects', () => {
  const other = entry('other', 'same');
  other.pair.category = 'portrait';
  const report = datasetHealth([entry('first', 'same'), other], new Set(['first', 'other']));
  expect(report.totals.sources).toBe(1);
  expect(report.subjects.filter((s) => s.sources === 1)).toHaveLength(2);
});
