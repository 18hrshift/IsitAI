import type { ImagePair, ImageCategory, Difficulty } from '../../shared/types';
import type { PairProvider, GenerationOptions } from './imageProvider';
import type { PixabayProvider } from './pixabayProvider';
import sharp from 'sharp';

// Denoise strength per difficulty.
// hard   = 0.20  barely touched — very hard to spot
// medium = 0.45  subtle AI processing
// easy   = 0.60  noticeable AI transformation, easiest to spot
const DENOISE_BY_DIFFICULTY: Record<Difficulty, number> = {
  hard: 0.20,
  medium: 0.45,
  easy: 0.60,
};

const SUBJECTS_BY_CATEGORY: Record<ImageCategory, string[]> = {
  landscape: [
    'mountain landscape at golden hour, dramatic clouds',
    'beautiful beach at sunset, crashing waves',
    'drone view of a winding road through autumn colored mountains',
    'misty waterfall deep in a green jungle',
  ],
  portrait: [
    'portrait of a young adult, natural studio lighting, sharp focus on eyes',
    'close-up portrait of an elderly person smiling, wrinkles, natural light',
    'candid street portrait of a musician playing guitar',
  ],
  architecture: [
    'futuristic glass architecture, geometric patterns, reflecting sunlight',
    'brutalist concrete building exterior against a clear blue sky',
    'modern minimalist interior, sunlight through large windows',
    'classic stone cathedral facade, gothic arches',
  ],
  nature: [
    'forest floor, morning dew on leaves, macro photography, soft bokeh',
    'field of wildflowers under dramatic storm clouds',
    'close-up of moss on a wet rock, macro lens',
  ],
  food: [
    'gourmet pasta dish on a rustic wood table, studio lighting',
    'fresh artisan burger with melting cheese, food photography',
    'overhead flat lay of a colorful breakfast spread',
  ],
  animals: [
    'wild elephant in natural grassy habitat, golden hour lighting',
    'close up of a colorful bird perched on a branch in a rainforest',
    'wolf standing in a snowy forest, dramatic lighting',
  ],
  urban: [
    'urban street photography, wet pavement reflecting neon lights, cinematic',
    'busy city intersection during rush hour, yellow taxis, motion blur',
    'classic vintage car parked on a cobblestone street, soft afternoon light',
  ],
  sports: [
    'athlete sprinting on a track, motion blur, stadium crowd',
    'basketball player mid-air slam dunk, dramatic arena lighting',
    'cyclist racing through mountain roads, action shot',
    'surfer riding a massive wave, water spray',
  ],
  travel: [
    'iconic ancient temple ruins at sunrise, tourists in the distance',
    'narrow colorful alleyway in a Mediterranean village',
    'famous suspension bridge in morning fog',
    'bustling open-air market in a foreign city, vibrant colors',
  ],
  street: [
    'candid photo of people crossing a busy intersection in the rain',
    'elderly man sitting outside a cafe reading a newspaper',
    'children playing in a narrow alley, natural light',
    'street vendor selling food from a cart, urban setting',
  ],
  weather: [
    'dramatic lightning strike over a city skyline at night',
    'thick morning fog rolling through a forest valley',
    'massive storm clouds building over flat farmland',
    'heavy snow falling on an empty city street at night',
  ],
  underwater: [
    'scuba diver exploring a vibrant coral reef, tropical fish',
    'whale shark swimming through open blue ocean',
    'sea turtle gliding over a sandy ocean floor, sunlight filtering down',
    'colorful reef fish schooling around a coral formation',
  ],
  aerial: [
    'aerial view of a winding river through dense jungle',
    'drone shot of a coastal city at golden hour',
    'bird\'s eye view of farmland patchwork, geometric fields',
    'overhead view of a crowded beach with colorful umbrellas',
  ],
  night: [
    'city skyline reflected in a river at night, long exposure',
    'milky way arching over a dark desert landscape',
    'neon signs and street lights on a rainy urban street at night',
    'campfire in a dark forest, stars visible overhead',
  ],
  fashion: [
    'editorial fashion portrait, model in high-end clothing, studio lighting',
    'candid street fashion photo, stylish outfit, urban background',
    'close-up of designer shoes on a marble floor',
    'fashion model walking a runway, dramatic lighting, crowd blurred',
  ],
  macro: [
    'extreme close-up of a honeybee on a flower, sharp detail',
    'macro shot of water droplets on a spiderweb at dawn',
    'close-up of a human eye, iris detail, catchlight',
    'macro photograph of a snowflake crystal on a dark surface',
  ],
};

const ALL_CATEGORIES = Object.keys(SUBJECTS_BY_CATEGORY) as ImageCategory[];

interface ComfyPromptResponse {
  prompt_id: string;
}

interface ComfyHistoryOutput {
  images: Array<{ filename: string; subfolder: string; type: string }>;
}

interface ComfyHistoryEntry {
  outputs: Record<string, ComfyHistoryOutput>;
  status: { completed: boolean };
}

export interface ComfyPairMeta {
  provider: 'comfyui';
  model: string;
  denoise: number;
  prompt: string;
}

