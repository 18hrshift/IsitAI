import React, { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface HoverPreviewProps {
  url: string;
  anchorRect: DOMRect;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

const SCALE_MIN = 1;
const SCALE_MAX = 5;
const SCALE_STEP = 0.2;
const MARGIN = 20;

function calcPos(rect: DOMRect) {
  const w = Math.min(window.innerWidth * 0.58, 860);
  const h = Math.min(window.innerHeight * 0.82, 820);
  const spaceRight = window.innerWidth - rect.right - MARGIN;
  const x = spaceRight >= w + MARGIN ? rect.right + MARGIN : Math.max(MARGIN, rect.left - w - MARGIN);
  const y = Math.max(MARGIN, Math.min(rect.top + rect.height / 2 - h / 2, window.innerHeight - h - MARGIN));
  return { x, y, w, h };
}

export default function HoverPreview({ url, anchorRect, onMouseEnter, onMouseLeave }: HoverPreviewProps) {
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const dragOrigin = useRef({ mx: 0, my: 0, px: 0, py: 0 });
  const { x, y, w, h } = calcPos(anchorRect);

  // Wheel zoom
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setScale(prev => {
        const next = Math.min(SCALE_MAX, Math.max(SCALE_MIN, prev + (e.deltaY < 0 ? SCALE_STEP : -SCALE_STEP)));
        if (next === SCALE_MIN) setPan({ x: 0, y: 0 });
        return next;
      });
    };
    window.addEventListener('wheel', onWheel, { passive: false });
    return () => window.removeEventListener('wheel', onWheel);
  }, []);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    isDragging.current = true;
    dragOrigin.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
  }, [scale, pan]);

  const onMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging.current) return;
    setPan({
      x: dragOrigin.current.px + (e.clientX - dragOrigin.current.mx),
      y: dragOrigin.current.py + (e.clientY - dragOrigin.current.my),
    });
  }, []);

  const onMouseUp = useCallback(() => { isDragging.current = false; }, []);

  const cursor = scale > 1 ? (isDragging.current ? 'grabbing' : 'grab') : 'zoom-in';

  return createPortal(
    <div
      className="hp-card"
      style={{ left: x, top: y, width: w, height: h }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div
        className="hp-img-wrap"
        style={{ cursor }}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
      >
        <img
          src={url}
          alt=""
          className="hp-img"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
          draggable={false}
        />
      </div>
      <div className="hp-footer">
        <span className="hp-zoom">{Math.round(scale * 100)}%</span>
        <span className="hp-hint">{scale > 1 ? 'drag to pan' : 'scroll to zoom · drag to pan'}</span>
      </div>

      <style>{`
        .hp-card {
          position: fixed; z-index: 200; pointer-events: auto;
          border-radius: 16px; overflow: hidden;
          border: 1px solid var(--line);
          box-shadow: 0 32px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04);
          background: var(--panel); display: flex; flex-direction: column;
          animation: hp-in 160ms cubic-bezier(.2,1.3,.4,1) both;
        }
        @keyframes hp-in {
          from { transform: scale(.88); opacity: 0; }
          to   { transform: scale(1);   opacity: 1; }
        }
        .hp-img-wrap {
          flex: 1; overflow: hidden;
          display: flex; align-items: center; justify-content: center;
          background: #000; user-select: none;
        }
        .hp-img {
          width: 100%; height: 100%; object-fit: cover; display: block;
          pointer-events: none; transform-origin: center center;
          transition: transform 60ms ease-out;
          will-change: transform;
        }
        .hp-footer {
          display: flex; align-items: center; justify-content: space-between;
          padding: 10px 16px; border-top: 1px solid var(--line); flex-shrink: 0;
        }
        .hp-zoom {
          font-family: var(--mono); font-size: 11px; font-weight: 700;
          letter-spacing: 0.1em; color: var(--accent);
        }
        .hp-hint {
          font-family: var(--mono); font-size: 10px; letter-spacing: 0.12em;
          text-transform: uppercase; color: var(--ink-3);
        }
      `}</style>
    </div>,
    document.body,
  );
}
