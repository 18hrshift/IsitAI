import type { ImagePair } from '../../shared/types';
import type { PairProvider } from './imageProvider';
import staticPairs from '../assets/staticPairs.json';

export class StaticFallbackProvider implements PairProvider {
  readonly name = 'StaticFallback';

  private pairs: ImagePair[] = staticPairs as ImagePair[];

  isAvailable(): boolean {
    return this.pairs.length > 0;
  }

  async getPairs(count: number): Promise<ImagePair[]> {
    const shuffled = [...this.pairs].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, shuffled.length));
  }
}
