// Backfills `clues` on every pair in the manifest by diffing each AI image against its real source.
//
//   npm run clues                    # analyse pairs that don't have clues yet
//   npm run clues -- --force         # re-analyse everything
//   npm run clues -- --preview 40    # write 40 annotated previews to server/data/clue-previews, no manifest change
//
// Stop generation in /admin first — the server rewrites manifest.json while it generates.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import type { Clue, ImagePair } from '../shared/types';
import { atomicJson } from '../server/lib/atomicJson';
import { CLUE_VERSION, detectClues } from '../server/lib/clueDetector';

const datasetDir = path.join(process.cwd(), 'server', 'data', 'dataset');
const manifestPath = path.join(datasetDir, 'manifest.json');
const previewDir = path.join(process.cwd(), 'server', 'data', 'clue-previews');

const args = process.argv.slice(2);
const force = args.includes('--force');
const previewIdx = args.indexOf('--preview');
const previewCount = previewIdx >= 0 ? Number(args[previewIdx + 1] ?? 30) : 0;

function localFile(url: string): string | null {
  const prefix = '/api/images/local/';
  if (!url.startsWith(prefix)) return null;
  const rel = url.slice(prefix.length);
  if (rel.includes('..')) return null;
  return path.join(datasetDir, rel);
}

async function renderPreview(pair: ImagePair, real: Buffer, ai: Buffer, clues: Clue[]) {
  const S = 512;
  const circles = clues
    .map(
      (c) =>
        `<circle cx="${c.x * S}" cy="${c.y * S}" r="${c.r * S}" fill="none" stroke="#ff2d55" stroke-width="5"/>` +
        `<text x="${c.x * S}" y="${(c.y - c.r) * S - 6}" fill="#ff2d55" font-size="18" font-family="sans-serif" text-anchor="middle">${Math.round(c.strength * 100)}</text>`,
    )
    .join('');
  const label = `<text x="8" y="24" fill="#fff" stroke="#000" stroke-width="1" font-size="20" font-family="sans-serif">${pair.difficulty} · ${pair.category} · ${clues.length} clue(s)</text>`;
  const overlay = Buffer.from(`<svg width="${S}" height="${S}">${circles}${label}</svg>`);
  const left = await sharp(real).resize(S, S).toBuffer();
  const right = await sharp(ai).resize(S, S).composite([{ input: overlay }]).toBuffer();
  const name = path.basename(pair.aiImageUrl).replace(/_ai(_r\d+)?\.jpg$/, '');
  await sharp({ create: { width: S * 2, height: S, channels: 3, background: '#000' } })
    .composite([
      { input: left, left: 0, top: 0 },
      { input: right, left: S, top: 0 },
    ])
    .jpeg({ quality: 85 })
    .toFile(path.join(previewDir, `${name}.jpg`));
}

async function main() {
  const pairs = JSON.parse(await fs.readFile(manifestPath, 'utf8')) as ImagePair[];

  let todo = pairs.filter(
    (p) =>
      p.isAiActuallyGenerated &&
      p.aiMeta?.provider === 'comfyui' &&
      (previewCount > 0 || !p.tellReview) && // never overwrite reviewed (labelled) clues
      (force || previewCount > 0 || p.cluesVersion !== CLUE_VERSION),
  );
  if (previewCount > 0) {
    // Spread the preview sample across difficulties and categories.
    todo = [...todo].sort(() => Math.random() - 0.5).slice(0, previewCount);
    await fs.mkdir(previewDir, { recursive: true });
  }

  console.log(`[clues] analysing ${todo.length} of ${pairs.length} pairs`);
  const stats = { done: 0, withClues: 0, failed: 0 };
  const started = Date.now();

  for (const pair of todo) {
    const realPath = localFile(pair.realImageUrl);
    const aiPath = localFile(pair.aiImageUrl);
    try {
      if (!realPath || !aiPath) throw new Error('not a local image');
      const [real, ai] = await Promise.all([fs.readFile(realPath), fs.readFile(aiPath)]);
      const clues = await detectClues(real, ai);
      if (previewCount > 0) {
        await renderPreview(pair, real, ai, clues);
      } else {
        pair.clues = clues;
        pair.cluesVersion = CLUE_VERSION;
      }
      if (clues.length) stats.withClues++;
    } catch (err) {
      stats.failed++;
      console.warn(`[clues] ${pair.id}: ${(err as Error).message}`);
    }
    stats.done++;
    if (stats.done % 100 === 0) {
      console.log(`[clues] ${stats.done}/${todo.length} (${Math.round((Date.now() - started) / 1000)}s)`);
      if (previewCount === 0) await atomicJson(manifestPath, pairs); // checkpoint
    }
  }

  if (previewCount === 0) await atomicJson(manifestPath, pairs);
  console.log(
    `[clues] done: ${stats.done} analysed, ${stats.withClues} with clues, ${stats.failed} failed` +
      (previewCount > 0 ? ` — previews in ${previewDir}` : ''),
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
