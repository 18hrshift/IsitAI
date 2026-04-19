import 'dotenv/config';
import path from 'path';
import express from 'express';
import cors from 'cors';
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
import sessionRouter from './routes/session';

async function main() {
  const env = validateEnv();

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
  app.use(cors());
  app.use(express.json());

  app.use('/api/images', createImageRouter(pool));
  app.use('/api/admin', createAdminRouter(pool));
  app.use('/api/session', sessionRouter);

  if (process.env.NODE_ENV === 'production') {
    const clientDist = path.join(process.cwd(), 'dist', 'client');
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
