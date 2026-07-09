import React, { useState } from 'react';
import type { MinesweeperResponse, MinesweeperImage } from '@shared/types';
import type { CellStatus } from '../hooks/useMinesweeper';
import ControlHints from './ControlHints';
import ZoomModal from './ZoomModal';
import { useTouchGesture } from '../hooks/useTouchGesture';
import { haptic } from '../lib/haptic';
import Icon from '../lib/icons';

interface MinesweeperBoardProps {
  board: MinesweeperResponse;
  cellStatus: Map<string, CellStatus>;
  phase: 'playing' | 'revealing';
  onReveal: (img: MinesweeperImage) => void;
  onFlag: (id: string) => void;
}

const NUM_COLORS: Record<number, string> = {
  1: '#3b82f6', 2: '#22c55e', 3: '#ef4444',
  4: '#1e3a8a', 5: '#7f1d1d', 6: '#0891b2',
  7: '#581c87', 8: '#6b7280',
};

function MsCell({ img, status, phase, active, onActivate, onReveal, onFlag, onZoom }: {
  img: MinesweeperImage;
  status: CellStatus;
  phase: 'playing' | 'revealing';
  active: boolean;
  onActivate: () => void;
  onReveal: (img: MinesweeperImage) => void;
  onFlag: (id: string) => void;
  onZoom: () => void;
}) {
  const isOpen = status === 'opened';
  const isFlag = status === 'flagged';
  const isExploded = status === 'exploded';
  const canAct = phase === 'playing' && !isOpen && !isExploded;

  const gesture = useTouchGesture({
    onTap: () => { onActivate(); if (canAct) onReveal(img); },
    onTouchTap: () => { onActivate(); onZoom(); },
  });

  return (
    <button
      className={`ms-cell ms-cell--${status}${active ? ' ms-cell--active' : ''}`}
      aria-label={`Row ${img.row + 1}, column ${img.col + 1}, ${status}`}
      onFocus={onActivate}
      onPointerDown={(e) => { onActivate(); gesture.onPointerDown(e); }}
      onMouseDown={(e) => {
        if (e.button === 2) {
          e.preventDefault();
          onActivate();
        }
      }}
      onAuxClick={(e) => {
        if (e.button === 2) e.preventDefault();
      }}
      onPointerMove={gesture.onPointerMove}
      onPointerUp={gesture.onPointerUp}
      onPointerCancel={gesture.onPointerCancel}
      onContextMenu={(e) => {
        e.preventDefault();
        onActivate();
        if (canAct) { haptic('tap'); onFlag(img.id); }
      }}
      disabled={phase === 'revealing' && !isExploded}
    >
      <img src={img.url} alt="" className="ms-thumb" draggable={false} />
      <div
        className="ms-zoom-btn"
        role="button"
        aria-label="Zoom image"
        title="Zoom (Z)"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); haptic('tap'); onZoom(); }}
      >
        <Icon name="zoom" size={11} />
      </div>
      {isOpen && img.adjacentAi > 0 && (
        <span className="ms-number" style={{ color: NUM_COLORS[img.adjacentAi] }}>{img.adjacentAi}</span>
      )}
      {isOpen && img.adjacentAi === 0 && <span className="ms-cleared" />}
      {isFlag && <span className="ms-flag">🚩</span>}
      {isExploded && <span className="ms-exploded">💥</span>}
    </button>
  );
}

