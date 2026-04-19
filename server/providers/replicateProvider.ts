import type { ImagePair, ImageCategory, Difficulty } from '../../shared/types';
import type { PairProvider, GenerationOptions } from './imageProvider';
import { PixabayProvider } from './pixabayProvider';

interface Prediction {
  id: string;
  status: 'starting' | 'processing' | 'succeeded' | 'failed' | 'canceled';
  output?: string[];
  error?: string;
}

// ---------------------------------------------------------------------------
// Generation profiles — one per difficulty tier
// ---------------------------------------------------------------------------

interface GenerationProfile {
  /** Extra prompt words appended to the category prompt */
  promptSuffix: string;
  /** Prepended to the negative prompt */
  negativePrefix: string;
  /** Inference steps — more = sharper & more photorealistic */
  steps: number;
  /** Guidance scale — higher = closer to the prompt, more "rendered" look */
  guidanceScale: number;
  /**
   * img2img strength (0–1).  Only meaningful when a source `image` is
   * provided.  1.0 = ignore source completely; 0.0 = copy source exactly.
   * Set to null to skip img2img entirely and do text-to-image.
   */
  promptStrength: number | null;
}

const PROFILES: Record<Difficulty, GenerationProfile> = {
  /**
   * EASY — The AI doesn't even try to hide itself.
   * Low step count leaves visible noise & anatomy errors.
   * Stylised prompt words push it away from photorealism.
   */
  easy: {
    promptSuffix: 'digital painting, artistic illustration, stylized, vibrant colors, painterly brushstrokes',
    negativePrefix: 'photorealistic, hyperrealistic, sharp, professional photograph,',
    steps: 15,
    guidanceScale: 5.0,
    promptStrength: null, // text-to-image only
  },

  /**
   * MEDIUM — Competent photorealism but with subtle tells.
   * Standard SDXL quality; the prompt alone won't perfectly match the scene.
   */
  medium: {
    promptSuffix: 'photorealistic, high quality, detailed, DSLR photograph',
    negativePrefix: 'cartoon, painting, illustration, blurry, low quality,',
    steps: 30,
    guidanceScale: 7.5,
    promptStrength: null, // text-to-image only
  },

  /**
   * HARD — The AI actively tries to clone the real photo via img2img.
   * High step count + high guidance + moderate prompt_strength means SDXL
   * uses the real photo's composition as a starting point, producing an
   * image that looks very close but still has the subtle AI fingerprints.
   */
  hard: {
    promptSuffix: 'hyperrealistic photograph, 8k, photorealistic skin texture, sharp focus, professional DSLR, natural lighting',
    negativePrefix: 'cartoon, painting, illustration, blurry, watermark, worst quality,',
    steps: 50,
    guidanceScale: 12.0,
    // 0.6 = keeps ~40% of the source structure while letting SDXL repaint the rest
    promptStrength: 0.6,
  },
};

// ---------------------------------------------------------------------------
// Category prompts — the seeds SDXL builds from
// ---------------------------------------------------------------------------

const SUBJECTS: Array<{ prompt: string; negativePrompt: string; category: ImageCategory }> = [
  {
    prompt: 'mountain landscape at golden hour, dramatic clouds',
    negativePrompt: 'people, text, logo',
    category: 'landscape',
  },
  {
    prompt: 'portrait of a person, natural studio lighting, sharp focus',
    negativePrompt: 'text, logo, watermark, multiple people',
    category: 'portrait',
  },
  {
    prompt: 'futuristic architecture, glass and steel, dramatic lighting, architectural photography',
    negativePrompt: 'sketch, people, text',
    category: 'architecture',
  },
  {
    prompt: 'forest floor, morning dew, macro photography, bokeh',
    negativePrompt: 'people, text, buildings',
    category: 'nature',
  },
  {
    prompt: 'gourmet dish, food photography, studio lighting, macro lens',
    negativePrompt: 'people, text, logo',
    category: 'food',
  },
  {
    prompt: 'wildlife animal in natural habitat, golden hour lighting',
    negativePrompt: 'text, logo, people, captivity',
    category: 'animals',
  },
  {
    prompt: 'urban street photography, rain reflections, neon lights, cinematic',
    negativePrompt: 'text, logo, watermark',
    category: 'urban',
  },
  {
    prompt: 'abstract liquid art, iridescent colors, macro, studio lighting',
    negativePrompt: 'people, text, logo, landscape',
    category: 'macro',
  },
];

const POLL_INTERVAL_MS = 1500;
const MAX_POLL_ATTEMPTS = 40; // ~60 seconds

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

export class ReplicateProvider implements PairProvider {
  readonly name = 'Replicate';

  private readonly baseUrl = 'https://api.replicate.com/v1';

