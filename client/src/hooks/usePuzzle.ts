import { useState, useEffect } from 'react';
import { BOARD_SIZES } from '../lib/constants';
import { usePractice } from './usePractice';

export function usePuzzle() {
  const game = usePractice();
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  useEffect(() => {
    setFlagged(new Set());
  }, [game.data?.id]);
  return {
    ...game,
    puzzle: game.data,
    flagged,
    revealed: game.phase === 'revealing',
    startGame: (difficulty?: string, size?: string, category?: string) =>
      game.startGame('grid-puzzle', difficulty, BOARD_SIZES[size ?? 'small'] ?? 4, category),
    toggleFlag: (id: string) => {
      if (game.phase !== 'playing' || game.locked.current) return;
      setFlagged((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    submitPuzzle: () => game.submit({ selectedIds: [...flagged] }),
  };
}
