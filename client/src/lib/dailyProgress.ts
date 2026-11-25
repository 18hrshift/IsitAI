import type { DailyAttempt } from '@shared/daily';

const PLAYER_KEY = 'spotslop-daily-player';
const HISTORY_KEY = 'spotslop-daily-history';
type History = Record<string, number>;
let memoryPlayer: string | undefined;

export function dailyPlayer(): { id: string; saved: boolean } {
  try {
    const stored = localStorage.getItem(PLAYER_KEY);
    if (stored && /^[a-f0-9-]{36}$/i.test(stored)) {
      memoryPlayer = stored;
      return { id: stored, saved: true };
    }
  } catch {
    // Keep the same identity across client-side navigation when storage is denied.
    if (memoryPlayer) return { id: memoryPlayer, saved: false };
  }
  // randomUUID is unavailable on HTTP LAN previews (for example, a phone on Wi-Fi).
  // getRandomValues remains available there; keep the same UUID format for the API.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  const id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  try {
    localStorage.setItem(PLAYER_KEY, id);
    memoryPlayer = id;
    return { id, saved: true };
  } catch {
    memoryPlayer ??= id;
    return { id: memoryPlayer, saved: false };
  }
}

export function reviewedCount(attempt: DailyAttempt): number {
  try {
    const count = Number(localStorage.getItem(`spotslop-daily-reviewed:${attempt.attemptId}`));
    return Number.isInteger(count) && count >= 0 ? Math.min(count, attempt.answers.length) : 0;
  } catch {
    return 0;
  }
}
export function saveReviewed(attemptId: string, count: number): boolean {
  try {
    localStorage.setItem(`spotslop-daily-reviewed:${attemptId}`, String(count));
    return true;
  } catch {
    return false;
  }
}
export function dailyHistory(): History {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(
        ([date, score]) =>
          /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          typeof score === 'number' &&
          Number.isInteger(score) &&
          score >= 0 &&
          score <= 5,
      ),
    );
  } catch {
    return {};
  }
}
export function saveDailyResult(attempt: DailyAttempt): boolean {
  try {
    if (attempt.serverTime && attempt.date < attempt.serverTime.slice(0, 10)) return true;
    const history = dailyHistory();
    if (!attempt.completed) {
      // The server is authoritative if a local score outlives a restored/reset run.
      if (attempt.date in history) {
        delete history[attempt.date];
        localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
      }
      return true;
    }
    history[attempt.date] = attempt.correctCount;
    // Local stats retain the most recent year; attempts remain authoritative on the server.
    const recent = Object.fromEntries(
      Object.entries(history)
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 366),
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(recent));
    return true;
  } catch {
    return false;
  }
}
export function dailyStats(history: History, date: string) {
  let streak = 0;
  let cursor = Date.parse(`${date}T00:00:00Z`);
  if (!(date in history)) cursor -= 86400000;
  while (Number.isFinite(cursor) && new Date(cursor).toISOString().slice(0, 10) in history) {
    streak++;
    cursor -= 86400000;
  }
  return {
    streak,
    played: Object.keys(history).length,
    best: Math.max(0, ...Object.values(history)),
  };
}
export function dailyShare(attempt: DailyAttempt, origin: string): string {
  const squares = attempt.answers.map((answer) => (answer.correct ? '🟩' : '⬜')).join('');
  return `SpotSlop Daily Five\n${attempt.date} · ${attempt.correctCount}/5\n${squares}\nCan you beat my ${attempt.correctCount}/5?\n${origin}/daily/${attempt.date}?score=${attempt.correctCount}`;
}
