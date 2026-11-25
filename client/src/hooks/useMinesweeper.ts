import { useEffect, useRef, useState } from 'react';
import type { PracticeImage } from '@shared/practice';
import { BOARD_SIZES } from '../lib/constants';
import { usePractice } from './usePractice';

export type CellStatus = 'unopened' | 'opened' | 'flagged' | 'exploded';
export function useMinesweeper() {
  const game = usePractice();
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const flags = useRef(flagged);
  useEffect(() => {
    flags.current = new Set();
    setFlagged(flags.current);
  }, [game.data?.id]);
  const cellStatus = new Map<string, CellStatus>(
    game.data?.images.map((img) => [
      img.id,
      game.data?.completed && img.isAi
        ? 'exploded'
        : img.opened
          ? 'opened'
          : flagged.has(img.id)
            ? 'flagged'
            : 'unopened',
    ]),
  );
  return {
    ...game,
    board: game.data,
    cellStatus,
    lastWon: game.lastCorrect,
    startGame: (difficulty?: string, size?: string, category?: string) =>
      game.startGame('minesweeper', difficulty, BOARD_SIZES[size ?? 'small'] ?? 4, category),
    revealCell: async (img: PracticeImage) => {
      if (flags.current.has(img.id) || img.opened) return;
      await game.submit({ cellId: img.id, flaggedIds: [...flags.current] });
    },
    toggleFlag: (id: string) => {
      if (
        game.phase !== 'playing' ||
        game.locked.current ||
        game.data?.images.find((i) => i.id === id)?.opened
      )
        return;
      const next = new Set(flags.current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      flags.current = next;
      setFlagged(next);
    },
  };
}
