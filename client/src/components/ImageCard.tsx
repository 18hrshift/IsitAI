import React, { useState } from 'react';
import type { Clue } from '@shared/types';
import ClueOverlay from './ClueOverlay';

interface ImageCardProps {
  src: string;
  alt: string;
  onZoom?: () => void;
  selected?: boolean;
  revealed?: boolean;
  revealLabel?: string;
  badge?: string;
  /** Circled on the image once revealed. */
  clues?: Clue[];
  /** Replaces the "Enlarge" hint, e.g. "Compare" once a before/after view is available. */
  inspectLabel?: string;
  variant?: 'default' | 'sbs' | 'grid';
}

export default function ImageCard({
  src,
  alt,
  onZoom,
  selected,
  revealed,
  revealLabel,
  badge,
  clues,
  inspectLabel,
  variant = 'default',
}: ImageCardProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  return (
    <button
      type="button"
      className={`photo photo--${variant}${selected ? ' picked' : ''}`}
      onClick={onZoom}
      aria-label={`Inspect ${alt}${selected ? ', marked AI' : ''}${revealed ? ', ' + revealLabel : ''}${revealed && clues?.length ? `, circled: ${clues.map((c) => c.label ?? 'AI change').join('; ')}` : ''}`}
    >
      <img
        src={src}
        alt=""
        className="photo-img"
        draggable={false}
        onError={() => setFailedSrc(src)}
        onLoad={() => setFailedSrc(null)}
      />
      {revealed && clues && failedSrc !== src && <ClueOverlay clues={clues} />}
      {failedSrc === src && <span className="photo-error">Image unavailable. Open to retry.</span>}
      {badge && <span className="photo-badge">{badge}</span>}
      {selected && !revealed && <span className="photo-mark">Marked AI</span>}
      {revealed && <span className="photo-label">{revealLabel}</span>}
      <span className={`photo-inspect${inspectLabel ? ' photo-inspect--cta' : ''}`} aria-hidden="true">
        {inspectLabel ?? 'Enlarge'}
      </span>
    </button>
  );
}
