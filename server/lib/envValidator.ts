export type RealImageProviderName = 'pixabay' | 'static';
export type AiImageProviderName = 'huggingface' | 'replicate' | 'comfyui' | 'static';

interface EnvConfig {
  pixabayApiKey: string;
  replicateApiKey: string;
  huggingFaceToken: string;
  comfyuiUrl: string;
  comfyuiModel: string;
  realProvider: RealImageProviderName;
  aiProvider: AiImageProviderName;
  port: number;
  imagePoolSize: number;
  datasetTargetSize: number;
  generationBatchSize: number;
  generationCooldownMs: number;
}

export function validateEnv(): EnvConfig {
  const realProvider = resolveRealProvider();
  const aiProvider = resolveAiProvider();

  if (realProvider === 'pixabay' && !process.env.PIXABAY_API_KEY) {
    fatal(
      'PIXABAY_API_KEY is required when REAL_IMAGE_PROVIDER=pixabay.\n' +
        '\n' +
        '  Get a free key at https://pixabay.com/api/docs/',
    );
  }

  if (aiProvider === 'huggingface') {
    if (!process.env.HF_TOKEN) {
      fatal(
        'HF_TOKEN is required when AI_IMAGE_PROVIDER=huggingface.\n' +
          '\n' +
          '  Get a token at https://huggingface.co/settings/tokens',
      );
    }
  }

  if (aiProvider === 'replicate') {
    if (!process.env.REPLICATE_API_KEY) {
      fatal(
        'REPLICATE_API_KEY is required when AI_IMAGE_PROVIDER=replicate.\n' +
          '\n' +
          '  Get a key at https://replicate.com/account/api-tokens',
      );
    }
  }

  if (aiProvider === 'comfyui') {
    if (!process.env.COMFYUI_MODEL) {
      fatal(
        'COMFYUI_MODEL is required when AI_IMAGE_PROVIDER=comfyui.\n' +
          '\n' +
          '  Set it to the checkpoint filename in your ComfyUI models/checkpoints folder,\n' +
          '  e.g. COMFYUI_MODEL=v1-5-pruned-emaonly.safetensors',
      );
    }
  }

  const port = parseInt(process.env.PORT || '3001', 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    fatal('PORT must be a valid port number (1–65535)');
  }

  const imagePoolSize = parseInt(process.env.IMAGE_POOL_SIZE || '20', 10);
  if (isNaN(imagePoolSize) || imagePoolSize < 1) {
    fatal('IMAGE_POOL_SIZE must be a positive integer');
  }

  const datasetTargetSize = parseInt(process.env.DATASET_TARGET_SIZE || '200', 10);
  if (isNaN(datasetTargetSize) || datasetTargetSize < 1) {
    fatal('DATASET_TARGET_SIZE must be a positive integer');
  }

  const generationBatchSize = parseInt(process.env.GENERATION_BATCH_SIZE || '20', 10);
  if (isNaN(generationBatchSize) || generationBatchSize < 1) {
    fatal('GENERATION_BATCH_SIZE must be a positive integer');
  }

  // How long to wait between generation batches (default 30s — avoids hammering HF/Replicate)
  const generationCooldownMs = parseInt(process.env.GENERATION_COOLDOWN_MS || '30000', 10);
  if (isNaN(generationCooldownMs) || generationCooldownMs < 0) {
    fatal('GENERATION_COOLDOWN_MS must be a non-negative integer');
  }

  return {
    pixabayApiKey: process.env.PIXABAY_API_KEY || '',
    replicateApiKey: process.env.REPLICATE_API_KEY || '',
    huggingFaceToken: process.env.HF_TOKEN || '',
    comfyuiUrl: process.env.COMFYUI_URL || 'http://localhost:8188',
    comfyuiModel: process.env.COMFYUI_MODEL || '',
    realProvider,
    aiProvider,
    port,
    imagePoolSize,
    datasetTargetSize,
    generationBatchSize,
    generationCooldownMs,
  };
}

function resolveRealProvider(): RealImageProviderName {
  if (process.env.USE_STATIC_FALLBACK === 'true') return 'static';

  const raw = process.env.REAL_IMAGE_PROVIDER?.toLowerCase();
  if (!raw) return 'pixabay';
  if (raw === 'pixabay' || raw === 'static') return raw as RealImageProviderName;

  fatal(
    `REAL_IMAGE_PROVIDER="${process.env.REAL_IMAGE_PROVIDER}" is not valid.\n` +
      '  Valid values: pixabay | static',
  );
}

function resolveAiProvider(): AiImageProviderName {
  if (process.env.USE_STATIC_FALLBACK === 'true') return 'static';

  const raw = process.env.AI_IMAGE_PROVIDER?.toLowerCase();
  // Default to huggingface so users don't have to explicitly set it if they just enter a token
  if (!raw) return 'huggingface';
  if (raw === 'replicate' || raw === 'huggingface' || raw === 'comfyui' || raw === 'static') return raw as AiImageProviderName;

  fatal(
    `AI_IMAGE_PROVIDER="${process.env.AI_IMAGE_PROVIDER}" is not valid.\n` +
      '  Valid values: huggingface | replicate | comfyui | static',
  );
}

function fatal(message: string): never {
  console.error(
    '\n' +
      '='.repeat(60) +
      '\n' +
      '  CONFIGURATION ERROR\n' +
      '\n' +
      '  ' +
      message.replace(/\n/g, '\n  ') +
      '\n' +
      '='.repeat(60) +
      '\n',
  );
  process.exit(1);
}
