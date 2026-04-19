import type { ImagePair, Difficulty, ImageCategory } from '../../shared/types';

export interface AIImageProvider {
  generateFromPrompt(prompt: string): Promise<string>;
  isAvailable(): boolean;
}

export interface GenerationOptions {
  difficulty?: Difficulty;
  category?: ImageCategory;
}

export interface PairProvider {
  getPairs(count: number, options?: GenerationOptions): Promise<ImagePair[]>;
  isAvailable(): boolean;
  name: string;
}
