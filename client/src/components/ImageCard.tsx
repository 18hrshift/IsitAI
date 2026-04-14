import React, { useState } from 'react';

interface ImageCardProps {
  src: string;
  alt: string;
  onClick?: () => void;
  selected?: boolean;
  revealed?: boolean;
  revealLabel?: string;
  revealCorrect?: boolean;
  className?: string;
}

export default function ImageCard({
  src,
  alt,
  onClick,
  selected = false,
  revealed = false,
  revealLabel,
  revealCorrect,
  className = '',
}: ImageCardProps) {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);

  return (
    <div
      className={`image-card ${selected ? 'image-card--selected' : ''} ${revealed ? 'image-card--revealed' : ''} ${className}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={alt}
    >
      {!loaded && !error && <div className="image-card__skeleton" />}

      {error && (
        <div className="image-card__error">
          <span className="image-card__error-icon">&#x26A0;</span>
          <span>Failed to load</span>
        </div>
      )}

      <img
        src={src}
        alt={alt}
        onLoad={() => setLoaded(true)}
        onError={() => setError(true)}
        style={{ opacity: loaded && !error ? 1 : 0 }}
        className="image-card__img"
        draggable={false}
      />

      {selected && !revealed && <div className="image-card__selected-badge">SELECTED</div>}

      {revealed && revealLabel && (
        <div
          className={`image-card__reveal ${revealCorrect ? 'image-card__reveal--correct' : 'image-card__reveal--wrong'}`}
        >
          {revealLabel}
        </div>
      )}

      <style>{`
        .image-card {
          position: relative;
          border-radius: var(--radius-lg);
          overflow: hidden;
          border: 2px solid var(--color-border);
          transition: border-color var(--transition-fast), transform var(--transition-fast), box-shadow var(--transition-fast);
          cursor: ${onClick ? 'pointer' : 'default'};
          background: var(--color-bg-card);
          aspect-ratio: 16 / 10;
        }
        .image-card:hover {
          border-color: var(--color-border-active);
          transform: translateY(-2px);
          box-shadow: var(--shadow-elevated);
        }
        .image-card--selected {
          border-color: var(--color-accent);
          box-shadow: 0 0 20px var(--color-accent-glow);
        }
        .image-card--revealed {
          pointer-events: none;
        }
        .image-card__img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: opacity var(--transition-normal);
        }
        .image-card__skeleton {
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, var(--color-bg-card) 25%, var(--color-surface) 50%, var(--color-bg-card) 75%);
          background-size: 200% 100%;
          animation: shimmer 1.5s infinite;
        }
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
        .image-card__error {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: var(--space-2);
          color: var(--color-text-muted);
          font-family: var(--font-mono);
          font-size: var(--text-sm);
        }
        .image-card__error-icon {
          font-size: var(--text-2xl);
        }
        .image-card__selected-badge {
          position: absolute;
          top: var(--space-2);
          right: var(--space-2);
          background: var(--color-accent);
          color: var(--color-bg);
          font-family: var(--font-mono);
          font-size: var(--text-xs);
          font-weight: 700;
          padding: var(--space-1) var(--space-2);
          border-radius: var(--radius-sm);
          letter-spacing: 0.05em;
        }
        .image-card__reveal {
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-mono);
          font-size: var(--text-xl);
          font-weight: 700;
          letter-spacing: 0.05em;
          animation: revealPulse 0.4s ease-out;
        }
        .image-card__reveal--correct {
          background: rgba(46, 213, 115, 0.3);
          color: var(--color-success);
          text-shadow: 0 0 20px var(--color-success);
        }
        .image-card__reveal--wrong {
          background: rgba(255, 71, 87, 0.3);
          color: var(--color-danger);
          text-shadow: 0 0 20px var(--color-danger);
        }
        @keyframes revealPulse {
          0% { opacity: 0; transform: scale(1.3); }
          100% { opacity: 1; transform: scale(1); }
        }
      `}</style>
    </div>
  );
}
