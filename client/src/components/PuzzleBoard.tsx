import React, { useState, useRef, useCallback, useEffect } from 'react';
import type { PuzzleResponse, PuzzleImage } from '@shared/types';
import HoverPreview from './HoverPreview';
import ControlHints from './ControlHints';
import ZoomModal from './ZoomModal';
import { useTouchGesture } from '../hooks/useTouchGesture';
import { haptic } from '../lib/haptic';
import Icon from '../lib/icons';

interface PuzzleBoardProps {
  puzzle: PuzzleResponse;
  flagged: Set<string>;
  revealed: boolean;
  onToggleFlag: (id: string) => void;
  onSubmit: () => void;
  phase: 'playing' | 'revealing';
}

type TileState = 'correct' | 'wrong-flag' | 'missed' | 'neutral' | 'flagged';
interface HoverState { url: string; rect: DOMRect; }

function getTileState(img: PuzzleImage, flagged: Set<string>, revealed: boolean): TileState {
  if (!revealed) return flagged.has(img.id) ? 'flagged' : 'neutral';
  if (img.isAi && flagged.has(img.id)) return 'correct';
  if (!img.isAi && flagged.has(img.id)) return 'wrong-flag';
  if (img.isAi && !flagged.has(img.id)) return 'missed';
  return 'neutral';
}

function PbCell({ img, state, phase, active, onActivate, onFlag, onUnflag, onZoom, onMouseEnter, onMouseLeave }: {
  img: PuzzleImage;
  state: TileState;
  phase: 'playing' | 'revealing';
  active: boolean;
  onActivate: () => void;
  onFlag: (id: string) => void;
  onUnflag: (id: string) => void;
  onZoom: () => void;
  onMouseEnter?: (e: React.MouseEvent) => void;
  onMouseLeave?: () => void;
}) {
  const canAct = phase === 'playing';
  const isFlagged = state === 'flagged';

  const gesture = useTouchGesture({
    onTap: () => {
      if (!canAct) return;
      onActivate();
      haptic('tap');
      isFlagged ? onUnflag(img.id) : onFlag(img.id);
    },
    onTouchTap: () => { onActivate(); onZoom(); },
  });

  return (
    <button
      className={`pb-tile pb-tile--${state}${active ? ' pb-tile--active' : ''}`}
      aria-label={`Row ${img.row + 1}, column ${img.col + 1}${isFlagged ? ', flagged AI' : ''}`}
      onFocus={onActivate}
      onPointerDown={(e) => { onActivate(); gesture.onPointerDown(e); }}
      onPointerMove={gesture.onPointerMove}
      onPointerUp={gesture.onPointerUp}
      onPointerCancel={gesture.onPointerCancel}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onContextMenu={(e) => {
        e.preventDefault();
        if (canAct) { haptic('tap'); isFlagged ? onUnflag(img.id) : onFlag(img.id); }
      }}
    >
      <img src={img.url} alt="" className="pb-thumb" loading="lazy" draggable={false} />
      <div
        className="pb-zoom-btn"
        role="button"
        aria-label="Zoom image"
        title="Zoom (Z)"
        onPointerDown={e => e.stopPropagation()}
        onClick={e => { e.stopPropagation(); haptic('tap'); onZoom(); }}
      >
        <Icon name="zoom" size={11} />
      </div>
      {state === 'flagged'    && <span className="pb-flag-badge">AI</span>}
      {state === 'correct'    && <span className="pb-reveal-badge pb-reveal-badge--correct">✓</span>}
      {state === 'wrong-flag' && <span className="pb-reveal-badge pb-reveal-badge--wrong">✗</span>}
      {state === 'missed'     && <span className="pb-reveal-badge pb-reveal-badge--missed">!</span>}
    </button>
  );
}

