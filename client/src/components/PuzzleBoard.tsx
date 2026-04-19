import React, { useState, useRef, useCallback, useEffect } from 'react';
import type { PuzzleResponse, PuzzleImage } from '@shared/types';
import HoverPreview from './HoverPreview';

interface PuzzleBoardProps {
  puzzle: PuzzleResponse;
  flagged: Set<string>;
  revealed: boolean;
  onToggleFlag: (id: string) => void;
  onSubmit: () => void;
  phase: 'playing' | 'revealing';
}

interface HoverState { url: string; rect: DOMRect; }

export default function PuzzleBoard({ puzzle, flagged, revealed, onToggleFlag, onSubmit, phase }: PuzzleBoardProps) {
  const [zoomedId, setZoomedId] = useState<string | null>(null);
  const [hover, setHover] = useState<HoverState | null>(null);
  const leaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const zoomedImage = zoomedId ? puzzle.images.find(img => img.id === zoomedId) : null;

  function getTileState(img: PuzzleImage): 'correct' | 'wrong-flag' | 'missed' | 'neutral' | 'flagged' {
    if (!revealed) return flagged.has(img.id) ? 'flagged' : 'neutral';
    if (img.isAi && flagged.has(img.id)) return 'correct';
    if (!img.isAi && flagged.has(img.id)) return 'wrong-flag';
    if (img.isAi && !flagged.has(img.id)) return 'missed';
    return 'neutral';
  }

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
              const state = getTileState(img);
              return (
                <button
                  key={img.id}
                  className={`pb-tile pb-tile--${state}`}
                  onClick={() => { if (phase === 'playing') setZoomedId(img.id); }}
                  onMouseEnter={e => showHover(img, e)}
                  onMouseLeave={scheduleHide}
                  disabled={phase === 'revealing'}
                >
                  <img src={img.url} alt="" className="pb-thumb" loading="lazy" draggable={false} />
                  {state === 'flagged'    && <span className="pb-flag-badge">AI</span>}
                  {state === 'correct'    && <span className="pb-reveal-badge pb-reveal-badge--correct">✓</span>}
                  {state === 'wrong-flag' && <span className="pb-reveal-badge pb-reveal-badge--wrong">✗</span>}
                  {state === 'missed'     && <span className="pb-reveal-badge pb-reveal-badge--missed">!</span>}
                </button>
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

      {hover && (
        <HoverPreview
          url={hover.url}
          anchorRect={hover.rect}
          onMouseEnter={cancelHide}
          onMouseLeave={scheduleHide}
        />
      )}

      {zoomedImage && (
        <div className="pb-zoom-backdrop" onClick={() => setZoomedId(null)}>
          <div className="pb-zoom-modal" onClick={e => e.stopPropagation()}>
            <img src={zoomedImage.url} alt="" className="pb-zoom-img" draggable={false} />
            <div className="pb-zoom-actions">
              <button
                className={`pb-zoom-flag${flagged.has(zoomedImage.id) ? ' active' : ''}`}
                onClick={() => onToggleFlag(zoomedImage.id)}
              >
                {flagged.has(zoomedImage.id) ? 'Unflag' : 'Flag as AI'}
              </button>
              <button className="pb-zoom-close" onClick={() => setZoomedId(null)}>Close</button>
            </div>
          </div>
        </div>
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
  .pb-tile { position: relative; border-radius: 8px; overflow: hidden; border: 2px solid var(--line); cursor: pointer; aspect-ratio: 1; transition: border-color 160ms ease, transform 120ms ease; background: var(--panel-2); }
  .pb-tile:hover:not(:disabled) { border-color: var(--line-strong); transform: scale(1.03); }
  .pb-tile--flagged { border-color: var(--accent); }
  .pb-tile--flagged:hover:not(:disabled) { border-color: var(--accent); }
  .pb-tile--correct    { border-color: var(--correct); }
  .pb-tile--wrong-flag { border-color: var(--wrong); }
  .pb-tile--missed     { border-color: oklch(0.72 0.16 55); }
  .pb-thumb { width: 100%; height: 100%; object-fit: cover; display: block; pointer-events: none; }
  .pb-flag-badge { position: absolute; top: 4px; right: 4px; background: var(--accent); color: var(--on-accent); font-family: var(--mono); font-size: 9px; font-weight: 700; letter-spacing: 0.08em; padding: 2px 5px; border-radius: 4px; pointer-events: none; }
  .pb-reveal-badge { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; pointer-events: none; }
  .pb-reveal-badge--correct { color: var(--correct); background: color-mix(in oklch, var(--correct) 22%, transparent); }
  .pb-reveal-badge--wrong   { color: var(--wrong);   background: color-mix(in oklch, var(--wrong)   22%, transparent); }
  .pb-reveal-badge--missed  { color: oklch(0.72 0.16 55); background: color-mix(in oklch, oklch(0.72 0.16 55) 22%, transparent); }
  .pb-actions { display: flex; justify-content: center; padding-top: 4px; }
  .pb-submit { background: var(--accent); color: var(--on-accent); padding: 13px 40px; border-radius: 99px; font-size: 15px; font-weight: 600; letter-spacing: -0.005em; transition: filter 160ms ease, transform 100ms ease; }
  .pb-submit:hover { filter: brightness(1.08); }
  .pb-submit:active { transform: translateY(1px); }
  .pb-zoom-backdrop { position: fixed; inset: 0; z-index: 300; background: rgba(0,0,0,0.72); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; cursor: pointer; animation: pb-fade-in 160ms ease both; }
  @keyframes pb-fade-in { from { opacity: 0; } to { opacity: 1; } }
  .pb-zoom-modal { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius-xl); overflow: hidden; max-width: min(80vw, 640px); max-height: 90vh; display: flex; flex-direction: column; cursor: default; animation: pb-modal-in 200ms cubic-bezier(.2,1.2,.4,1) both; }
  @keyframes pb-modal-in { from { transform: scale(.94); opacity: 0; } to { transform: scale(1); opacity: 1; } }
  .pb-zoom-img { width: 100%; max-height: 65vh; object-fit: contain; display: block; background: var(--panel-2); }
  .pb-zoom-actions { display: flex; gap: 10px; padding: 16px 20px; justify-content: center; }
  .pb-zoom-flag { flex: 1; padding: 12px 20px; border-radius: 99px; font-size: 14px; font-weight: 600; border: 2px solid var(--line); color: var(--ink-2); transition: all 160ms ease; }
  .pb-zoom-flag:hover { border-color: var(--accent); color: var(--accent); }
  .pb-zoom-flag.active { border-color: var(--accent); background: var(--accent); color: var(--on-accent); }
  .pb-zoom-close { padding: 12px 20px; border-radius: 99px; font-size: 14px; border: 1px solid var(--line); color: var(--ink-3); transition: all 160ms ease; }
  .pb-zoom-close:hover { border-color: var(--line-strong); color: var(--ink); }
  @media (max-width: 600px) { .pb-grid { gap: 4px; } .pb-col-count, .pb-row-count { font-size: 11px; } .pb-zoom-modal { max-width: 95vw; } }
`;
