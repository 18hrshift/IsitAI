import React, { useState, useEffect } from 'react';
import type { PracticeRound } from '@shared/practice';
import ImageCard from './ImageCard';
import { useImageReadiness } from '../hooks/useImageReadiness';
import ControlHints from './ControlHints';
import ZoomModal from './ZoomModal';

export default function PuzzleBoard({
  puzzle,
  flagged,
  revealed,
  onToggleFlag,
  onSubmit,
  phase,
  busy = false,
  error,
}: {
  puzzle: Pick<PracticeRound, 'images' | 'rowCounts' | 'colCounts' | 'rows' | 'cols'>;
  flagged: Set<string>;
  revealed: boolean;
  onToggleFlag: (id: string) => void;
  onSubmit: () => void;
  phase: 'playing' | 'revealing';
  busy?: boolean;
  error?: string | null;
}) {
  const readiness = useImageReadiness(puzzle.images.map((img) => img.url));
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    if (revealed) setIndex(null);
  }, [revealed]);
  const current = index === null ? null : puzzle.images[index];
  return (
    <div className="game-board">
      <p className="board-instruction">
        Each number tells you how many AI photos are in that row or column. Open a photo to inspect
        and mark it.
      </p>
      {readiness.failed && (
        <div className="game-error" role="alert">
          Some photos could not load.
          <button className="game-action" onClick={readiness.retry}>
            Retry images
          </button>
        </div>
      )}
      <p className="board-status">
        {flagged.size} marked · {puzzle.rowCounts.reduce((a, b) => a + b, 0)} AI photos to find
      </p>
      <div
        className="board-grid"
        style={{ gridTemplateColumns: `24px repeat(${puzzle.cols}, minmax(0, 1fr))` }}
      >
        <span />
        {puzzle.colCounts.map((n, i) => (
          <span className="board-count" key={i} aria-label={`Column ${i + 1}: ${n} AI photos`}>
            {n}
          </span>
        ))}
        {Array.from({ length: puzzle.rows }, (_, r) => (
          <React.Fragment key={r}>
            <span
              className="board-count"
              aria-label={`Row ${r + 1}: ${puzzle.rowCounts[r]} AI photos`}
            >
              {puzzle.rowCounts[r]}
            </span>
            {puzzle.images
              .filter((img) => img.row === r)
              .map((img) => (
                <ImageCard
                  key={img.id + readiness.attempt}
                  src={img.url}
                  alt={`row ${img.row + 1}, column ${img.col + 1}`}
                  selected={flagged.has(img.id)}
                  revealed={revealed}
                  revealLabel={img.isAi ? 'AI' : 'Real'}
                  inspectLabel={revealed && img.compare ? 'Compare ⟷' : undefined}
                  onZoom={() => setIndex(puzzle.images.indexOf(img))}
                />
              ))}
          </React.Fragment>
        ))}
      </div>
      {phase === 'playing' && (
        <ControlHints
          desktop={
            readiness.ready
              ? 'You can change your marks until you check the board.'
              : 'Loading photos...'
          }
          actions={[
            {
              id: 'check',
              label: busy ? 'Checking…' : 'Check my picks',
              disabled: busy || !readiness.ready,
              tone: 'primary',
              onClick: onSubmit,
            },
          ]}
        />
      )}
      {current && (
        <ZoomModal
          notice={error}
          src={current.url}
          alt={`Row ${current.row + 1}, column ${current.col + 1}`}
          compare={
            revealed && current.compare
              ? {
                  realSrc: current.compare.realUrl,
                  aiSrc: current.compare.aiUrl,
                  clues: current.clues,
                  tellUrl: current.compare.tellUrl,
                }
              : undefined
          }
          caption={
            revealed
              ? current.isAi
                ? 'AI-generated'
                : 'Real photo'
              : flagged.has(current.id)
                ? 'Marked as AI'
                : 'Not marked'
          }
          onClose={() => setIndex(null)}
          hasPrev={index! > 0}
          hasNext={index! < puzzle.images.length - 1}
          onPrev={index! > 0 ? () => setIndex((i) => i! - 1) : undefined}
          onNext={index! < puzzle.images.length - 1 ? () => setIndex((i) => i! + 1) : undefined}
          actions={
            revealed
              ? []
              : [
                  {
                    id: 'flag',
                    label: flagged.has(current.id) ? 'Remove AI mark' : 'Mark this image as AI',
                    disabled: busy,
                    pressed: flagged.has(current.id),
                    onClick: () => onToggleFlag(current.id),
                  },
                ]
          }
        />
      )}
    </div>
  );
}
