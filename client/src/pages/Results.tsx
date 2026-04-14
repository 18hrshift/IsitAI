import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { ScoreState } from '@shared/types';

export default function Results() {
  const location = useLocation();
  const navigate = useNavigate();
  const score = (location.state as { score?: ScoreState } | null)?.score;

  if (!score) {
    return (
      <div className="results">
        <p className="results__empty">No session data. Start a new game.</p>
        <button className="results__btn" onClick={() => navigate('/')}>
          GO HOME
        </button>
        <style>{resultsStyles}</style>
      </div>
    );
  }

  const grade =
    score.accuracy >= 90
      ? 'S'
      : score.accuracy >= 75
        ? 'A'
        : score.accuracy >= 60
          ? 'B'
          : score.accuracy >= 40
            ? 'C'
            : 'D';

  return (
    <div className="results">
      <h1 className="results__title">ANALYSIS COMPLETE</h1>

      <div className="results__grade-ring">
        <span className="results__grade">{grade}</span>
      </div>

      <div className="results__stats">
        <div className="results__stat">
          <span className="results__stat-value">{score.totalScore}</span>
          <span className="results__stat-label">TOTAL SCORE</span>
        </div>
        <div className="results__stat">
          <span className="results__stat-value">{score.accuracy}%</span>
          <span className="results__stat-label">ACCURACY</span>
        </div>
        <div className="results__stat">
          <span className="results__stat-value">{score.correctCount}/{score.totalRounds}</span>
          <span className="results__stat-label">CORRECT</span>
        </div>
        <div className="results__stat">
          <span className="results__stat-value">{score.streak}</span>
          <span className="results__stat-label">BEST STREAK</span>
        </div>
      </div>

      <div className="results__actions">
        <button className="results__btn results__btn--primary" onClick={() => navigate('/')}>
          PLAY AGAIN
        </button>
      </div>

      <style>{resultsStyles}</style>
    </div>
  );
}

const resultsStyles = `
  .results {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 100vh;
    padding: var(--space-8);
    gap: var(--space-8);
  }
  .results__title {
    font-family: var(--font-mono);
    font-size: var(--text-3xl);
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--color-accent);
    text-shadow: 0 0 30px var(--color-accent-glow);
  }
  .results__grade-ring {
    width: 140px;
    height: 140px;
    border-radius: 50%;
    border: 3px solid var(--color-accent);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 0 40px var(--color-accent-glow), inset 0 0 20px var(--color-accent-dim);
    animation: gradeAppear 0.6s ease-out;
  }
  .results__grade {
    font-family: var(--font-mono);
    font-size: var(--text-5xl);
    font-weight: 700;
    color: var(--color-accent);
  }
  .results__stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: var(--space-4);
    width: 100%;
    max-width: 600px;
  }
  .results__stat {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--color-bg-card);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-lg);
  }
  .results__stat-value {
    font-family: var(--font-mono);
    font-size: var(--text-2xl);
    font-weight: 700;
    color: var(--color-text-primary);
  }
  .results__stat-label {
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    color: var(--color-text-muted);
    letter-spacing: 0.1em;
  }
  .results__actions {
    display: flex;
    gap: var(--space-4);
  }
  .results__btn {
    font-family: var(--font-mono);
    font-size: var(--text-base);
    font-weight: 700;
    padding: var(--space-3) var(--space-8);
    border-radius: var(--radius-md);
    border: 2px solid var(--color-border);
    color: var(--color-text-primary);
    background: var(--color-bg-card);
    letter-spacing: 0.05em;
    transition: all var(--transition-fast);
  }
  .results__btn:hover {
    border-color: var(--color-border-active);
  }
  .results__btn--primary {
    border-color: var(--color-accent);
    color: var(--color-accent);
    background: var(--color-accent-dim);
  }
  .results__btn--primary:hover {
    background: var(--color-accent);
    color: var(--color-bg);
  }
  .results__empty {
    font-family: var(--font-mono);
    color: var(--color-text-muted);
  }
  @keyframes gradeAppear {
    from { transform: scale(0.5); opacity: 0; }
    to { transform: scale(1); opacity: 1; }
  }
`;
