// Review loop that guarantees every AI image in the game has a tell we can point at.
//
//   npm run tells -- plant [--limit 20] [--max-attempts 2]      hard pairs: plant tells in 3 variants (GPU)
//   npm run tells -- export [--limit 50] [--difficulty hard]    write a batch for a reviewer (e.g. Codex)
//   npm run tells -- import <batch-folder>                       merge the reviewer's results.jsonl
//   npm run tells -- regenerate [--limit 20] [--max-attempts 3]  easy/medium: re-run Flux on "no tell" pairs
//   npm run tells -- status                                      counts
//
// Easy/medium: the img2img pass usually leaves tells; the reviewer confirms and labels them.
// Hard: the light 0.20 pass rarely does, so `plant` redraws 3 small, detailed spots (one per
// variant) at high strength and the reviewer keeps the variant whose tell works.
//
// Batches live in server/data/tell-review/<batch>/ — README.md there tells the reviewer what to do.
// Stop generation in /admin before running this, and restart the server afterwards: it keeps the
// manifest in memory.
import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Clue, ImagePair } from '../shared/types';
import { atomicJson } from '../server/lib/atomicJson';
import { CLUE_VERSION, detectClues } from '../server/lib/clueDetector';
import { chooseTellRegions, tellMask, type TellRegion } from '../server/lib/tellPlanter';
import { ComfyUIProvider } from '../server/providers/comfyuiProvider';

const datasetDir = path.join(process.cwd(), 'server', 'data', 'dataset');
const manifestPath = path.join(datasetDir, 'manifest.json');
const reviewDir = path.join(process.cwd(), 'server', 'data', 'tell-review');
const variantsRoot = path.join(reviewDir, 'variants');

const PLANT_DENOISE = 0.85; // 0.8 sometimes too faint, 0.95 smears into an obvious blob
const PLANT_VARIANTS = 3;

const [command, ...rest] = process.argv.slice(2);
const flag = (name: string, fallback?: string) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};

const loadManifest = async () => JSON.parse(await fs.readFile(manifestPath, 'utf8')) as ImagePair[];
const saveManifest = (pairs: ImagePair[]) => atomicJson(manifestPath, pairs);

function localFile(url: string): string {
  const prefix = '/api/images/local/';
  if (!url.startsWith(prefix) || url.includes('..')) throw new Error(`not a local image: ${url}`);
  return path.join(datasetDir, url.slice(prefix.length));
}

const reviewable = (p: ImagePair) => p.isAiActuallyGenerated && p.aiMeta?.provider === 'comfyui';

function comfy() {
  return new ComfyUIProvider(
    process.env.COMFYUI_URL ?? 'http://localhost:8188',
    process.env.COMFYUI_MODEL ?? 'flux1-dev-fp8-e4m3fn.safetensors',
    null as never, // only image-to-image calls are used — no Pixabay fetches
  );
}

const toStoredJpeg = (img: Buffer) =>
  sharp(img).resize(1024, 1024, { fit: 'cover', position: 'centre' }).jpeg({ quality: 92 }).toBuffer();

interface Variant extends TellRegion {
  n: number;
  image: string;
}

async function loadVariants(id: string): Promise<Variant[] | null> {
  const raw = await fs.readFile(path.join(variantsRoot, id, 'variants.json'), 'utf8').catch(() => null);
  return raw ? (JSON.parse(raw) as Variant[]) : null;
}

// ---------------------------------------------------------------------------
// plant (hard)
// ---------------------------------------------------------------------------

