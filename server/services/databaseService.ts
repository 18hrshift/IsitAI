import fs from 'fs/promises';
import path from 'path';
import type { ImagePair } from '../../shared/types';

export class DatabaseService {
  private readonly dataDir: string;
  private readonly imagesDir: string;
  private readonly manifestPath: string;

  constructor() {
    this.dataDir = path.join(process.cwd(), 'server', 'data', 'dataset');
    this.imagesDir = path.join(this.dataDir, 'images');
    this.manifestPath = path.join(this.dataDir, 'manifest.json');
  }

  async initialize(): Promise<void> {
    await fs.mkdir(this.imagesDir, { recursive: true });
    try {
      await fs.access(this.manifestPath);
    } catch {
      await fs.writeFile(this.manifestPath, JSON.stringify([]));
    }
  }

  async loadManifest(): Promise<ImagePair[]> {
    try {
      const data = await fs.readFile(this.manifestPath, 'utf8');
      return JSON.parse(data) as ImagePair[];
    } catch (err) {
      console.error('[database] Failed to load manifest:', err);
      return [];
    }
  }

  async saveManifest(pairs: ImagePair[]): Promise<void> {
    await fs.writeFile(this.manifestPath, JSON.stringify(pairs, null, 2));
  }

  /**
   * Takes a raw pair where realImageUrl is HTTP and aiImageUrl is data:image/jpeg;base64,...
   * Downloads/Decodes both to the dataset directory and returns a new pair pointing to local routes.
   */
  async ingestPair(rawPair: ImagePair): Promise<ImagePair> {
    const realSavePath = path.join(this.imagesDir, `${rawPair.id}_real.jpg`);
    const aiSavePath = path.join(this.imagesDir, `${rawPair.id}_ai.jpg`);

    try {
      // 1. Download Real Image from URL
      const realRes = await fetch(rawPair.realImageUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!realRes.ok) throw new Error(`Failed to fetch real image: ${realRes.status}`);
      const realBuffer = Buffer.from(await realRes.arrayBuffer());
      await fs.writeFile(realSavePath, realBuffer);

      // 2. Decode AI Image from Base64
      let aiBuffer: Buffer;
      if (rawPair.aiImageUrl.startsWith('data:')) {
        const base64Data = rawPair.aiImageUrl.replace(/^data:image\/\w+;base64,/, '');
        aiBuffer = Buffer.from(base64Data, 'base64');
      } else {
        // Fallback if Replicate URL was used instead of HF base64
        const aiRes = await fetch(rawPair.aiImageUrl);
        if (!aiRes.ok) throw new Error(`Failed to fetch ai image: ${aiRes.status}`);
        aiBuffer = Buffer.from(await aiRes.arrayBuffer());
      }
      await fs.writeFile(aiSavePath, aiBuffer);

      // 3. Return rewritten pair resolving to proxy-local URLs
      return {
        ...rawPair,
        realImageUrl: `/api/images/local/${rawPair.id}_real.jpg`,
        aiImageUrl: `/api/images/local/${rawPair.id}_ai.jpg`,
      };
    } catch (err) {
      console.error(`[database] Failed to ingest pair ${rawPair.id}:`, err);
      throw err;
    }
  }
}
