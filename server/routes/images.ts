import { Router } from 'express';
import path from 'path';
import type { ImagePool } from '../services/imagePool';
import type { ImagePair } from '../../shared/types';

export function createImageRouter(pool: ImagePool): Router {
  const router = Router();

  /**
   * Proxy endpoint — fetches any external image URL server-side and
   * streams it back to the browser. This bypasses CDN hotlink protection
   * (e.g. Pixabay blocks direct browser embeds via Referer checks).
   *
   * GET /api/images/proxy?url=<encoded_url>
   */
  router.get('/proxy', async (req, res) => {
    const url = req.query.url as string;

    if (!url) {
      res.status(400).json({ error: 'Missing url parameter' });
      return;
    }

    // Only allow http(s) URLs — no file:// or data: abuse
    if (!/^https?:\/\//i.test(url)) {
      res.status(400).json({ error: 'Invalid URL scheme' });
      return;
    }

    try {
      const upstream = await fetch(url, {
        headers: {
          // Pretend we are a browser making a direct request, no referer
          'User-Agent': 'Mozilla/5.0 (compatible; ImageProxy/1.0)',
        },
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream error: ${upstream.status}` });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400'); // 24h browser cache

      // Stream the image body directly to the response
      const buffer = await upstream.arrayBuffer();
      res.send(Buffer.from(buffer));
    } catch (err) {
      console.error('[proxy] Failed to fetch image:', url, err);
      res.status(502).json({ error: 'Failed to proxy image' });
    }
  });

  // Serves files from the dataset root using the relative path embedded in the URL.
  // New pairs: /api/images/local/easy/landscape/0001_real.jpg
  // Legacy pairs: /api/images/local/images/hf-xxx_real.jpg
  router.get('/local/*', (req, res) => {
    const relPath = (req.params as unknown as Record<string, string>)[0];
    if (!relPath || relPath.includes('..')) {
      res.status(400).json({ error: 'Invalid path' });
      return;
    }
    const filepath = path.join(process.cwd(), 'server', 'data', 'dataset', relPath);
    res.sendFile(filepath, { maxAge: 86400000 });
  });

  router.get('/status', (_req, res) => {
    res.json(pool.getStats());
  });

  router.get('/pair', async (req, res) => {
    try {
      const difficulty = req.query.difficulty as 'easy' | 'medium' | 'hard' | undefined;
      const mixed = req.query.mixed === 'true';

      if (mixed) {
        const [realPair, aiPair] = await pool.getRandomPairs(2, difficulty);
        const synthPair = {
          ...realPair,
          id: `mixed-${realPair.id}-${aiPair.id}`,
          aiImageUrl: aiPair.aiImageUrl,
        };
        res.json({ pair: proxyPair(synthPair), roundNumber: Date.now() });
      } else {
        const pair = await pool.getRandomPair(difficulty);
        res.json({ pair: proxyPair(pair), roundNumber: Date.now() });
      }
    } catch (err) {
      console.error('[images] Failed to get pair:', err);
      res.status(500).json({ error: 'Failed to fetch image pair', code: 'IMAGE_FETCH_FAILED' });
    }
  });

  router.get('/grid', async (req, res) => {
    try {
      const count = Math.min(Math.max(parseInt(req.query.count as string) || 6, 4), 9);
      const difficulty = req.query.difficulty as 'easy' | 'medium' | 'hard' | undefined;
      const pairs = await pool.getRandomPairs(count, difficulty);

      // Take one image per pair — never show both sides of the same pair together.
      // First half contribute their real photo, second half their AI photo.
      const realCount = Math.floor(count / 2);
      const images = [
        ...pairs.slice(0, realCount).map(p => ({ id: `${p.id}-real`, url: proxyUrl(p.realImageUrl), isAi: false })),
        ...pairs.slice(realCount).map(p => ({ id: `${p.id}-ai`,  url: proxyUrl(p.aiImageUrl),   isAi: true  })),
      ];

      const shuffled = images.sort(() => Math.random() - 0.5);
      res.json({ images: shuffled, roundNumber: Date.now() });
    } catch (err) {
      console.error('[images] Failed to get grid:', err);
      res.status(500).json({ error: 'Failed to fetch image grid', code: 'GRID_FETCH_FAILED' });
    }
  });

  router.get('/minesweeper', async (req, res) => {
    try {
      const rows = Math.min(Math.max(parseInt(req.query.rows as string) || 6, 3), 8);
      const cols = Math.min(Math.max(parseInt(req.query.cols as string) || 6, 3), 8);
      const difficulty = req.query.difficulty as 'easy' | 'medium' | 'hard' | undefined;

      const total = rows * cols;
      const density = difficulty === 'easy' ? 0.19 : difficulty === 'hard' ? 0.30 : 0.25;
      const mineCount = Math.max(2, Math.min(Math.round(total * density), total - 4));

      const pairs = await pool.getRandomPairs(total, difficulty);

      const positions = Array.from({ length: total }, (_, i) => i).sort(() => Math.random() - 0.5);
      const minePositions = new Set(positions.slice(0, mineCount));

      const images = pairs.map((p, i) => ({
        id: minePositions.has(i) ? `${p.id}-ai` : `${p.id}-real`,
        url: proxyUrl(minePositions.has(i) ? p.aiImageUrl : p.realImageUrl),
        isAi: minePositions.has(i),
        row: Math.floor(i / cols),
        col: i % cols,
        adjacentAi: 0,
      }));

      // Compute adjacency counts
      for (const img of images) {
        img.adjacentAi = images.filter(n =>
          Math.abs(n.row - img.row) <= 1 &&
          Math.abs(n.col - img.col) <= 1 &&
          n.id !== img.id &&
          n.isAi,
        ).length;
      }

      res.json({ images, rows, cols, mineCount, roundNumber: Date.now() });
    } catch (err) {
      console.error('[images] Failed to get minesweeper grid:', err);
      res.status(500).json({ error: 'Failed to fetch minesweeper grid', code: 'MINESWEEPER_FETCH_FAILED' });
    }
  });

  router.get('/puzzle', async (req, res) => {
    try {
      const rows = Math.min(Math.max(parseInt(req.query.rows as string) || 4, 3), 8);
      const cols = Math.min(Math.max(parseInt(req.query.cols as string) || 4, 3), 8);
      const difficulty = req.query.difficulty as 'easy' | 'medium' | 'hard' | undefined;

      const total = rows * cols;
      const targetAi = Math.max(2, Math.min(Math.round(total * 0.35), total - 2));

      const pairs = await pool.getRandomPairs(total, difficulty);

      // Randomly assign which grid positions get AI images
      const positions = Array.from({ length: total }, (_, i) => i).sort(() => Math.random() - 0.5);
      const aiPositions = new Set(positions.slice(0, targetAi));

      const images = pairs.map((p, i) => ({
        id: aiPositions.has(i) ? `${p.id}-ai` : `${p.id}-real`,
        url: proxyUrl(aiPositions.has(i) ? p.aiImageUrl : p.realImageUrl),
        isAi: aiPositions.has(i),
        row: Math.floor(i / cols),
        col: i % cols,
      }));

      const rowCounts = Array.from({ length: rows }, (_, r) =>
        images.filter(img => img.row === r && img.isAi).length,
      );
      const colCounts = Array.from({ length: cols }, (_, c) =>
        images.filter(img => img.col === c && img.isAi).length,
      );

      res.json({ images, rowCounts, colCounts, rows, cols, roundNumber: Date.now() });
    } catch (err) {
      console.error('[images] Failed to get puzzle:', err);
      res.status(500).json({ error: 'Failed to fetch puzzle grid', code: 'PUZZLE_FETCH_FAILED' });
    }
  });

  return router;
}

/**
 * Wraps an external image URL with our proxy endpoint.
 * Data URIs (base64 from HuggingFace) are passed through unchanged.
 */
function proxyUrl(url: string): string {
  if (url.startsWith('data:')) return url; // already inline
  if (url.startsWith('/api/images/local/')) return url; // already served locally
  return `/api/images/proxy?url=${encodeURIComponent(url)}`;
}

function proxyPair(pair: ImagePair): ImagePair {
  return {
    ...pair,
    realImageUrl: proxyUrl(pair.realImageUrl),
    aiImageUrl:   proxyUrl(pair.aiImageUrl),
  };
}

