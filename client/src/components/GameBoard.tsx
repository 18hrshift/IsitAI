import React, { useState, useEffect, useRef } from 'react';
import type { GameMode, ImagePair, GridResponse } from '@shared/types';
import ImageCard from './ImageCard';
import ControlHints from './ControlHints';
import ZoomModal from './ZoomModal';
import { haptic } from '../lib/haptic';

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
  const [zoomed, setZoomed] = useState(false);
  const gridSelectedRef = useRef(gridSelected);

  const modeRef = useRef(mode);
  const gridImagesRef = useRef(gridImages);
  const showAsAiRef = useRef(showAsAi);
  const pairRef = useRef(pair);
  const focusedIdxRef = useRef(focusedIdx);
  const zoomedRef = useRef(zoomed);
  modeRef.current = mode;
  gridImagesRef.current = gridImages;
  showAsAiRef.current = showAsAi;
  pairRef.current = pair;
  focusedIdxRef.current = focusedIdx;
  zoomedRef.current = zoomed;
  gridSelectedRef.current = gridSelected;

  useEffect(() => {
    if (pair) setShowAsAi(Math.random() > 0.5);
  }, [pair?.id]);

  useEffect(() => {
    setFocusedIdx(0);
    setZoomed(false);
  }, [pair?.id, gridImages]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      // ZoomModal intercepts arrow/escape keys when open via capture phase; skip here
      if (zoomedRef.current) return;

      const handledKeys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'w', 'W', 'a', 'A', 's', 'S', 'd', 'D', 'Enter', ' ', 'f', 'F', 'z', 'Z'];
      if (!handledKeys.includes(e.key)) return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();

      const m = modeRef.current;
      const imgs = gridImagesRef.current;
      const idx = focusedIdxRef.current;

      const canZoom =
        (m === 'single-guess' && Boolean(pairRef.current)) ||
        ((m === 'side-by-side' || m === 'side-by-side-mixed') && Boolean(pairRef.current)) ||
        (m === 'grid-hunt' && Boolean(imgs?.[idx]));

      if ((e.key === 'z' || e.key === 'Z') && canZoom) {
        setZoomed(true);
        return;
      }

      const toggleFocusedGrid = () => {
        if (m !== 'grid-hunt' || !imgs?.[idx]) return;
        const id = imgs[idx].id;
        setGridSelected(prev => {
          const next = new Set(prev);
          next.has(id) ? next.delete(id) : next.add(id);
          return next;
        });
        haptic('tap');
      };

      if (e.key === 'Enter' || e.key === ' ') {
        if (m === 'side-by-side' || m === 'side-by-side-mixed') {
          if (e.key !== 'Enter') return;
          const p = pairRef.current;
          if (!p || phase !== 'playing') return;
          const aiIsLeft = showAsAiRef.current;
          onSideBySidePick(idx === 0 ? aiIsLeft : !aiIsLeft);
        } else if (m === 'grid-hunt') {
          if (e.key === 'Enter' && imgs) {
            if (gridSelectedRef.current.size === 0) return;
            const actualAiIds = imgs.filter(img => img.isAi).map(img => img.id);
            onGridSubmit(Array.from(gridSelectedRef.current), actualAiIds);
          } else {
            toggleFocusedGrid();
          }
        }
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        toggleFocusedGrid();
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (m === 'single-guess') {
          const p = pairRef.current;
          if (!p || phase !== 'playing') return;
          onSingleGuess(false, showAsAiRef.current);
        }
        if (m === 'side-by-side' || m === 'side-by-side-mixed') setFocusedIdx(0);
        else if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.max(0, i - 1));
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (m === 'single-guess') {
          const p = pairRef.current;
          if (!p || phase !== 'playing') return;
          onSingleGuess(true, showAsAiRef.current);
        }
        if (m === 'side-by-side' || m === 'side-by-side-mixed') setFocusedIdx(1);
        else if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.min(imgs.length - 1, i + 1));
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.max(0, i - 3));
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        if (m === 'grid-hunt' && imgs) setFocusedIdx(i => Math.min(imgs.length - 1, i + 3));
        return;
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onGridSubmit, onSideBySidePick, onSingleGuess, phase]);

  function getUrlAtIdx(idx: number): string | null {
    if ((mode === 'side-by-side' || mode === 'side-by-side-mixed') && pair) {
      const urls = [
        showAsAi ? pair.aiImageUrl : pair.realImageUrl,
        showAsAi ? pair.realImageUrl : pair.aiImageUrl,
      ];
      return urls[idx] ?? null;
    }
    if (mode === 'single-guess' && pair) return showAsAi ? pair.aiImageUrl : pair.realImageUrl;
    if (mode === 'grid-hunt' && gridImages) return gridImages[idx]?.url ?? null;
    return null;
  }

  function getImageCount(): number {
    if (mode === 'single-guess') return 1;
    if (mode === 'side-by-side' || mode === 'side-by-side-mixed') return 2;
    if (mode === 'grid-hunt' && gridImages) return gridImages.length;
    return 1;
  }

  const zoomSrc = getUrlAtIdx(focusedIdx);
  const imgCount = getImageCount();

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
            onZoom={() => setZoomed(true)}
          />
        </div>
        {phase === 'playing' && (
          <div className="single-actions">
            <button className="verdict-btn verdict-btn--real" onClick={() => { haptic('tap'); onSingleGuess(false, isAi); }}>
              <span className="verdict-dir verdict-dir--real">←</span>
              <span className="verdict-text">
                <p className="verdict-label">Real photo</p>
                <p className="verdict-sub">Click to pick</p>
              </span>
            </button>
            <button className="verdict-btn verdict-btn--ai" onClick={() => { haptic('tap'); onSingleGuess(true, isAi); }}>
              <span className="verdict-dir verdict-dir--ai">→</span>
              <span className="verdict-text">
                <p className="verdict-label">AI-generated</p>
                <p className="verdict-sub">Click to pick</p>
              </span>
            </button>
          </div>
        )}
        <ControlHints
          desktop="Click Real photo or AI-generated to judge. ←/A picks Real, →/D picks AI. Right-click or Z zooms."
          touch="Tap image to zoom and inspect. Use the verdict buttons below to judge."
          actions={phase === 'playing' ? [
            { id: 'real', label: 'Real', hint: '←', onClick: () => { haptic('tap'); onSingleGuess(false, isAi); } },
            { id: 'ai', label: 'AI', hint: '→', onClick: () => { haptic('tap'); onSingleGuess(true, isAi); }, tone: 'primary' },
          ] : []}
          className="gb-controls"
        />
        {zoomed && zoomSrc && (
          <ZoomModal src={zoomSrc} alt="Zoomed image" onClose={() => setZoomed(false)} />
        )}
        <style>{gbStyles}</style>
      </div>
    );
  }

  if ((mode === 'side-by-side' || mode === 'side-by-side-mixed') && pair) {
    const swapped = showAsAi;
    const leftUrl  = swapped ? pair.aiImageUrl  : pair.realImageUrl;
    const rightUrl = swapped ? pair.realImageUrl : pair.aiImageUrl;
    const aiIsLeft = swapped;
    const pickSide = (idx: number, pickedCorrectly: boolean) => {
      if (phase !== 'playing') return;
      if (focusedIdx !== idx) {
        setFocusedIdx(idx);
        haptic('tap');
        return;
      }
      haptic('tap');
      onSideBySidePick(pickedCorrectly);
    };

    return (
      <div className="gb gb--sbs">
        <div className="sbs">
          <ImageCard
            src={leftUrl}
            alt="Image A"
            variant="sbs"
            badge="A"
            onClick={phase === 'playing' ? () => pickSide(0, aiIsLeft) : undefined}
            onZoom={() => { setFocusedIdx(0); setZoomed(true); }}
            touchTapBehavior="zoom"
            revealed={phase === 'revealing'}
            revealLabel={aiIsLeft ? 'AI' : 'REAL'}
            revealCorrect={aiIsLeft}
            focused={focusedIdx === 0}
          />
          <div className="vs">
            <div className="vs-line" />
            <div className="vs-mark">vs</div>
            <div className="vs-hint">← → / A D focus · Enter picks<br />right-click or Z to zoom</div>
            <div className="vs-line" />
          </div>
          <ImageCard
            src={rightUrl}
            alt="Image B"
            variant="sbs"
            badge="B"
            onClick={phase === 'playing' ? () => pickSide(1, !aiIsLeft) : undefined}
            onZoom={() => { setFocusedIdx(1); setZoomed(true); }}
            touchTapBehavior="zoom"
            revealed={phase === 'revealing'}
            revealLabel={!aiIsLeft ? 'AI' : 'REAL'}
            revealCorrect={!aiIsLeft}
            focused={focusedIdx === 1}
          />
        </div>
        <ControlHints
          desktop="Click once to focus, click focused image again to pick it as AI. Arrows/WASD focus, Enter picks, Z zooms."
          touch="Tap an image to zoom and inspect. Use the buttons below to pick which one is AI."
          actions={phase === 'playing' ? [
            { id: 'pick-a', label: 'A is AI', hint: focusedIdx === 0 ? 'Enter' : undefined, onClick: () => { haptic('tap'); onSideBySidePick(aiIsLeft); }, tone: focusedIdx === 0 ? 'primary' : 'default' },
            { id: 'pick-b', label: 'B is AI', hint: focusedIdx === 1 ? 'Enter' : undefined, onClick: () => { haptic('tap'); onSideBySidePick(!aiIsLeft); }, tone: focusedIdx === 1 ? 'primary' : 'default' },
            { id: 'zoom', label: 'Zoom', hint: 'Z', onClick: () => setZoomed(true), disabled: !zoomSrc },
          ] : []}
          className="gb-controls"
        />
        {zoomed && zoomSrc && (
          <ZoomModal
            src={zoomSrc}
            alt={`Image ${focusedIdx === 0 ? 'A' : 'B'}`}
            onClose={() => setZoomed(false)}
            onPrev={focusedIdx > 0 ? () => setFocusedIdx(0) : undefined}
            onNext={focusedIdx < 1 ? () => setFocusedIdx(1) : undefined}
            hasPrev={focusedIdx > 0}
            hasNext={focusedIdx < imgCount - 1}
          />
        )}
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
                onClick={phase === 'playing' ? () => { haptic('tap'); toggle(img.id, i); } : undefined}
                onZoom={() => { setFocusedIdx(i); setZoomed(true); }}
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
              <span>Arrows/WASD navigate · Z zoom · click to mark AI</span>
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
        <ControlHints
          desktop="Click to mark as AI. Arrows/WASD navigate, Z zooms focused, Enter submits."
          touch="Tap any image to zoom and inspect. Use Mark AI button to flag."
          actions={phase === 'playing' ? [
            { id: 'toggle', label: gridSelected.has(gridImages[focusedIdx]?.id) ? 'Unmark' : 'Mark AI', onClick: () => gridImages[focusedIdx] && toggle(gridImages[focusedIdx].id, focusedIdx), tone: gridSelected.has(gridImages[focusedIdx]?.id) ? 'danger' : 'primary' },
            { id: 'zoom', label: 'Zoom', hint: 'Z', onClick: () => setZoomed(true), disabled: !gridImages[focusedIdx] },
            { id: 'submit', label: 'Submit', hint: 'Enter', onClick: () => onGridSubmit(Array.from(gridSelected), actualAiIds), disabled: gridSelected.size === 0, tone: 'primary' },
          ] : []}
          className="gb-controls"
        />
        {zoomed && zoomSrc && (
          <ZoomModal
            src={zoomSrc}
            alt={`Image ${focusedIdx + 1}`}
            onClose={() => setZoomed(false)}
            onPrev={focusedIdx > 0 ? () => setFocusedIdx(f => f - 1) : undefined}
            onNext={focusedIdx < gridImages.length - 1 ? () => setFocusedIdx(f => f + 1) : undefined}
            hasPrev={focusedIdx > 0}
            hasNext={focusedIdx < gridImages.length - 1}
          />
        )}
        <style>{gbStyles}</style>
      </div>
    );
  }

  return null;
}

