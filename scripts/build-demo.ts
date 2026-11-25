import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { ImagePair } from '../shared/types';
import { DAILY_REVIEWS } from '../server/content/dailyReviews';

// Maintainer task: refresh the small offline starter from reviewed local pairs.
async function main() {
  const root = path.resolve('server/assets/demo');
  await fs.mkdir(root, { recursive: true });
  const pairs: ImagePair[] = JSON.parse(
    await fs.readFile('server/data/dataset/manifest.json', 'utf8'),
  );
  const selected = pairs.filter(
    (p) => DAILY_REVIEWS[p.id]?.status === 'include' && p.isAiActuallyGenerated,
  );
  if (selected.length < 5) throw new Error('At least five reviewed pairs are required');
  const result: ImagePair[] = [];
  for (const pair of selected) {
    const urls: string[] = [];
    for (const side of ['real', 'ai'] as const) {
      const source = pair[side === 'real' ? 'realImageUrl' : 'aiImageUrl'];
      if (!source.startsWith('/api/images/local/')) throw new Error('Demo source must be local');
      const filename = `${pair.id}_${side}.webp`;
      await sharp(path.join('server/data/dataset', source.slice('/api/images/local/'.length)))
        .resize(768, 768, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(path.join(root, filename));
      urls.push(`/api/images/local/demo/${filename}`);
    }
    result.push({
      ...pair,
      difficulty: DAILY_REVIEWS[pair.id].difficulty ?? pair.difficulty,
      realImageUrl: urls[0],
      aiImageUrl: urls[1],
    });
  }
  await fs.writeFile(path.join(root, 'manifest.json'), JSON.stringify(result, null, 2));
  console.log(`Prepared ${result.length} reviewed demo pairs`);
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
