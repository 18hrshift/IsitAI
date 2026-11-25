import fs from 'node:fs/promises';
import type { Stats } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { ImagePool } from './imagePool';
import { DatabaseService } from './databaseService';
import * as atomic from '../lib/atomicJson';
import type { ImagePair } from '../../shared/types';

afterEach(() => vi.restoreAllMocks());
const config = {
  poolSize: 2,
  datasetTargetSize: 3,
  generationBatchSize: 1,
  generationCooldownMs: 30000,
};
const provider = { name: 'TestProvider', isAvailable: () => true, getPairs: async () => [] };
it('keeps a dataset larger than the generation target and selects distinct sources per board', async () => {
  const pairs: ImagePair[] = Array.from({ length: 30 }, (_, i) => ({
    id: `test-${i}`,
    realImageUrl: `/api/images/local/test-${i}_real.jpg`,
    aiImageUrl: `/api/images/local/test-${i}_ai.jpg`,
    category: 'nature',
    difficulty: 'easy',
    isAiActuallyGenerated: true,
  }));
  vi.spyOn(DatabaseService.prototype, 'initialize').mockResolvedValue();
  vi.spyOn(DatabaseService.prototype, 'loadManifest').mockResolvedValue(pairs);
  vi.spyOn(fs, 'stat').mockResolvedValue({ isFile: () => true, size: 100 } as Stats);
  vi.spyOn(fs, 'readFile').mockRejectedValue(
    Object.assign(new Error('No file'), { code: 'ENOENT' }),
  );
  const pool = new ImagePool(provider, config);
  await pool.initialize();
  expect(pool.getStats().total).toBe(30);
  expect(pool.getDatasetHealth().totals).toMatchObject({
    playablePairs: 30,
    sources: 30,
    unreviewedPlayable: 30,
  });
  expect(pool.getDetailedStatus().totalPairs).toBe(30);
  const board = await pool.getRandomPairs(16, 'easy');
  expect(new Set(board.map((p) => p.realImageUrl)).size).toBe(16);
  vi.spyOn(atomic, 'atomicJson').mockResolvedValue();
  await pool.reviews.save(
    'test-0',
    { status: 'include', difficulty: 'hard', title: '', details: [] },
    0,
  );
  await pool.reviews.save('test-1', { status: 'pending', title: '', details: [] }, 0);
  await pool.reviews.save('test-2', { status: 'exclude', title: '', details: [] }, 0);
  expect((await pool.getRandomPair('hard')).id).toBe('test-0');
  expect(pool.getDatasetHealth().totals).toMatchObject({
    playablePairs: 28,
    sources: 28,
    held: 2,
    unreviewedPlayable: 27,
  });
  expect(pool.reviewPairs().filter((p) => p.playable)).toHaveLength(28);
  const selected = await pool.getRandomPairs(30, 'easy');
  expect(selected.some((p) => ['test-0', 'test-1', 'test-2'].includes(p.id))).toBe(false);
  expect(pool.getSubjectAvailability().find((s) => s.category === 'nature')).toEqual({
    category: 'nature',
    sources: 28,
    difficulties: { easy: 27, medium: 0, hard: 1 },
  });
  const focused = await pool.getRandomPairs(16, 'hard', 'nature');
  expect(focused.every((p) => p.category === 'nature')).toBe(true);
  expect(new Set(focused.map((p) => p.realImageUrl)).size).toBe(16);
  await expect(pool.getRandomPairs(29, 'easy', 'nature')).rejects.toThrow('Not enough distinct');
  await expect(pool.getRandomPairs(1, undefined, 'portrait')).rejects.toThrow(
    'Not enough distinct',
  );
});
it('does not advertise an unsaved target after a persistence failure', async () => {
  const pool = new ImagePool(provider, config);
  vi.spyOn(atomic, 'atomicJson').mockRejectedValueOnce(new Error('Disk full')).mockResolvedValue();
  await expect(pool.setTarget('easy', 100)).rejects.toThrow('Disk full');
  expect(pool.getDetailedStatus().difficulties.easy.target).toBe(1);
  await pool.setTarget('easy', 200);
  expect(pool.getDetailedStatus().difficulties.easy.target).toBe(200);
});
it('counts source photos once and omits missing images and placeholders', async () => {
  const base: ImagePair = {
    id: 'first',
    realImageUrl: '/api/images/local/source_real.jpg',
    aiImageUrl: '/api/images/local/first_ai.jpg',
    category: 'portrait',
    difficulty: 'easy',
    isAiActuallyGenerated: true,
  };
  vi.spyOn(DatabaseService.prototype, 'initialize').mockResolvedValue();
  vi.spyOn(DatabaseService.prototype, 'loadManifest').mockResolvedValue([
    base,
    { ...base, id: 'variant', aiImageUrl: '/api/images/local/variant_ai.jpg' },
    {
      ...base,
      id: 'placeholder',
      realImageUrl: '/api/images/local/placeholder_real.jpg',
      isAiActuallyGenerated: false,
    },
    { ...base, id: 'missing', realImageUrl: '/api/images/local/missing_real.jpg' },
  ]);
  vi.spyOn(fs, 'stat').mockImplementation(async (file) => {
    if (String(file).includes('missing_real')) throw new Error('Missing');
    return { isFile: () => true, size: 100 } as Stats;
  });
  vi.spyOn(fs, 'readFile').mockRejectedValue(
    Object.assign(new Error('Missing'), { code: 'ENOENT' }),
  );
  const pool = new ImagePool(provider, config);
  await pool.initialize();
  expect(pool.getSubjectAvailability().find((s) => s.category === 'portrait')?.sources).toBe(1);
  await expect(pool.getRandomPairs(2, 'easy', 'portrait')).rejects.toThrow('Not enough distinct');
});
