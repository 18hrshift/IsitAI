import { useRef, useState } from 'react';
import type { GameMode } from '@shared/types';
import { usePractice } from './usePractice';
import { ROUNDS_PER_GAME } from '../lib/constants';

export function useGame() {
  const game = usePractice();
  const endless = useRef(false);
  const [isGameOver, setIsGameOver] = useState(false);
  return {
    ...game,
    score: { score: game.score },
    isGameOver,
    round: { ...game, images: game.data?.images ?? [], lastCorrect: game.data?.correct ?? null },
    startGame: (mode: GameMode, difficulty?: string, isEndless = false, category?: string) => {
      endless.current = isEndless;
      return game.startGame(mode, difficulty, undefined, category);
    },
    loadNextRound: async () => {
      if (!game.data?.completed) return;
      if (!endless.current && game.roundNumber >= ROUNDS_PER_GAME) setIsGameOver(true);
      else await game.loadNextRound();
    },
    answerSingle: (guessedAi: boolean) => game.submit({ guessedAi }),
    answerSideBySide: (id: string) => game.submit({ selectedIds: [id] }),
    answerGrid: (selectedIds: string[]) => game.submit({ selectedIds }),
  };
}
