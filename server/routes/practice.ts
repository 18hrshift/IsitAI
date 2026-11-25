import { createHash } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { PracticeService, PracticeError } from '../services/practice';
import { datasetImagePath, fetchImage } from '../lib/imageAccess';

export function createPracticeRouter(service: PracticeService): Router {
  const router = Router();
  const handle =
    (action: (req: Request, res: Response) => unknown) => async (req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store');
      try {
        await action(req, res);
      } catch (err) {
        if (!(err instanceof PracticeError)) console.error('[practice]', err);
        if (!res.headersSent)
          res.status(err instanceof PracticeError ? err.status : 503).json({
            code: err instanceof PracticeError ? err.code : 'PRACTICE_UNAVAILABLE',
            error:
              err instanceof PracticeError
                ? err.message
                : 'Practice is temporarily unavailable. Please try again.',
          });
      }
    };
  router.post(
    '/start',
    handle((req, res) => res.json(service.start(req.body?.mode))),
  );
  router.post(
    '/:id/round',
    handle(async (req, res) => res.json(await service.next(String(req.params.id), req.body ?? {}))),
  );
  router.post(
    '/:id/round/:roundId/answer',
    handle((req, res) =>
      res.json(service.answer(String(req.params.id), String(req.params.roundId), req.body)),
    ),
  );
  router.post(
    '/:id/round/:roundId/tell/:imageId',
    handle(async (req, res) =>
      res.json(
        await service.markTell(
          String(req.params.id),
          String(req.params.roundId),
          String(req.params.imageId),
          // One vote per network per photo, so one player can't outvote everyone with new sessions.
          createHash('sha256')
            .update(`tell:${req.ip ?? req.socket.remoteAddress ?? ''}`)
            .digest('base64url')
            .slice(0, 16),
          req.body,
        ),
      ),
    ),
  );
  router.get(
    '/:id/round/:roundId/image/:imageId',
    handle(async (req, res) => {
      const source = service.image(
        String(req.params.id),
        String(req.params.roundId),
        String(req.params.imageId),
      );
      if (source.startsWith('/api/images/local/')) {
        await new Promise<void>((resolve, reject) =>
          res.sendFile(
            datasetImagePath(source.slice('/api/images/local/'.length)),
            { lastModified: false },
            (err) => (err ? reject(err) : resolve()),
          ),
        );
      } else {
        const image = await fetchImage(source);
        res.type(image.contentType).send(image.bytes);
      }
    }),
  );
  return router;
}
