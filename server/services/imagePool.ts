import fs from 'fs/promises';
import path from 'path';
import type { ImagePair, Difficulty, ImageCategory, AdminStatus, DifficultyStatus } from '../../shared/types';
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

interface DifficultyGenState {
  isGenerating: boolean;
  isStopped: boolean;
}

const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard'];

export class ImagePool {
  private pairBuilder: PairBuilder;
  private cache: PairCache;
  private fallback: StaticFallbackProvider;
  private db: DatabaseService;
  private servedIds = new Set<string>();
  private config: ImagePoolConfig;

  private genState: Record<Difficulty, DifficultyGenState> = {
    easy:   { isGenerating: false, isStopped: false },
    medium: { isGenerating: false, isStopped: false },
    hard:   { isGenerating: false, isStopped: false },
  };

  private targetOverrides: Partial<Record<Difficulty, number>> = {};
  private readonly targetsPath: string;

  constructor(provider: PairProvider, config: ImagePoolConfig) {
    this.pairBuilder = new PairBuilder(provider);
    this.cache = new PairCache(config.datasetTargetSize * 2);
    this.fallback = new StaticFallbackProvider();
    this.db = new DatabaseService();
    this.config = config;
    this.targetsPath = path.join(process.cwd(), 'server', 'data', 'dataset', 'targets.json');
  }

  private getTarget(difficulty: Difficulty): number {
    return this.targetOverrides[difficulty] ?? Math.ceil(this.config.datasetTargetSize / 3);
  }

  async setTarget(difficulty: Difficulty, target: number): Promise<void> {
    this.targetOverrides[difficulty] = target;
    console.log(`[image-pool] ${difficulty}: target updated to ${target}`);
    await this.saveTargets();
  }

  private async saveTargets(): Promise<void> {
    await fs.writeFile(this.targetsPath, JSON.stringify(this.targetOverrides, null, 2));
  }

  private async loadTargets(): Promise<void> {
    try {
      const raw = await fs.readFile(this.targetsPath, 'utf8');
      this.targetOverrides = JSON.parse(raw) as Partial<Record<Difficulty, number>>;
      console.log('[image-pool] Loaded persisted targets:', this.targetOverrides);
    } catch {
      // no saved targets, use defaults
    }
  }

  async initialize(): Promise<void> {
    await this.db.initialize();
    await this.loadTargets();
    const savedPairs = await this.db.loadManifest();
    for (const pair of savedPairs) this.cache.set(pair);

    console.log(
      `[image-pool] Loaded ${savedPairs.length} pairs. Provider: ${this.pairBuilder.getProviderName()}`,
    );

    for (const diff of DIFFICULTIES) {
      const count = savedPairs.filter((p) => p.difficulty === diff).length;
      console.log(`[image-pool] ${diff}: ${count}/${this.getTarget(diff)}`);
    }
  }

  // ---------------------------------------------------------------------------
  // Admin controls
  // ---------------------------------------------------------------------------

  startGeneration(difficulty: Difficulty, category?: ImageCategory): void {
    this.genState[difficulty].isStopped = false;
    if (this.genState[difficulty].isGenerating) {
      console.log(`[image-pool] ${difficulty}: generation already running`);
      return;
    }
    console.log(`[image-pool] Admin: starting ${difficulty}${category ? `/${category}` : ''}`);
    this.scheduleNextBatch(difficulty, category, 0);
  }

  stopGeneration(difficulty: Difficulty): void {
    this.genState[difficulty].isStopped = true;
    console.log(`[image-pool] Admin: stop requested for ${difficulty}`);
  }

  getDetailedStatus(): AdminStatus {
    const all = this.cache.getAll();

    const difficulties = {} as Record<Difficulty, DifficultyStatus>;
    for (const diff of DIFFICULTIES) {
      const diffPairs = all.filter((p) => p.difficulty === diff);
      const byCategory: Partial<Record<ImageCategory, number>> = {};
      for (const p of diffPairs) {
        byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
      }
      difficulties[diff] = {
        count: diffPairs.length,
        target: this.getTarget(diff),
        isGenerating: this.genState[diff].isGenerating,
        isStopped: this.genState[diff].isStopped,
        byCategory,
      };
    }

    return {
      difficulties,
      totalPairs: all.length,
      providerName: this.pairBuilder.getProviderName(),
    };
  }

