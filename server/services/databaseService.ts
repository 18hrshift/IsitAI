import fs from 'fs/promises';
import path from 'path';
import sharp from 'sharp';
import { atomicJson } from '../lib/atomicJson';
import { CLUE_VERSION, detectClues } from '../lib/clueDetector';
import type { ImagePair, Difficulty, ImageCategory } from '../../shared/types';

// All saved images are standardised to this size so real and AI are always identical dimensions.
const TARGET_WIDTH = 1024;
const TARGET_HEIGHT = 1024;

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

const CATEGORY_CODE: Record<ImageCategory, string> = {
  landscape: 'la',
  portrait: 'po',
  architecture: 'ar',
  nature: 'na',
  food: 'fo',
  animals: 'an',
  urban: 'ur',
  sports: 'sp',
  travel: 'tr',
  street: 'st',
  weather: 'we',
  underwater: 'uw',
  aerial: 'ae',
  night: 'ni',
  fashion: 'fa',
  macro: 'ma',
};

export class DatabaseService {
  private readonly datasetDir: string;
  private readonly legacyImagesDir: string;
  private readonly manifestPath: string;

  // In-memory counter: next index to use for each difficulty+category bucket
  private nextIndex: Partial<Record<string, number>> = {};

  constructor() {
    this.datasetDir = path.join(process.cwd(), 'server', 'data', 'dataset');
    this.legacyImagesDir = path.join(this.datasetDir, 'images');
    this.manifestPath = path.join(this.datasetDir, 'manifest.json');
  }

  // ---------------------------------------------------------------------------
  // Initialisation
  // ---------------------------------------------------------------------------

  async initialize(): Promise<void> {
    // Ensure every difficulty/category folder exists
    await fs.mkdir(this.legacyImagesDir, { recursive: true });
    for (const diff of DIFFICULTIES) {
      const categories = await this.listCategories(diff);
      for (const cat of categories) {
        await fs.mkdir(this.bucketDir(diff, cat), { recursive: true });
      }
    }

    if (!(await this.fileExists(this.manifestPath))) {
      await fs.writeFile(this.manifestPath, JSON.stringify([]));
    }
  }

  // ---------------------------------------------------------------------------
  // Manifest
  // ---------------------------------------------------------------------------

  async loadManifest(): Promise<ImagePair[]> {
    try {
      const raw = await fs.readFile(this.manifestPath, 'utf8');
      const pairs = JSON.parse(raw) as ImagePair[];

      // Migrate legacy flat paths: /api/images/local/foo.jpg → /api/images/local/images/foo.jpg
      return pairs.map((p) => ({
        ...p,
        realImageUrl: migrateLegacyUrl(p.realImageUrl),
        aiImageUrl: migrateLegacyUrl(p.aiImageUrl),
        generatedAt: p.generatedAt ?? new Date(0).toISOString(),
      }));
    } catch (err) {
      console.error('[database] Failed to load manifest:', err);
      throw err;
    }
  }

  async saveManifest(pairs: ImagePair[]): Promise<void> {
    await atomicJson(this.manifestPath, pairs);
  }

  getUsedPixabayIds(pairs: ImagePair[]): Set<number> {
    const ids = new Set<number>();
    for (const pair of pairs) {
      if (pair.pixabayMeta?.pixabayId) ids.add(pair.pixabayMeta.pixabayId);
    }
    return ids;
  }

  // ---------------------------------------------------------------------------
  // Ingestion — saves pair into difficulty/category folder with sequential name
  // ---------------------------------------------------------------------------

  async ingestPair(rawPair: ImagePair): Promise<ImagePair> {
    const diff = rawPair.difficulty;
    const cat = rawPair.category;
    const dir = this.bucketDir(diff, cat);
    await fs.mkdir(dir, { recursive: true });

    const index = await this.getNextIndex(diff, cat);
    const baseName = `${diff[0]}${CATEGORY_CODE[cat]}${String(index).padStart(4, '0')}`;

    const realPath = path.join(dir, `${baseName}_real.jpg`);
    const aiPath = path.join(dir, `${baseName}_ai.jpg`);
    const metaPath = path.join(dir, `${baseName}_meta.json`);

    try {
      // 1. Resolve + resize real image
      const realBuffer = await this.resolveBuffer(rawPair.realImageUrl, 'real');
      const resizedReal = await resizeJpeg(realBuffer);
      await fs.writeFile(realPath, resizedReal);

      // 2. Resolve + resize AI image
      const aiBuffer = await this.resolveBuffer(rawPair.aiImageUrl, 'ai');
      const resizedAi = await resizeJpeg(aiBuffer);
      await fs.writeFile(aiPath, resizedAi);

      // 3. Write sidecar meta JSON
      const now = new Date().toISOString();
      const metaDoc = {
        id: rawPair.id,
        index,
        category: cat,
        difficulty: diff,
        isAiActuallyGenerated: rawPair.isAiActuallyGenerated,
        generatedAt: now,
        pixabayMeta: rawPair.pixabayMeta ?? null,
        aiMeta: rawPair.aiMeta ?? null,
      };
      await fs.writeFile(metaPath, JSON.stringify(metaDoc, null, 2));

      // 4. Advance the counter
      this.nextIndex[bucketKey(diff, cat)] = index + 1;

      // 5. Locate where the AI changed the photo (img2img output is pixel-aligned with its source)
      let clues: Pick<ImagePair, 'clues' | 'cluesVersion'> = {};
      if (rawPair.isAiActuallyGenerated && rawPair.aiMeta?.provider === 'comfyui') {
        try {
          clues = { clues: await detectClues(resizedReal, resizedAi), cluesVersion: CLUE_VERSION };
        } catch (err) {
          console.warn(`[database] Clue detection failed for ${baseName}:`, (err as Error).message);
        }
      }

      const localPrefix = `/api/images/local/${diff}/${cat}/${baseName}`;
      return {
        ...rawPair,
        ...clues,
        generatedAt: now,
        realImageUrl: `${localPrefix}_real.jpg`,
        aiImageUrl: `${localPrefix}_ai.jpg`,
      };
    } catch (err) {
      // Clean up any partial writes
      await Promise.allSettled([
        fs.unlink(realPath).catch(() => {}),
        fs.unlink(aiPath).catch(() => {}),
        fs.unlink(metaPath).catch(() => {}),
      ]);
      throw err;
    }
  }

