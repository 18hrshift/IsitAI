import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { seedDemoDataset, pairAvailable } from './demoDataset';
import { DailyChallengeService } from './dailyChallenge';
import type { ImagePair } from '../../shared/types';

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0))
    await fs.rm(directory, { recursive: true, force: true });
});
it('boots an empty offline dataset with real generated pairs and a playable daily', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-demo-'));
  directories.push(directory);
  await seedDemoDataset(directory);
  const loadPairs = async (): Promise<ImagePair[]> =>
    JSON.parse(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8'));
  const pairs = await loadPairs();
  expect(pairs.length).toBeGreaterThanOrEqual(5);
  expect(pairs.every((p) => p.isAiActuallyGenerated)).toBe(true);
  const service = new DailyChallengeService({
    directory: path.join(directory, 'daily'),
    datasetDirectory: directory,
    loadPairs,
  });
  const summary = await service.summary();
  expect(summary).toBeTruthy();
  const before = await fs.readFile(path.join(directory, 'manifest.json'), 'utf8');
  await seedDemoDataset(directory);
  expect(await fs.readFile(path.join(directory, 'manifest.json'), 'utf8')).toBe(before);
});
it('preserves existing datasets and rejects a corrupt manifest', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-demo-'));
  directories.push(directory);
  const manifest = path.join(directory, 'manifest.json');
  const existing = Array.from({ length: 5 }, (_, index) => ({
    id: `existing-${index}`,
    isAiActuallyGenerated: true,
    realImageUrl: `/api/images/local/real-${index}.webp`,
    aiImageUrl: `/api/images/local/ai-${index}.webp`,
  }));
  for (let index = 0; index < 5; index++) {
    await fs.writeFile(path.join(directory, `real-${index}.webp`), 'photo');
    await fs.writeFile(path.join(directory, `ai-${index}.webp`), 'photo');
  }
  await fs.writeFile(manifest, JSON.stringify(existing));
  await seedDemoDataset(directory);
  expect(await fs.readFile(manifest, 'utf8')).toBe(JSON.stringify(existing));
  await fs.writeFile(manifest, '{broken');
  await expect(seedDemoDataset(directory)).rejects.toThrow();
  expect(await fs.readFile(manifest, 'utf8')).toBe('{broken');
});

it('supplements a partial dataset and restores missing demo files without duplicate IDs', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-demo-'));
  directories.push(directory);
  const manifest = path.join(directory, 'manifest.json');
  const original: ImagePair = {
    id: 'original',
    isAiActuallyGenerated: true,
    realImageUrl: '/api/images/local/original-real.webp',
    aiImageUrl: '/api/images/local/original-ai.webp',
    difficulty: 'easy',
    category: 'nature',
  };
  await fs.writeFile(path.join(directory, 'original-real.webp'), 'photo');
  await fs.writeFile(path.join(directory, 'original-ai.webp'), 'photo');
  await fs.writeFile(manifest, JSON.stringify([original]));
  await seedDemoDataset(directory);
  const before: ImagePair[] = JSON.parse(await fs.readFile(manifest, 'utf8'));
  expect(before[0]).toEqual(original);
  expect(before.length).toBeGreaterThanOrEqual(6);
  for (const pair of before.slice(1)) {
    await fs.unlink(path.join(directory, 'demo', path.basename(pair.aiImageUrl)));
  }
  await seedDemoDataset(directory);
  const after: ImagePair[] = JSON.parse(await fs.readFile(manifest, 'utf8'));
  expect(after).toEqual(before);
  expect(new Set(after.map((p) => p.id)).size).toBe(after.length);
  const service = new DailyChallengeService({
    directory: path.join(directory, 'daily'),
    datasetDirectory: directory,
    loadPairs: async () => after,
  });
  await expect(service.summary()).resolves.toBeTruthy();
});

it('rejects empty files and directories as playable images', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-demo-'));
  directories.push(directory);
  const pair: ImagePair = {
    id: 'invalid',
    isAiActuallyGenerated: true,
    difficulty: 'easy',
    category: 'nature',
    realImageUrl: '/api/images/local/real.webp',
    aiImageUrl: '/api/images/local/ai.webp',
  };
  await fs.writeFile(path.join(directory, 'real.webp'), 'photo');
  await fs.writeFile(path.join(directory, 'ai.webp'), '');
  expect(await pairAvailable(pair, directory)).toBe(false);
  await fs.unlink(path.join(directory, 'ai.webp'));
  await fs.mkdir(path.join(directory, 'ai.webp'));
  expect(await pairAvailable(pair, directory)).toBe(false);
});

it('repairs a fresh checkout with a manifest but no ignored dataset images', async () => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-demo-'));
  directories.push(directory);
  const existing = [
    {
      id: 'missing-original',
      isAiActuallyGenerated: true,
      realImageUrl: '/api/images/local/missing_real.jpg',
      aiImageUrl: '/api/images/local/missing_ai.jpg',
    },
  ];
  const manifest = path.join(directory, 'manifest.json');
  await fs.writeFile(manifest, JSON.stringify(existing));
  await seedDemoDataset(directory);
  const seeded: ImagePair[] = JSON.parse(await fs.readFile(manifest, 'utf8'));
  expect(seeded[0]).toEqual(existing[0]);
  expect(seeded.length).toBeGreaterThanOrEqual(6);
  const before = await fs.readFile(manifest, 'utf8');
  await seedDemoDataset(directory);
  expect(await fs.readFile(manifest, 'utf8')).toBe(before);
});
