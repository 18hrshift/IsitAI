import React, { useState } from 'react';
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

  React.useEffect(() => {
    if (pair) {
      setShowAsAi(Math.random() > 0.5);
    }
  }, [pair?.id]);

  if (phase === 'loading') {
    return (
      <div className="gameboard gameboard--loading">
        <div className="gameboard__loader">
          <span className="gameboard__loader-text">LOADING SURVEILLANCE DATA...</span>
        </div>
        <style>{gameboardStyles}</style>
      </div>
    );
  }

  if (mode === 'single-guess' && pair) {
    const imageUrl = showAsAi ? pair.aiImageUrl : pair.realImageUrl;
    const isActuallyAi = showAsAi;

    return (
      <div className="gameboard gameboard--single">
        <ImageCard
          src={imageUrl}
          alt="Analyze this image"
          revealed={phase === 'revealing'}
          revealLabel={isActuallyAi ? 'AI GENERATED' : 'REAL PHOTO'}
          revealCorrect={lastCorrect ?? false}
        />
        {phase === 'playing' && (
          <div className="gameboard__actions">
            <button
              className="gameboard__btn gameboard__btn--real"
              onClick={() => onSingleGuess(false, isActuallyAi)}
            >
              REAL PHOTO
            </button>
            <button
              className="gameboard__btn gameboard__btn--ai"
              onClick={() => onSingleGuess(true, isActuallyAi)}
            >
              AI GENERATED
            </button>
          </div>
        )}
        <style>{gameboardStyles}</style>
      </div>
    );
  }

  if (mode === 'side-by-side' && pair) {
    const swapped = showAsAi;
    const leftUrl = swapped ? pair.aiImageUrl : pair.realImageUrl;
    const rightUrl = swapped ? pair.realImageUrl : pair.aiImageUrl;
    const aiIsLeft = swapped;

    return (
      <div className="gameboard gameboard--sidebyside">
        <div className="gameboard__pair">
          <div className="gameboard__pair-item">
            <span className="gameboard__pair-label">A</span>
            <ImageCard
              src={leftUrl}
              alt="Image A"
              onClick={phase === 'playing' ? () => onSideBySidePick(aiIsLeft) : undefined}
              revealed={phase === 'revealing'}
              revealLabel={aiIsLeft ? 'AI' : 'REAL'}
              revealCorrect={aiIsLeft ? (lastCorrect ?? false) : !(lastCorrect ?? true)}
            />
          </div>
          <div className="gameboard__vs">VS</div>
          <div className="gameboard__pair-item">
            <span className="gameboard__pair-label">B</span>
            <ImageCard
              src={rightUrl}
              alt="Image B"
              onClick={phase === 'playing' ? () => onSideBySidePick(!aiIsLeft) : undefined}
              revealed={phase === 'revealing'}
              revealLabel={!aiIsLeft ? 'AI' : 'REAL'}
              revealCorrect={!aiIsLeft ? (lastCorrect ?? false) : !(lastCorrect ?? true)}
            />
          </div>
        </div>
        <p className="gameboard__instruction">Click the image you think is AI-generated</p>
        <style>{gameboardStyles}</style>
      </div>
    );
  }

  if (mode === 'grid-hunt' && gridImages) {
    const toggleSelect = (id: string) => {
      setGridSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    };

    const actualAiIds = gridImages.filter((img) => img.isAi).map((img) => img.id);

    return (
      <div className="gameboard gameboard--grid">
        <div className="gameboard__grid" style={{ '--grid-cols': Math.ceil(Math.sqrt(gridImages.length)) } as React.CSSProperties}>
          {gridImages.map((img, i) => (
            <div key={img.id} className="gameboard__grid-item" style={{ animationDelay: `${i * 60}ms` }}>
              <ImageCard
                src={img.url}
                alt={`Grid image ${i + 1}`}
                onClick={phase === 'playing' ? () => toggleSelect(img.id) : undefined}
                selected={gridSelected.has(img.id)}
                revealed={phase === 'revealing'}
                revealLabel={img.isAi ? 'AI' : 'REAL'}
                revealCorrect={img.isAi ? gridSelected.has(img.id) : !gridSelected.has(img.id)}
              />
            </div>
          ))}
        </div>
        {phase === 'playing' && (
          <div className="gameboard__actions">
            <button
              className="gameboard__btn gameboard__btn--ai"
              onClick={() => onGridSubmit(Array.from(gridSelected), actualAiIds)}
            >
              SUBMIT SELECTIONS ({gridSelected.size})
            </button>
          </div>
        )}
        <style>{gameboardStyles}</style>
      </div>
    );
  }

  return null;
}

const gameboardStyles = `
  .gameboard {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-6);
    width: 100%;
  }
  .gameboard--loading {
    min-height: 300px;
    justify-content: center;
  }
  .gameboard__loader-text {
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    color: var(--color-accent);
    animation: blink 1s step-end infinite;
    letter-spacing: 0.1em;
  }
  @keyframes blink {
    50% { opacity: 0; }
  }
  .gameboard--single .image-card {
    width: 100%;
    max-width: 640px;
  }
  .gameboard__actions {
    display: flex;
    gap: var(--space-4);
  }
  .gameboard__btn {
    font-family: var(--font-mono);
    font-size: var(--text-base);
    font-weight: 700;
    padding: var(--space-3) var(--space-8);
    border-radius: var(--radius-md);
    border: 2px solid;
    letter-spacing: 0.05em;
    transition: all var(--transition-fast);
  }
  .gameboard__btn--real {
    border-color: var(--color-success);
    color: var(--color-success);
    background: var(--color-success-dim);
  }
  .gameboard__btn--real:hover {
    background: var(--color-success);
    color: var(--color-bg);
  }
  .gameboard__btn--ai {
    border-color: var(--color-accent);
    color: var(--color-accent);
    background: var(--color-accent-dim);
  }
  .gameboard__btn--ai:hover {
    background: var(--color-accent);
    color: var(--color-bg);
  }
  .gameboard__pair {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    width: 100%;
    max-width: 900px;
  }
  .gameboard__pair-item {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }
  .gameboard__pair-label {
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    letter-spacing: 0.1em;
    text-align: center;
  }
  .gameboard__vs {
    font-family: var(--font-mono);
    font-size: var(--text-2xl);
    font-weight: 700;
    color: var(--color-text-muted);
    flex-shrink: 0;
  }
  .gameboard__instruction {
    font-family: var(--font-mono);
    font-size: var(--text-sm);
    color: var(--color-text-muted);
    letter-spacing: 0.05em;
  }
  .gameboard__grid {
    display: grid;
    grid-template-columns: repeat(var(--grid-cols, 3), 1fr);
    gap: var(--space-3);
    width: 100%;
    max-width: 900px;
  }
  .gameboard__grid-item {
    animation: staggerIn 0.3s ease-out both;
  }
  @keyframes staggerIn {
    from { opacity: 0; transform: translateY(10px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @media (max-width: 600px) {
    .gameboard__pair {
      flex-direction: column;
    }
    .gameboard__vs {
      font-size: var(--text-lg);
    }
    .gameboard__actions {
      flex-direction: column;
      width: 100%;
    }
    .gameboard__btn {
      width: 100%;
      text-align: center;
    }
    .gameboard__grid {
      grid-template-columns: repeat(2, 1fr);
    }
  }
`;
