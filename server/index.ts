import 'dotenv/config';
import path from 'path';
import fs from 'node:fs/promises';
import express from 'express';
import { writeRateLimit } from './lib/rateLimit';
import { configureTrustedProxy } from './lib/trustedProxy';
import { validateEnv } from './lib/envValidator';
import { ImagePool } from './services/imagePool';
import { DatabaseService } from './services/databaseService';

import { PixabayProvider } from './providers/pixabayProvider';
import { HuggingFaceProvider } from './providers/huggingFaceProvider';
import { ComfyUIProvider } from './providers/comfyuiProvider';
import { StaticFallbackProvider } from './providers/staticFallback';
import { ReplicateProvider } from './providers/replicateProvider';
import type { PairProvider } from './providers/imageProvider';
import { createImageRouter } from './routes/images';
import { createAdminRouter } from './routes/admin';
import { createPracticeRouter } from './routes/practice';
import { PracticeService } from './services/practice';
import { TellVoteStore } from './services/tellVotes';
import { createDailyRouter } from './routes/daily';
import { DailyChallengeService } from './services/dailyChallenge';
import { FriendChallengeService, randomSides } from './services/friendChallenge';
import { createChallengeRouter } from './routes/challenges';
import { photoSourceKey } from './services/dailyChallenge';
import { createSocialImageRouter, createSocialPageRouter, publicSiteOrigin } from './routes/social';

async function main() {
  const env = validateEnv();
  const siteOrigin = publicSiteOrigin(process.env.PUBLIC_SITE_URL);

  let realPixabayProvider: PixabayProvider | undefined;
  if (env.realProvider === 'pixabay') {
    realPixabayProvider = new PixabayProvider(env.pixabayApiKey);
  }

  // Load saved pairs and seed the used-IDs set so we never reuse a Pixabay photo
  if (realPixabayProvider) {
    const db = new DatabaseService();
    await db.initialize();
    const savedPairs = await db.loadManifest();
    const usedIds = db.getUsedPixabayIds(savedPairs);
    realPixabayProvider.setUsedIds(usedIds);
    console.log(`[startup] Loaded ${usedIds.size} used Pixabay IDs from manifest`);
  }

  let provider: PairProvider;

  switch (env.aiProvider) {
    case 'replicate': {
      if (!realPixabayProvider) throw new Error('Replicate requires Pixabay real provider');
      provider = new ReplicateProvider(env.replicateApiKey, realPixabayProvider);
      break;
    }
    case 'huggingface': {
      if (!realPixabayProvider) throw new Error('HuggingFace requires Pixabay real provider');
      provider = new HuggingFaceProvider(env.huggingFaceToken, realPixabayProvider);
      break;
    }
    case 'comfyui': {
      if (!realPixabayProvider) throw new Error('ComfyUI requires Pixabay real provider');
      provider = new ComfyUIProvider(env.comfyuiUrl, env.comfyuiModel, realPixabayProvider);
      break;
    }
    case 'static':
      provider = new StaticFallbackProvider();
      break;
    default:
      if (!realPixabayProvider) throw new Error('Pixabay provider not initialized');
      provider = realPixabayProvider;
  }

  const pool = new ImagePool(provider, {
    poolSize: env.imagePoolSize,
    datasetTargetSize: env.datasetTargetSize,
    generationBatchSize: env.generationBatchSize,
    generationCooldownMs: env.generationCooldownMs,
  });
  await pool.initialize();

  const app = express();
  configureTrustedProxy(app);
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  });
  app.use('/api', writeRateLimit());
  app.use(express.json({ limit: '16kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api/images', createImageRouter(pool));
  app.use('/api/admin', createAdminRouter(pool));
  const tellVotes = new TellVoteStore(
    path.join(process.cwd(), 'server', 'data', 'dataset', 'tell-votes.json'),
  );
  await tellVotes.initialize();
  app.use(
    '/api/session',
    createPracticeRouter(new PracticeService(pool, undefined, undefined, undefined, tellVotes)),
  );
  const dailyService = new DailyChallengeService({
    directory: process.env.DAILY_DATA_DIR || path.join(process.cwd(), 'server', 'data', 'daily'),
    datasetDirectory: path.join(process.cwd(), 'server', 'data', 'dataset'),
    loadPairs: () => pool.getDb().loadManifest(),
    getReviews: () => pool.reviewMap(),
  });
  app.use('/api/daily', createDailyRouter(dailyService));
  const challengeService = new FriendChallengeService(
    path.join(process.cwd(), 'server/data/dataset/challenges'),
    async () => {
      const pairs = await pool.getRandomPairs(5);
      if (new Set(pairs.map(photoSourceKey)).size < 5)
        throw new Error('Five distinct sources are required');
      const sides = randomSides();
      return {
        guesses: [],
        rounds: pairs.map((pair, i) => ({
          pair,
          isAi: sides[i],
          review: pool.getReview(pair) ?? null,
        })),
      };
    },
    (id) => dailyService.challengeSeed(id),
  );
  app.use('/api/challenges', createChallengeRouter(challengeService, siteOrigin));
  app.use('/api/share', createSocialImageRouter(siteOrigin));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'API route not found' }));

  if (process.env.NODE_ENV === 'production') {
    const clientDist = path.join(process.cwd(), 'dist', 'client');
    app.use(
      createSocialPageRouter(
        challengeService,
        await fs.readFile(path.join(clientDist, 'index.html'), 'utf8'),
        siteOrigin,
      ),
    );
    app.use(express.static(clientDist));
    app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.listen(env.port, () => {
    console.log(`[server] Listening on http://localhost:${env.port}`);
  });
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
