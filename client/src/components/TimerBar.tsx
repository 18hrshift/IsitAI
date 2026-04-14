import React from 'react';

interface TimerBarProps {
  progress: number;
  timeRemaining: number;
}

export default function TimerBar({ progress, timeRemaining }: TimerBarProps) {
  const seconds = (timeRemaining / 1000).toFixed(1);
  const isLow = progress < 0.25;

  return (
    <div className="timer-bar">
      <div className="timer-bar__track">
        <div
          className={`timer-bar__fill ${isLow ? 'timer-bar__fill--low' : ''}`}
          style={{ width: `${progress * 100}%` }}
        />
      </div>
      <span className={`timer-bar__text ${isLow ? 'timer-bar__text--low' : ''}`}>
        {seconds}s
      </span>

      <style>{`
        .timer-bar {
          display: flex;
          align-items: center;
          gap: var(--space-3);
          width: 100%;
        }
        .timer-bar__track {
          flex: 1;
          height: 4px;
          background: var(--color-surface);
          border-radius: 2px;
          overflow: hidden;
        }
        .timer-bar__fill {
          height: 100%;
          background: var(--color-accent);
          border-radius: 2px;
          transition: width 100ms linear;
          box-shadow: 0 0 8px var(--color-accent-glow);
        }
        .timer-bar__fill--low {
          background: var(--color-danger);
          box-shadow: 0 0 8px var(--color-danger);
          animation: pulse-bar 0.5s ease-in-out infinite alternate;
        }
        .timer-bar__text {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          min-width: 3.5rem;
          text-align: right;
        }
        .timer-bar__text--low {
          color: var(--color-danger);
        }
        @keyframes pulse-bar {
          from { opacity: 0.7; }
          to { opacity: 1; }
        }
      `}</style>
    </div>
  );
}