export class ComfyUIProvider implements PairProvider {
  readonly name = 'ComfyUI';

  constructor(
    private comfyUrl: string,
    private modelCheckpoint: string,
    private pixabayProvider: PixabayProvider,
    private targetWidth: number = 1024,
    private targetHeight: number = 1024,
  ) {}

  isAvailable(): boolean {
    return this.comfyUrl.length > 0 && this.modelCheckpoint.length > 0;
  }

  async getPairs(count: number, options: GenerationOptions = {}): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];

    for (let i = 0; i < count; i++) {
      const category = options.category ?? ALL_CATEGORIES[Math.floor(Math.random() * ALL_CATEGORIES.length)];
      const difficulty = options.difficulty ?? this.assignDifficulty(i, count);

      const prompts = SUBJECTS_BY_CATEGORY[category];
      const prompt = prompts[Math.floor(Math.random() * prompts.length)];

      try {
        const pair = await this.buildPair(prompt, category, difficulty, i);
        pairs.push(pair);
      } catch (err) {
        console.warn(`[comfyui] Skipping pair ${i} (${difficulty}/${category}):`, (err as Error).message);
      }
    }

    return pairs;
  }

  private async buildPair(
    prompt: string,
    category: ImageCategory,
    difficulty: Difficulty,
    index: number,
  ): Promise<ImagePair> {
    const { url: realUrl, meta } = await this.pixabayProvider.fetchRealPhoto(category);

    const realRes = await fetch(realUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!realRes.ok) throw new Error(`Failed to fetch real image: ${realRes.status}`);
    const realRaw = Buffer.from(await realRes.arrayBuffer());

    const realResized = await sharp(realRaw)
      .resize(this.targetWidth, this.targetHeight, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 92 })
      .toBuffer();

    const denoise = DENOISE_BY_DIFFICULTY[difficulty];
    const aiBuffer = await this.runImg2Img(realResized, prompt, denoise, difficulty);

    const realBase64 = `data:image/jpeg;base64,${realResized.toString('base64')}`;
    const aiBase64 = `data:image/jpeg;base64,${aiBuffer.toString('base64')}`;

    const aiMeta: ComfyPairMeta = {
      provider: 'comfyui',
      model: this.modelCheckpoint,
      denoise,
      prompt,
    };

    return {
      id: `comfy-${Date.now()}-${index}`,
      realImageUrl: realBase64,
      aiImageUrl: aiBase64,
      category,
      difficulty,
      isAiActuallyGenerated: true,
      pixabayMeta: meta,
      aiMeta,
    };
  }

  /**
   * Re-run img2img on a stored real photo with a fresh seed (used when a pair fails tell review).
   * Each attempt pushes denoise up a little so the model has room to leave a visible tell.
   */
  async regenerateAi(
    realBuffer: Buffer,
    prompt: string,
    difficulty: Difficulty,
    attempt: number,
  ): Promise<{ image: Buffer; denoise: number }> {
    const denoise = Math.round((DENOISE_BY_DIFFICULTY[difficulty] + 0.05 * attempt) * 100) / 100;
    return { image: await this.runImg2Img(realBuffer, prompt, denoise, difficulty), denoise };
  }

  /**
   * Redraw only the masked part of an image (white = redraw, soft edges blend). Pixels outside the
   * mask are copied back unchanged, so the rest of the image is untouched.
   */
  async inpaint(imageBuffer: Buffer, maskPng: Buffer, prompt: string, denoise: number): Promise<Buffer> {
    const imageName = await this.uploadImage(imageBuffer);
    const maskName = await this.uploadImage(maskPng, 'png');
    const workflow = this.buildWorkflow(imageName, prompt, denoise, prompt ? 'medium' : 'hard') as Record<
      string,
      { class_type: string; inputs: Record<string, unknown> }
    >;
    workflow['20'] = { class_type: 'LoadImageMask', inputs: { image: maskName, channel: 'red', upload: 'image' } };
    workflow['21'] = { class_type: 'SetLatentNoiseMask', inputs: { samples: ['8', 0], mask: ['20', 0] } };
    workflow['22'] = {
      class_type: 'ImageCompositeMasked',
      inputs: { destination: ['7', 0], source: ['15', 0], x: 0, y: 0, resize_source: false, mask: ['20', 0] },
    };
    workflow['12'].inputs.latent_image = ['21', 0];
    workflow['16'].inputs.images = ['22', 0];
    const promptId = await this.queuePrompt(workflow);
    return this.downloadOutput(await this.waitForOutput(promptId));
  }

  private async runImg2Img(imageBuffer: Buffer, prompt: string, denoise: number, difficulty: Difficulty): Promise<Buffer> {
    const uploadedFilename = await this.uploadImage(imageBuffer);
    const workflow = this.buildWorkflow(uploadedFilename, prompt, denoise, difficulty);
    const promptId = await this.queuePrompt(workflow);
    const outputFilename = await this.waitForOutput(promptId);
    return this.downloadOutput(outputFilename);
  }

  private async uploadImage(buffer: Buffer, ext: 'jpg' | 'png' = 'jpg'): Promise<string> {
    const formData = new FormData();
    const blob = new Blob([new Uint8Array(buffer)], { type: ext === 'png' ? 'image/png' : 'image/jpeg' });
    formData.append('image', blob, `input_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${ext}`);
    formData.append('overwrite', 'true');

    const res = await fetch(`${this.comfyUrl}/upload/image`, {
      method: 'POST',
      body: formData,
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`ComfyUI upload failed: ${res.status} ${text}`);
    }

    const data = (await res.json()) as { name: string };
    return data.name;
  }

  private buildWorkflow(imageFilename: string, prompt: string, denoise: number, difficulty: Difficulty): Record<string, unknown> {
    const seed = Math.floor(Math.random() * 2 ** 32);

    // Flux img2img workflow: UNETLoader + dual CLIP (clip_l + t5xxl) + VAELoader + img2img sampler
    return {
      '1': {
        class_type: 'UNETLoader',
        inputs: { unet_name: this.modelCheckpoint, weight_dtype: 'fp8_e4m3fn' },
      },
      '2': {
        class_type: 'CLIPLoader',
        inputs: { clip_name: 'clip_l.safetensors', type: 'flux' },
      },
      '3': {
        class_type: 'CLIPLoader',
        inputs: { clip_name: 't5xxl_fp8_e4m3fn.safetensors', type: 'flux' },
      },
      '4': {
        class_type: 'DualCLIPLoader',
        inputs: {
          clip_name1: 'clip_l.safetensors',
          clip_name2: 't5xxl_fp8_e4m3fn.safetensors',
          type: 'flux',
        },
      },
      '5': {
        class_type: 'CLIPTextEncode',
        inputs: {
          clip: ['4', 0],
          text: difficulty === 'hard' ? '' : `${prompt}, photorealistic, high quality photograph, sharp focus`,
        },
      },
      '6': {
        class_type: 'VAELoader',
        inputs: { vae_name: 'ae.safetensors' },
      },
      '7': {
        class_type: 'LoadImage',
        inputs: { image: imageFilename, upload: 'image' },
      },
      '8': {
        class_type: 'VAEEncode',
        inputs: { pixels: ['7', 0], vae: ['6', 0] },
      },
      '9': {
        class_type: 'ModelSamplingFlux',
        inputs: {
          model: ['1', 0],
          max_shift: 1.15,
          base_shift: 0.5,
          width: this.targetWidth,
          height: this.targetHeight,
        },
      },
      '10': {
        class_type: 'KSamplerSelect',
        inputs: { sampler_name: 'euler' },
      },
      '11': {
        class_type: 'BasicScheduler',
        inputs: {
          model: ['9', 0],
          scheduler: 'simple',
          steps: 20,
          denoise,
        },
      },
      '12': {
        class_type: 'SamplerCustomAdvanced',
        inputs: {
          noise: ['13', 0],
          guider: ['14', 0],
          sampler: ['10', 0],
          sigmas: ['11', 0],
          latent_image: ['8', 0],
        },
      },
      '13': {
        class_type: 'RandomNoise',
        inputs: { noise_seed: seed },
      },
      '14': {
        class_type: 'BasicGuider',
        inputs: { model: ['9', 0], conditioning: ['5', 0] },
      },
      '15': {
        class_type: 'VAEDecode',
        inputs: { samples: ['12', 0], vae: ['6', 0] },
      },
      '16': {
        class_type: 'SaveImage',
        inputs: { filename_prefix: 'isitai', images: ['15', 0] },
      },
    };
  }

  private async queuePrompt(workflow: Record<string, unknown>): Promise<string> {
    const res = await fetch(`${this.comfyUrl}/prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: workflow }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`ComfyUI queue failed: ${res.status} ${text}`);
    }

    const data = (await res.json()) as ComfyPromptResponse;
    return data.prompt_id;
  }

  private async waitForOutput(promptId: string, timeoutMs = 120_000): Promise<string> {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));

      const res = await fetch(`${this.comfyUrl}/history/${promptId}`);
      if (!res.ok) continue;

      const history = (await res.json()) as Record<string, ComfyHistoryEntry>;
      const entry = history[promptId];

      if (entry?.status?.completed) {
        const output = entry.outputs['16'] ?? entry.outputs['8'];
        if (output?.images?.[0]) return output.images[0].filename;
        throw new Error('[comfyui] Completed but no output image found');
      }
    }

    throw new Error(`[comfyui] Timed out waiting for prompt ${promptId}`);
  }

  private async downloadOutput(filename: string): Promise<Buffer> {
    const params = new URLSearchParams({ filename, type: 'output' });
    const res = await fetch(`${this.comfyUrl}/view?${params}`);

    if (!res.ok) throw new Error(`ComfyUI download failed: ${res.status} ${res.statusText}`);

    return Buffer.from(await res.arrayBuffer());
  }

  private assignDifficulty(index: number, total: number): Difficulty {
    const ratio = index / total;
    if (ratio < 0.33) return 'easy';
    if (ratio < 0.66) return 'medium';
    return 'hard';
  }
}