export default function PuzzleBoard({ puzzle, flagged, revealed, onToggleFlag, onSubmit, phase }: PuzzleBoardProps) {
  const [hover, setHover] = useState<HoverState | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [zoomedIdx, setZoomedIdx] = useState<number | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flag   = useCallback((id: string) => { if (!flagged.has(id)) onToggleFlag(id); }, [flagged, onToggleFlag]);
  const unflag = useCallback((id: string) => { if (flagged.has(id)) onToggleFlag(id); }, [flagged, onToggleFlag]);

  const showHover = useCallback((img: PuzzleImage, e: React.MouseEvent) => {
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

  useEffect(() => () => { if (leaveTimer.current) clearTimeout(leaveTimer.current); }, []);

  const aiCount = puzzle.images.filter(i => i.isAi).length;
  const flagCount = flagged.size;
  const activeImg = puzzle.images[activeIdx];

  useEffect(() => {
    setActiveIdx(0);
    setZoomedIdx(null);
  }, [puzzle.roundNumber, puzzle.rows, puzzle.cols]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // ZoomModal intercepts keys in capture phase when open
      if (zoomedIdx !== null) return;
      const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D', 'Enter', ' ', 'f', 'F', 'z', 'Z'];
      if (!keys.includes(e.key)) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') setActiveIdx(i => Math.max(0, i - 1));
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') setActiveIdx(i => Math.min(puzzle.images.length - 1, i + 1));
      else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') setActiveIdx(i => Math.max(0, i - puzzle.cols));
      else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') setActiveIdx(i => Math.min(puzzle.images.length - 1, i + puzzle.cols));
      else if ((e.key === 'z' || e.key === 'Z') && activeImg) setZoomedIdx(activeIdx);
      else if (e.key === 'Enter' && phase === 'playing') {
        haptic('tap');
        onSubmit();
      } else if ((e.key === ' ' || e.key === 'f' || e.key === 'F') && phase === 'playing' && activeImg) {
        haptic('tap');
        onToggleFlag(activeImg.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIdx, activeImg, onSubmit, onToggleFlag, phase, puzzle.cols, puzzle.images.length, zoomedIdx]);

  const zoomedImg = zoomedIdx !== null ? puzzle.images[zoomedIdx] : null;

  return (
    <div className="pb-root">
      <div className="pb-counts-bar">
        <span className="pb-count-info">
          <span className="pb-count-ai">{aiCount} AI images hidden</span>
          <span className="pb-count-sep">·</span>
          <span className={`pb-count-flags${flagCount > aiCount ? ' over' : ''}`}>{flagCount} flagged</span>
        </span>
      </div>

      <div
        className="pb-grid"
        style={{
          gridTemplateColumns: `32px repeat(${puzzle.cols}, 1fr)`,
          gridTemplateRows: `32px repeat(${puzzle.rows}, 1fr)`,
        }}
      >
        <div className="pb-corner" />
        {puzzle.colCounts.map((count, c) => (
          <div key={`cc-${c}`} className="pb-col-count"><span>{count}</span></div>
        ))}
        {Array.from({ length: puzzle.rows }, (_, r) => (
          <React.Fragment key={`row-${r}`}>
            <div className="pb-row-count"><span>{puzzle.rowCounts[r]}</span></div>
            {Array.from({ length: puzzle.cols }, (_, c) => {
              const img = puzzle.images.find(i => i.row === r && i.col === c)!;
              const imgIndex = puzzle.images.findIndex(i => i.id === img.id);
              const state = getTileState(img, flagged, revealed);
              return (
                <PbCell
                  key={img.id}
                  img={img}
                  state={state}
                  phase={phase}
                  active={activeIdx === imgIndex}
                  onActivate={() => setActiveIdx(imgIndex)}
                  onFlag={flag}
                  onUnflag={unflag}
                  onZoom={() => setZoomedIdx(imgIndex)}
                  onMouseEnter={e => showHover(img, e)}
                  onMouseLeave={scheduleHide}
                />
              );
            })}
          </React.Fragment>
        ))}
      </div>

      {phase === 'playing' && (
        <div className="pb-actions">
          <button className="pb-submit" onClick={onSubmit}>Submit</button>
        </div>
      )}

      <ControlHints
        desktop="Arrows/WASD navigate. Space/F flags. Enter submits. Z zooms."
        touch="Tap any image to zoom and inspect. Use the buttons below to flag as AI."
        actions={phase === 'playing' ? [
          { id: 'toggle', label: activeImg && flagged.has(activeImg.id) ? 'Unflag' : 'Flag AI', hint: 'Space', onClick: () => activeImg && onToggleFlag(activeImg.id), tone: activeImg && flagged.has(activeImg.id) ? 'danger' : 'primary' },
          { id: 'zoom', label: 'Zoom', hint: 'Z', onClick: () => setZoomedIdx(activeIdx), disabled: !activeImg },
          { id: 'submit', label: 'Submit', hint: 'Enter', onClick: onSubmit, tone: 'primary' },
        ] : []}
      />

      {zoomedImg && (
        <ZoomModal
          src={zoomedImg.url}
          alt={`Row ${zoomedImg.row + 1}, column ${zoomedImg.col + 1}`}
          onClose={() => setZoomedIdx(null)}
          onPrev={zoomedIdx! > 0 ? () => setZoomedIdx(i => i! - 1) : undefined}
          onNext={zoomedIdx! < puzzle.images.length - 1 ? () => setZoomedIdx(i => i! + 1) : undefined}
          hasPrev={(zoomedIdx ?? 0) > 0}
          hasNext={(zoomedIdx ?? 0) < puzzle.images.length - 1}
        />
      )}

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
  .pb-root { display: flex; flex-direction: column; gap: 16px; width: 100%; align-items: center; }
  .pb-counts-bar { display: flex; align-items: center; justify-content: center; font-family: var(--mono); font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; }
  .pb-count-info { display: flex; align-items: center; gap: 10px; color: var(--ink-3); }
  .pb-count-sep { opacity: 0.4; }
  .pb-count-flags.over { color: var(--wrong); }
  .pb-grid { display: grid; gap: 6px; width: 100%; max-width: 700px; }
  .pb-corner { }
  .pb-col-count, .pb-row-count { display: flex; align-items: center; justify-content: center; font-family: var(--mono); font-size: 13px; font-weight: 700; color: var(--accent); letter-spacing: 0.04em; }
  .pb-tile {
    position: relative; border-radius: 8px; overflow: hidden;
    border: 2px solid var(--line); cursor: pointer; aspect-ratio: 1;
    transition: border-color 160ms ease, transform 120ms ease;
    background: var(--panel-2);
    touch-action: manipulation;
  }
  .pb-tile:hover { border-color: var(--line-strong); transform: scale(1.03); }
  .pb-tile--active { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pb-tile--flagged { border-color: var(--accent); }
  .pb-tile--flagged:hover { border-color: var(--accent); }
  .pb-tile--correct    { border-color: var(--correct); }
  .pb-tile--wrong-flag { border-color: var(--wrong); }
  .pb-tile--missed     { border-color: oklch(0.72 0.16 55); }
  .pb-thumb { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; -webkit-touch-callout: none; user-select: none; }
  .pb-zoom-btn {
    position: absolute; top: 4px; left: 4px;
    background: rgba(0,0,0,0.55); color: #fff;
    padding: 4px; border-radius: 5px;
    opacity: 0; transition: opacity 160ms ease;
    z-index: 2; display: flex; align-items: center; justify-content: center;
    cursor: pointer;
  }
  .pb-tile:hover .pb-zoom-btn { opacity: 1; }
  @media (hover: none), (pointer: coarse) {
    .pb-zoom-btn { opacity: 0.85; min-width: 32px; min-height: 32px; }
  }
  .pb-flag-badge { position: absolute; top: 4px; right: 4px; background: var(--accent); color: var(--on-accent); font-family: var(--mono); font-size: 9px; font-weight: 700; letter-spacing: 0.08em; padding: 2px 5px; border-radius: 4px; pointer-events: none; }
  .pb-reveal-badge { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; pointer-events: none; }
  .pb-reveal-badge--correct { color: var(--correct); background: color-mix(in oklch, var(--correct) 22%, transparent); }
  .pb-reveal-badge--wrong   { color: var(--wrong);   background: color-mix(in oklch, var(--wrong)   22%, transparent); }
  .pb-reveal-badge--missed  { color: oklch(0.72 0.16 55); background: color-mix(in oklch, oklch(0.72 0.16 55) 22%, transparent); }
  .pb-actions { display: flex; justify-content: center; padding-top: 4px; }
  .pb-submit { background: var(--accent); color: var(--on-accent); padding: 13px 40px; border-radius: 99px; font-size: 15px; font-weight: 600; letter-spacing: -0.005em; transition: filter 160ms ease, transform 100ms ease; }
  .pb-submit:hover { filter: brightness(1.08); }
  .pb-submit:active { transform: translateY(1px); }

  @media (max-width: 600px) { .pb-grid { gap: 4px; } .pb-col-count, .pb-row-count { font-size: 11px; } }
`;
