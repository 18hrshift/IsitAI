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

  router.get('/local/:filename', (req, res) => {
    const filename = req.params.filename;
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      res.status(400).json({ error: 'Invalid filename' });
      return;
    }
    const filepath = path.join(process.cwd(), 'server', 'data', 'dataset', 'images', filename);
    res.sendFile(filepath, { maxAge: 86400000 });
  });

  router.get('/status', (_req, res) => {
    res.json(pool.getStats());
  });

  router.get('/pair', async (req, res) => {
    try {
      const difficulty = req.query.difficulty as 'easy' | 'medium' | 'hard' | undefined;
      const pair = await pool.getRandomPair(difficulty);
      res.json({ pair: proxyPair(pair), roundNumber: Date.now() });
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

      const images = pairs.flatMap((pair) => [
        { id: `${pair.id}-real`, url: proxyUrl(pair.realImageUrl), isAi: false },
        { id: `${pair.id}-ai`,  url: proxyUrl(pair.aiImageUrl),   isAi: true  },
      ]);

      const shuffled = images.sort(() => Math.random() - 0.5).slice(0, count);
      res.json({ images: shuffled, roundNumber: Date.now() });
    } catch (err) {
      console.error('[images] Failed to get grid:', err);
      res.status(500).json({ error: 'Failed to fetch image grid', code: 'GRID_FETCH_FAILED' });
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