  // ---------------------------------------------------------------------------
  // Browse — scan disk to list pairs in a bucket
  // ---------------------------------------------------------------------------

  async listBucket(
    difficulty?: Difficulty,
    category?: ImageCategory,
  ): Promise<
    Array<{ index: number; difficulty: Difficulty; category: ImageCategory; baseName: string }>
  > {
    const diffs: Difficulty[] = difficulty ? [difficulty] : DIFFICULTIES;
    const results: Array<{
      index: number;
      difficulty: Difficulty;
      category: ImageCategory;
      baseName: string;
    }> = [];

    for (const diff of diffs) {
      const cats = category ? [category] : await this.listCategories(diff);
      for (const cat of cats) {
        const dir = this.bucketDir(diff, cat);
        let entries: string[] = [];
        try {
          entries = await fs.readdir(dir);
        } catch {
          continue;
        }

        const realFiles = entries.filter((f) => f.endsWith('_real.jpg')).sort();

        for (const f of realFiles) {
          const baseName = f.replace('_real.jpg', '');
          const index = parseInt(baseName.slice(-4), 10);
          if (!isNaN(index)) results.push({ index, difficulty: diff, category: cat, baseName });
        }
      }
    }

    return results;
  }

  async readMeta(
    difficulty: Difficulty,
    category: ImageCategory,
    baseName: string,
  ): Promise<Record<string, unknown> | null> {
    const metaPath = path.join(this.bucketDir(difficulty, category), `${baseName}_meta.json`);
    try {
      const raw = await fs.readFile(metaPath, 'utf8');
      return JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private bucketDir(difficulty: Difficulty, category: ImageCategory): string {
    return path.join(this.datasetDir, difficulty, category);
  }

  private async listCategories(difficulty: Difficulty): Promise<ImageCategory[]> {
    const dir = path.join(this.datasetDir, difficulty);
    try {
      const entries = await fs.readdir(dir, { withFileTypes: true });
      return entries.filter((e) => e.isDirectory()).map((e) => e.name as ImageCategory);
    } catch {
      return [];
    }
  }

  private async getNextIndex(difficulty: Difficulty, category: ImageCategory): Promise<number> {
    const key = bucketKey(difficulty, category);
    if (this.nextIndex[key] !== undefined) return this.nextIndex[key]!;

    // Scan folder to determine the next available index
    const dir = this.bucketDir(difficulty, category);
    let entries: string[] = [];
    try {
      entries = await fs.readdir(dir);
    } catch {
      this.nextIndex[key] = 1;
      return 1;
    }

    const indices = entries
      .filter((f) => f.endsWith('_real.jpg'))
      .map((f) => parseInt(f.replace('_real.jpg', '').slice(-4), 10))
      .filter((n) => !isNaN(n));

    const next = indices.length > 0 ? Math.max(...indices) + 1 : 1;
    this.nextIndex[key] = next;
    return next;
  }

  private async resolveBuffer(url: string, label: string): Promise<Buffer> {
    if (url.startsWith('data:')) {
      const base64 = url.replace(/^data:image\/\w+;base64,/, '');
      return Buffer.from(base64, 'base64');
    }
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) throw new Error(`Failed to fetch ${label} image: ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  private async fileExists(p: string): Promise<boolean> {
    try {
      await fs.access(p);
      return true;
    } catch {
      return false;
    }
  }
}

// ---------------------------------------------------------------------------
// Module-level utilities
// ---------------------------------------------------------------------------

function bucketKey(d: Difficulty, c: ImageCategory): string {
  return `${d}:${c}`;
}

function migrateLegacyUrl(url: string): string {
  // Old format: /api/images/local/hf-1234_real.jpg  → /api/images/local/images/hf-1234_real.jpg
  // New format: /api/images/local/easy/landscape/0001_real.jpg  (no change needed)
  if (!url.startsWith('/api/images/local/')) return url;
  const rest = url.slice('/api/images/local/'.length);
  if (rest.startsWith('images/') || rest.includes('/')) return url; // already migrated or new format
  return `/api/images/local/images/${rest}`;
}

async function resizeJpeg(buffer: Buffer): Promise<Buffer> {
  return sharp(buffer)
    .resize(TARGET_WIDTH, TARGET_HEIGHT, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 92 })
    .toBuffer();
}
