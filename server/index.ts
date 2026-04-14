import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { validateEnv } from './lib/envValidator';
import { ImagePool } from './services/imagePool';

import { PixabayProvider } from './providers/pixabayProvider';
import { HuggingFaceProvider } from './providers/huggingFaceProvider';
import { StaticFallbackProvider } from './providers/staticFallback';
import { ReplicateProvider } from './providers/replicateProvider';
import type { PairProvider } from './providers/imageProvider';
import { createImageRouter } from './routes/images';
import sessionRouter from './routes/session';

async function main() {
  const env = validateEnv();

  let realPixabayProvider: PixabayProvider | undefined;
  if (env.realProvider === 'pixabay') {
    realPixabayProvider = new PixabayProvider(env.pixabayApiKey);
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
    case 'static':
      provider = new StaticFallbackProvider();
      break;
    default:
      // Fallback if somehow using pixabay as the main pair provider (dev testing)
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
  app.use('/api/session', sessionRouter);

  app.listen(env.port, () => {
    console.log(`[server] Listening on http://localhost:${env.port}`);
  });
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
