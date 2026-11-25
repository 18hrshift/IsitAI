import { Router, type Request, type Response } from 'express';
import { DailyChallengeService, DailyError } from '../services/dailyChallenge';

export function createDailyRouter(service: DailyChallengeService): Router {
  const router = Router();
  const handle =
    (action: (req: Request, res: Response) => Promise<void>) =>
    async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        await action(req, res);
      } catch (err) {
        if (!(err instanceof DailyError)) console.error('[daily]', err);
        if (!res.headersSent)
          res.status(err instanceof DailyError ? err.status : 503).json({
            error:
              err instanceof DailyError
                ? err.message
                : 'Daily Five is temporarily unavailable. Please try again.',
          });
      }
    };
  router.get(
    '/',
    handle(async (_req, res) => {
      res.json(await service.summary());
    }),
  );
  router.post(
    '/start',
    handle(async (req, res) => {
      res.json(await service.start(req.body?.playerId, req.body?.date));
    }),
  );
  router.post(
    '/attempt/:id/answer',
    handle(async (req, res) => {
      res.json(await service.answer(String(req.params.id), req.body?.index, req.body?.guessedAi));
    }),
  );
  router.post(
    '/metric',
    handle(async (req, res) => {
      await service.countMetric(req.body?.day, req.body?.event);
      res.sendStatus(204);
    }),
  );
  const sendImage = (res: Response, file: string) =>
    new Promise<void>((resolve, reject) => {
      // Do not expose the source filename or a label in image metadata headers.
      res.sendFile(file, { lastModified: false }, (err) => (err ? reject(err) : resolve()));
    });
  router.get(
    '/:date/image/:index',
    handle(async (req, res) => {
      await sendImage(res, await service.image(String(req.params.date), Number(req.params.index)));
    }),
  );
  router.get(
    '/attempt/:id/review/:index/:side',
    handle(async (req, res) => {
      await sendImage(
        res,
        await service.reviewImage(
          String(req.params.id),
          Number(req.params.index),
          String(req.params.side),
        ),
      );
    }),
  );
  return router;
}
