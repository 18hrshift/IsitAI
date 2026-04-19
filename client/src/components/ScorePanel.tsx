import React, { useEffect, useRef } from 'react';
import type { ScoreState } from '@shared/types';

interface ScorePanelProps {
  score: ScoreState;
  roundNumber: number;
  totalRounds: number;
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

export default function ScorePanel({ score, roundNumber, totalRounds }: ScorePanelProps) {
  return (
    <div className="hud">
      <div className="hud-cell">
        <span className="hud-label">Score</span>
        <span className="hud-val"><AnimatedNumber value={score.totalScore} /></span>
      </div>
      <div className="hud-div" />
      <div className="hud-cell">
        <span className="hud-label">Streak</span>
        <span className="hud-val">{score.streak > 0 ? `×${score.streak}` : '—'}</span>
      </div>
      <div className="hud-div" />
      <div className="hud-cell">
        <span className="hud-label">Round</span>
        <span className="hud-val">{Math.min(roundNumber, totalRounds)}/{totalRounds}</span>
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
        .hud-tick { animation: hud-pop 0.28s ease-out; }
        @keyframes hud-pop {
          0%   { transform: translateY(-3px); opacity: 0.5; }
          100% { transform: translateY(0);    opacity: 1; }
        }
        @media (max-width: 600px) {
          .hud { gap: 12px; padding: 6px 12px; }
          .hud-label { display: none; }
        }
      `}</style>
    </div>
  );
}
