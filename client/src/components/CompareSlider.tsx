import React, { useEffect, useRef, useState } from 'react';
import type { Clue } from '@shared/types';
import ClueOverlay from './ClueOverlay';
import { changeHeatmap } from '../lib/changeHeatmap';
import { markTell } from '../lib/api';

interface Props {
  realSrc: string;
  aiSrc: string;
  clues?: Clue[];
  /** AI images from a finished practice round: lets the player mark what gave it away. */
  tellUrl?: string;
}

type Mark =
  | { state: 'off' }
  | { state: 'aiming'; x: number; y: number }
  | { state: 'sending' | 'error'; x: number; y: number }
  | { state: 'done'; x: number; y: number; agreed: number };

const STEP = 0.03;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

// Before/after slider over a real photo and the AI version made from it. Left of the handle is the
// real photo, right is the AI image. Optional heatmap shows everywhere the AI changed the scene.
export default function CompareSlider({ realSrc, aiSrc, clues, tellUrl }: Props) {
  const [pos, setPos] = useState(50);
  const [heatmap, setHeatmap] = useState<string | null>(null);
  const [showHeat, setShowHeat] = useState(false);
  const [heatError, setHeatError] = useState(false);
  const [mark, setMark] = useState<Mark>({ state: 'off' });
  const frame = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLButtonElement>(null);
  const dragging = useRef(false);
  const aiming = mark.state === 'aiming';

  useEffect(() => {
    setHeatmap(null);
    setHeatError(false);
    setShowHeat(false);
    setPos(50);
    setMark({ state: 'off' });
  }, [realSrc, aiSrc]);

  useEffect(() => {
    if (aiming) target.current?.focus();
  }, [aiming]);

  useEffect(() => {
    if (!showHeat || heatmap) return;
    let cancelled = false;
    changeHeatmap(realSrc, aiSrc).then(
      (url) => !cancelled && setHeatmap(url),
      () => !cancelled && setHeatError(true),
    );
    return () => {
      cancelled = true;
    };
  }, [showHeat, heatmap, realSrc, aiSrc]);

  const moveTo = (clientX: number) => {
    const rect = frame.current?.getBoundingClientRect();
    if (!rect?.width) return;
    setPos(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  const startAiming = () => {
    setShowHeat(false);
    setPos(0); // the whole AI image, so the player can point at the giveaway
    setMark((m) => ({
      state: 'aiming',
      x: m.state === 'off' ? 0.5 : m.x,
      y: m.state === 'off' ? 0.5 : m.y,
    }));
  };

  const submit = (x: number, y: number) => {
    if (!tellUrl) return;
    setMark({ state: 'sending', x, y });
    markTell(tellUrl, x, y).then(
      ({ agreed }) => setMark({ state: 'done', x, y, agreed }),
      () => setMark({ state: 'error', x, y }),
    );
  };

  const markStatus =
    mark.state === 'aiming'
      ? 'Tap the spot that gave it away.'
      : mark.state === 'sending'
        ? 'Saving…'
        : mark.state === 'error'
          ? 'Couldn’t save that. Try again.'
          : mark.state === 'done'
            ? mark.agreed === 0
              ? 'Thanks! You’re the first to mark this spot.'
              : `Thanks! ${mark.agreed} other ${mark.agreed === 1 ? 'player' : 'players'} marked the same spot.`
            : null;

  return (
    <div className="compare">
      <div
        ref={frame}
        className={`compare-frame${showHeat && heatmap ? ' compare-frame--heat' : ''}${aiming ? ' compare-frame--aiming' : ''}`}
        onPointerDown={(e) => {
          if (aiming) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          moveTo(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <img src={realSrc} alt="" className="compare-img" draggable={false} />
        <div className="compare-ai" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <img src={aiSrc} alt="" className="compare-img" draggable={false} />
          {!showHeat && mark.state === 'off' && clues?.length ? (
            <ClueOverlay clues={clues} />
          ) : null}
        </div>
        {showHeat && heatmap && (
          <img src={heatmap} alt="" className="compare-heat" draggable={false} />
        )}
        <span className="compare-tag compare-tag--real" aria-hidden="true">
          Real
        </span>
        <span className="compare-tag compare-tag--ai" aria-hidden="true">
          AI
        </span>
        {mark.state !== 'off' && (
          <span
            className={`compare-pin${aiming ? ' compare-pin--aiming' : ''}`}
            style={{ left: `${mark.x * 100}%`, top: `${mark.y * 100}%` }}
            aria-hidden="true"
          />
        )}
        {aiming ? (
          <button
            ref={target}
            type="button"
            className="compare-mark-target"
            aria-label="Mark what gave it away. Use the arrow keys to move the marker, then press Enter."
            onClick={(e) => {
              const rect = frame.current?.getBoundingClientRect();
              // detail 0 = keyboard activation: use the marker position instead of the pointer.
              if (e.detail === 0 || !rect?.width) submit(mark.x, mark.y);
              else
                submit(
                  clamp((e.clientX - rect.left) / rect.width),
                  clamp((e.clientY - rect.top) / rect.height),
                );
            }}
            onKeyDown={(e) => {
              const move = {
                ArrowLeft: [-STEP, 0],
                ArrowRight: [STEP, 0],
                ArrowUp: [0, -STEP],
                ArrowDown: [0, STEP],
              }[e.key];
              if (move) {
                e.preventDefault();
                setMark({
                  state: 'aiming',
                  x: clamp(mark.x + move[0]),
                  y: clamp(mark.y + move[1]),
                });
              }
              if (e.key.startsWith('Arrow') || e.key === 'Escape') e.stopPropagation();
              if (e.key === 'Escape') setMark({ state: 'off' });
            }}
          />
        ) : (
          <>
            <div className="compare-handle" style={{ left: `${pos}%` }} aria-hidden="true">
              <span>⟷</span>
            </div>
            <input
              className="compare-range"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(pos)}
              aria-label="Compare the real photo with the AI version"
              aria-valuetext={`${Math.round(100 - pos)}% AI version shown`}
              onChange={(e) => setPos(Number(e.target.value))}
              // The inspector uses arrow keys for previous/next photo; keep them for the slider here.
              onKeyDown={(e) => {
                if (e.key.startsWith('Arrow')) e.stopPropagation();
              }}
            />
          </>
        )}
      </div>
      <div className="compare-controls">
        <p role="status">{markStatus ?? 'Drag to see what the AI changed.'}</p>
        {tellUrl && mark.state !== 'sending' && (
          <button
            type="button"
            className="game-action"
            onClick={aiming ? () => setMark({ state: 'off' }) : startAiming}
          >
            {aiming
              ? 'Cancel'
              : mark.state === 'off'
                ? 'What gave it away?'
                : 'Mark a different spot'}
          </button>
        )}
        {!aiming && (
          <button
            type="button"
            className="game-action"
            aria-pressed={showHeat}
            onClick={() => {
              setShowHeat((v) => !v);
              if (mark.state !== 'off') setMark({ state: 'off' });
            }}
            disabled={heatError}
          >
            {heatError ? 'Changes unavailable' : showHeat ? 'Hide changes' : 'Show all changes'}
          </button>
        )}
      </div>
    </div>
  );
}