async function plant() {
  const limit = Number(flag('limit', '1000000'));
  const maxAttempts = Number(flag('max-attempts', '2'));
  const provider = comfy();
  const pairs = await loadManifest();
  const pending = await openBatchIds();
  const todo: ImagePair[] = [];
  for (const p of pairs) {
    if (todo.length >= limit) break;
    if (!reviewable(p) || p.difficulty !== 'hard' || pending.has(p.id)) continue;
    if (p.tellReview?.status === 'tells' || p.aiMeta?.planted) continue; // already has a working tell
    if ((p.plantAttempts ?? 0) >= maxAttempts || (await loadVariants(p.id))) continue;
    todo.push(p);
  }
  console.log(`[tells] planting tells in ${todo.length} hard pairs (${PLANT_VARIANTS} variants each)`);

  let done = 0;
  for (const pair of todo) {
    const started = Date.now();
    try {
      const base = await fs.readFile(localFile(pair.aiImageUrl));
      // Later attempts move on to the next-best spots.
      const attempt = (pair.plantAttempts ?? 0) + 1;
      const regions = (await chooseTellRegions(base, PLANT_VARIANTS * attempt)).slice(-PLANT_VARIANTS);
      if (!regions.length) throw new Error('no detailed spot to plant in');

      const dir = path.join(variantsRoot, pair.id);
      await fs.mkdir(dir, { recursive: true });
      const variants: Variant[] = [];
      for (const [i, region] of regions.entries()) {
        const out = await provider.inpaint(base, await tellMask(region), '', PLANT_DENOISE);
        const image = path.join(dir, `v${i + 1}.jpg`);
        await fs.writeFile(image, await toStoredJpeg(out));
        variants.push({ n: i + 1, image, ...region });
      }
      await fs.writeFile(path.join(dir, 'variants.json'), JSON.stringify(variants, null, 2));

      pair.plantAttempts = attempt;
      delete pair.tellReview; // back into the review queue, now with variants
      await saveManifest(pairs);
      done++;
      console.log(`[tells] ${done}/${todo.length} ${pair.id} (${((Date.now() - started) / 1000).toFixed(0)}s)`);
    } catch (err) {
      console.warn(`[tells] ${pair.id} failed: ${(err as Error).message}`);
    }
  }
  console.log(`[tells] planted ${done}. Next: npm run tells -- export --difficulty hard`);
}

// ---------------------------------------------------------------------------
// export
// ---------------------------------------------------------------------------

interface Task {
  id: string;
  sheet: string;
  aiImage: string;
  realImage: string;
  difficulty: string;
  category: string;
  candidates: Array<{ n: number; x: number; y: number; r: number }>;
  variants?: Array<{ n: number; image: string; x: number; y: number; r: number }>;
}

const HEADER = 44;

function gridSvg(S: number, circles: Array<{ x: number; y: number; r: number; tag: string }>) {
  const parts: string[] = [];
  for (let i = 1; i < 10; i++) {
    const v = (i * S) / 10;
    parts.push(
      `<line x1="${v}" y1="0" x2="${v}" y2="${S}" stroke="#fff" stroke-opacity="0.18"/>`,
      `<line x1="0" y1="${v}" x2="${S}" y2="${v}" stroke="#fff" stroke-opacity="0.18"/>`,
      `<text x="${v}" y="14" font-size="13" fill="#fff" stroke="#000" stroke-width="0.6" text-anchor="middle" font-family="sans-serif">.${i}</text>`,
      `<text x="4" y="${v + 5}" font-size="13" fill="#fff" stroke="#000" stroke-width="0.6" font-family="sans-serif">.${i}</text>`,
    );
  }
  for (const c of circles)
    parts.push(
      `<circle cx="${c.x * S}" cy="${c.y * S}" r="${c.r * S * 1.15}" fill="none" stroke="#00e5ff" stroke-width="3" stroke-dasharray="10 6"/>`,
      `<text x="${c.x * S}" y="${(c.y - c.r * 1.15) * S - 6}" font-size="20" font-weight="bold" fill="#00e5ff" stroke="#000" stroke-width="1" text-anchor="middle" font-family="sans-serif">${c.tag}</text>`,
    );
  return Buffer.from(`<svg width="${S}" height="${S}">${parts.join('')}</svg>`);
}

function headerSvg(width: number, labels: Array<[number, string]>) {
  const text = labels
    .map(([x, t]) => `<text x="${x + 12}" y="29" font-size="20" fill="#fff" font-family="sans-serif">${t}</text>`)
    .join('');
  return Buffer.from(`<svg width="${width}" height="${HEADER}"><rect width="100%" height="100%" fill="#111"/>${text}</svg>`);
}

