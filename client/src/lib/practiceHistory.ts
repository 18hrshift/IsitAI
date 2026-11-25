import type { ScoreState } from '@shared/types';
import type { PracticeMiss } from '@shared/practice';
import { SUBJECTS } from '@shared/subjects';
import type { ImageCategory } from '@shared/types';

const KEY = 'spotslop-practice-history-v1';
export const HISTORY_LIMIT = 100;
export const MODE_NAMES: Record<string, string> = {
  'single-guess': 'Single Guess',
  'side-by-side': 'Same Scene',
  'side-by-side-mixed': 'Mixed Pair',
  'grid-hunt': 'Grid Hunt',
  'grid-puzzle': 'AI Puzzle',
  minesweeper: 'Minesweeper',
};
export interface PracticeRun {
  id: string;
  finishedAt: string;
  replayUrl: string;
  score: ScoreState;
}
export function practiceSettings(replayUrl: string) {
  if (
    !replayUrl.startsWith('/') ||
    replayUrl.startsWith('//') ||
    replayUrl.includes('\\') ||
    replayUrl.length > 2048
  )
    return null;
  const url = new URL(replayUrl, 'https://practice.invalid');
  const mode =
    url.pathname === '/puzzle'
      ? 'grid-puzzle'
      : url.pathname === '/minesweeper'
        ? 'minesweeper'
        : url.pathname.match(/^\/game\/([^/]+)$/)?.[1];
  if (
    !mode ||
    !Object.hasOwn(MODE_NAMES, mode) ||
    (mode === 'grid-puzzle' && url.pathname !== '/puzzle')
  )
    return null;
  const difficulty = url.searchParams.get('diff') || 'random';
  if (!['easy', 'medium', 'hard', 'random'].includes(difficulty)) return null;
  const board = mode === 'grid-puzzle' || mode === 'minesweeper';
  const size = board ? url.searchParams.get('size') || 'small' : '';
  if (board && !['small', 'medium', 'large'].includes(size)) return null;
  const endless = url.searchParams.get('endless') === 'true';
  const category = url.searchParams.get('category') || '';
  if (category && !SUBJECTS.includes(category as ImageCategory)) return null;
  const query = new URLSearchParams({ diff: difficulty });
  if (board) query.set('size', size);
  if (endless) query.set('endless', 'true');
  if (category) query.set('category', category);
  const label = `${MODE_NAMES[mode]} · ${difficulty}${category ? ` · ${category}` : ' · all subjects'}${size ? ` · ${size} board` : ''}${endless ? ' · endless' : ''}`;
  return {
    mode,
    difficulty,
    size,
    endless,
    label,
    category,
    key: [mode, difficulty, size, endless, category].join(':'),
    replayUrl: `${url.pathname}?${query}`,
  };
}
function validRun(value: unknown): value is PracticeRun {
  if (!value || typeof value !== 'object') return false;
  const run = value as PracticeRun;
  const s = run.score;
  return (
    typeof run.id === 'string' &&
    run.id.length > 0 &&
    run.id.length <= 100 &&
    typeof run.finishedAt === 'string' &&
    Number.isFinite(Date.parse(run.finishedAt)) &&
    typeof run.replayUrl === 'string' &&
    Boolean(practiceSettings(run.replayUrl)) &&
    Boolean(s) &&
    Number.isSafeInteger(s.totalRounds) &&
    s.totalRounds > 0 &&
    s.totalRounds <= 1000 &&
    Number.isSafeInteger(s.correctCount) &&
    s.correctCount >= 0 &&
    s.correctCount <= s.totalRounds &&
    Number.isSafeInteger(s.totalScore) &&
    Number.isSafeInteger(s.streak) &&
    s.streak >= 0 &&
    s.streak <= s.totalRounds &&
    (s.bestStreak === undefined ||
      (Number.isSafeInteger(s.bestStreak) && s.bestStreak >= 0 && s.bestStreak <= s.totalRounds))
  );
}
function clean(run: PracticeRun): PracticeRun {
  return {
    id: run.id,
    finishedAt: run.finishedAt,
    replayUrl: practiceSettings(run.replayUrl)!.replayUrl,
    score: {
      totalScore: run.score.totalScore,
      correctCount: run.score.correctCount,
      totalRounds: run.score.totalRounds,
      streak: run.score.streak,
      bestStreak: run.score.bestStreak ?? run.score.streak,
      accuracy: Math.round((100 * run.score.correctCount) / run.score.totalRounds),
    },
  };
}
export function readPracticeHistory(): { runs: PracticeRun[]; available: boolean } {
  try {
    const raw = localStorage.getItem(KEY);
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw ?? '[]');
    } catch {
      parsed = [];
    }
    const seen = new Set<string>();
    const runs = (Array.isArray(parsed) ? parsed : [])
      .filter(validRun)
      .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))
      .filter((run) => {
        if (seen.has(run.id)) return false;
        seen.add(run.id);
        return true;
      })
      .slice(0, HISTORY_LIMIT)
      .map(clean);
    return { runs, available: true };
  } catch {
    return { runs: [], available: false };
  }
}
function write(runs: PracticeRun[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(runs));
    window.dispatchEvent(new Event('practice-history-changed'));
    return true;
  } catch {
    return false;
  }
}
export function savePracticeRun(run: PracticeRun): boolean {
  if (!validRun(run)) return false;
  const history = readPracticeHistory();
  if (!history.available) return false;
  if (history.runs.some((r) => r.id === run.id)) return true;
  return write([clean(run), ...history.runs].slice(0, HISTORY_LIMIT));
}
export function deletePracticeRun(id: string): boolean {
  const history = readPracticeHistory();
  return history.available && write(history.runs.filter((run) => run.id !== id));
}
export function clearPracticeHistory(): boolean {
  try {
    localStorage.removeItem(KEY);
    window.dispatchEvent(new Event('practice-history-changed'));
    return true;
  } catch {
    return false;
  }
}
export function practiceResultState(
  score: ScoreState,
  replayUrl: string,
  runId: string | null,
  misses: PracticeMiss[],
) {
  const historySaved =
    score.totalRounds > 0 && runId
      ? savePracticeRun({ id: runId, finishedAt: new Date().toISOString(), replayUrl, score })
      : undefined;
  return { score, replayUrl, misses, historySaved };
}
export function practiceTrends(runs: PracticeRun[]) {
  const groups = new Map<string, { label: string; runs: PracticeRun[] }>();
  for (const run of [...runs].sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt))) {
    const settings = practiceSettings(run.replayUrl)!;
    if (!groups.has(settings.key)) groups.set(settings.key, { label: settings.label, runs: [] });
    groups.get(settings.key)!.runs.push(run);
  }
  const accuracy = (list: PracticeRun[]) =>
    Math.round(
      (100 * list.reduce((sum, r) => sum + r.score.correctCount, 0)) /
        list.reduce((sum, r) => sum + r.score.totalRounds, 0),
    );
  return [...groups].map(([key, group]) => ({
    key,
    label: group.label,
    count: group.runs.length,
    recent: accuracy(group.runs.slice(0, 5)),
    change:
      group.runs.length >= 10
        ? accuracy(group.runs.slice(0, 5)) - accuracy(group.runs.slice(5, 10))
        : null,
  }));
}
