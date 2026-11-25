import React, { useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import type { ScoreState } from '@shared/types';
import type { PracticeMiss } from '@shared/practice';
import PracticeReview from '../components/PracticeReview';

export default function Results() {
  const location = useLocation();
  const navigate = useNavigate();
  const replayUrl = (location.state as { replayUrl?: string } | null)?.replayUrl;
  const score = (location.state as { score?: ScoreState } | null)?.score;
  const misses = (location.state as { misses?: PracticeMiss[] } | null)?.misses ?? [];
  const historySaved = (location.state as { historySaved?: boolean } | null)?.historySaved;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  if (!score) {
    return (
      <div className="results">
        <h1 className="results__empty" ref={heading} tabIndex={-1}>
          No run to show yet.
        </h1>
        <p>Choose a mode to start playing.</p>
        <button className="results__btn" onClick={() => navigate('/')}>
          GO HOME
        </button>
        <style>{resultsStyles}</style>
      </div>
    );
  }

  const hasAnswers = score.totalRounds > 0;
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
      <h1 className="results__title" ref={heading} tabIndex={-1}>
        {hasAnswers ? 'RUN COMPLETE' : 'NO ANSWERS YET'}
      </h1>

      {hasAnswers ? (
        <div className="results__grade-ring" aria-label={`Grade ${grade}`}>
          <span className="results__grade" aria-hidden="true">
            {grade}
          </span>
        </div>
      ) : (
        <p className="results__empty">
          You finished before answering. Play again when you’re ready.
        </p>
      )}

      {hasAnswers && (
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
            <span className="results__stat-value">
              {score.correctCount}/{score.totalRounds}
            </span>
            <span className="results__stat-label">CORRECT</span>
          </div>
          <div className="results__stat">
            <span className="results__stat-value">{score.bestStreak ?? score.streak}</span>
            <span className="results__stat-label">BEST STREAK</span>
          </div>
        </div>
      )}

      <div className="results__actions">
        <button
          className="results__btn results__btn--primary"
          onClick={() => navigate(replayUrl || '/')}
        >
          PLAY AGAIN
        </button>
        <button className="results__btn" onClick={() => navigate('/')}>
          CHOOSE A MODE
        </button>
      </div>

      {misses.length > 0 && <PracticeReview misses={misses} />}
      {historySaved !== undefined && (
        <p role="status">
          {historySaved
            ? 'This run was saved to practice history on this browser.'
            : 'This browser could not save your run. Your results are still available here.'}
        </p>
      )}
      <Link className="results__btn" to="/history">
        Practice history
      </Link>
      <Link className="results__btn" to="/challenge/new">
        Play five to challenge a friend
      </Link>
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
    padding: var(--space-8) clamp(16px, 5vw, 32px);
    gap: var(--space-8);
    text-align: center;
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
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--space-4);
    width: 100%;
    max-width: 600px;
  }
  .results__actions .results__btn {
    flex: 1 1 200px;
  }
  .results__btn {
    max-width: 100%;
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
  @media (prefers-reduced-motion: reduce) {
    .results__grade-ring { animation: none; }
    .results__btn { transition: none; }
  }
  @keyframes gradeAppear {
    from { transform: scale(0.5); opacity: 0; }
    to { transform: scale(1); opacity: 1; }
  }
`;