const gbStyles = `
  .gb { display: flex; flex-direction: column; align-items: center; gap: 20px; width: 100%; }
  .gb-controls { width: min(760px, 100%); }
  .gb--sbs .gb-controls, .gb--grid .gb-controls { max-width: 1200px; }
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
    border-radius: var(--radius-xl); padding: 18px 22px; text-align: left;
    display: grid; grid-template-columns: 54px 1fr; gap: 16px; align-items: center;
    color: var(--ink); transition: all 160ms ease; cursor: pointer;
  }
  .verdict-btn:hover { border-color: var(--accent); background: color-mix(in oklch, var(--accent-soft) 40%, var(--panel)); }
  .verdict-dir {
    width: 54px; height: 54px; border-radius: 14px;
    border: 1px solid var(--line);
    display: flex; align-items: center; justify-content: center;
    font-size: 22px; transition: transform 160ms cubic-bezier(.2,1.4,.4,1), border-color 160ms ease;
  }
  .verdict-dir--real { background: var(--panel-2); color: var(--ink-2); }
  .verdict-dir--ai   { background: var(--accent-soft); color: var(--accent); border-color: color-mix(in oklch, var(--accent) 35%, var(--line)); }
  .verdict-btn:hover .verdict-dir { transform: scale(1.12); border-color: var(--accent); }
  .verdict-btn--real:hover .verdict-dir { transform: scale(1.12) translateX(-3px); }
  .verdict-btn--ai:hover   .verdict-dir { transform: scale(1.12) translateX(3px); }
  .verdict-label { font-size: 17px; font-weight: 600; margin: 0 0 3px; letter-spacing: -0.005em; }
  .verdict-sub { font-size: 12.5px; color: var(--ink-3); margin: 0; }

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
