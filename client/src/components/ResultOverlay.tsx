import React, { useEffect, useRef } from 'react';
import { haptic } from '../lib/haptic';

export default function ResultOverlay({
  correct,
  breakdown,
  onContinue,
  label = 'Next round',
}: {
  correct: boolean;
  breakdown: string;
  onContinue: () => void;
  label?: string;
}) {
  const continued = useRef(false);
  const nextButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    nextButton.current?.focus({ preventScroll: true });
    nextButton.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  useEffect(() => {
    haptic(correct ? 'success' : 'error');
  }, [correct]);
  return (
    <section
      className={`review-bar review-bar--${correct ? 'correct' : 'wrong'}`}
      aria-label="Round result"
    >
      <div role="status" aria-live="polite">
        <strong>{correct ? 'Well spotted!' : 'Let’s take a look'}</strong>
        <p>{breakdown}</p>
        <p className="review-help">
          Open any photo to compare it with its other version. Continue when you’re ready.
        </p>
      </div>
      <button
        ref={nextButton}
        className="game-action game-action--primary"
        type="button"
        onClick={() => {
          if (continued.current) return;
          continued.current = true;
          onContinue();
        }}
      >
        {label}
      </button>
    </section>
  );
}
