import type { ImagePair, ImageCategory, Difficulty } from '../../shared/types';
import type { PairProvider, GenerationOptions } from './imageProvider';
import { PixabayProvider } from './pixabayProvider';

const SUBJECTS: Array<{ prompt: string; category: ImageCategory }> = [
  { prompt: 'mountain landscape at golden hour, dramatic clouds, snow-capped peaks', category: 'landscape' },
  { prompt: 'portrait of a young adult, natural studio lighting, sharp focus on eyes', category: 'portrait' },
  { prompt: 'futuristic glass architecture, geometric patterns, reflecting sunlight', category: 'architecture' },
  { prompt: 'forest floor, morning dew on leaves, macro photography, soft bokeh', category: 'nature' },
  { prompt: 'gourmet pasta dish on a rustic wood table, studio lighting, macro lens', category: 'food' },
  { prompt: 'wild elephant in natural grassy habitat, golden hour lighting', category: 'animals' },
  { prompt: 'urban street photography, wet pavement reflecting neon lights, cinematic', category: 'urban' },
  { prompt: 'close-up portrait of an elderly person smiling, wrinkles, natural light', category: 'portrait' },
  { prompt: 'beautiful beach landscape at sunset, crashing waves, dynamic coastal lighting', category: 'landscape' },
  { prompt: 'brutalist concrete building exterior against a clear blue sky', category: 'architecture' },
  { prompt: 'close up of a colorful bird perched on a branch in a rainforest', category: 'animals' },
  { prompt: 'a fresh artisan burger with melting cheese, food photography', category: 'food' },
  { prompt: 'busy city intersection during rush hour, yellow taxis, motion blur', category: 'urban' },
  { prompt: 'misty waterfall deep in a green jungle, long exposure water effect', category: 'nature' },
  { prompt: 'classic vintage car parked on a cobblestone street, soft afternoon light', category: 'urban' },
  { prompt: 'candid street portrait of a musician playing guitar', category: 'portrait' },
  { prompt: 'drone view of a winding road through autumn colored mountains', category: 'landscape' },
  { prompt: 'modern minimalist kitchen interior, sunlight through large windows', category: 'architecture' },
];

export class HuggingFaceProvider implements PairProvider {
  readonly name = 'HuggingFace';

  private readonly modelEndpoint =
    'https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell';

  constructor(
    private token: string,
    private pixabayProvider: PixabayProvider,
  ) {}

  isAvailable(): boolean {
    return this.token.length > 0;
  }

  async getPairs(count: number, options: GenerationOptions = {}): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];

    for (let i = 0; i < count; i++) {
      let subject = SUBJECTS[i % SUBJECTS.length];
      if (options.category) subject = { ...subject, category: options.category };
      const difficulty = options.difficulty ?? this.assignDifficulty(i, count);
      try {
        const pair = await this.buildPair(subject, difficulty, i);
        pairs.push(pair);
      } catch (err) {
        console.warn(`[huggingface] Skipping pair ${i} (${difficulty}):`, (err as Error).message);
      }
    }

    return pairs;
  }

  private async buildPair(
    subject: (typeof SUBJECTS)[number],
    difficulty: Difficulty,
    index: number,
  ): Promise<ImagePair> {
    const { url: realUrl, meta } = await this.pixabayProvider.fetchRealPhoto(subject.category);

    let styleSuffix = '';
    if (difficulty === 'easy') {
      styleSuffix = ', amateur smartphone photography, slightly blurry, natural unedited photo';
    } else if (difficulty === 'medium') {
      styleSuffix = ', photorealistic, high quality DSLR photo, perfectly focused';
    } else {
       // FLUX SDK doesn't natively do pure img2img easily via the free serverless API
       // so for hard mode, we just give it an extremely photorealistic prompt
      styleSuffix = ', hyperrealistic photograph, 8k, photorealistic skin texture, sharp focus, professional DSLR, natural lighting';
    }

    const fullPrompt = `${subject.prompt}${styleSuffix}`;

    const rawBlob = await this.generateImage(fullPrompt);
    
    // We get a raw binary blob back. Convert to base64 so we can serve it directly 
    // to the UI without needing to host it.
    const buffer = await rawBlob.arrayBuffer();
    const base64 = Buffer.from(buffer).toString('base64');
    const aiUrl = `data:image/jpeg;base64,${base64}`;

    return {
      id: `hf-${Date.now()}-${index}`,
      realImageUrl: realUrl,
      aiImageUrl: aiUrl,
      category: subject.category,
      difficulty,
      isAiActuallyGenerated: true,
      pixabayMeta: meta,
    };
  }

  private async generateImage(prompt: string): Promise<Blob> {
    const response = await fetch(this.modelEndpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ inputs: prompt }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HF API error ${response.status}: ${errorText}`);
    }

    return response.blob();
  }

  private assignDifficulty(index: number, total: number): Difficulty {
    const ratio = index / total;
    if (ratio < 0.33) return 'easy';
    if (ratio < 0.66) return 'medium';
    return 'hard';
  }
}
