import fs from 'node:fs/promises';
import path from 'node:path';
import type { ImagePair } from '../../shared/types';
import { allowedImageUrl } from '../lib/imageAccess';
import { atomicJson } from '../lib/atomicJson';
import { DailyError, selectDailyRounds } from './dailyChallenge';

export async function pairAvailable(pair: ImagePair, directory: string): Promise<boolean> {
  if (!pair.isAiActuallyGenerated) return false;
  try {
    for (const url of [pair.realImageUrl, pair.aiImageUrl]) {
      if (url.startsWith('/api/images/local/')) {
        const root = path.resolve(directory);
        const file = path.resolve(root, url.slice('/api/images/local/'.length));
        if (!file.startsWith(root + path.sep)) return false;
        if (!/\.(jpe?g|png|webp|avif)$/i.test(file)) return false;
        const stat = await fs.stat(file);
        if (!stat.isFile() || stat.size === 0) return false;
      } else allowedImageUrl(url);
    }
    return true;
  } catch {
    return false;
  }
}

// Seed an empty/unavailable dataset, preserving every existing manifest record.
// A repository checkout may include a manifest while excluding its large image files.
export async function seedDemoDataset(
  directory = path.resolve('server/data/dataset'),
): Promise<void> {
  const manifest = path.join(directory, 'manifest.json');
  let current: ImagePair[] = [];
  try {
    current = JSON.parse(await fs.readFile(manifest, 'utf8'));
    if (!Array.isArray(current)) throw new Error('Invalid dataset manifest');
    const available = await Promise.all(current.map((pair) => pairAvailable(pair, directory)));
    // Practice can run with one pair, but Daily Five needs five distinct usable
    // local sources after editorial exclusions. Use the same selection rules.
    const dailyPairs = current.filter(
      (pair, index) =>
        available[index] &&
        pair.realImageUrl.startsWith('/api/images/local/') &&
        pair.aiImageUrl.startsWith('/api/images/local/'),
    );
    try {
      selectDailyRounds('2000-01-01', dailyPairs);
      return;
    } catch (err) {
      if (!(err instanceof DailyError)) throw err;
    }
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const bundled = path.resolve('server/assets/demo');
  const pairs: ImagePair[] = JSON.parse(
    await fs.readFile(path.join(bundled, 'manifest.json'), 'utf8'),
  );
  await fs.mkdir(path.join(directory, 'demo'), { recursive: true });
  for (const pair of pairs) {
    for (const url of [pair.realImageUrl, pair.aiImageUrl]) {
      await fs.copyFile(
        path.join(bundled, path.basename(url)),
        path.join(directory, 'demo', path.basename(url)),
      );
    }
  }
  const ids = new Set(current.map((p) => p.id));
  const additions = pairs.flatMap((pair) => {
    // Reinstall missing demo files without accumulating duplicate records.
    const existing = current.find(
      (p) => p.realImageUrl === pair.realImageUrl && p.aiImageUrl === pair.aiImageUrl,
    );
    if (existing) return [];
    let id = pair.id;
    while (ids.has(id)) id = `demo-${id}`;
    ids.add(id);
    return [{ ...pair, id }];
  });
  await atomicJson(manifest, [...current, ...additions]);
}
