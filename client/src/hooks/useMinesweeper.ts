import { useState, useCallback, useRef } from 'react';
import type { MinesweeperResponse, MinesweeperImage, ScoreState } from '@shared/types';
import { startSession, fetchMinesweeper, submitMinesweeperResult } from '../lib/api';
import { BOARD_SIZES } from '../lib/constants';

export type MSPhase = 'loading' | 'playing' | 'revealing';
export type CellStatus = 'unopened' | 'opened' | 'flagged' | 'exploded';

function freshScore(): ScoreState {
  return { totalScore: 0, streak: 0, correctCount: 0, totalRounds: 0, accuracy: 0 };
}

export function useMinesweeper() {
  const sessionIdRef = useRef<string | null>(null);
  const difficultyRef = useRef<string | undefined>(undefined);
  const sizeRef = useRef<string>('medium');

  const [phase, setPhase] = useState<MSPhase>('loading');
  const [board, setBoard] = useState<MinesweeperResponse | null>(null);
  const [cellStatus, setCellStatus] = useState<Map<string, CellStatus>>(new Map());
  const [roundNumber, setRoundNumber] = useState(0);
  const [lastBreakdown, setLastBreakdown] = useState('');
  const [lastWon, setLastWon] = useState(false);
  const [score, setScore] = useState<ScoreState>(freshScore());

  const loadRound = useCallback(async (sessionId: string, diff?: string, size?: string) => {
    setPhase('loading');
    const n = BOARD_SIZES[size ?? 'medium'] ?? 5;
    try {
      const data = await fetchMinesweeper(n, n, diff);
      const statusMap = new Map<string, CellStatus>();
      data.images.forEach(img => statusMap.set(img.id, 'unopened'));
      setCellStatus(statusMap);
      setBoard(data);
      setPhase('playing');
    } catch (err) {
      console.error('[useMinesweeper] Failed to load board:', err);
    }
  }, []);

  const startGame = useCallback(async (difficulty?: string, size?: string) => {
    difficultyRef.current = difficulty;
    sizeRef.current = size ?? 'medium';
    setScore(freshScore());
    setRoundNumber(0);
    try {
      const { sessionId } = await startSession('minesweeper');
      sessionIdRef.current = sessionId;
      setRoundNumber(1);
      await loadRound(sessionId, difficulty, size);
    } catch (err) {
      console.error('[useMinesweeper] Failed to start session:', err);
    }
  }, [loadRound]);

  const cascadeReveal = useCallback((startImg: MinesweeperImage, images: MinesweeperImage[], prevStatus: Map<string, CellStatus>) => {
    const next = new Map(prevStatus);
    const queue = [startImg];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const img = queue.shift()!;
      if (visited.has(img.id)) continue;
      visited.add(img.id);
      if (next.get(img.id) !== 'unopened') continue;
      if (img.isAi) continue;

      next.set(img.id, 'opened');

      if (img.adjacentAi === 0) {
        const neighbors = images.filter(n =>
          Math.abs(n.row - img.row) <= 1 &&
          Math.abs(n.col - img.col) <= 1 &&
          n.id !== img.id &&
          !n.isAi &&
          next.get(n.id) === 'unopened',
        );
        queue.push(...neighbors);
      }
    }
    return next;
  }, []);

  const revealCell = useCallback(async (img: MinesweeperImage) => {
    if (!board || !sessionIdRef.current || phase !== 'playing') return;
    if (cellStatus.get(img.id) === 'flagged') return;

    if (img.isAi) {
      setCellStatus(prev => {
        const next = new Map(prev);
        next.set(img.id, 'exploded');
        board.images.forEach(i => { if (i.isAi && next.get(i.id) !== 'flagged') next.set(i.id, 'exploded'); });
        return next;
      });
      const totalSafe = board.images.filter(i => !i.isAi).length;
      const cellsRevealed = [...cellStatus.values()].filter(s => s === 'opened').length;
      setPhase('revealing');
      setLastWon(false);
      try {
        const result = await submitMinesweeperResult(sessionIdRef.current, false, cellsRevealed, totalSafe);
        setLastBreakdown(result.delta.breakdown);
        setScore(result.score);
      } catch (err) { console.error(err); }
      return;
    }

    const newStatus = cascadeReveal(img, board.images, cellStatus);
    setCellStatus(newStatus);

    const totalSafe = board.images.filter(i => !i.isAi).length;
    const openedCount = [...newStatus.values()].filter(s => s === 'opened').length;
    if (openedCount >= totalSafe) {
      setPhase('revealing');
      setLastWon(true);
      try {
        const result = await submitMinesweeperResult(sessionIdRef.current, true, openedCount, totalSafe);
        setLastBreakdown(result.delta.breakdown);
        setScore(result.score);
      } catch (err) { console.error(err); }
    }
  }, [board, phase, cellStatus, cascadeReveal]);

  const toggleFlag = useCallback((id: string) => {
    if (phase !== 'playing') return;
    setCellStatus(prev => {
      const next = new Map(prev);
      const cur = next.get(id);
      if (cur === 'unopened') next.set(id, 'flagged');
      else if (cur === 'flagged') next.set(id, 'unopened');
      return next;
    });
  }, [phase]);

  const loadNextRound = useCallback(async () => {
    setRoundNumber(n => n + 1);
    await loadRound(sessionIdRef.current!, difficultyRef.current, sizeRef.current);
  }, [loadRound]);

  return {
    phase, board, cellStatus, roundNumber,
    lastBreakdown, lastWon, score,
    startGame, revealCell, toggleFlag, loadNextRound,
  };
}
