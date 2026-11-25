import { Router } from 'express';
import { allowedImageUrl, fetchImage, datasetImagePath } from '../lib/imageAccess';
import type { ImagePool } from '../services/imagePool';

export function createImageRouter(pool: ImagePool): Router {
  const router = Router();
  router.get('/subjects', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(pool.getSubjectAvailability());
  });

  router.get('/proxy', async (req, res) => {
    let url: string;
    try {
      url = allowedImageUrl(req.query.url).href;
    } catch {
      res.status(400).json({ error: 'Image source is not allowed' });
      return;
    }
    try {
      const image = await fetchImage(url);
      res.setHeader('Content-Type', image.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(image.bytes);
    } catch {
      res.status(502).json({ error: 'Image source is unavailable' });
    }
  });

  router.get('/local/*', (req, res) => {
    try {
      const file = datasetImagePath((req.params as unknown as Record<string, string>)[0]);
      res.sendFile(file, { maxAge: 86400000 }, (err) => {
        if (err && !res.headersSent) res.status(404).json({ error: 'Image not found' });
      });
    } catch {
      res.status(400).json({ error: 'Invalid image path' });
    }
  });

  router.get('/status', (_req, res) => {
    res.json(pool.getStats());
  });

  return router;
}
