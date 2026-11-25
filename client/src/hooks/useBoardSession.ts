import { useState, useCallback, useRef } from 'react';
import type { GameMode, ScoreState, ScoreDelta } from '@shared/types';
import { startSession } from '../lib/api';

const freshScore = (): ScoreState => ({
  totalScore: 0,
  streak: 0,
  correctCount: 0,
  totalRounds: 0,
  accuracy: 0,
});

export function useBoardSession<T>(
  mode: GameMode,
  fetchBoard: (size: number, difficulty?: string) => Promise<T>,
) {
  const session = useRef<string | null>(null);
  const config = useRef({ size: 4, difficulty: undefined as string | undefined });
  const started = useRef(false);
  const locked = useRef(false);
  const loading = useRef(false);
  const [data, setData] = useState<T | null>(null);
  const [phase, setPhase] = useState<'loading' | 'playing' | 'revealing'>('loading');
  const [score, setScore] = useState(freshScore);
  const [roundNumber, setRoundNumber] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastCorrect, setLastCorrect] = useState(false);
  const [lastBreakdown, setLastBreakdown] = useState('');

  const load = useCallback(async () => {
    if (loading.current) return;
    loading.current = true;
    locked.current = true;
    setPhase('loading');
    setError(null);
    try {
      if (!session.current) session.current = (await startSession(mode)).sessionId;
      const next = await fetchBoard(config.current.size, config.current.difficulty);
      setData(next);
      setRoundNumber((n) => n + 1);
      setPhase('playing');
      locked.current = false;
    } catch {
      setError('We couldn’t load the board. Please try again.');
    } finally {
      loading.current = false;
    }
  }, [mode, fetchBoard]);
  const startGame = useCallback(
    async (difficulty?: string, size = 4) => {
      if (started.current) return;
      started.current = true;
      config.current = { difficulty, size };
      await load();
    },
    [load],
  );
  const submit = async (
    correct: boolean,
    send: (id: string) => Promise<{ score: ScoreState; delta: ScoreDelta }>,
  ) => {
    if (locked.current || phase !== 'playing' || !session.current) return false;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await send(session.current);
      setScore(result.score);
      setLastCorrect(correct);
      setLastBreakdown(result.delta.breakdown);
      setPhase('revealing');
      return true;
    } catch {
      setError('Your move couldn’t be checked. Try again; your board is still here.');
      locked.current = false;
      return false;
    } finally {
      setBusy(false);
    }
  };
  return {
    data,
    phase,
    score,
    roundNumber,
    busy,
    error,
    lastCorrect,
    lastBreakdown,
    locked,
    startGame,
    loadNextRound: load,
    retry: load,
    submit,
  };
}
