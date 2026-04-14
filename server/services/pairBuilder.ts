import type { ImagePair } from '../../shared/types';
import type { PairProvider } from '../providers/imageProvider';

export class PairBuilder {
  constructor(private provider: PairProvider) {}

  async buildPairs(count: number): Promise<ImagePair[]> {
    return this.provider.getPairs(count);
  }

  getProviderName(): string {
    return this.provider.name;
  }
}
