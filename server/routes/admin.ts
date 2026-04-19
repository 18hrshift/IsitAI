import { Router } from 'express';
import type { ImagePool } from '../services/imagePool';
import type {
  AdminStartRequest,
  AdminStopRequest,
  AdminBrowseResponse,
  BrowsePair,
  Difficulty,
  ImageCategory,
} from '../../shared/types';

export function createAdminRouter(pool: ImagePool): Router {
  const router = Router();

  // GET /api/admin/status
  router.get('/status', (_req, res) => {
    res.json(pool.getDetailedStatus());
  });

  // POST /api/admin/start  { difficulty, category?, batchSize? }
  router.post('/start', (req, res) => {
    const { difficulty, category } = req.body as AdminStartRequest;

    if (!isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty. Must be easy | medium | hard' });
      return;
    }
    if (category && !isValidCategory(category)) {
      res.status(400).json({ error: 'Invalid category' });
      return;
    }

    pool.startGeneration(difficulty, category);
    res.json({ ok: true, message: `Generation started for ${difficulty}${category ? `/${category}` : ''}` });
  });

  // POST /api/admin/target  { difficulty, target }
  router.post('/target', async (req, res) => {
    const { difficulty, target } = req.body as { difficulty: Difficulty; target: number };

    if (!isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty. Must be easy | medium | hard' });
      return;
    }
    const n = parseInt(String(target), 10);
    if (isNaN(n) || n < 1) {
      res.status(400).json({ error: 'target must be a positive integer' });
      return;
    }

    await pool.setTarget(difficulty, n);
    res.json({ ok: true, message: `Target for ${difficulty} set to ${n}` });
  });

  // POST /api/admin/stop  { difficulty }
  router.post('/stop', (req, res) => {
    const { difficulty } = req.body as AdminStopRequest;

    if (!isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty' });
      return;
    }

    pool.stopGeneration(difficulty);
    res.json({ ok: true, message: `Stop requested for ${difficulty}` });
  });

  // GET /api/admin/browse?difficulty=easy&category=landscape
  router.get('/browse', async (req, res) => {
    const difficulty = req.query.difficulty as Difficulty | undefined;
    const category = req.query.category as ImageCategory | undefined;

    if (difficulty && !isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty' });
      return;
    }

    try {
      const db = pool.getDb();
      const entries = await db.listBucket(difficulty, category);

      const pairs: BrowsePair[] = await Promise.all(
        entries.map(async (e) => {
          const meta = await db.readMeta(e.difficulty, e.category, e.baseName);
          const prefix = `/api/images/local/${e.difficulty}/${e.category}/${e.baseName}`;
          return {
            index: e.index,
            realUrl: `${prefix}_real.jpg`,
            aiUrl: `${prefix}_ai.jpg`,
            difficulty: e.difficulty,
            category: e.category,
            generatedAt: (meta?.generatedAt as string) ?? undefined,
            pixabayMeta: (meta?.pixabayMeta as BrowsePair['pixabayMeta']) ?? undefined,
            aiMeta: (meta?.aiMeta as BrowsePair['aiMeta']) ?? undefined,
          };
        }),
      );

      const response: AdminBrowseResponse = { pairs, total: pairs.length };
      res.json(response);
    } catch (err) {
      console.error('[admin] Browse failed:', err);
      res.status(500).json({ error: 'Failed to browse images' });
    }
  });

  // GET /api/admin/meta/:difficulty/:category/:baseName
  router.get('/meta/:difficulty/:category/:baseName', async (req, res) => {
    const { difficulty, category, baseName } = req.params;
    if (!isValidDifficulty(difficulty as Difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty' });
      return;
    }
    const db = pool.getDb();
    const meta = await db.readMeta(difficulty as Difficulty, category as ImageCategory, baseName);
    if (!meta) {
      res.status(404).json({ error: 'Meta not found' });
      return;
    }
    res.json(meta);
  });

  return router;
}

const VALID_DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];
const VALID_CATEGORIES: ImageCategory[] = [
  'landscape', 'portrait', 'architecture', 'nature', 'food', 'animals', 'urban',
  'sports', 'travel', 'street', 'weather', 'underwater', 'aerial', 'night', 'fashion', 'macro',
];

function isValidDifficulty(d: unknown): d is Difficulty {
  return VALID_DIFFICULTIES.includes(d as Difficulty);
}

function isValidCategory(c: unknown): c is ImageCategory {
  return VALID_CATEGORIES.includes(c as ImageCategory);
}
