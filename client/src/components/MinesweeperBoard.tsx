import React, { useRef, useCallback, useState } from 'react';
import type { MinesweeperResponse, MinesweeperImage } from '@shared/types';
import type { CellStatus } from '../hooks/useMinesweeper';
import HoverPreview from './HoverPreview';

interface MinesweeperBoardProps {
  board: MinesweeperResponse;
  cellStatus: Map<string, CellStatus>;
  phase: 'playing' | 'revealing';
  onReveal: (img: MinesweeperImage) => void;
  onFlag: (id: string) => void;
}

interface HoverState { url: string; rect: DOMRect; }

const NUM_COLORS: Record<number, string> = {
  1: '#3b82f6', 2: '#22c55e', 3: '#ef4444',
  4: '#1e3a8a', 5: '#7f1d1d', 6: '#0891b2',
  7: '#581c87', 8: '#6b7280',
};

export default function MinesweeperBoard({ board, cellStatus, phase, onReveal, onFlag }: MinesweeperBoardProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showHover = useCallback((img: MinesweeperImage, e: React.MouseEvent) => {
    if (phase !== 'playing') return;
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setHover({ url: img.url, rect });
  }, [phase]);

  const scheduleHide = useCallback(() => {
    leaveTimer.current = setTimeout(() => setHover(null), 80);
  }, []);

  const cancelHide = useCallback(() => {
    if (leaveTimer.current) clearTimeout(leaveTimer.current);
  }, []);

  const handleClick = (img: MinesweeperImage) => {
    const status = cellStatus.get(img.id);
    if (status === 'flagged' || status === 'opened') return;
    onReveal(img);
  };

  const handleRightClick = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    const status = cellStatus.get(id);
    if (status === 'opened' || status === 'exploded') return;
    onFlag(id);
  };

  const safeCount = board.images.filter(i => !i.isAi).length;
  const openedCount = [...cellStatus.values()].filter(s => s === 'opened').length;
  const flagCount = [...cellStatus.values()].filter(s => s === 'flagged').length;
  const minesLeft = board.mineCount - flagCount;

  return (
    <div className="ms-root">
      <div className="ms-hud">
        <span className="ms-hud-item">
          <span className="ms-hud-label">Mines</span>
          <span className="ms-hud-val" style={{ color: minesLeft < 0 ? 'var(--wrong)' : undefined }}>{minesLeft}</span>
        </span>
        <span className="ms-hud-sep" />
        <span className="ms-hud-item">
          <span className="ms-hud-label">Safe</span>
          <span className="ms-hud-val">{openedCount}/{safeCount}</span>
        </span>
        <span className="ms-hud-sep" />
        <span className="ms-hud-item ms-hud-hint">
          Left-click to open · Right-click to flag
        </span>
      </div>

      <div
        className="ms-grid"
        style={{ gridTemplateColumns: `repeat(${board.cols}, 1fr)` }}
      >
        {board.images.map(img => {
          const status = cellStatus.get(img.id) ?? 'unopened';
          const isOpen = status === 'opened';
          const isFlag = status === 'flagged';
          const isExploded = status === 'exploded';

          return (
            <button
              key={img.id}
              className={`ms-cell ms-cell--${status}`}
              onClick={() => handleClick(img)}
              onContextMenu={e => handleRightClick(e, img.id)}
              onMouseEnter={e => showHover(img, e)}
              onMouseLeave={scheduleHide}
              disabled={phase === 'revealing' && !isExploded}
            >
              <img src={img.url} alt="" className="ms-thumb" draggable={false} />

              {/* Opened safe tile — show adjacency number */}
              {isOpen && img.adjacentAi > 0 && (
                <span className="ms-number" style={{ color: NUM_COLORS[img.adjacentAi] }}>
                  {img.adjacentAi}
                </span>
              )}
              {isOpen && img.adjacentAi === 0 && (
                <span className="ms-cleared" />
              )}

              {/* Flag */}
              {isFlag && <span className="ms-flag">🚩</span>}

              {/* Exploded mine */}
              {isExploded && <span className="ms-exploded">💥</span>}
            </button>
          );
        })}
      </div>

      {hover && (
        <HoverPreview
          url={hover.url}
          anchorRect={hover.rect}
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
        />
      )}

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .ms-root { display: flex; flex-direction: column; gap: 14px; width: 100%; align-items: center; }

  .ms-hud {
    display: flex; align-items: center; gap: 16px;
    padding: 8px 20px; border-radius: 99px;
    border: 1px solid var(--line); background: var(--panel);
    font-family: var(--mono);
  }
  .ms-hud-item { display: flex; align-items: baseline; gap: 7px; }
  .ms-hud-label { font-size: 10px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-3); }
  .ms-hud-val { font-size: 14px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .ms-hud-sep { width: 1px; height: 14px; background: var(--line); }
  .ms-hud-hint { font-size: 10px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--ink-3); }

  .ms-grid {
    display: grid; gap: 5px;
    width: 100%; max-width: 720px;
  }

  .ms-cell {
    position: relative; border-radius: 7px; overflow: hidden;
    border: 2px solid var(--line); cursor: pointer;
    aspect-ratio: 1; background: var(--panel-2);
    transition: border-color 140ms ease, transform 100ms ease;
  }
  .ms-cell:hover:not(:disabled) { border-color: var(--line-strong); transform: scale(1.04); }

  .ms-cell--opened  { border-color: var(--line); cursor: default; }
  .ms-cell--flagged { border-color: oklch(0.72 0.16 55); }
  .ms-cell--exploded { border-color: var(--wrong); animation: ms-shake 300ms ease; }

  @keyframes ms-shake {
    0%,100% { transform: translateX(0); }
    20%     { transform: translateX(-4px); }
    40%     { transform: translateX(4px); }
    60%     { transform: translateX(-3px); }
    80%     { transform: translateX(3px); }
  }

  .ms-thumb { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }

  .ms-number {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: clamp(12px, 2.5vw, 22px); font-weight: 900;
    text-shadow: 0 1px 4px rgba(0,0,0,0.8), 0 0 8px rgba(0,0,0,0.6);
    pointer-events: none;
    background: rgba(0,0,0,0.35);
  }

  .ms-cleared {
    position: absolute; inset: 0;
    background: color-mix(in oklch, var(--correct) 18%, transparent);
    pointer-events: none;
  }

  .ms-flag {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    font-size: clamp(14px, 3vw, 26px);
    background: color-mix(in oklch, oklch(0.72 0.16 55) 20%, transparent);
    pointer-events: none;
  }

  .ms-exploded {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    font-size: clamp(16px, 3.5vw, 32px);
    background: color-mix(in oklch, var(--wrong) 30%, transparent);
    pointer-events: none;
  }

  @media (max-width: 600px) {
    .ms-grid { gap: 3px; }
    .ms-hud-hint { display: none; }
  }
`;
