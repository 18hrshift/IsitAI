import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import type { Clue } from '@shared/types';
import { ActionButtons, type ControlAction } from './ControlHints';
import CompareSlider from './CompareSlider';

interface ZoomModalProps {
  src: string;
  alt?: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
  actions?: ControlAction[];
  caption?: string;
  notice?: string | null;
  /** After a reveal: show a before/after slider of the real photo and its AI version instead. */
  compare?: { realSrc: string; aiSrc: string; clues?: Clue[]; tellUrl?: string };
}

export default function ZoomModal({
  src,
  alt,
  onClose,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  actions = [],
  caption,
  notice,
  compare,
}: ZoomModalProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, startX: 0, startY: 0 });
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);

  const zoomIn = useCallback(() => {
    setScale((s) => Math.min(8, parseFloat((s + 0.5).toFixed(1))));
  }, []);

  const zoomOut = useCallback(() => {
    const next = parseFloat(Math.max(1, scaleRef.current - 0.5).toFixed(1));
    setScale(next);
    if (next <= 1) setOffset({ x: 0, y: 0 });
  }, []);

  // Reset zoom when navigating to a different image
  useEffect(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [src]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setFailed(false);
  }, [src, retry]);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const root = document.getElementById('root');
    const wasInert = root?.inert ?? false;
    const overflow = document.body.style.overflow;
    if (root) root.inert = true;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      if (root) root.inert = wasInert;
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    // Clearing a Minesweeper cell removes its action buttons; keep focus in the dialog.
    if (dialogRef.current && !dialogRef.current.contains(document.activeElement))
      closeRef.current?.focus();
  }, [actions.length]);
  const handleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
    if (e.key === 'ArrowLeft' && scale <= 1) {
      e.preventDefault();
      onPrev?.();
    }
    if (e.key === 'ArrowRight' && scale <= 1) {
      e.preventDefault();
      onNext?.();
    }
    if (e.key === 'Tab') {
      const controls = [
        ...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input') ?? []),
      ];
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last?.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first?.focus();
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLImageElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2) {
      const pts = [...activePointers.current.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStart.current = { dist, scale: scaleRef.current };
      dragRef.current.active = false;
    } else if (activePointers.current.size === 1) {
      pinchStart.current = null;
      dragRef.current = {
        active: true,
        lastX: e.clientX,
        lastY: e.clientY,
        startX: e.clientX,
        startY: e.clientY,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (!activePointers.current.has(e.pointerId)) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinchStart.current && activePointers.current.size >= 2) {
      const pts = [...activePointers.current.values()];
      const newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const newScale = Math.max(
        1,
        Math.min(8, pinchStart.current.scale * (newDist / pinchStart.current.dist)),
      );
      setScale(parseFloat(newScale.toFixed(2)));
      if (newScale <= 1) setOffset({ x: 0, y: 0 });
      return;
    }

    if (!dragRef.current.active) return;
    if (scaleRef.current > 1) {
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      setOffset((o) => ({ x: o.x + dx, y: o.y + dy }));
    } else {
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLImageElement>) => {
    const wasOnePointer = activePointers.current.size === 1;
    activePointers.current.delete(e.pointerId);
    pinchStart.current = null;

    if (wasOnePointer && dragRef.current.active && scaleRef.current <= 1) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 50) {
        if (dy > Math.abs(dx) && dy > 60) {
          dragRef.current.active = false;
          onClose();
          return;
        }
        if (-dx > Math.abs(dy) && -dx > 60) {
          dragRef.current.active = false;
          onNext?.();
          return;
        }
        if (dx > Math.abs(dy) && dx > 60) {
          dragRef.current.active = false;
          onPrev?.();
          return;
        }
      }
    }
    dragRef.current.active = false;
  };

  const handlePointerCancel = (e: React.PointerEvent) => {
    activePointers.current.delete(e.pointerId);
    dragRef.current.active = false;
    pinchStart.current = null;
  };

  return createPortal(
    <div
      className="inspector"
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Image inspection"
      onKeyDown={handleKey}
    >
      <header className="inspector-header">
        <h2>{alt ?? 'Inspect photo'}</h2>
        <button className="inspector-close" ref={closeRef} onClick={onClose}>
          Back to board
        </button>
      </header>
      <div className={`inspector-image${compare ? ' inspector-image--compare' : ''}`}>
        {compare ? (
          <CompareSlider
            realSrc={compare.realSrc}
            aiSrc={compare.aiSrc}
            clues={compare.clues}
            tellUrl={compare.tellUrl}
          />
        ) : failed ? (
          <div role="alert">
            This photo couldn’t load.
            <button className="game-action" onClick={() => setRetry((n) => n + 1)}>
              Retry image
            </button>
          </div>
        ) : (
          <img
            key={src + retry}
            src={src}
            alt={alt ?? 'Enlarged photo'}
            onError={() => setFailed(true)}
            onLoad={() => setLoadedSrc(src)}
            style={{
              transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px)`,
              cursor: scale > 1 ? 'grab' : 'default',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            draggable={false}
          />
        )}
      </div>
      <footer className="inspector-footer">
        {notice && <p role="alert">{notice}</p>}
        {caption && (
          <p className="inspector-caption" role="status">
            {caption}
          </p>
        )}
        <div className="inspector-nav" aria-label="Image controls">
          {(onPrev || onNext) && (
            <button disabled={!hasPrev} onClick={onPrev}>
              Previous
            </button>
          )}
          {!compare && (
            <>
              <button disabled={scale <= 1} onClick={zoomOut} aria-label="Zoom out">
                −
              </button>
              <button
                onClick={() => {
                  setScale(1);
                  setOffset({ x: 0, y: 0 });
                }}
                aria-label="Reset zoom"
              >
                {Math.round(scale * 100)}%
              </button>
              <button disabled={scale >= 8} onClick={zoomIn} aria-label="Zoom in">
                +
              </button>
            </>
          )}
          {(onPrev || onNext) && (
            <button disabled={!hasNext} onClick={onNext}>
              Next image
            </button>
          )}
        </div>
        {actions.length > 0 && (
          <ActionButtons
            actions={actions.map((action) => ({
              ...action,
              disabled: action.disabled || (!compare && (failed || loadedSrc !== src)),
            }))}
          />
        )}
      </footer>
    </div>,
    document.body,
  );
}
