import type { Difficulty, ImagePair } from './types';

export interface PhotoReview {
  status: 'include' | 'exclude' | 'pending';
  difficulty?: Difficulty;
  title: string;
  details: string[];
  reason?: string;
  sourceId?: number;
  focus?: { x: number; y: number }; // Normalized center of a reviewed square crop.
}
export interface SavedPhotoReview extends PhotoReview {
  revision: number;
  updatedAt: string;
}
export interface ReviewPair {
  playable?: boolean;
  pair: ImagePair;
  available: boolean;
  review: PhotoReview | null;
  revision: number;
}
export interface ReviewPage {
  items: ReviewPair[];
  total: number;
  offset: number;
}
