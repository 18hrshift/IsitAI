import { Router } from 'express';
import { adminAuth } from '../lib/adminAuth';
import { ReviewError } from '../services/reviewStore';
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
  router.use(adminAuth());
  router.get('/dataset-health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(pool.getDatasetHealth());
  });

  router.get('/reviews', (req, res) => {
    const {
      status = 'all',
      notes = 'all',
      offset = '0',
      category = 'all',
      eligibility = 'all',
    } = req.query;
    if (
      !['all', 'unreviewed', 'include', 'exclude', 'pending'].includes(status as string) ||
      !['all', 'missing'].includes(notes as string) ||
      (category !== 'all' && !isValidCategory(category)) ||
      !['all', 'playable'].includes(eligibility as string) ||
      typeof offset !== 'string' ||
      !/^\d{1,7}$/.test(offset)
    ) {
      res.status(400).json({ error: 'Invalid review filter' });
      return;
    }
    const items = pool
      .reviewPairs()
      .filter(
        (entry) =>
          (status === 'all' ||
            (status === 'unreviewed' ? !entry.review : entry.review?.status === status)) &&
          (notes !== 'missing' || !entry.review?.details.length) &&
          (category === 'all' || entry.pair.category === category) &&
          (eligibility !== 'playable' || entry.playable),
      );
    res.json({
      items: items.slice(Number(offset), Number(offset) + 24),
      total: items.length,
      offset: Number(offset),
    });
  });

  router.post('/reviews/:id', async (req, res) => {
    const id = req.params.id;
    if (!pool.reviewPairs().some((entry) => entry.pair.id === id)) {
      res.status(404).json({ error: 'Photo pair not found' });
      return;
    }
    try {
      const review = await pool.reviews.save(id, req.body?.review, req.body?.revision);
      res.json({ review, revision: review.revision });
    } catch (error) {
      res.status(error instanceof ReviewError ? error.status : 500).json({
        error:
          error instanceof ReviewError
            ? error.message
            : 'Could not save the review. Your changes have not been applied.',
      });
    }
  });

  // GET /api/admin/status
  router.get('/status', (_req, res) => {
    res.json(pool.getDetailedStatus());
  });

  // POST /api/admin/start  { difficulty, category?, batchSize? }
  router.post('/start', (req, res) => {
    const { difficulty, category } = (req.body ?? {}) as AdminStartRequest;

    if (!isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty. Must be easy | medium | hard' });
      return;
    }
    if (category && !isValidCategory(category)) {
      res.status(400).json({ error: 'Invalid category' });
      return;
    }

    if (pool.getDetailedStatus().providerName === 'StaticFallback') {
      res
        .status(409)
        .json({ error: 'Static mode cannot generate new photos. Configure an AI provider first.' });
      return;
    }
    pool.startGeneration(difficulty, category);
    res.json({
      ok: true,
      message: `Generation started for ${difficulty}${category ? `/${category}` : ''}`,
    });
  });

  // POST /api/admin/target  { difficulty, target }
  router.post('/target', async (req, res) => {
    const { difficulty, target } = (req.body ?? {}) as { difficulty: Difficulty; target: number };

    if (!isValidDifficulty(difficulty)) {
      res.status(400).json({ error: 'Invalid difficulty. Must be easy | medium | hard' });
      return;
    }
    const n = target;
    if (!Number.isSafeInteger(n) || n < 1 || n > 100000) {
      res.status(400).json({ error: 'target must be an integer between 1 and 100000' });
      return;
    }

    try {
      await pool.setTarget(difficulty, n);
      res.json({ ok: true, message: `Target for ${difficulty} set to ${n}` });
    } catch {
      res.status(500).json({ error: 'Could not save the target' });
    }
  });

  // POST /api/admin/stop  { difficulty }
  router.post('/stop', (req, res) => {
    const { difficulty } = (req.body ?? {}) as AdminStopRequest;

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

    if (
      (difficulty && !isValidDifficulty(difficulty)) ||
      (category && !isValidCategory(category))
    ) {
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
    if (
      !isValidDifficulty(difficulty) ||
      !isValidCategory(category) ||
      !/^[a-z0-9-]+$/i.test(baseName)
    ) {
      res.status(400).json({ error: 'Invalid difficulty' });
      return;
    }
    const db = pool.getDb();
    const meta = await db.readMeta(difficulty, category, baseName).catch(() => null);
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
  'landscape',
  'portrait',
  'architecture',
  'nature',
  'food',
  'animals',
  'urban',
  'sports',
  'travel',
  'street',
  'weather',
  'underwater',
  'aerial',
  'night',
  'fashion',
  'macro',
];

function isValidDifficulty(d: unknown): d is Difficulty {
  return VALID_DIFFICULTIES.includes(d as Difficulty);
}

function isValidCategory(c: unknown): c is ImageCategory {
  return VALID_CATEGORIES.includes(c as ImageCategory);
}
