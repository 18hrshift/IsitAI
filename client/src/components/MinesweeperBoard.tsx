import React, { useEffect, useState } from 'react';
import type { PracticeRound, PracticeImage } from '@shared/practice';
import type { CellStatus } from '../hooks/useMinesweeper';
import ImageCard from './ImageCard';
import ControlHints from './ControlHints';
import ZoomModal from './ZoomModal';

export default function MinesweeperBoard({
  board,
  cellStatus,
  phase,
  onReveal,
  onFlag,
  busy = false,
  error,
}: {
  board: Pick<PracticeRound, 'images' | 'rows' | 'cols' | 'mineCount'>;
  cellStatus: Map<string, CellStatus>;
  phase: 'playing' | 'revealing';
  onReveal: (img: PracticeImage) => void;
  onFlag: (id: string) => void;
  busy?: boolean;
  error?: string | null;
}) {
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    if (phase === 'revealing') setIndex(null);
  }, [phase]);
  const current = index === null ? null : board.images[index];
  const status = current ? cellStatus.get(current.id) : null;
  const opened = [...cellStatus.values()].filter((s) => s === 'opened').length;
  const flags = [...cellStatus.values()].filter((s) => s === 'flagged').length;
  return (
    <div className="game-board">
      <p className="board-instruction">
        Open a photo to inspect it. Clear real photos and mark AI photos. Clearing an AI photo ends
        the board.
      </p>
      <p className="board-status">
        {opened} / {board.images.length - board.mineCount} real photos cleared · {flags} /{' '}
        {board.mineCount} AI marked
      </p>
      <div
        className="board-grid"
        style={{ gridTemplateColumns: `repeat(${board.cols}, minmax(0, 1fr))` }}
      >
        {board.images.map((img, i) => (
          <div className="ms-cell-wrap" key={img.id}>
            <ImageCard
              src={img.url}
              alt={`row ${img.row + 1}, column ${img.col + 1}, ${cellStatus.get(img.id)}`}
              onZoom={() => setIndex(i)}
              selected={cellStatus.get(img.id) === 'flagged'}
              revealed={phase === 'revealing'}
              revealLabel={img.isAi ? 'AI' : 'Real'}
              inspectLabel={phase === 'revealing' && img.compare ? 'Compare ⟷' : undefined}
            />
            {cellStatus.get(img.id) === 'opened' && phase === 'playing' && (
              <span className="ms-cell-number" aria-label={`${img.adjacentAi} adjacent AI photos`}>
                {img.adjacentAi || '✓'}
              </span>
            )}
          </div>
        ))}
      </div>
      {phase === 'playing' && (
        <ControlHints
          desktop={
            busy
              ? 'Checking your move…'
              : 'Numbers on cleared photos count nearby AI photos, including diagonals.'
          }
        />
      )}
      {current && (
        <ZoomModal
          notice={error}
          src={current.url}
          alt={`Row ${current.row + 1}, column ${current.col + 1}`}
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
              ? current.isAi
                ? 'AI-generated'
                : 'Real photo'
              : status === 'opened'
                ? `Cleared · ${current.adjacentAi} nearby AI photos`
                : status === 'flagged'
                  ? 'Marked as AI'
                  : 'Not cleared'
          }
          onClose={() => setIndex(null)}
          hasPrev={index! > 0}
          hasNext={index! < board.images.length - 1}
          onPrev={index! > 0 ? () => setIndex((i) => i! - 1) : undefined}
          onNext={index! < board.images.length - 1 ? () => setIndex((i) => i! + 1) : undefined}
          actions={
            phase !== 'playing' || status === 'opened'
              ? []
              : [
                  {
                    id: 'clear',
                    label: busy ? 'Checking…' : 'This is real — clear it',
                    disabled: busy || status === 'flagged',
                    onClick: () => onReveal(current),
                  },
                  {
                    id: 'flag',
                    label: status === 'flagged' ? 'Remove AI mark' : 'Mark as AI',
                    disabled: busy,
                    pressed: status === 'flagged',
                    onClick: () => onFlag(current.id),
                  },
                ]
          }
        />
      )}
    </div>
  );
}
