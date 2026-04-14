import type { ImagePair } from '../../shared/types';
import type { PairProvider } from '../providers/imageProvider';
import { PairBuilder } from './pairBuilder';
import { PairCache } from './pairCache';
import { DatabaseService } from './databaseService';
import { StaticFallbackProvider } from '../providers/staticFallback';

interface ImagePoolConfig {
  poolSize: number;
  datasetTargetSize: number;
  generationBatchSize: number;
  generationCooldownMs: number;
}

export class ImagePool {
  private pairBuilder: PairBuilder;
  private cache: PairCache;
  private fallback: StaticFallbackProvider;
  private db: DatabaseService;
  private servedIds = new Set<string>();
  private isGenerating = false;
  private config: ImagePoolConfig;

  constructor(provider: PairProvider, config: ImagePoolConfig) {
    this.pairBuilder = new PairBuilder(provider);
    this.cache = new PairCache(config.datasetTargetSize * 2);
    this.fallback = new StaticFallbackProvider();
    this.db = new DatabaseService();
    this.config = config;
  }

  async initialize(): Promise<void> {
    await this.db.initialize();
    const savedPairs = await this.db.loadManifest();

    for (const pair of savedPairs) {
      this.cache.set(pair);
    }

    const count = savedPairs.length;
    const { datasetTargetSize, generationBatchSize } = this.config;

    console.log(
      `[image-pool] Loaded ${count} saved pairs. ` +
      `Target: ${datasetTargetSize}. ` +
      `Provider: ${this.pairBuilder.getProviderName()}`,
    );

    if (count === 0) {
      // Nothing saved yet — block startup so there's something to serve immediately
      console.log(`[image-pool] Empty dataset — bootstrapping with first ${generationBatchSize} pairs...`);
      await this.runGenerationBatch(savedPairs);
    } else if (count < datasetTargetSize) {
      console.log(
        `[image-pool] Dataset at ${count}/${datasetTargetSize} — ` +
        `background generation will continue until target is reached.`,
      );
      // Don't block startup — grow in the background
      this.scheduleNextBatch(savedPairs);
    } else {
      console.log(`[image-pool] Dataset target already met (${count}/${datasetTargetSize}).`);
    }
  }

  /**
   * Generates one batch of pairs, saves them, then schedules the next batch
   * if still below the target. All background — never blocks a request.
   */
  private scheduleNextBatch(existingPairs: ImagePair[]): void {
    if (this.isGenerating) return;

    const needed = this.config.datasetTargetSize - this.cache.size();
    if (needed <= 0) {
      console.log(
        `[image-pool] Target of ${this.config.datasetTargetSize} reached. Generation complete.`,
      );
      return;
    }

    setTimeout(() => {
      this.runGenerationBatch(existingPairs).catch((err) => {
        console.error('[image-pool] Background generation batch failed:', err);
        this.isGenerating = false;
      });
    }, this.config.generationCooldownMs);
  }

  private async runGenerationBatch(existingPairs: ImagePair[]): Promise<void> {
    if (this.isGenerating) return;
    this.isGenerating = true;

    const needed = this.config.datasetTargetSize - this.cache.size();
    if (needed <= 0) {
      this.isGenerating = false;
      return;
    }

    const batchSize = Math.min(needed, this.config.generationBatchSize);
    console.log(
      `[image-pool] Generating batch of ${batchSize} pairs ` +
      `(${this.cache.size()}/${this.config.datasetTargetSize} so far)...`,
    );

    try {
      const rawPairs = await this.pairBuilder.buildPairs(batchSize);
      const newPairs: ImagePair[] = [];

      for (const raw of rawPairs) {
        try {
          const ingested = await this.db.ingestPair(raw);
          newPairs.push(ingested);
          this.cache.set(ingested);
        } catch (err) {
          console.error('[image-pool] Ingestion failed for pair:', raw.id, err);
        }
      }

      if (newPairs.length > 0) {
        const allPairs = [...existingPairs, ...newPairs];
        await this.db.saveManifest(allPairs);
        console.log(
          `[image-pool] Batch complete. +${newPairs.length} pairs saved. ` +
          `Total: ${this.cache.size()}/${this.config.datasetTargetSize}`,
        );
        this.isGenerating = false;

        // Schedule the next batch if still below target
        this.scheduleNextBatch(allPairs);
      } else {
        console.warn('[image-pool] Batch produced no usable pairs — will retry after cooldown.');
        this.isGenerating = false;
        this.scheduleNextBatch(existingPairs);
      }
    } catch (err) {
      this.isGenerating = false;

      if (this.cache.size() === 0) {
        console.warn('[image-pool] Provider failed and dataset is empty — loading static fallback.');
        await this.loadFallback();
      } else {
        console.warn(
          `[image-pool] Batch failed (${this.cache.size()} pairs still available). ` +
          `Will retry after cooldown.`,
          err,
        );
        this.scheduleNextBatch(existingPairs);
      }
    }
  }

  async getRandomPair(difficulty?: 'easy' | 'medium' | 'hard'): Promise<ImagePair> {
    const all = this.cache.getAll();
    let candidates = difficulty ? all.filter((p) => p.difficulty === difficulty) : all;

    if (candidates.length === 0 && difficulty) {
      console.warn(`[image-pool] No pairs for difficulty '${difficulty}', using full pool.`);
      candidates = all;
    }

    if (candidates.length === 0) {
      throw new Error('ImagePool is empty');
    }

    let unserved = candidates.filter((p) => !this.servedIds.has(p.id));

    if (unserved.length === 0) {
      // Full loop — clear only the candidates we've exhausted
      candidates.forEach((p) => this.servedIds.delete(p.id));
      unserved = candidates;
    }

    const pair = unserved[Math.floor(Math.random() * unserved.length)];
    this.servedIds.add(pair.id);
    return pair;
  }

  async getRandomPairs(count: number, difficulty?: 'easy' | 'medium' | 'hard'): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];
    for (let i = 0; i < count; i++) {
      pairs.push(await this.getRandomPair(difficulty));
    }
    return pairs;
  }

  getStats(): { total: number; target: number; isGenerating: boolean } {
    return {
      total: this.cache.size(),
      target: this.config.datasetTargetSize,
      isGenerating: this.isGenerating,
    };
  }

  private async loadFallback(): Promise<void> {
    const pairs = await this.fallback.getPairs(this.config.poolSize);
    for (const pair of pairs) {
      this.cache.set(pair);
    }
    console.log(`[image-pool] Loaded ${pairs.length} static fallback pairs`);
  }
}
