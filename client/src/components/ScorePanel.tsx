import React, { useEffect, useRef } from 'react';
import type { ScoreState } from '@shared/types';

interface ScorePanelProps {
  score: ScoreState;
  roundNumber: number;
  totalRounds?: number;
}

function AnimatedNumber({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(value);
  useEffect(() => {
    if (ref.current && prevRef.current !== value) {
      ref.current.classList.remove('hud-tick');
      void ref.current.offsetWidth;
      ref.current.classList.add('hud-tick');
    }
    prevRef.current = value;
  }, [value]);
  return <span ref={ref}>{value.toLocaleString()}</span>;
}

function StreakDisplay({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(value);
  useEffect(() => {
    if (ref.current && value > prevRef.current && value > 0) {
      ref.current.classList.remove('streak-pop');
      void ref.current.offsetWidth;
      ref.current.classList.add('streak-pop');
    }
    prevRef.current = value;
  }, [value]);
  const glowClass =
    value >= 10 ? 'streak-fire' : value >= 5 ? 'streak-hot' : value >= 3 ? 'streak-warm' : '';
  return (
    <span ref={ref} className={glowClass}>
      {value > 0 ? `×${value}` : '—'}
    </span>
  );
}

export default function ScorePanel({ score, roundNumber, totalRounds }: ScorePanelProps) {
  return (
    <div className="hud">
      <div className="hud-cell">
        <span className="hud-label">Score</span>
        <span className="hud-val">
          <AnimatedNumber value={score.totalScore} />
        </span>
      </div>
      <div className="hud-div" />
      <div className="hud-cell">
        <span className="hud-label">Streak</span>
        <span className="hud-val">
          <StreakDisplay value={score.streak} />
        </span>
      </div>
      <div className="hud-div" />
      <div className="hud-cell">
        <span className="hud-label">{totalRounds ? 'Round' : 'Board'}</span>
        <span className="hud-val">
          {totalRounds
            ? `${Math.min(roundNumber, totalRounds)}/${totalRounds}`
            : String(roundNumber || 1)}
        </span>
      </div>
      <style>{`
        .hud {
          display: inline-flex; align-items: center; gap: 20px;
          padding: 8px 18px; border-radius: 99px;
          border: 1px solid var(--line); background: var(--panel);
        }
        .hud-cell { display: inline-flex; align-items: baseline; gap: 7px; }
        .hud-label {
          font-family: var(--mono); font-size: 10px;
          letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-3);
        }
        .hud-val { font-family: var(--mono); font-size: 14px; font-weight: 600; font-variant-numeric: tabular-nums; }
        .hud-div { width: 1px; height: 16px; background: var(--line); }

        /* Score tick animation */
        .hud-tick { animation: hud-tick 0.28s ease-out; }
        @keyframes hud-tick {
          0%   { transform: translateY(-3px); opacity: 0.5; }
          100% { transform: translateY(0);    opacity: 1; }
        }

        /* Streak pop */
        .streak-pop { animation: streak-pop 0.32s cubic-bezier(.2,1.5,.4,1) both; }
        @keyframes streak-pop {
          0%   { transform: scale(0.6); opacity: 0.3; }
          100% { transform: scale(1);   opacity: 1; }
        }

        /* Streak glow levels */
        .streak-warm {
          color: var(--accent);
          text-shadow: 0 0 10px color-mix(in oklch, var(--accent) 70%, transparent);
        }
        .streak-hot {
          color: var(--correct);
          text-shadow: 0 0 16px color-mix(in oklch, var(--correct) 80%, transparent);
          animation: streak-pulse 1.4s ease-in-out infinite;
        }
        .streak-fire {
          color: oklch(0.82 0.16 75);
          text-shadow: 0 0 24px oklch(0.82 0.16 75 / 0.9), 0 0 48px oklch(0.82 0.16 75 / 0.4);
          animation: streak-pulse 0.85s ease-in-out infinite;
        }
        @keyframes streak-pulse {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.6; }
        }

        @media (max-width: 600px) {
          .hud { gap: 16px; padding: 8px 14px; }
          .hud-cell { flex-direction: column; align-items: center; gap: 3px; }
          .hud-label { font-size: 9px; letter-spacing: .04em; }
        }
      `}</style>
    </div>
  );
}
