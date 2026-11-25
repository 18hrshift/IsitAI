import { useCallback, useEffect, useRef, useState } from 'react';
import type { DailyAttempt } from '@shared/daily';
import { startDaily, answerDaily } from '../lib/api';
import { dailyPlayer, reviewedCount, saveReviewed, saveDailyResult } from '../lib/dailyProgress';

import { sharedOpen, measuredAnswer } from '../lib/playMetrics';

export function useDaily(date?: string, shared = false) {
  const [player] = useState(dailyPlayer);
  const [attempt, setAttempt] = useState<DailyAttempt | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(player.saved);
  const initializing = useRef(false);
  const submitting = useRef(false);
  const reviewIndex = useRef(0);
  const current = useRef<DailyAttempt | null>(null);
  const accept = (next: DailyAttempt) => {
    current.current = next;
    setAttempt(next);
    if (!saveDailyResult(next)) setSaved(false);
  };
  const load = useCallback(async () => {
    if (initializing.current) return;
    initializing.current = true;
    setLoading(true);
    setError(null);
    try {
      const next = await startDaily(player.id, date);
      current.current = next;
      setAttempt(next);
      if (shared) sharedOpen(next);
      const count = reviewedCount(next);
      // A completed daily reopens its results. An unfinished run resumes its last review.
      reviewIndex.current = next.completed
        ? next.answers.length
        : Math.max(count, next.answers.length - 1);
      setReviewed(reviewIndex.current);
      if (!saveDailyResult(next)) setSaved(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Daily Five couldn’t load. Please try again.');
    } finally {
      initializing.current = false;
      setLoading(false);
    }
  }, [player.id, date, shared]);
  useEffect(() => {
    void load();
  }, [load]);

  const answer = async (guessedAi: boolean) => {
    const run = current.current;
    if (!run?.current || submitting.current || run.answers.length > reviewIndex.current) return;
    submitting.current = true;
    setBusy(true);
    setError(null);
    try {
      const answered = await answerDaily(run.attemptId, run.current.index, guessedAi);
      accept(answered);
      measuredAnswer(answered);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Your answer couldn’t be saved. Please try again.',
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const next = () => {
    const run = current.current;
    if (!run || busy) return;
    reviewIndex.current = run.answers.length;
    setReviewed(run.answers.length);
    if (!saveReviewed(run.attemptId, run.answers.length)) setSaved(false);
  };
  return {
    attempt,
    busy,
    loading,
    error,
    saved,
    answer,
    next,
    reload: load,
    review:
      attempt && attempt.answers.length > reviewed
        ? attempt.answers[attempt.answers.length - 1]
        : null,
    complete: Boolean(attempt?.completed && reviewed === attempt.answers.length),
  };
}
