import React, { useState, useEffect, useRef, useCallback } from 'react';

interface ZoomModalProps {
  src: string;
  alt?: string;
  onClose: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

export default function ZoomModal({ src, alt, onClose, onPrev, onNext, hasPrev, hasNext }: ZoomModalProps) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const scaleRef = useRef(1);
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0, startX: 0, startY: 0 });
  const activePointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ dist: number; scale: number } | null>(null);

  useEffect(() => { scaleRef.current = scale; }, [scale]);

  const zoomIn = useCallback(() => {
    setScale(s => Math.min(8, parseFloat((s + 0.5).toFixed(1))));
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

  // Keyboard handler — runs in capture phase so it beats game-board listeners
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const handled = ['Escape', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'z', 'Z'];
      if (!handled.includes(e.key)) return;
      e.preventDefault();
      e.stopImmediatePropagation();

      if (e.key === 'Escape' || e.key === 'ArrowDown') {
        if (scaleRef.current > 1) zoomOut();
        else onClose();
      } else if (e.key === 'z') {
        zoomIn();
      } else if (e.key === 'Z') {
        zoomOut();
      } else if (e.key === 'ArrowLeft' && scaleRef.current <= 1) {
        onPrev?.();
      } else if (e.key === 'ArrowRight' && scaleRef.current <= 1) {
        onNext?.();
      }
    };
    window.addEventListener('keydown', handler, { capture: true });
    return () => window.removeEventListener('keydown', handler, { capture: true });
  }, [onClose, onPrev, onNext, zoomIn, zoomOut]);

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
      dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY, startX: e.clientX, startY: e.clientY };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLImageElement>) => {
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pinchStart.current && activePointers.current.size >= 2) {
      const pts = [...activePointers.current.values()];
      const newDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const newScale = Math.max(1, Math.min(8, pinchStart.current.scale * (newDist / pinchStart.current.dist)));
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
      setOffset(o => ({ x: o.x + dx, y: o.y + dy }));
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
        if (dy > Math.abs(dx) && dy > 60) { dragRef.current.active = false; onClose(); return; }
        if (-dx > Math.abs(dy) && -dx > 60) { dragRef.current.active = false; onNext?.(); return; }
        if (dx > Math.abs(dy) && dx > 60) { dragRef.current.active = false; onPrev?.(); return; }
      }
    }
    dragRef.current.active = false;
  };

  const handlePointerCancel = (e: React.PointerEvent) => {
    activePointers.current.delete(e.pointerId);
    dragRef.current.active = false;
    pinchStart.current = null;
  };

  return (
    <div className="zm-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Image zoom">
      <button className="zm-close" onClick={onClose} aria-label="Close">✕</button>

      {hasPrev && onPrev && (
        <button className="zm-nav zm-nav--prev" onClick={(e) => { e.stopPropagation(); onPrev(); }} aria-label="Previous image">‹</button>
      )}
      {hasNext && onNext && (
        <button className="zm-nav zm-nav--next" onClick={(e) => { e.stopPropagation(); onNext(); }} aria-label="Next image">›</button>
      )}

      {scale > 1.05 && (
        <div className="zm-badge">{Math.round(scale * 10) / 10}×</div>
      )}

      <img
        src={src}
        alt={alt ?? 'Zoomed image'}
        className="zm-img"
        style={{
          transform: `scale(${scale}) translate(${offset.x / scale}px, ${offset.y / scale}px)`,
          cursor: scale > 1 ? 'grab' : 'default',
          transformOrigin: 'center center',
        }}
        onClick={(e) => e.stopPropagation()}
        onWheel={(e) => {
          const delta = e.deltaY > 0 ? -0.3 : 0.3;
          const next = parseFloat(Math.max(1, Math.min(scaleRef.current + delta, 8)).toFixed(1));
          setScale(next);
          if (next <= 1) setOffset({ x: 0, y: 0 });
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        draggable={false}
      />

      <div className="zm-hints">
        {hasPrev && <span>← prev</span>}
        <span>scroll / Z zoom</span>
        {hasNext && <span>→ next</span>}
        <span>Esc close</span>
      </div>

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .zm-overlay {
    position: fixed; inset: 0; z-index: 1000;
    background: rgba(0,0,0,0.92);
    display: flex; align-items: center; justify-content: center;
    animation: zm-fade 0.15s ease-out; overflow: hidden;
  }
  @keyframes zm-fade { from { opacity: 0; } to { opacity: 1; } }
  .zm-img {
    max-width: 95vw; max-height: 90vh; object-fit: contain;
    border-radius: var(--radius-xl);
    box-shadow: 0 0 60px rgba(0,0,0,0.8);
    user-select: none; -webkit-touch-callout: none; -webkit-user-select: none;
    touch-action: none;
  }
  .zm-close {
    position: absolute; top: 20px; right: 20px;
    font-size: 18px; color: #fff; background: rgba(255,255,255,0.1);
    border-radius: 10px; padding: 8px 13px; line-height: 1;
    transition: background 160ms ease; z-index: 2;
  }
  .zm-close:hover { background: rgba(255,255,255,0.2); }
  .zm-badge {
    position: absolute; top: 20px; left: 50%; transform: translateX(-50%);
    background: rgba(0,0,0,0.6); color: rgba(255,255,255,0.85);
    font-family: var(--mono); font-size: 12px; letter-spacing: 0.1em;
    padding: 4px 10px; border-radius: 6px; pointer-events: none; z-index: 2;
  }
  .zm-nav {
    position: absolute; top: 50%; transform: translateY(-50%);
    font-size: 48px; line-height: 1; color: rgba(255,255,255,0.7);
    background: rgba(255,255,255,0.08);
    border-radius: 12px; padding: 12px 16px;
    transition: background 160ms ease, color 160ms ease; z-index: 2;
  }
  .zm-nav:hover { background: rgba(255,255,255,0.18); color: #fff; }
  .zm-nav--prev { left: 20px; }
  .zm-nav--next { right: 20px; }
  .zm-hints {
    position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
    display: flex; align-items: center; gap: 20px;
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.12em;
    text-transform: uppercase; color: rgba(255,255,255,0.28);
    pointer-events: none; white-space: nowrap; z-index: 2;
  }
  @media (hover: none), (pointer: coarse) {
    .zm-nav { display: none; }
    .zm-hints { display: none; }
  }
`;
