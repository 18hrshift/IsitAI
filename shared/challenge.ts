import type { DailyReveal } from './daily';
import type { ImagePair } from './types';
import type { PhotoReview } from './reviews';
export interface ChallengeSeed {
  rounds: Array<{ pair: ImagePair; isAi: boolean; review?: PhotoReview | null }>;
  guesses: boolean[];
}
export interface FriendAttempt {
  challengeId: string;
  attemptId: string;
  totalRounds: number;
  expiresAt: string;
  isHost: boolean;
  completed: boolean;
  correctCount: number;
  answers: DailyReveal[];
  current: { index: number; imageUrl: string } | null;
  challengerResults?: boolean[];
}

export interface SharedChallengeResult {
  challengeId: string;
  resultId: string;
  expiresAt: string;
  challengerResults: boolean[];
  friendResults: boolean[];
}
