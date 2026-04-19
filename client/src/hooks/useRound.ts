import { useState, useCallback } from 'react';
import type { ImagePair, GameMode } from '@shared/types';
import { fetchPair, fetchGrid } from '../lib/api';
import type { GridResponse } from '@shared/types';

type RoundPhase = 'loading' | 'playing' | 'revealing' | 'complete';

interface RoundState {
  phase: RoundPhase;
  pair: ImagePair | null;
  gridImages: GridResponse['images'] | null;
  roundNumber: number;
  lastCorrect: boolean | null;
  lastBreakdown: string | null;
}

interface UseRoundReturn extends RoundState {
  loadRound: (mode: GameMode, gridSize?: number, difficulty?: string) => Promise<void>;
  reveal: (correct: boolean, breakdown: string) => void;
  nextRound: () => void;
}

export function useRound(): UseRoundReturn {
  const [state, setState] = useState<RoundState>({
    phase: 'loading',
    pair: null,
    gridImages: null,
    roundNumber: 0,
    lastCorrect: null,
    lastBreakdown: null,
  });

  const loadRound = useCallback(async (mode: GameMode, gridSize = 6, difficulty?: string) => {
    setState((prev) => ({ ...prev, phase: 'loading', pair: null, gridImages: null }));

    try {
      if (mode === 'grid-hunt') {
        const data = await fetchGrid(gridSize, difficulty);
        setState((prev) => ({
          ...prev,
          phase: 'playing',
          gridImages: data.images,
          roundNumber: prev.roundNumber + 1,
        }));
      } else {
        const data = await fetchPair(difficulty, mode === 'side-by-side-mixed');
        setState((prev) => ({
          ...prev,
          phase: 'playing',
          pair: data.pair,
          roundNumber: prev.roundNumber + 1,
        }));
      }
    } catch (err) {
      console.error('Failed to load round:', err);
      setState((prev) => ({ ...prev, phase: 'complete' }));
    }
  }, []);

  const reveal = useCallback((correct: boolean, breakdown: string) => {
    setState((prev) => ({
      ...prev,
      phase: 'revealing',
      lastCorrect: correct,
      lastBreakdown: breakdown,
    }));
  }, []);

  const nextRound = useCallback(() => {
    setState((prev) => ({
      ...prev,
      phase: 'loading',
      lastCorrect: null,
      lastBreakdown: null,
    }));
  }, []);

  return { ...state, loadRound, reveal, nextRound };
}
