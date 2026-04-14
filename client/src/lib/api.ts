import type {
  GameMode,
  PairResponse,
  GridResponse,
  ScoreDelta,
  ScoreState,
} from '@shared/types';

const BASE = '/api';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Unknown error', code: 'UNKNOWN' }));
    throw new Error(body.error || `Request failed: ${res.status}`);
  }

  return res.json() as Promise<T>;
}

export function startSession(mode: GameMode): Promise<{ sessionId: string; mode: GameMode }> {
  return request('/session/start', {
    method: 'POST',
    body: JSON.stringify({ mode }),
  });
}

export function fetchPair(difficulty?: string): Promise<PairResponse> {
  const query = difficulty && difficulty !== 'random' ? `?difficulty=${difficulty}` : '';
  return request(`/images/pair${query}`);
}

export function fetchGrid(count: number, difficulty?: string): Promise<GridResponse> {
  const query = `?count=${count}${difficulty && difficulty !== 'random' ? `&difficulty=${difficulty}` : ''}`;
  return request(`/images/grid${query}`);
}

export function submitResult(
  sessionId: string,
  correct: boolean,
  timeRemaining?: number,
): Promise<{ delta: ScoreDelta; score: ScoreState; round: number }> {
  return request('/session/result', {
    method: 'POST',
    body: JSON.stringify({ sessionId, correct, timeRemaining }),
  });
}

export function submitGridResult(
  sessionId: string,
  selectedIds: string[],
  actualAiIds: string[],
): Promise<{ delta: ScoreDelta; score: ScoreState; round: number }> {
  return request('/session/result', {
    method: 'POST',
    body: JSON.stringify({ sessionId, selectedIds, actualAiIds }),
  });
}
