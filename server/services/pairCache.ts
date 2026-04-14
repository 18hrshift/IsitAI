import type { ImagePair } from '../../shared/types';

export class PairCache {
  private cache = new Map<string, { pair: ImagePair; lastAccessed: number }>();
  private maxSize: number;

  constructor(maxSize: number = 100) {
    this.maxSize = maxSize;
  }

  get(id: string): ImagePair | undefined {
    const entry = this.cache.get(id);
    if (entry) {
      entry.lastAccessed = Date.now();
      return entry.pair;
    }
    return undefined;
  }

  set(pair: ImagePair): void {
    if (this.cache.size >= this.maxSize) {
      this.evictLRU();
    }
    this.cache.set(pair.id, { pair, lastAccessed: Date.now() });
  }

  getAll(): ImagePair[] {
    return Array.from(this.cache.values()).map((e) => e.pair);
  }

  size(): number {
    return this.cache.size;
  }

  private evictLRU(): void {
    let oldest: string | null = null;
    let oldestTime = Infinity;

    for (const [id, entry] of this.cache) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldest = id;
      }
    }

    if (oldest) {
      this.cache.delete(oldest);
    }
  }
}