  getDb(): DatabaseService {
    return this.db;
  }

  // ---------------------------------------------------------------------------
  // Game API
  // ---------------------------------------------------------------------------

  async getRandomPair(difficulty?: Difficulty): Promise<ImagePair> {
    const all = this.cache.getAll();
    let candidates = difficulty ? all.filter((p) => p.difficulty === difficulty) : all;

    if (candidates.length === 0 && difficulty) {
      console.warn(`[image-pool] No pairs for '${difficulty}', using full pool.`);
      candidates = all;
    }
    if (candidates.length === 0) throw new Error('ImagePool is empty');

    let unserved = candidates.filter((p) => !this.servedIds.has(p.id));
    if (unserved.length === 0) {
      candidates.forEach((p) => this.servedIds.delete(p.id));
      unserved = candidates;
    }

    const pair = unserved[Math.floor(Math.random() * unserved.length)];
    this.servedIds.add(pair.id);
    return pair;
  }

  async getRandomPairs(count: number, difficulty?: Difficulty): Promise<ImagePair[]> {
    const pairs: ImagePair[] = [];
    for (let i = 0; i < count; i++) pairs.push(await this.getRandomPair(difficulty));
    return pairs;
  }

  getStats(): { total: number; target: number; isGenerating: boolean } {
    return {
      total: this.cache.size(),
      target: this.config.datasetTargetSize,
      isGenerating: DIFFICULTIES.some((d) => this.genState[d].isGenerating),
    };
  }

  // ---------------------------------------------------------------------------
  // Internal generation
  // ---------------------------------------------------------------------------

  private scheduleNextBatch(
    difficulty: Difficulty,
    category: ImageCategory | undefined,
    delayMs?: number,
  ): void {
    if (this.genState[difficulty].isGenerating) return;
    if (this.genState[difficulty].isStopped) return;

    const current = this.cache.getAll().filter((p) => p.difficulty === difficulty).length;
    if (current >= this.getTarget(difficulty)) return;

    const delay = delayMs !== undefined ? delayMs : this.config.generationCooldownMs;
    setTimeout(() => {
      this.runBatch(difficulty, category).catch((err) => {
        console.error(`[image-pool] Batch failed for ${difficulty}:`, err);
        this.genState[difficulty].isGenerating = false;
      });
    }, delay);
  }

  private async runBatch(difficulty: Difficulty, category: ImageCategory | undefined): Promise<void> {
    if (this.genState[difficulty].isGenerating) return;
    if (this.genState[difficulty].isStopped) return;

    this.genState[difficulty].isGenerating = true;

    const target = this.getTarget(difficulty);
    const current = this.cache.getAll().filter((p) => p.difficulty === difficulty).length;

    if (current >= target) {
      this.genState[difficulty].isGenerating = false;
      return;
    }

    try {
      if (this.genState[difficulty].isStopped) {
        console.log(`[image-pool] ${difficulty}: stop requested — halting`);
        this.genState[difficulty].isGenerating = false;
        return;
      }

      const [raw] = await this.pairBuilder.buildPairs(1, { difficulty, category });
      if (raw) {
        const ingested = await this.db.ingestPair(raw);
        this.cache.set(ingested);
        await this.db.saveManifest(this.cache.getAll());
        const newCount = this.cache.getAll().filter((p) => p.difficulty === difficulty).length;
        console.log(`[image-pool] ${difficulty}${category ? `/${category}` : ''}: saved pair ${newCount}/${target}`);
      }

      this.genState[difficulty].isGenerating = false;
      this.scheduleNextBatch(difficulty, category);
    } catch (err) {
      this.genState[difficulty].isGenerating = false;

      if (this.cache.size() === 0) {
        console.warn('[image-pool] Provider failed and dataset empty — loading static fallback.');
        await this.loadFallback();
      } else {
        console.warn(`[image-pool] ${difficulty}: batch failed, retrying after cooldown.`, err);
        this.scheduleNextBatch(difficulty, category);
      }
    }
  }

  private async loadFallback(): Promise<void> {
    const pairs = await this.fallback.getPairs(this.config.poolSize);
    for (const pair of pairs) this.cache.set(pair);
    console.log(`[image-pool] Loaded ${pairs.length} static fallback pairs`);
  }
}
