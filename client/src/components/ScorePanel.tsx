import React, { useEffect, useRef } from 'react';
import type { ScoreState } from '@shared/types';

interface ScorePanelProps {
  score: ScoreState;
}

function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(value);

  useEffect(() => {
    if (ref.current && prevRef.current !== value) {
      ref.current.classList.remove('score-tick');
      void ref.current.offsetWidth;
      ref.current.classList.add('score-tick');
    }
    prevRef.current = value;
  }, [value]);

  return <span ref={ref} className="animated-number">{value}</span>;
}

export default function ScorePanel({ score }: ScorePanelProps) {
  return (
    <div className="score-panel">
      <div className="score-panel__item score-panel__total">
        <span className="score-panel__label">SCORE</span>
        <AnimatedNumber value={score.totalScore} />
      </div>
      <div className="score-panel__item">
        <span className="score-panel__label">STREAK</span>
        <AnimatedNumber value={score.streak} />
      </div>
      <div className="score-panel__item">
        <span className="score-panel__label">ACC</span>
        <span className="animated-number">{score.accuracy}%</span>
      </div>
      <div className="score-panel__item">
        <span className="score-panel__label">RND</span>
        <span className="animated-number">{score.totalRounds}</span>
      </div>

      <style>{`
        .score-panel {
          display: flex;
          gap: var(--space-6);
          align-items: center;
          padding: var(--space-3) var(--space-6);
          background: var(--color-bg-elevated);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          font-family: var(--font-mono);
        }
        .score-panel__item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-1);
        }
        .score-panel__label {
          font-size: var(--text-xs);
          color: var(--color-text-muted);
          letter-spacing: 0.1em;
        }
        .score-panel__total .animated-number {
          color: var(--color-accent);
          font-size: var(--text-2xl);
          font-weight: 700;
        }
        .animated-number {
          font-size: var(--text-lg);
          font-weight: 600;
          color: var(--color-text-primary);
        }
        .score-tick {
          animation: tick 0.3s ease-out;
        }
        @keyframes tick {
          0% { transform: translateY(-4px); opacity: 0.5; }
          50% { transform: translateY(2px); }
          100% { transform: translateY(0); opacity: 1; }
        }
        @media (max-width: 600px) {
          .score-panel {
            gap: var(--space-3);
            padding: var(--space-2) var(--space-3);
          }
        }
      `}</style>
    </div>
  );
}
