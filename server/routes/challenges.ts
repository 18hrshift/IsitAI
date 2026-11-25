import { Router, type Request, type Response } from 'express';
import { FriendChallengeService, ChallengeError } from '../services/friendChallenge';
import { DailyError } from '../services/dailyChallenge';
import { datasetImagePath, fetchImage } from '../lib/imageAccess';
import { renderSocialCard } from '../lib/socialCard';
export function createChallengeRouter(service: FriendChallengeService, origin?: string): Router {
  const router = Router();
  const handle =
    (action: (req: Request, res: Response) => Promise<unknown>) =>
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        await action(req, res);
      } catch (err) {
        const expected = err instanceof ChallengeError || err instanceof DailyError;
        if (!expected) console.error('[challenge]', err);
        if (!res.headersSent)
          res
            .status(expected ? err.status : 503)
            .json({ error: expected ? err.message : 'Challenge unavailable. Please try again.' });
      }
    };
  router.post(
    '/new',
    handle(async (req, res) =>
      res.json(
        await service.create(req.body?.playerId, req.body?.requestId, req.body?.dailyAttemptId),
      ),
    ),
  );
  router.post(
    '/:id/start',
    handle(async (req, res) =>
      res.json(await service.start(String(req.params.id), req.body?.playerId)),
    ),
  );
  router.post(
    '/:id/attempt/:token/share',
    handle(async (req, res) =>
      res.json(await service.shareResult(String(req.params.id), String(req.params.token))),
    ),
  );
  router.get(
    ['/:id/results/:resultId/card.png', '/:id/results/:resultId/download.png'],
    handle(async (req, res) => {
      // Validate the public capability and expiry on EVERY request, including cached renders.
      const result = await service.sharedResult(String(req.params.id), String(req.params.resultId));
      const download = req.path.endsWith('/download.png');
      const png = await renderSocialCard(result, download, origin ? new URL(origin).host : '');
      if (download) res.attachment('spotslop-friend-results.png');
      res.type('png').send(png);
    }),
  );
  router.get(
    '/:id/results/:resultId',
    handle(async (req, res) =>
      res.json(await service.sharedResult(String(req.params.id), String(req.params.resultId))),
    ),
  );
  router.post(
    '/:id/attempt/:token/answer',
    handle(async (req, res) =>
      res.json(
        await service.answer(
          String(req.params.id),
          String(req.params.token),
          req.body?.index,
          req.body?.guessedAi,
        ),
      ),
    ),
  );
  const image = handle(async (req, res) => {
    const source = await service.image(
      String(req.params.id),
      String(req.params.token),
      Number(req.params.index),
      req.params.side,
    );
    if (source.startsWith('/api/images/local/'))
      await new Promise<void>((resolve, reject) =>
        res.sendFile(
          datasetImagePath(source.slice('/api/images/local/'.length)),
          { lastModified: false },
          (err) => (err ? reject(err) : resolve()),
        ),
      );
    else {
      const value = await fetchImage(source);
      res.type(value.contentType).send(value.bytes);
    }
  });
  router.get('/:id/attempt/:token/image/:index', image);
  router.get('/:id/attempt/:token/review/:index/:side', image);
  return router;
}
