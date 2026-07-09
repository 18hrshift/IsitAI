import React, { useState } from 'react';
import Icon from '../lib/icons';
import { useTouchGesture } from '../hooks/useTouchGesture';

interface ImageCardProps {
  src: string;
  alt: string;
  onClick?: () => void;
  onZoom?: () => void;
  touchTapBehavior?: 'click' | 'zoom';
  selected?: boolean;
  focused?: boolean;
  revealed?: boolean;
  revealLabel?: string;
  revealCorrect?: boolean;
  badge?: string;
  variant?: 'default' | 'sbs' | 'grid';
  className?: string;
}

export default function ImageCard({
  src,
  alt,
  onClick,
  onZoom,
  touchTapBehavior = 'zoom',
  selected = false,
  focused = false,
  revealed = false,
  revealLabel,
  revealCorrect,
  badge,
  variant = 'default',
  className = '',
}: ImageCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  // Mouse click = game action. Touch tap = zoom to inspect (avoids accidental selections).
  const gesture = useTouchGesture({
    onTap: onClick,
    onTouchTap: touchTapBehavior === 'click' ? onClick : onZoom,
  });

  const cls = [
    'photo',
    variant === 'sbs' ? 'sbs-photo' : '',
    variant === 'grid' ? 'hunt-cell' : '',
    selected ? 'picked' : '',
    focused ? 'photo--focused' : '',
    revealed ? 'photo--revealed' : '',
    className,
  ].filter(Boolean).join(' ');

  return (
    <div
      className={cls}
      onContextMenu={(e) => { e.preventDefault(); onZoom?.(); }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(); }
      }}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={alt}
      {...gesture}
    >
      {!loaded && !error && <div className="photo-skeleton" />}
      {error && <div className="photo-error"><span>⚠</span><span>Failed to load</span></div>}

      <img
        src={src}
        alt={alt}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        style={{ opacity: loaded && !error ? 1 : 0 }}
        className="photo-img"
        draggable={false}
      />

      {/* Zoom button */}
      {loaded && !error && (
        <button
          className="photo-zoom-btn"
          onClick={(e) => { e.stopPropagation(); onZoom?.(); }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label="Zoom image"
          title="Zoom (right-click or Z)"
        >
          <Icon name="zoom" size={14} />
        </button>
      )}

      {/* Badge (A/B label for SxS, #01 for grid) */}
      {badge && variant === 'sbs' && (
        <span className="sbs-badge">{badge}</span>
      )}
      {badge && variant === 'grid' && (
        <span className="hunt-num">{badge}</span>
      )}

      {/* Grid selected indicator */}
      {variant === 'grid' && (
        <>
          <div className="hunt-ring" />
          <div className="hunt-check"><Icon name="check" size={16} /></div>
        </>
      )}

      {/* Reveal overlay */}
      {revealed && revealLabel && (
        <div className={`photo-reveal ${revealCorrect ? 'photo-reveal--correct' : 'photo-reveal--wrong'}`}>
          {revealLabel}
        </div>
      )}

      <style>{cardStyles}</style>
    </div>
  );
}

const cardStyles = `
  .photo {
    position: relative;
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: var(--radius-xl);
    overflow: hidden;
    transition: transform 200ms ease, border-color 200ms ease;
    touch-action: manipulation;
  }
  .photo--focused {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
  }
  .photo--revealed { pointer-events: none; }
  .photo--revealed .photo-zoom-btn { pointer-events: auto; }

  /* SxS variant */
  .sbs-photo {
    aspect-ratio: 3 / 4;
    max-height: 68vh;
    cursor: pointer;
  }
  .sbs-photo:hover { transform: translateY(-4px); border-color: var(--accent); }
  .sbs-badge {
    position: absolute; top: 16px; right: 16px;
    width: 44px; height: 44px; border-radius: 12px;
    background: var(--bg); border: 1px solid var(--line);
    display: flex; align-items: center; justify-content: center;
    font-family: var(--display); font-size: 22px; font-style: italic; color: var(--ink);
  }

  /* Grid hunt variant */
  .hunt-cell {
    aspect-ratio: 1;
    border-radius: var(--radius-xl);
    overflow: hidden;
    border: 1px solid var(--line);
    cursor: pointer;
    transition: transform 160ms ease;
  }
  .hunt-cell:hover { transform: scale(1.015); }
  .hunt-ring {
    position: absolute; inset: 0;
    box-shadow: inset 0 0 0 3px var(--accent);
    border-radius: var(--radius-xl);
    opacity: 0;
    transition: opacity 160ms ease;
    pointer-events: none;
  }
  .hunt-cell.picked .hunt-ring { opacity: 1; }
  .hunt-check {
    position: absolute; top: 12px; right: 12px;
    width: 32px; height: 32px; border-radius: 99px;
    background: var(--accent); color: var(--on-accent);
    display: flex; align-items: center; justify-content: center;
    transform: scale(0);
    transition: transform 180ms cubic-bezier(.2,1.6,.4,1);
    pointer-events: none;
  }
  .hunt-cell.picked .hunt-check { transform: scale(1); }
  .hunt-num {
    position: absolute; top: 12px; left: 12px;
    padding: 3px 8px; border-radius: 5px;
    background: rgba(0,0,0,0.55); backdrop-filter: blur(4px);
    color: rgba(255,255,255,0.9);
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.1em;
    pointer-events: none;
  }

  /* Image */
  .photo-img {
    width: 100%; height: 100%; object-fit: cover; transition: opacity 250ms ease;
    -webkit-touch-callout: none; user-select: none; -webkit-user-select: none;
  }
  .photo-skeleton {
    position: absolute; inset: 0;
    background: linear-gradient(90deg, var(--panel-2) 25%, var(--panel) 50%, var(--panel-2) 75%);
    background-size: 200% 100%;
    animation: photo-shimmer 1.5s infinite;
  }
  @keyframes photo-shimmer {
    0%   { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }
  .photo-error {
    position: absolute; inset: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 8px; color: var(--ink-3); font-family: var(--mono); font-size: 12px;
  }

  /* Zoom button */
  .photo-zoom-btn {
    position: absolute; top: 10px; left: 10px;
    background: rgba(0,0,0,0.6); color: #fff;
    padding: 6px; border-radius: 8px;
    opacity: 0.45; transition: opacity 160ms ease;
    pointer-events: auto; z-index: 2;
    display: flex; align-items: center; justify-content: center;
  }
  .photo:hover .photo-zoom-btn { opacity: 1; }
  @media (hover: none), (pointer: coarse) {
    .photo-zoom-btn {
      opacity: 0.9;
      min-width: 36px;
      min-height: 36px;
    }
  }

  /* Reveal overlay */
  .photo-reveal {
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: var(--text-lg);
    font-weight: 700; letter-spacing: 0.06em;
    animation: reveal-pop 0.35s cubic-bezier(.2,1.3,.4,1) both;
  }
  .photo-reveal--correct { background: oklch(0.80 0.17 150 / 0.28); color: var(--correct); }
  .photo-reveal--wrong   { background: oklch(0.72 0.22 25  / 0.28); color: var(--wrong); }
  @keyframes reveal-pop {
    from { opacity: 0; transform: scale(1.15); }
    to   { opacity: 1; transform: scale(1); }
  }
`;