export default function MinesweeperBoard({ board, cellStatus, phase, onReveal, onFlag }: MinesweeperBoardProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [zoomedIdx, setZoomedIdx] = useState<number | null>(null);

  const safeCount = board.images.filter(i => !i.isAi).length;
  const openedCount = [...cellStatus.values()].filter(s => s === 'opened').length;
  const flagCount = [...cellStatus.values()].filter(s => s === 'flagged').length;
  const minesLeft = board.mineCount - flagCount;
  const activeImg = board.images[activeIdx];
  const activeStatus = activeImg ? cellStatus.get(activeImg.id) ?? 'unopened' : 'unopened';
  const canActOnActive = Boolean(phase === 'playing' && activeImg && activeStatus !== 'opened' && activeStatus !== 'exploded');

  React.useEffect(() => {
    setActiveIdx(0);
    setZoomedIdx(null);
  }, [board.roundNumber, board.rows, board.cols]);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // ZoomModal intercepts keys in capture phase when open
      if (zoomedIdx !== null) return;
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D', 'Enter', ' ', 'f', 'F', 'z', 'Z'];
      if (!keys.includes(e.key)) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setActiveIdx(i => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setActiveIdx(i => Math.min(board.images.length - 1, i + 1));
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setActiveIdx(i => Math.max(0, i - board.cols));
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setActiveIdx(i => Math.min(board.images.length - 1, i + board.cols));
      else if (e.key === 'Enter' && canActOnActive) {
        haptic('tap');
        onReveal(activeImg);
      } else if ((e.key === ' ' || e.key === 'f' || e.key === 'F') && canActOnActive) {
        haptic('tap');
        onFlag(activeImg.id);
      } else if ((e.key === 'z' || e.key === 'Z') && activeImg) {
        setZoomedIdx(activeIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIdx, activeImg, board.cols, board.images.length, canActOnActive, onFlag, onReveal, zoomedIdx]);

  const zoomedImg = zoomedIdx !== null ? board.images[zoomedIdx] : null;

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
        <span className="ms-hud-item ms-hud-hint ms-hud-hint--mouse">
          Click to open · Right-click to flag · Arrows/WASD move
        </span>
        <span className="ms-hud-item ms-hud-hint ms-hud-hint--touch">
          Tap to zoom · use buttons to open/flag
        </span>
      </div>

      <div
        className="ms-grid"
        style={{ gridTemplateColumns: `repeat(${board.cols}, 1fr)` }}
      >
        {board.images.map((img, i) => {
          const status = cellStatus.get(img.id) ?? 'unopened';
          return (
            <MsCell
              key={img.id}
              img={img}
              status={status}
              phase={phase}
              active={activeIdx === i}
              onActivate={() => setActiveIdx(i)}
              onReveal={onReveal}
              onFlag={onFlag}
              onZoom={() => setZoomedIdx(i)}
            />
          );
        })}
      </div>

      <ControlHints
        desktop="Arrows/WASD navigate. Enter opens. Space/F flags. Z zooms."
        touch="Tap any image to zoom and inspect. Use the buttons below to open or flag."
        actions={phase === 'playing' ? [
          { id: 'open', label: 'Open', hint: 'Enter', onClick: () => activeImg && onReveal(activeImg), disabled: !canActOnActive, tone: 'primary' },
          { id: 'flag', label: activeStatus === 'flagged' ? 'Unflag' : 'Flag AI', hint: 'Space', onClick: () => activeImg && onFlag(activeImg.id), disabled: !canActOnActive, tone: activeStatus === 'flagged' ? 'danger' : 'default' },
          { id: 'zoom', label: 'Zoom', hint: 'Z', onClick: () => setZoomedIdx(activeIdx), disabled: !activeImg },
        ] : []}
      />

      {zoomedImg && (
        <ZoomModal
          src={zoomedImg.url}
          alt={`Row ${zoomedImg.row + 1}, column ${zoomedImg.col + 1}`}
          onClose={() => setZoomedIdx(null)}
          onPrev={zoomedIdx! > 0 ? () => setZoomedIdx(i => i! - 1) : undefined}
          onNext={zoomedIdx! < board.images.length - 1 ? () => setZoomedIdx(i => i! + 1) : undefined}
          hasPrev={(zoomedIdx ?? 0) > 0}
          hasNext={(zoomedIdx ?? 0) < board.images.length - 1}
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
    touch-action: manipulation;
  }
  .ms-cell:hover:not(:disabled) { border-color: var(--line-strong); transform: scale(1.04); }
  .ms-cell--active { outline: 2px solid var(--accent); outline-offset: 2px; }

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

  .ms-thumb {
    width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none;
    -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
  }
  .ms-zoom-btn {
    position: absolute; top: 5px; left: 5px;
    background: rgba(0,0,0,0.55); color: #fff;
    padding: 5px; border-radius: 6px;
    opacity: 0; transition: opacity 160ms ease;
    z-index: 2; display: flex; align-items: center; justify-content: center;
    cursor: pointer;
  }
  .ms-cell:hover .ms-zoom-btn { opacity: 1; }
  @media (hover: none), (pointer: coarse) {
    .ms-zoom-btn { opacity: 0.85; }
  }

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
    .ms-hud-hint--mouse { display: none; }
  }
  @media (min-width: 601px) {
    .ms-hud-hint--touch { display: none; }
  }
`;
