import React from 'react';

interface ResultOverlayProps {
  correct: boolean;
  breakdown: string;
  onContinue: () => void;
}

export default function ResultOverlay({ correct, breakdown, onContinue }: ResultOverlayProps) {
  return (
    <div className="result-overlay" onClick={onContinue} role="button" tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onContinue(); }}>
      <div className={`result-overlay__card ${correct ? 'result-overlay__card--correct' : 'result-overlay__card--wrong'}`}>
        <div className="result-overlay__icon">{correct ? 'CORRECT' : 'WRONG'}</div>
        <p className="result-overlay__breakdown">{breakdown}</p>
        <span className="result-overlay__hint">Click or press Enter to continue</span>
      </div>

      <style>{`
        .result-overlay {
          position: fixed;
          inset: 0;
          z-index: 100;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(10, 10, 12, 0.85);
          backdrop-filter: blur(8px);
          animation: fadeIn 0.2s ease-out;
          cursor: pointer;
        }
        .result-overlay__card {
          text-align: center;
          padding: var(--space-10) var(--space-12);
          border-radius: var(--radius-xl);
          border: 2px solid;
          animation: glitchIn 0.4s ease-out;
        }
        .result-overlay__card--correct {
          background: var(--color-success-dim);
          border-color: var(--color-success);
        }
        .result-overlay__card--wrong {
          background: var(--color-danger-dim);
          border-color: var(--color-danger);
        }
        .result-overlay__icon {
          font-family: var(--font-mono);
          font-size: var(--text-4xl);
          font-weight: 700;
          letter-spacing: 0.1em;
          margin-bottom: var(--space-4);
        }
        .result-overlay__card--correct .result-overlay__icon {
          color: var(--color-success);
          text-shadow: 0 0 30px var(--color-success);
        }
        .result-overlay__card--wrong .result-overlay__icon {
          color: var(--color-danger);
          text-shadow: 0 0 30px var(--color-danger);
        }
        .result-overlay__breakdown {
          font-family: var(--font-mono);
          font-size: var(--text-base);
          color: var(--color-text-secondary);
          margin-bottom: var(--space-6);
        }
        .result-overlay__hint {
          font-size: var(--text-sm);
          color: var(--color-text-muted);
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes glitchIn {
          0% { transform: translateX(-5px) skewX(-2deg); opacity: 0; }
          20% { transform: translateX(3px) skewX(1deg); }
          40% { transform: translateX(-2px) skewX(-0.5deg); }
          100% { transform: translateX(0) skewX(0); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
