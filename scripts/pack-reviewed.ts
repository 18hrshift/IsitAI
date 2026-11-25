// Offline export only: never starts image generation or copies daily/player state.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ReviewStore } from '../server/services/reviewStore';
import { DatabaseService } from '../server/services/databaseService';

async function main() {
  const output = process.argv[2];
  if (!output) throw new Error('Usage: tsx scripts/pack-reviewed.ts NEW_OUTPUT_DIRECTORY');
  const dataset = path.resolve('server/data/dataset');
  const target = path.resolve(output);
  if (target === dataset || target.startsWith(dataset + path.sep))
    throw new Error('Export must be outside the dataset');
  const reviews = new ReviewStore(path.join(dataset, 'editorial-reviews.json'));
  await reviews.initialize();
  const pairs = await new DatabaseService().loadManifest();
  const selected = pairs.filter(
    (pair) => pair.isAiActuallyGenerated && reviews.get(pair.id)?.status === 'include',
  );
  await fs.mkdir(target, { recursive: false });
  const files: Record<string, string> = {};
  const approved: Record<string, unknown> = {};
  for (const pair of selected) {
    approved[pair.id] = reviews.get(pair.id);
    for (const url of [pair.realImageUrl, pair.aiImageUrl]) {
      const relative = url.replace(/^\/api\/images\/local\//, '');
      if (relative === url || relative.includes('..') || !/^[a-zA-Z0-9_/-]+\.jpg$/.test(relative))
        throw new Error('Unsupported image path');
      const bytes = await fs.readFile(path.join(dataset, relative));
      files[relative] = createHash('sha256').update(bytes).digest('hex');
      const destination = path.join(target, 'files', relative);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, bytes);
    }
  }
  await fs.writeFile(
    path.join(target, 'bundle.json'),
    JSON.stringify({ version: 1, pairs: selected, reviews: approved, files }, null, 2),
  );
  console.log(
    `Packed ${selected.length} explicitly included real/AI pairs; ${pairs.length - selected.length} other pairs skipped. No generation or player-state changes.`,
  );
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