/** Easy/medium: real | AI with numbered diff candidates. */
async function renderPairSheet(pair: ImagePair, real: Buffer, ai: Buffer, out: string) {
  const S = 768;
  const circles = (pair.clues ?? []).map((c, i) => ({ ...c, tag: String(i + 1) }));
  await sharp({ create: { width: S * 2, height: S + HEADER, channels: 3, background: '#000' } })
    .composite([
      { input: headerSvg(S * 2, [[0, 'REAL (original)'], [S, `AI — ${pair.difficulty} · ${pair.category} · ${pair.id}`]]), left: 0, top: 0 },
      { input: await sharp(real).resize(S, S).toBuffer(), left: 0, top: HEADER },
      { input: await sharp(ai).resize(S, S).composite([{ input: gridSvg(S, circles) }]).toBuffer(), left: S, top: HEADER },
    ])
    .jpeg({ quality: 88 })
    .toFile(out);
}

/** Hard: 2×2 of real + each planted variant with its planted spot circled. */
async function renderVariantSheet(pair: ImagePair, real: Buffer, variants: Variant[], out: string) {
  const S = 640;
  const tiles: OverlayOptions[] = [{ input: await sharp(real).resize(S, S).toBuffer(), left: 0, top: HEADER }];
  const labels: Array<[number, string]> = [[0, `REAL · ${pair.category} · ${pair.id}`]];
  for (const [i, v] of variants.slice(0, 3).entries()) {
    const slot = i + 1;
    const left = (slot % 2) * S;
    const top = HEADER + Math.floor(slot / 2) * (S + HEADER);
    const img = await sharp(await fs.readFile(v.image))
      .resize(S, S)
      .composite([{ input: gridSvg(S, [{ ...v, tag: 'planted' }]) }])
      .toBuffer();
    tiles.push({ input: img, left, top });
    if (slot === 1) labels.push([S, `VARIANT ${v.n}`]);
    else tiles.push({ input: headerSvg(S, [[0, `VARIANT ${v.n}`]]), left, top: top - HEADER });
  }
  await sharp({ create: { width: S * 2, height: (S + HEADER) * 2, channels: 3, background: '#000' } })
    .composite([{ input: headerSvg(S * 2, labels), left: 0, top: 0 }, ...tiles])
    .jpeg({ quality: 88 })
    .toFile(out);
}

async function openBatchIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  const batches = await fs.readdir(reviewDir).catch(() => [] as string[]);
  for (const b of batches) {
    const dir = path.join(reviewDir, b);
    if (b === 'variants' || (await exists(path.join(dir, 'imported.json')))) continue;
    const tasks = await fs.readFile(path.join(dir, 'tasks.jsonl'), 'utf8').catch(() => '');
    for (const line of tasks.split('\n').filter(Boolean)) ids.add((JSON.parse(line) as Task).id);
  }
  return ids;
}

