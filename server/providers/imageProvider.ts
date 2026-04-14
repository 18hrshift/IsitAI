import type { ImagePair } from '../../shared/types';

export interface AIImageProvider {
  generateFromPrompt(prompt: string): Promise<string>;
  isAvailable(): boolean;
}

export interface PairProvider {
  getPairs(count: number): Promise<ImagePair[]>;
  isAvailable(): boolean;
  name: string;
}
