import type { DailyAttempt } from '@shared/daily';
import type { PlayEvent } from '@shared/playMetrics';

interface Cohort {
  day: string;
  puzzle: string;
  sent: PlayEvent[];
}

// Cohorts live on the browser. Only the cohort day and event name leave it.
function mark(
  group: 'home' | 'shared',
  event: PlayEvent,
  include: (c: Cohort) => boolean,
  initial?: Cohort,
) {
  try {
    const key = 'spotslop-metrics-' + group;
    const raw = localStorage.getItem(key);
    const cohort: Cohort | undefined = raw ? JSON.parse(raw) : initial;
    if (!cohort || cohort.sent.includes(event) || !include(cohort)) return;
    cohort.sent.push(event);
    localStorage.setItem(key, JSON.stringify(cohort));
    void fetch('/api/daily/metric', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: cohort.day, event }),
    }).catch(() => undefined);
  } catch {
    /* Gameplay works with storage disabled. */
  }
}

export function firstHomeVisit() {
  try {
    if (localStorage.getItem('spotslop-daily-player')) return;
    const day = new Date().toISOString().slice(0, 10);
    mark('home', 'home_visit', () => true, { day, puzzle: day, sent: [] });
  } catch {
    /* Storage is optional. */
  }
}
export function sampleGuess() {
  mark('home', 'sample_guess', (c) => c.day === new Date().toISOString().slice(0, 10));
}
export function sharedOpen(run: DailyAttempt) {
  if (run.completed) return;
  mark('shared', 'shared_open', () => true, {
    day: run.serverTime.slice(0, 10),
    puzzle: run.date,
    sent: [],
  });
}
export function measuredAnswer(run: DailyAttempt) {
  const today = run.serverTime.slice(0, 10);
  if (run.date === today) {
    mark('home', 'home_first_answer', (c) => c.day === run.date);
    if (run.completed) mark('home', 'home_finish', (c) => c.day === run.date);
    mark('shared', 'shared_return_7d', (c) => {
      const days = (Date.parse(today) - Date.parse(c.day)) / 86400000;
      return days >= 1 && days <= 7 && run.date !== c.puzzle;
    });
  }
  if (run.completed) mark('shared', 'shared_finish', (c) => c.puzzle === run.date);
}
