import { useCallback, useRef, useState } from 'react';
import type { GameMode, ScoreState } from '@shared/types';
import type { PracticeAnswer, PracticeRound } from '@shared/practice';
import { PRACTICE_REVIEW_LIMIT, type PracticeMiss } from '@shared/practice';
import { startSession, fetchPracticeRound, answerPractice } from '../lib/api';
import { HttpError } from '../lib/httpError';

const EMPTY_SCORE: ScoreState = {
  totalScore: 0,
  streak: 0,
  correctCount: 0,
  totalRounds: 0,
  accuracy: 0,
};

export function usePractice() {
  const session = useRef<string | null>(null);
  const config = useRef<{
    mode: GameMode;
    difficulty?: string;
    size?: number;
    category?: string;
  } | null>(null);
  const current = useRef<PracticeRound | null>(null);
  const loading = useRef(false);
  const locked = useRef(false);
  const needsRestart = useRef(false);
  const reviewedRound = useRef<string | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);
  const [data, setData] = useState<PracticeRound | null>(null);
  const [misses, setMisses] = useState<PracticeMiss[]>([]);
  const [phase, setPhase] = useState<'loading' | 'playing' | 'revealing'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const handleExpired = (err: unknown) => {
    if (
      !(err instanceof HttpError) ||
      !['SESSION_EXPIRED', 'RUN_COMPLETE'].includes(err.code ?? '')
    )
      return false;
    needsRestart.current = true;
    setRestartRequired(true);
    setPhase('loading');
    setError(
      err.code === 'RUN_COMPLETE'
        ? 'This run is complete. Choose Finish to see your score, or start a new run with the same settings.'
        : 'This run is no longer available on the server. Choose Finish to keep your score summary, or start a new run with the same settings.',
    );
    return true;
  };
  const apply = (next: PracticeRound) => {
    if (next.completed && next.misses?.length && reviewedRound.current !== next.id) {
      reviewedRound.current = next.id;
      setMisses((previous) => {
        const ids = new Set(previous.map((miss) => miss.id));
        return [...previous, ...next.misses!.filter((miss) => !ids.has(miss.id))].slice(
          -PRACTICE_REVIEW_LIMIT,
        );
      });
    }
    current.current = next;
    setData(next);
    setPhase(next.completed ? 'revealing' : 'playing');
  };
  const load = useCallback(async () => {
    if (loading.current || locked.current || !config.current) return;
    loading.current = true;
    setPhase('loading');
    setError(null);
    try {
      if (!session.current) session.current = (await startSession(config.current.mode)).sessionId;
      const next = await fetchPracticeRound(session.current, {
        ...config.current,
        afterRoundId: current.current?.id,
      });
      apply(next);
    } catch (err) {
      if (!handleExpired(err)) setError(`We couldn't load your photos. ${(err as Error).message}`);
    } finally {
      loading.current = false;
    }
  }, []);
  const startGame = useCallback(
    async (mode: GameMode, difficulty?: string, size?: number, category?: string) => {
      if (config.current) return;
      config.current = { mode, difficulty, size, category };
      await load();
    },
    [load],
  );
  const submit = async (answer: PracticeAnswer) => {
    if (
      !session.current ||
      !current.current ||
      current.current.completed ||
      locked.current ||
      loading.current ||
      needsRestart.current
    )
      return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      apply(await answerPractice(session.current, current.current.id, answer));
    } catch (err) {
      if (!handleExpired(err))
        setError(
          `Your move couldn't be checked. Try again; your picks are still here. ${(err as Error).message}`,
        );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const retry = async () => {
    if (loading.current || locked.current) return;
    if (needsRestart.current) {
      session.current = null;
      current.current = null;
      setData(null);
      setMisses([]);
      reviewedRound.current = null;
      needsRestart.current = false;
      setRestartRequired(false);
    }
    await load();
  };
  return {
    data,
    runId: session.current,
    misses,
    phase,
    busy,
    error,
    locked,
    startGame,
    submit,
    retry,
    restartRequired,
    loadNextRound: load,
    score: data?.score ?? EMPTY_SCORE,
    roundNumber: data?.roundNumber ?? 0,
    lastCorrect: data?.correct ?? false,
    lastBreakdown: data?.delta?.breakdown ?? '',
  };
}
