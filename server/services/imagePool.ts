import fs from 'fs/promises';
import path from 'path';
import type {
  ImagePair,
  Difficulty,
  ImageCategory,
  AdminStatus,
  DifficultyStatus,
} from '../../shared/types';
import type { PairProvider } from '../providers/imageProvider';
import { PairBuilder } from './pairBuilder';
import { PairCache } from './pairCache';
import { DatabaseService } from './databaseService';
import { seedDemoDataset, pairAvailable } from './demoDataset';
import { atomicJson } from '../lib/atomicJson';
import { ReviewStore } from './reviewStore';
import { DAILY_REVIEWS } from '../content/dailyReviews';
import { photoSourceKey } from './dailyChallenge';
import { SUBJECTS, type SubjectAvailability } from '../../shared/subjects';
import { datasetHealth } from './datasetHealth';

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
  readonly reviews = new ReviewStore(path.resolve('server/data/dataset/editorial-reviews.json'));
  getReview(pair: ImagePair) {
    return this.reviews.get(pair.id);
  }
  reviewMap() {
    return this.reviews.all(this.cache.getAll().map((p) => p.id));
  }
  reviewPairs() {
    const playableIds = new Set(this.playablePairs().map((pair) => pair.id));
    return this.cache.getAll().map((pair) => ({
      pair,
      available: !this.unavailableIds.has(pair.id),
      review: this.getReview(pair) ?? null,
      revision: this.reviews.revision(pair.id),
      playable: playableIds.has(pair.id),
    }));
  }
  getDatasetHealth() {
    return datasetHealth(this.reviewPairs(), new Set(this.playablePairs().map((pair) => pair.id)));
  }
  private pairBuilder: PairBuilder;
  private cache: PairCache;
  private db: DatabaseService;
  private servedIds = new Set<string>();
  private unavailableIds = new Set<string>();
  private config: ImagePoolConfig;

  private genState: Record<Difficulty, DifficultyGenState> = {
    easy: { isGenerating: false, isStopped: false },
    medium: { isGenerating: false, isStopped: false },
    hard: { isGenerating: false, isStopped: false },
  };

  private targetOverrides: Partial<Record<Difficulty, number>> = {};
  private readonly targetsPath: string;
  private targetWrite = Promise.resolve();

  constructor(provider: PairProvider, config: ImagePoolConfig) {
    this.pairBuilder = new PairBuilder(provider);
    this.cache = new PairCache(Number.MAX_SAFE_INTEGER);
    this.db = new DatabaseService();
    this.config = config;
    this.targetsPath = path.join(process.cwd(), 'server', 'data', 'dataset', 'targets.json');
  }

  private getTarget(difficulty: Difficulty): number {
    return this.targetOverrides[difficulty] ?? Math.ceil(this.config.datasetTargetSize / 3);
  }

  async setTarget(difficulty: Difficulty, target: number): Promise<void> {
    const pending = this.targetWrite
      .catch(() => undefined)
      .then(async () => {
        const next = { ...this.targetOverrides, [difficulty]: target };
        await atomicJson(this.targetsPath, next);
        this.targetOverrides = next;
      });
    this.targetWrite = pending;
    await pending;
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
    await this.reviews.initialize();
    if (this.pairBuilder.getProviderName() === 'StaticFallback') await seedDemoDataset();
    await this.db.initialize();
    await this.loadTargets();
    const savedPairs = await this.db.loadManifest();
    const available = await Promise.all(
      savedPairs.map((p) => pairAvailable(p, path.resolve('server/data/dataset'))),
    );
    savedPairs.forEach((pair, index) => {
      this.cache.set(pair);
      if (!available[index]) this.unavailableIds.add(pair.id);
    });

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
    const all = this.cache.getAll().filter((p) => !this.unavailableIds.has(p.id));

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

  private playablePairs() {
    const reviews = this.reviewMap();
    const blocked = new Set(
      [...Object.values(DAILY_REVIEWS), ...Object.values(reviews)]
        .filter((r) => r.status === 'exclude' && r.sourceId)
        .map((r) => `pixabay:${r.sourceId}`),
    );
    return this.cache
      .getAll()
      .filter(
        (p) =>
          !this.unavailableIds.has(p.id) &&
          p.isAiActuallyGenerated &&
          p.tellReview?.status !== 'none' && // no visible tell — waiting to be regenerated
          !['exclude', 'pending'].includes(reviews[p.id]?.status ?? '') &&
          !blocked.has(photoSourceKey(p)),
      );
  }

  getSubjectAvailability(): SubjectAvailability[] {
    const all = this.playablePairs();
    return SUBJECTS.map((category) => {
      const pairs = all.filter((p) => p.category === category);
      const count = (items: ImagePair[]) => new Set(items.map(photoSourceKey)).size;
      return {
        category,
        sources: count(pairs),
        difficulties: Object.fromEntries(
          DIFFICULTIES.map((difficulty) => [
            difficulty,
            count(
              pairs.filter((p) => (this.getReview(p)?.difficulty ?? p.difficulty) === difficulty),
            ),
          ]),
        ) as Record<Difficulty, number>,
      };
    });
  }

  async getRandomPair(
    difficulty?: Difficulty,
    exclude = new Set<string>(),
    category?: ImageCategory,
  ): Promise<ImagePair> {
    const reviews = this.reviewMap();
    const all = this.playablePairs().filter((p) => !category || p.category === category);
    let candidates = difficulty
      ? all.filter((p) => (reviews[p.id]?.difficulty ?? p.difficulty) === difficulty)
      : all;

    if (candidates.length === 0 && difficulty) {
      console.warn(`[image-pool] No pairs for '${difficulty}', using full pool.`);
      candidates = all;
    }
    if (candidates.length === 0) throw new Error('ImagePool is empty');
    const distinct = candidates.filter((p) => !exclude.has(photoSourceKey(p)));
    if (distinct.length) candidates = distinct;

    let unserved = candidates.filter((p) => !this.servedIds.has(p.id));
    if (unserved.length === 0) {
      candidates.forEach((p) => this.servedIds.delete(p.id));
      unserved = candidates;
    }

    const pair = unserved[Math.floor(Math.random() * unserved.length)];
    this.servedIds.add(pair.id);
    return pair;
  }

  async getRandomPairs(
    count: number,
    difficulty?: Difficulty,
    category?: ImageCategory,
  ): Promise<ImagePair[]> {
    if (category) {
      const available = this.getSubjectAvailability().find((item) => item.category === category)!;
      if (available.sources < count) throw new Error('Not enough distinct photos in this subject');
      // If this tier cannot fill the board, broaden difficulty within the chosen subject.
      if (difficulty && available.difficulties[difficulty] < count) difficulty = undefined;
    }
    const pairs: ImagePair[] = [];
    const sources = new Set<string>();
    for (let i = 0; i < count; i++) {
      const pair = await this.getRandomPair(difficulty, sources, category);
      pairs.push(pair);
      sources.add(photoSourceKey(pair));
    }
    if (category && sources.size < count)
      throw new Error('Not enough distinct photos in this subject');
    return pairs;
  }

  getStats(): { total: number; target: number; isGenerating: boolean } {
    return {
      total: this.cache.getAll().filter((p) => !this.unavailableIds.has(p.id)).length,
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

    const current = this.cache
      .getAll()
      .filter((p) => p.difficulty === difficulty && !this.unavailableIds.has(p.id)).length;
    if (current >= this.getTarget(difficulty)) return;

    const delay = delayMs !== undefined ? delayMs : this.config.generationCooldownMs;
    setTimeout(() => {
      this.runBatch(difficulty, category).catch((err) => {
        console.error(`[image-pool] Batch failed for ${difficulty}:`, err);
        this.genState[difficulty].isGenerating = false;
      });
    }, delay);
  }

  private async runBatch(
    difficulty: Difficulty,
    category: ImageCategory | undefined,
  ): Promise<void> {
    if (this.genState[difficulty].isGenerating) return;
    if (this.genState[difficulty].isStopped) return;

    this.genState[difficulty].isGenerating = true;

    const target = this.getTarget(difficulty);
    const current = this.cache
      .getAll()
      .filter((p) => p.difficulty === difficulty && !this.unavailableIds.has(p.id)).length;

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
        this.unavailableIds.delete(ingested.id);
        await this.db.saveManifest(this.cache.getAll());
        const newCount = this.cache
          .getAll()
          .filter((p) => p.difficulty === difficulty && !this.unavailableIds.has(p.id)).length;
        console.log(
          `[image-pool] ${difficulty}${category ? `/${category}` : ''}: saved pair ${newCount}/${target}`,
        );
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
        this.scheduleNextBatch(
          difficulty,
          category,
          Math.max(5000, this.config.generationCooldownMs),
        );
      }
    }
  }

  private async loadFallback(): Promise<void> {
    await seedDemoDataset();
    const pairs = await this.db.loadManifest();
    for (const pair of pairs) this.cache.set(pair);
    console.log(`[image-pool] Loaded ${pairs.length} static fallback pairs`);
  }
}
