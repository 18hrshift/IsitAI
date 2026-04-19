import React, { useState, useEffect, useRef } from 'react';
import type { GameMode, ImagePair, GridResponse } from '@shared/types';
import ImageCard from './ImageCard';

interface GameBoardProps {
  mode: GameMode;
  pair: ImagePair | null;
  gridImages: GridResponse['images'] | null;
  phase: 'loading' | 'playing' | 'revealing' | 'complete';
  lastCorrect: boolean | null;
  onSingleGuess: (guessedAi: boolean, actualIsAi: boolean) => void;
  onSideBySidePick: (pickedCorrectly: boolean) => void;
  onGridSubmit: (selectedIds: string[], actualAiIds: string[]) => void;
}

export default function GameBoard({
  mode,
  pair,
  gridImages,
  phase,
  lastCorrect,
  onSingleGuess,
  onSideBySidePick,
  onGridSubmit,
}: GameBoardProps) {
  const [gridSelected, setGridSelected] = useState<Set<string>>(new Set());
  const [showAsAi, setShowAsAi] = useState<boolean>(() => Math.random() > 0.5);
  const [focusedIdx, setFocusedIdx] = useState(0);
  const [kbZoomed, setKbZoomed] = useState(false);
  const [kbScale, setKbScale] = useState(1);
  const [kbOffset, setKbOffset] = useState({ x: 0, y: 0 });
  const kbDragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const kbZoomedRef = useRef(false);
  const kbScaleRef = useRef(1);

  const modeRef = useRef(mode);
  const gridImagesRef = useRef(gridImages);
  const showAsAiRef = useRef(showAsAi);
  const pairRef = useRef(pair);
  modeRef.current = mode;
  gridImagesRef.current = gridImages;
  showAsAiRef.current = showAsAi;
  pairRef.current = pair;

  useEffect(() => { kbZoomedRef.current = kbZoomed; }, [kbZoomed]);
  useEffect(() => { kbScaleRef.current = kbScale; }, [kbScale]);

  useEffect(() => {
    if (pair) setShowAsAi(Math.random() > 0.5);
  }, [pair?.id]);

  useEffect(() => {
    setFocusedIdx(0);
    setKbZoomed(false);
    setKbScale(1);
    setKbOffset({ x: 0, y: 0 });
  }, [pair?.id, gridImages]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const arrows = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
      if (!arrows.includes(e.key) && e.key !== 'Escape') return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();

      const m = modeRef.current;
      const imgs = gridImagesRef.current;

      if (e.key === 'Escape') {
        setKbZoomed(false); setKbScale(1); setKbOffset({ x: 0, y: 0 }); return;
      }
      if (e.key === 'ArrowUp') {
        if (!kbZoomedRef.current) { setKbZoomed(true); }
        else { const next = Math.min(kbScaleRef.current + 0.5, 8); setKbScale(next); }
        return;
      }
      if (e.key === 'ArrowDown') {
        if (kbZoomedRef.current) {
          const next = Math.max(1, kbScaleRef.current - 0.5);
          setKbScale(next);
          if (next <= 1) { setKbZoomed(false); setKbOffset({ x: 0, y: 0 }); }
        }
        return;
      }
      if (e.key === 'ArrowLeft') {
        if (m === 'side-by-side') setFocusedIdx(0);
        if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.max(0, i - 1));
        setKbScale(1); setKbOffset({ x: 0, y: 0 });
      }
      if (e.key === 'ArrowRight') {
        if (m === 'side-by-side') setFocusedIdx(1);
        if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.min(imgs.length - 1, i + 1));
        setKbScale(1); setKbOffset({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  function getFocusedUrl(): string | null {
    if ((mode === 'side-by-side' || mode === 'side-by-side-mixed') && pair) {
      const urls = [
        showAsAi ? pair.aiImageUrl : pair.realImageUrl,
        showAsAi ? pair.realImageUrl : pair.aiImageUrl,
      ];
      return urls[focusedIdx] ?? urls[0];
    }
    if (mode === 'single-guess' && pair) return showAsAi ? pair.aiImageUrl : pair.realImageUrl;
    if (mode === 'grid-hunt' && gridImages) return gridImages[focusedIdx]?.url ?? null;
    return null;
  }

  const closeKbLightbox = () => { setKbZoomed(false); setKbScale(1); setKbOffset({ x: 0, y: 0 }); };

  const kbLightbox = kbZoomed ? (() => {
    const src = getFocusedUrl();
    if (!src) return null;
    return (
      <div className="kb-lightbox" onClick={closeKbLightbox} role="dialog" aria-modal="true">
        <button className="kb-lightbox__close" onClick={closeKbLightbox} aria-label="Close">✕</button>
        {kbScale > 1 && (
          <div className="kb-lightbox__zoom-badge">{Math.round(kbScale * 10) / 10}×</div>
        )}
        <img
          src={src}
          alt="Zoomed"
          className="kb-lightbox__img"
          style={{
            transform: `scale(${kbScale}) translate(${kbOffset.x / kbScale}px, ${kbOffset.y / kbScale}px)`,
            cursor: kbScale > 1 ? 'grab' : 'default',
            transformOrigin: 'center center',
          }}
          onClick={(e) => e.stopPropagation()}
          onWheel={(e) => {
            const delta = e.deltaY > 0 ? -0.3 : 0.3;
            const next = Math.max(1, Math.min(kbScaleRef.current + delta, 8));
            setKbScale(next);
            if (next <= 1) setKbOffset({ x: 0, y: 0 });
          }}
          onPointerDown={(e) => {
            if (kbScaleRef.current <= 1) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            kbDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
          }}
          onPointerMove={(e) => {
            if (!kbDragRef.current.active) return;
            const dx = e.clientX - kbDragRef.current.lastX;
            const dy = e.clientY - kbDragRef.current.lastY;
            kbDragRef.current.lastX = e.clientX;
            kbDragRef.current.lastY = e.clientY;
            setKbOffset(off => ({ x: off.x + dx, y: off.y + dy }));
          }}
          onPointerUp={() => { kbDragRef.current.active = false; }}
          onPointerCancel={() => { kbDragRef.current.active = false; }}
          draggable={false}
        />
        <style>{kbLightboxStyles}</style>
      </div>
    );
  })() : null;

  if (phase === 'loading') {
    return (
      <div className="gb gb--loading">
        <span className="gb__loader">LOADING…</span>
        <style>{gbStyles}</style>
      </div>
    );
  }

  if (mode === 'single-guess' && pair) {
    const imageUrl = showAsAi ? pair.aiImageUrl : pair.realImageUrl;
    const isAi = showAsAi;

    return (
      <div className="gb gb--single">
        <div className="single-photo-wrap">
          <ImageCard
            src={imageUrl}
            alt="Analyze this image"
            revealed={phase === 'revealing'}
            revealLabel={isAi ? 'AI GENERATED' : 'REAL PHOTO'}
            revealCorrect={lastCorrect ?? false}
            focused={true}
            variant="default"
          />
        </div>
        {phase === 'playing' && (
          <div className="single-actions">
            <button className="verdict-btn" onClick={() => onSingleGuess(false, isAi)}>
              <span className="verdict-key">R</span>
              <span className="verdict-text">
                <p className="verdict-label">Real photo</p>
                <p className="verdict-sub">Taken with a camera</p>
              </span>
              <span className="verdict-arrow">→</span>
            </button>
            <button className="verdict-btn" onClick={() => onSingleGuess(true, isAi)}>
              <span className="verdict-key">A</span>
              <span className="verdict-text">
                <p className="verdict-label">AI-generated</p>
                <p className="verdict-sub">Made by a model</p>
              </span>
              <span className="verdict-arrow">→</span>
            </button>
          </div>
        )}
        {kbLightbox}
        <style>{gbStyles}</style>
      </div>
    );
  }

  if ((mode === 'side-by-side' || mode === 'side-by-side-mixed') && pair) {
    const swapped = showAsAi;
    const leftUrl  = swapped ? pair.aiImageUrl  : pair.realImageUrl;
    const rightUrl = swapped ? pair.realImageUrl : pair.aiImageUrl;
    const aiIsLeft = swapped;

    return (
      <div className="gb gb--sbs">
        <div className="sbs">
          <ImageCard
            src={leftUrl}
            alt="Image A"
            variant="sbs"
            badge="A"
            onClick={phase === 'playing' ? () => onSideBySidePick(aiIsLeft) : undefined}
            revealed={phase === 'revealing'}
            revealLabel={aiIsLeft ? 'AI' : 'REAL'}
            revealCorrect={aiIsLeft ? (lastCorrect ?? false) : !(lastCorrect ?? true)}
            focused={focusedIdx === 0}
          />
          <div className="vs">
            <div className="vs-line" />
            <div className="vs-mark">vs</div>
            <div className="vs-hint">← → to switch<br />↑↓ or scroll to zoom<br />drag to pan</div>
            <div className="vs-line" />
          </div>
          <ImageCard
            src={rightUrl}
            alt="Image B"
            variant="sbs"
            badge="B"
            onClick={phase === 'playing' ? () => onSideBySidePick(!aiIsLeft) : undefined}
            revealed={phase === 'revealing'}
            revealLabel={!aiIsLeft ? 'AI' : 'REAL'}
            revealCorrect={!aiIsLeft ? (lastCorrect ?? false) : !(lastCorrect ?? true)}
            focused={focusedIdx === 1}
          />
        </div>
        {kbLightbox}
        <style>{gbStyles}</style>
      </div>
    );
  }

  if (mode === 'grid-hunt' && gridImages) {
    const toggle = (id: string, idx: number) => {
      setFocusedIdx(idx);
      setGridSelected(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
      });
    };
    const actualAiIds = gridImages.filter(img => img.isAi).map(img => img.id);

    return (
      <div className="gb gb--grid">
        <div className="hunt-grid">
          {gridImages.map((img, i) => (
            <div key={img.id} className="hunt-grid-item" style={{ animationDelay: `${i * 50}ms` }}>
              <ImageCard
                src={img.url}
                alt={`Image ${i + 1}`}
                variant="grid"
                badge={`#${String(i + 1).padStart(2, '0')}`}
                onClick={phase === 'playing' ? () => toggle(img.id, i) : undefined}
                selected={gridSelected.has(img.id)}
                revealed={phase === 'revealing'}
                revealLabel={img.isAi ? 'AI' : 'REAL'}
                revealCorrect={img.isAi ? gridSelected.has(img.id) : !gridSelected.has(img.id)}
                focused={focusedIdx === i}
              />
            </div>
          ))}
        </div>
        {phase === 'playing' && (
          <div className="hunt-footer">
            <div className="hunt-count">
              Selected <strong>{gridSelected.size}</strong> of {gridImages.length}
              <span>← → to navigate · ↑↓ or scroll to zoom · drag to pan</span>
            </div>
            <button
              className="btn-primary-sm"
              disabled={gridSelected.size === 0}
              onClick={() => onGridSubmit(Array.from(gridSelected), actualAiIds)}
            >
              Submit guesses →
            </button>
          </div>
        )}
        {kbLightbox}
        <style>{gbStyles}</style>
      </div>
    );
  }

  return null;
}

const gbStyles = `
  .gb { display: flex; flex-direction: column; align-items: center; gap: 20px; width: 100%; }
  .gb--loading { min-height: 300px; justify-content: center; }
  .gb__loader {
    font-family: var(--mono); font-size: 12px; letter-spacing: 0.2em;
    color: var(--accent); animation: gb-blink 1s step-end infinite;
  }
  @keyframes gb-blink { 50% { opacity: 0; } }

  /* Single */
  .gb--single { align-items: center; }
  .single-photo-wrap { width: min(760px, 100%); aspect-ratio: 4 / 3; }
  .single-photo-wrap .photo { width: 100%; height: 100%; }
  .single-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; width: min(760px, 100%); }
  .verdict-btn {
    background: var(--panel); border: 1px solid var(--line-strong);
    border-radius: var(--radius-xl); padding: 20px 22px; text-align: left;
    display: grid; grid-template-columns: 46px 1fr auto; gap: 16px; align-items: center;
    color: var(--ink); transition: all 160ms ease; cursor: pointer;
  }
  .verdict-btn:hover { border-color: var(--accent); background: color-mix(in oklch, var(--accent-soft) 40%, var(--panel)); }
  .verdict-key {
    width: 46px; height: 46px; border-radius: 12px;
    background: var(--panel-2); border: 1px solid var(--line);
    display: flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: 13px; font-weight: 600;
  }
  .verdict-label { font-size: 17px; font-weight: 600; margin: 0 0 3px; letter-spacing: -0.005em; }
  .verdict-sub { font-size: 12.5px; color: var(--ink-3); margin: 0; }
  .verdict-arrow { color: var(--ink-3); font-size: 18px; transition: color 160ms ease; }
  .verdict-btn:hover .verdict-arrow { color: var(--accent); }

  /* Side by side */
  .gb--sbs { width: 100%; }
  .sbs {
    display: grid; grid-template-columns: 1fr auto 1fr;
    align-items: stretch; width: 100%; max-width: 1400px;
  }
  .vs {
    display: flex; flex-direction: column; align-items: center;
    justify-content: center; padding: 0 28px; gap: 14px;
  }
  .vs-line {
    width: 1px; flex: 1; min-height: 40px;
    background: linear-gradient(to bottom, transparent, var(--line) 30%, var(--line) 70%, transparent);
  }
  .vs-mark {
    font-family: var(--display); font-style: italic;
    font-size: 64px; font-weight: 300; color: var(--accent);
    letter-spacing: -0.04em; line-height: 1;
    font-variation-settings: "opsz" 144, "SOFT" 100;
  }
  .vs-hint {
    font-family: var(--mono); font-size: 10px; letter-spacing: 0.14em;
    text-transform: uppercase; color: var(--ink-3); text-align: center; line-height: 1.8;
  }

  /* Grid hunt */
  .gb--grid { width: 100%; max-width: 1200px; }
  .hunt-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; width: 100%; }
  .hunt-grid-item { animation: hunt-in 0.3s ease-out both; }
  @keyframes hunt-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  .hunt-footer {
    display: flex; justify-content: space-between; align-items: center;
    padding: 14px 20px; background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius-xl); width: 100%;
  }
  .hunt-count { font-family: var(--mono); font-size: 12.5px; color: var(--ink-2); display: flex; align-items: center; gap: 16px; }
  .hunt-count strong { color: var(--accent); font-weight: 600; }
  .hunt-count span { color: var(--ink-3); font-size: 11px; letter-spacing: 0.08em; }
  .btn-primary-sm {
    background: var(--accent); color: var(--on-accent);
    padding: 10px 20px; border-radius: 99px; font-size: 14px; font-weight: 600;
    display: inline-flex; align-items: center; gap: 8px;
    transition: filter 160ms ease, transform 100ms ease;
  }
  .btn-primary-sm:hover { filter: brightness(1.08); }
  .btn-primary-sm:active { transform: translateY(1px); }
  .btn-primary-sm:disabled { background: var(--panel-2); color: var(--ink-3); cursor: not-allowed; }

  @media (max-width: 900px) {
    .sbs { grid-template-columns: 1fr; }
    .vs { flex-direction: row; padding: 12px 0; }
    .vs-line { display: none; }
    .vs-mark { font-size: 40px; }
    .hunt-grid { grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .hunt-footer { flex-direction: column; gap: 12px; }
    .btn-primary-sm { width: 100%; justify-content: center; }
  }
  @media (max-width: 600px) {
    .single-actions { grid-template-columns: 1fr; }
    .hunt-grid { grid-template-columns: repeat(3, 1fr); gap: 6px; }
  }
`;

const kbLightboxStyles = `
  .kb-lightbox {
    position: fixed; inset: 0; z-index: 1000;
    background: rgba(0,0,0,0.92);
    display: flex; align-items: center; justify-content: center;
    animation: lb-fade 0.15s ease-out; overflow: hidden;
  }
  @keyframes lb-fade { from { opacity: 0; } to { opacity: 1; } }
  .kb-lightbox__img {
    max-width: 95vw; max-height: 92vh; object-fit: contain;
    border-radius: var(--radius-xl);
    box-shadow: 0 0 60px rgba(0,0,0,0.8);
    user-select: none;
  }
  .kb-lightbox__close {
    position: absolute; top: 20px; right: 20px;
    font-size: 18px; color: #fff; background: rgba(255,255,255,0.1);
    border-radius: 10px; padding: 8px 12px; line-height: 1;
    transition: background 160ms ease; z-index: 1;
  }
  .kb-lightbox__close:hover { background: rgba(255,255,255,0.2); }
  .kb-lightbox__zoom-badge {
    position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%);
    background: rgba(0,0,0,0.6); color: rgba(255,255,255,0.85);
    font-family: var(--mono); font-size: 12px; letter-spacing: 0.1em;
    padding: 4px 10px; border-radius: 6px; pointer-events: none; z-index: 1;
  }
`;
