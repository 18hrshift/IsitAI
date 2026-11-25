import React, { useEffect, useState } from 'react';
import type { GameMode } from '@shared/types';
import type { PracticeImage } from '@shared/practice';
import ImageCard from './ImageCard';
import { useImageReadiness } from '../hooks/useImageReadiness';
import ControlHints, { type ControlAction } from './ControlHints';
import ZoomModal from './ZoomModal';

interface Props {
  mode: GameMode;
  images: PracticeImage[];
  phase: 'loading' | 'playing' | 'revealing' | 'complete';
  lastCorrect: boolean | null;
  busy?: boolean;
  error?: string | null;
  onSingleGuess: (guessedAi: boolean) => void;
  onSideBySidePick: (id: string) => void;
  onGridSubmit: (selectedIds: string[]) => void;
}

// Round identity owns all local selection state; the parent keys this component per round.
export default function GameBoard({
  mode,
  images: sourceImages,
  phase,
  busy = false,
  error,
  onSingleGuess,
  onSideBySidePick,
  onGridSubmit,
}: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [inspecting, setInspecting] = useState<number | null>(null);
  const single = mode === 'single-guess';
  const grid = mode === 'grid-hunt';
  const images = sourceImages.map((img, i) => ({
    ...img,
    label: grid ? `Image ${i + 1}` : single ? 'this photo' : `Image ${i === 0 ? 'A' : 'B'}`,
  }));
  const {
    ready,
    failed: imageError,
    attempt,
    retry: retryImages,
  } = useImageReadiness(images.map((img) => img.url));
  useEffect(() => {
    if (phase === 'revealing') setInspecting(null);
  }, [phase]);
  const disabled = busy || !ready || phase !== 'playing';
  const toggle = (id: string) => {
    if (disabled) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const answers: ControlAction[] = single
    ? [
        { id: 'real', label: 'Real photo', onClick: () => onSingleGuess(false), disabled },
        { id: 'ai', label: 'AI-generated', onClick: () => onSingleGuess(true), disabled },
      ]
    : grid
      ? [
          {
            id: 'submit',
            label: busy ? 'Checking…' : `Check ${selected.size} marked`,
            tone: 'primary',
            disabled: disabled || selected.size === 0,
            onClick: () => onGridSubmit([...selected]),
          },
        ]
      : [
          {
            id: 'a',
            label: 'Image A is AI',
            onClick: () => onSideBySidePick(images[0].id),
            disabled,
          },
          {
            id: 'b',
            label: 'Image B is AI',
            onClick: () => onSideBySidePick(images[1].id),
            disabled,
          },
        ];
  const current = inspecting === null ? null : images[inspecting];
  const instruction = grid
    ? 'Open a photo to inspect it. Mark the AI images, then check your picks.'
    : single
      ? 'Open the photo for a closer look, then choose your answer.'
      : 'One photo is AI-generated. Open either for a closer look, then choose below.';
  if (phase === 'loading') return <p role="status">Getting your next images…</p>;
  return (
    <div className={`game-board ${single ? 'game-board--single' : ''}`}>
      <p className="board-instruction">{instruction}</p>
      {imageError && (
        <div role="alert" className="game-error">
          Some photos couldn’t load.
          <button className="game-action" onClick={retryImages}>
            Retry images
          </button>
        </div>
      )}
      <div className={grid ? 'hunt-grid' : single ? 'single-photo-wrap' : 'comparison-grid'}>
        {images.map((img, i) => (
          <div key={img.id}>
            <ImageCard
              key={img.id + '-' + attempt}
              src={img.url}
              alt={img.label}
              variant={grid ? 'grid' : single ? 'default' : 'sbs'}
              badge={single ? undefined : grid ? String(i + 1) : i === 0 ? 'A' : 'B'}
              selected={selected.has(img.id)}
              onZoom={() => setInspecting(i)}
              revealed={phase === 'revealing'}
              revealLabel={img.isAi ? 'AI-generated' : 'Real photo'}
              clues={img.clues}
              inspectLabel={phase === 'revealing' && img.compare ? 'Compare ⟷' : undefined}
            />
            {grid && phase === 'playing' && (
              <button
                className="tile-mark"
                type="button"
                aria-label={`${selected.has(img.id) ? 'Unmark' : 'Mark'} ${img.label} as AI`}
                aria-pressed={selected.has(img.id)}
                disabled={disabled}
                onClick={() => toggle(img.id)}
              >
                {selected.has(img.id) ? '✓ Marked AI' : 'Mark as AI'}
              </button>
            )}
          </div>
        ))}
      </div>
      {phase === 'playing' && (
        <ControlHints
          desktop={
            busy
              ? 'Checking your answer…'
              : !ready && !imageError
                ? 'Loading photos…'
                : grid
                  ? `${selected.size} marked as AI`
                  : 'What do you think?'
          }
          actions={answers}
        />
      )}
      {current && (
        <ZoomModal
          notice={error}
          src={current.url}
          alt={current.label}
          onClose={() => setInspecting(null)}
          compare={
            phase === 'revealing' && current.compare
              ? {
                  realSrc: current.compare.realUrl,
                  aiSrc: current.compare.aiUrl,
                  clues: current.clues,
                  tellUrl: current.compare.tellUrl,
                }
              : undefined
          }
          caption={
            phase === 'revealing'
              ? current.compare
                ? `You saw the ${current.isAi ? 'AI version' : 'real photo'}. Drag to compare.`
                : current.isAi
                  ? 'AI-generated'
                  : 'Real photo'
              : grid
                ? selected.has(current.id)
                  ? 'Marked as AI'
                  : 'Not marked'
                : undefined
          }
          onPrev={inspecting! > 0 ? () => setInspecting((i) => i! - 1) : undefined}
          onNext={inspecting! < images.length - 1 ? () => setInspecting((i) => i! + 1) : undefined}
          hasPrev={inspecting! > 0}
          hasNext={inspecting! < images.length - 1}
          actions={
            phase !== 'playing'
              ? []
              : grid
                ? [
                    {
                      id: 'mark',
                      label: selected.has(current.id) ? 'Remove AI mark' : 'Mark this image as AI',
                      pressed: selected.has(current.id),
                      onClick: () => toggle(current.id),
                      disabled,
                    },
                  ]
                : single
                  ? answers
                  : [
                      {
                        id: 'pick',
                        label: `${current.label} is AI`,
                        disabled,
                        onClick: () => onSideBySidePick(current.id),
                      },
                    ]
          }
        />
      )}
    </div>
  );
}