async function exportBatch() {
  const limit = Number(flag('limit', '50'));
  const difficulty = flag('difficulty');
  const pairs = await loadManifest();
  const pending = await openBatchIds();
  const todo: Array<{ pair: ImagePair; variants: Variant[] | null }> = [];
  let waitingForPlant = 0;
  for (const pair of pairs) {
    if (todo.length >= limit) break;
    if (!reviewable(pair) || pair.tellReview || pending.has(pair.id)) continue;
    if (difficulty && pair.difficulty !== difficulty) continue;
    const variants = await loadVariants(pair.id);
    if (pair.difficulty === 'hard' && !variants && !pair.aiMeta?.planted) {
      waitingForPlant++; // hard pairs are reviewed as planted variants
      continue;
    }
    todo.push({ pair, variants });
  }
  if (waitingForPlant) console.log(`[tells] ${waitingForPlant}+ hard pairs need \`npm run tells -- plant\` first`);
  if (!todo.length) return console.log('[tells] nothing ready to review');

  const name = `batch-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}`;
  const dir = path.join(reviewDir, name);
  await fs.mkdir(path.join(dir, 'sheets'), { recursive: true });

  const tasks: Task[] = [];
  for (const { pair, variants } of todo) {
    try {
      const realImage = localFile(pair.realImageUrl);
      const aiImage = localFile(pair.aiImageUrl);
      const real = await fs.readFile(realImage);
      const sheet = path.join(dir, 'sheets', `${pair.id}.jpg`);
      if (variants) await renderVariantSheet(pair, real, variants, sheet);
      else await renderPairSheet(pair, real, await fs.readFile(aiImage), sheet);
      tasks.push({
        id: pair.id,
        sheet,
        aiImage,
        realImage,
        difficulty: pair.difficulty,
        category: pair.category,
        candidates: variants ? [] : (pair.clues ?? []).map((c, i) => ({ n: i + 1, x: c.x, y: c.y, r: c.r })),
        ...(variants ? { variants: variants.map(({ n, image, x, y, r }) => ({ n, image, x, y, r })) } : {}),
      });
    } catch (err) {
      console.warn(`[tells] skipped ${pair.id}: ${(err as Error).message}`);
    }
  }
  await fs.writeFile(path.join(dir, 'tasks.jsonl'), tasks.map((t) => JSON.stringify(t)).join('\n') + '\n');
  await fs.writeFile(path.join(dir, 'README.md'), reviewerInstructions(dir));
  console.log(`[tells] exported ${tasks.length} pairs to ${dir}`);
  console.log(`[tells] hand the reviewer: ${path.join(dir, 'README.md')}`);
}

function reviewerInstructions(dir: string): string {
  return `# AI tell review

You are reviewing AI-generated images for a game where players guess which photo is AI.
After each round, the game circles what gave the AI image away and shows a short label.
Your job: find those giveaways.

## Input
\`tasks.jsonl\` — one pair per line. Open each task's \`sheet\` (a JPEG). There are two kinds:

**Pair sheet** (no \`variants\` field): left = the real photo, right = the AI image with a faint
coordinate grid (tenths, labelled .1–.9 from the top-left) and cyan dashed numbered circles =
automatic *candidates* where pixels changed most. Candidates are often harmless — judge them.

**Variant sheet** (task has \`variants\`): top-left = the real photo; the other three are
alternative AI versions. In each, one small spot (circled, "planted") was deliberately redrawn to
leave a subtle flaw. Pick the **one variant** whose flaw is best: visible to an attentive player
looking at that image alone, yet blending in at a glance. Ignore variants where the redraw looks
perfectly natural, or where it is an obvious smudge/blob.

Full-resolution files: \`aiImage\`, \`realImage\`, and each variant's \`image\` — zoom in when unsure.

## What counts as a tell
Something a player could notice **looking at the AI image alone** (without the original):
garbled or nonsense text, malformed hands/fingers/limbs/faces/eyes, objects melting or merging,
impossible geometry or perspective, broken patterns (fences, windows, tiles), smeared or waxy
textures, inconsistent lighting/shadows/reflections, warped straight lines.
Differences from the original that look perfectly natural are **not** tells.

## Output
Append one JSON object per task, one per line, to \`${path.join(dir, 'results.jsonl')}\`:

\`\`\`json
{"id":"comfy-123-0","status":"tells","tells":[{"candidate":2,"label":"Shop sign letters are garbled"},{"x":0.71,"y":0.44,"r":0.06,"label":"Bicycle spokes melt into the wheel"}]}
{"id":"comfy-789-0","status":"tells","variant":2,"tells":[{"candidate":1,"label":"Pedal grows out of the frame tube"}]}
{"id":"comfy-456-0","status":"none","tells":[]}
\`\`\`

- \`status\`: \`"tells"\` if there is at least one visible tell, otherwise \`"none"\`.
- Variant sheets: \`variant\` = the number of the variant you chose (required with \`"tells"\`).
  \`{"candidate": 1}\` there means "the planted spot of the chosen variant".
- Pair sheets: \`{"candidate": n}\` reuses numbered circle n.
- Or give a location: \`{"x","y","r"}\` — centre and radius as fractions of the image (0–1; use the
  grid). Keep \`r\` tight, 0.03–0.2.
- \`label\`: what to look at, max ~60 characters, plain words a player understands.
  Say what is wrong ("Fingers fuse together"), not that it is AI.
- At most 3 tells per image, best first. Be strict: if you have to squint and compare with the
  original to see it, it is not a tell — mark \`"none"\`.
- Review every task in the file. One line per id.
`;
}

