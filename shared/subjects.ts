import type { ImageCategory, Difficulty } from './types';
export const SUBJECTS: ImageCategory[] = [
  'landscape',
  'portrait',
  'architecture',
  'nature',
  'food',
  'animals',
  'urban',
  'sports',
  'travel',
  'street',
  'weather',
  'underwater',
  'aerial',
  'night',
  'fashion',
  'macro',
];
export interface SubjectAvailability {
  category: ImageCategory;
  sources: number;
  difficulties: Record<Difficulty, number>;
}
