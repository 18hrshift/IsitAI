import type { ImagePair } from '../../shared/types';
import type { PairProvider, GenerationOptions } from '../providers/imageProvider';

export class PairBuilder {
  constructor(private provider: PairProvider) {}

  async buildPairs(count: number, options?: GenerationOptions): Promise<ImagePair[]> {
    return this.provider.getPairs(count, options);
  }

  getProviderName(): string {
    return this.provider.name;
  }
}
