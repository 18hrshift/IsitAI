import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ReviewStore, validateReview } from './reviewStore';
import * as atomic from '../lib/atomicJson';

let directory: string;
let file: string;
const draft = {
  status: 'include' as const,
  difficulty: 'hard' as const,
  title: 'Details',
  details: ['Compare the branches.'],
};
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-review-test-'));
  file = path.join(directory, 'reviews.json');
});
afterEach(async () => {
  vi.restoreAllMocks();
  if (
    path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) ||
    !path.basename(directory).startsWith('spotslop-review-test-')
  )
    throw new Error('Unsafe cleanup');
  await fs.rm(directory, { recursive: true, force: true });
});
it('persists edits across restart while retaining built-in notes for untouched pairs', async () => {
  const store = new ReviewStore(file);
  await store.initialize();
  expect(store.get('demo-comfy-1776601915260-0')?.title).toBe('The missing hiking companion');
  await store.save('pair', draft, 0);
  const restarted = new ReviewStore(file);
  await restarted.initialize();
  expect(restarted.get('pair')).toMatchObject(draft);
  expect(restarted.revision('pair')).toBe(1);
});
it('keeps a cleared built-in difficulty override cleared after restart', async () => {
  const store = new ReviewStore(file);
  await store.initialize();
  const id = 'comfy-1776601915260-0';
  expect(store.get(id)?.difficulty).toBe('easy');
  await store.save(id, { ...draft, difficulty: undefined }, 0);
  expect(store.get(id)?.difficulty).toBeUndefined();
  const restarted = new ReviewStore(file);
  await restarted.initialize();
  expect(restarted.get(id)?.difficulty).toBeUndefined();
});
it('serializes saves, rejects stale revisions, and recovers after a failed write', async () => {
  const store = new ReviewStore(file);
  await store.initialize();
  const result = await Promise.allSettled([
    store.save('pair', draft, 0),
    store.save('pair', { ...draft, title: 'Other editor' }, 0),
    store.save('other', draft, 0),
  ]);
  expect(result.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  await expect(store.save('pair', draft, 0)).rejects.toMatchObject({ status: 409 });
  vi.spyOn(atomic, 'atomicJson').mockRejectedValueOnce(new Error('Disk full'));
  await expect(store.save('pair', { ...draft, status: 'exclude' }, 1)).rejects.toThrow('Disk full');
  expect(store.get('pair')?.status).toBe('include');
  expect(store.revision('pair')).toBe(1);
  await store.save('pair', { ...draft, status: 'pending' }, 1);
  expect(store.get('pair')?.status).toBe('pending');
});
it('rejects corrupt saved reviews instead of silently discarding exclusions', async () => {
  await fs.writeFile(file, '{broken');
  await expect(new ReviewStore(file).initialize()).rejects.toThrow();
  expect(await fs.readFile(file, 'utf8')).toBe('{broken');
});
it.each([
  { ...draft, status: 'unknown' },
  { ...draft, difficulty: 'impossible' },
  { ...draft, title: '' },
  { ...draft, details: ['x'.repeat(601)] },
  { ...draft, details: Array(9).fill('note') },
  { ...draft, reason: 7 },
])('rejects invalid editorial input', (value) => {
  expect(() => validateReview(value)).toThrow();
});