// ---------------------------------------------------------------------------
// import
// ---------------------------------------------------------------------------

interface ResultTell {
  candidate?: number;
  x?: number;
  y?: number;
  r?: number;
  label?: string;
}
interface Result {
  id: string;
  status: 'tells' | 'none';
  variant?: number;
  tells?: ResultTell[];
}

async function importBatch() {
  const dir = path.resolve(rest[0] ?? '');
  if (!rest[0] || !(await exists(path.join(dir, 'tasks.jsonl')))) throw new Error('usage: import <batch-folder>');
  const reviewer = flag('reviewer', 'codex')!;
  const tasks = new Map(
    (await fs.readFile(path.join(dir, 'tasks.jsonl'), 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as Task)
      .map((t) => [t.id, t]),
  );
  const lines = (await fs.readFile(path.join(dir, 'results.jsonl'), 'utf8')).split('\n').filter((l) => l.trim());

  const pairs = await loadManifest();
  const byId = new Map(pairs.map((p) => [p.id, p]));
  const stats = { tells: 0, none: 0, invalid: 0 };
  const seen = new Set<string>();

  for (const [i, line] of lines.entries()) {
    try {
      const r = JSON.parse(line) as Result;
      const task = tasks.get(r.id);
      const pair = byId.get(r.id);
      if (!task || !pair) throw new Error(`unknown id ${r.id}`);
      if (seen.has(r.id)) throw new Error(`duplicate result for ${r.id}`);
      if (r.status !== 'tells' && r.status !== 'none') throw new Error('status must be "tells" or "none"');

      const variant = task.variants && r.status === 'tells' ? task.variants.find((v) => v.n === r.variant) : undefined;
      if (task.variants && r.status === 'tells' && !variant) throw new Error('variant sheet needs a valid "variant"');
      const candidates = variant ? [{ n: 1, x: variant.x, y: variant.y, r: variant.r }] : task.candidates;

      const clues: Clue[] = (r.tells ?? []).slice(0, 3).map((t) => {
        const label = String(t.label ?? '').trim().slice(0, 80);
        if (!label) throw new Error('every tell needs a label');
        const c = t.candidate ? candidates.find((k) => k.n === t.candidate) : t;
        if (!c || ![c.x, c.y, c.r].every((v) => typeof v === 'number' && v >= 0 && v <= 1))
          throw new Error(`bad location ${JSON.stringify(t)}`);
        return { x: c.x!, y: c.y!, r: Math.min(0.25, Math.max(0.03, c.r!)), strength: 1, label };
      });
      if (r.status === 'tells' && !clues.length) throw new Error('status "tells" with no tells');

      if (variant) {
        // Adopt the chosen variant as this pair's AI image (new filename: never serve a cached old one).
        const oldFile = localFile(pair.aiImageUrl);
        const newUrl = pair.aiImageUrl.replace(/_ai(_r\d+|_p\d+)?\.jpg$/, `_ai_p${pair.plantAttempts ?? 1}.jpg`);
        await fs.copyFile(variant.image, localFile(newUrl));
        pair.aiImageUrl = newUrl;
        if (pair.aiMeta) pair.aiMeta.planted = { x: variant.x, y: variant.y, r: variant.r, denoise: PLANT_DENOISE };
        if (oldFile !== localFile(newUrl)) await fs.unlink(oldFile).catch(() => {});
      }
      if (task.variants) await fs.rm(path.join(variantsRoot, pair.id), { recursive: true, force: true });

      pair.clues = r.status === 'tells' ? clues : [];
      pair.tellReview = { status: r.status, reviewer, reviewedAt: new Date().toISOString() };
      seen.add(r.id);
      stats[r.status]++;
    } catch (err) {
      stats.invalid++;
      console.warn(`[tells] results.jsonl line ${i + 1}: ${(err as Error).message}`);
    }
  }

  await saveManifest(pairs);
  const missing = [...tasks.keys()].filter((id) => !seen.has(id) && !byId.get(id)?.tellReview);
  if (!missing.length) await fs.writeFile(path.join(dir, 'imported.json'), JSON.stringify({ at: new Date(), ...stats }));
  console.log(
    `[tells] imported: ${stats.tells} with tells, ${stats.none} with none, ${stats.invalid} invalid lines` +
      (missing.length ? `; ${missing.length} tasks not reviewed yet — run import again when done` : '; batch complete'),
  );
}

// ---------------------------------------------------------------------------
// regenerate (easy / medium)
// ---------------------------------------------------------------------------

async function regenerate() {
  const limit = Number(flag('limit', '1000000'));
  const maxAttempts = Number(flag('max-attempts', '3'));
  const provider = comfy();
  const pairs = await loadManifest();
  const todo = pairs
    .filter((p) => p.difficulty !== 'hard') // hard pairs get planted tells instead — see `plant`
    .filter((p) => p.tellReview?.status === 'none' && (p.regenAttempts ?? 0) < maxAttempts)
    .slice(0, limit);
  console.log(`[tells] regenerating ${todo.length} pairs`);

  let done = 0;
  for (const pair of todo) {
    const started = Date.now();
    try {
      const realBuf = await fs.readFile(localFile(pair.realImageUrl));
      const attempt = (pair.regenAttempts ?? 0) + 1;
      const { image: raw, denoise } = await provider.regenerateAi(
        realBuf,
        pair.aiMeta?.prompt ?? '',
        pair.difficulty,
        attempt,
      );
      const ai = await toStoredJpeg(raw);

      // New filename per attempt so browsers/CDNs never serve the old (rejected) image.
      const oldFile = localFile(pair.aiImageUrl);
      const newUrl = pair.aiImageUrl.replace(/_ai(_r\d+)?\.jpg$/, `_ai_r${attempt}.jpg`);
      await fs.writeFile(localFile(newUrl), ai);

      pair.aiImageUrl = newUrl;
      pair.clues = await detectClues(realBuf, ai);
      pair.cluesVersion = CLUE_VERSION;
      pair.regenAttempts = attempt;
      if (pair.aiMeta) pair.aiMeta.denoise = denoise;
      delete pair.tellReview; // back into the review queue
      await saveManifest(pairs);
      if (oldFile !== localFile(newUrl)) await fs.unlink(oldFile).catch(() => {});
      done++;
      console.log(
        `[tells] ${done}/${todo.length} ${pair.id} attempt ${attempt}, denoise ${denoise} (${((Date.now() - started) / 1000).toFixed(0)}s)`,
      );
    } catch (err) {
      console.warn(`[tells] ${pair.id} failed: ${(err as Error).message}`);
    }
  }
  const exhausted = pairs.filter(
    (p) => p.difficulty !== 'hard' && p.tellReview?.status === 'none' && (p.regenAttempts ?? 0) >= maxAttempts,
  );
  console.log(`[tells] regenerated ${done}. ${exhausted.length} pairs hit ${maxAttempts} attempts and stay out of the game.`);
}

// ---------------------------------------------------------------------------
// status
// ---------------------------------------------------------------------------

async function status() {
  const pairs = (await loadManifest()).filter(reviewable);
  const pending = await openBatchIds();
  const rows: Record<string, Record<string, number>> = {};
  for (const p of pairs) {
    const row = (rows[p.difficulty] ??= { total: 0, unreviewed: 0, variantsReady: 0, inBatch: 0, tells: 0, none: 0 });
    row.total++;
    if (p.tellReview) row[p.tellReview.status]++;
    else if (pending.has(p.id)) row.inBatch++;
    else if (await loadVariants(p.id)) row.variantsReady++;
    else row.unreviewed++;
  }
  console.table(rows);
}

async function exists(p: string) {
  return fs.access(p).then(
    () => true,
    () => false,
  );
}

const commands: Record<string, () => Promise<void>> = {
  plant,
  export: exportBatch,
  import: importBatch,
  regenerate,
  status,
};
(commands[command] ?? (async () => console.log('usage: npm run tells -- plant|export|import|regenerate|status')))().catch(
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
