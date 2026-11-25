import type { GameMode } from '@shared/types';
import type { PracticeAnswer, PracticeRound } from '@shared/practice';
import type { DailyAttempt, DailySummary } from '@shared/daily';
import { HttpError } from './httpError';
import type { FriendAttempt, SharedChallengeResult } from '@shared/challenge';
export const shareFriendResult = (id: string, attemptId: string) =>
  request<{ resultId: string }>(`/challenges/${id}/attempt/${attemptId}/share`, {
    method: 'POST',
    body: '{}',
  });
export const fetchSharedResult = (id: string, resultId: string) =>
  request<SharedChallengeResult>(`/challenges/${id}/results/${resultId}`);
export const createFriendChallenge = (
  playerId: string,
  requestId: string,
  dailyAttemptId?: string,
) =>
  request<{ challengeId: string }>('/challenges/new', {
    method: 'POST',
    body: JSON.stringify({ playerId, requestId, dailyAttemptId }),
  });
export const startFriendChallenge = (id: string, playerId: string) =>
  request<FriendAttempt>(`/challenges/${id}/start`, {
    method: 'POST',
    body: JSON.stringify({ playerId }),
  });
export const answerFriendChallenge = (
  id: string,
  attemptId: string,
  index: number,
  guessedAi: boolean,
) =>
  request<FriendAttempt>(`/challenges/${id}/attempt/${attemptId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ index, guessedAi }),
  });

const BASE = '/api';

export const fetchDailySummary = () => request<DailySummary>('/daily');
export const startDaily = (playerId: string, date?: string) =>
  request<DailyAttempt>('/daily/start', {
    method: 'POST',
    body: JSON.stringify({ playerId, date }),
  });
export const answerDaily = (attemptId: string, index: number, guessedAi: boolean) =>
  request<DailyAttempt>(`/daily/attempt/${attemptId}/answer`, {
    method: 'POST',
    body: JSON.stringify({ index, guessedAi }),
  });

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    signal: AbortSignal.timeout(20_000),
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Unknown error', code: 'UNKNOWN' }));
    throw new HttpError(body.error || `Request failed: ${res.status}`, res.status, body.code);
  }

  return res.json() as Promise<T>;
}

export function startSession(mode: GameMode): Promise<{ sessionId: string; mode: GameMode }> {
  return request('/session/start', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function fetchPracticeRound(
  sessionId: string,
  options: { difficulty?: string; size?: number; afterRoundId?: string; category?: string },
): Promise<PracticeRound> {
  return request(`/session/${sessionId}/round`, { method: 'POST', body: JSON.stringify(options) });
}

export function answerPractice(
  sessionId: string,
  roundId: string,
  answer: PracticeAnswer,
): Promise<PracticeRound> {
  return request(`/session/${sessionId}/round/${roundId}/answer`, {
    method: 'POST',
    body: JSON.stringify(answer),
  });
}

/** "What gave it away?" — tellUrl comes from a finished round's compare data. */
export async function markTell(tellUrl: string, x: number, y: number): Promise<{ agreed: number }> {
  if (!tellUrl.startsWith(`${BASE}/`)) throw new Error('Invalid tell URL');
  return request(tellUrl.slice(BASE.length), { method: 'POST', body: JSON.stringify({ x, y }) });
}