  // SDXL — supports both text-to-image and image-to-image
  private readonly modelVersion =
    '7762fd07cf82c948538e41f63f77d685e02b063e37e496e96eefd46c929f9bdc';

  constructor(
    private apiKey: string,
    private pixabayProvider: PixabayProvider,
  ) {}

  isAvailable(): boolean {
    return this.apiKey.length > 0;
  }

  async getPairs(count: number, options: GenerationOptions = {}): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];

    const tasks = Array.from({ length: count }, (_, i) => {
      let subject = SUBJECTS[i % SUBJECTS.length];
      if (options.category) subject = { ...subject, category: options.category };
      const difficulty = options.difficulty ?? this.assignDifficulty(i, count);
      return this.buildPair(subject, difficulty, i).catch((err) => {
        console.warn(`[replicate] Skipping pair ${i} (${difficulty}):`, (err as Error).message);
        return null;
      });
    });

    const results = await Promise.all(tasks);

    for (const result of results) {
      if (result) pairs.push(result);
    }

    return pairs;
  }

  private async buildPair(
    subject: (typeof SUBJECTS)[number],
    difficulty: Difficulty,
    index: number,
  ): Promise<ImagePair> {
    const profile = PROFILES[difficulty];

    // Always fetch the real photo first — hard mode needs the URL as img2img input.
    const realUrl = await this.pixabayProvider.fetchRealPhotoUrl(subject.category);

    const sourceImageUrl = profile.promptStrength !== null ? realUrl : undefined;

    const fullPrompt = `${subject.prompt}, ${profile.promptSuffix}`;
    const fullNegative = `${profile.negativePrefix} ${subject.negativePrompt}`;

    const aiUrl = await this.generateImage({
      prompt: fullPrompt,
      negativePrompt: fullNegative,
      steps: profile.steps,
      guidanceScale: profile.guidanceScale,
      promptStrength: profile.promptStrength ?? undefined,
      sourceImageUrl,
    });

    return {
      id: `replicate-${Date.now()}-${index}`,
      realImageUrl: realUrl,
      aiImageUrl: aiUrl,
      category: subject.category,
      difficulty,
      isAiActuallyGenerated: true,
    };
  }

  // ---------------------------------------------------------------------------
  // Image generation
  // ---------------------------------------------------------------------------

  private async generateImage(opts: {
    prompt: string;
    negativePrompt: string;
    steps: number;
    guidanceScale: number;
    promptStrength?: number;
    sourceImageUrl?: string;
  }): Promise<string> {
    const prediction = await this.createPrediction(opts);
    return this.pollUntilDone(prediction.id);
  }

  private async createPrediction(opts: {
    prompt: string;
    negativePrompt: string;
    steps: number;
    guidanceScale: number;
    promptStrength?: number;
    sourceImageUrl?: string;
  }): Promise<Prediction> {
    const input: Record<string, unknown> = {
      prompt: opts.prompt,
      negative_prompt: opts.negativePrompt,
      width: 1024,
      height: 768,
      num_inference_steps: opts.steps,
      guidance_scale: opts.guidanceScale,
    };

    // img2img — only when a source image + strength are both provided
    if (opts.sourceImageUrl && opts.promptStrength !== undefined) {
      input.image = opts.sourceImageUrl;
      input.prompt_strength = opts.promptStrength;
    }

    const res = await fetch(`${this.baseUrl}/predictions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Token ${this.apiKey}`,
      },
      body: JSON.stringify({
        version: this.modelVersion,
        input,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Replicate API error ${res.status}: ${body}`);
    }

    return res.json() as Promise<Prediction>;
  }

  private async pollUntilDone(id: string): Promise<string> {
    for (let attempt = 0; attempt < MAX_POLL_ATTEMPTS; attempt++) {
      await sleep(POLL_INTERVAL_MS);

      const res = await fetch(`${this.baseUrl}/predictions/${id}`, {
        headers: { Authorization: `Token ${this.apiKey}` },
      });

      if (!res.ok) throw new Error(`Poll failed: ${res.status}`);

      const prediction = (await res.json()) as Prediction;

      if (prediction.status === 'succeeded') {
        const output = prediction.output;
        if (!output || output.length === 0) {
          throw new Error('Prediction succeeded but returned no output');
        }
        return output[0];
      }

      if (prediction.status === 'failed' || prediction.status === 'canceled') {
        throw new Error(`Prediction ${prediction.status}: ${prediction.error ?? 'unknown'}`);
      }
    }

    throw new Error(`Prediction timed out after ${MAX_POLL_ATTEMPTS} polls`);
  }

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  private assignDifficulty(index: number, total: number): Difficulty {
    const ratio = index / total;
    if (ratio < 0.33) return 'easy';
    if (ratio < 0.66) return 'medium';
    return 'hard';
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
