import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePuzzle } from '../hooks/usePuzzle';
import PuzzleBoard from '../components/PuzzleBoard';
import ScorePanel from '../components/ScorePanel';
import ResultOverlay from '../components/ResultOverlay';
import ErrorBoundary from '../components/ErrorBoundary';
import { practiceResultState } from '../lib/practiceHistory';

function PuzzleInner() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    phase,
    puzzle,
    flagged,
    revealed,
    roundNumber,
    lastBreakdown,
    lastCorrect,
    score,
    misses,
    runId,
    startGame,
    toggleFlag,
    submitPuzzle,
    loadNextRound,
    busy,
    error,
    retry,
    restartRequired,
  } = usePuzzle();

  useEffect(() => {
    const diff = searchParams.get('diff') || undefined;
    const size = searchParams.get('size') || undefined;
    startGame(diff, size, searchParams.get('category') || undefined);
  }, []);

  return (
    <div className="puzzle-page">
      <header className="puzzle-topbar">
        <div className="brand">
          <span className="brand-sep" />
          <span className="brand-name">SpotSlop</span>
        </div>
        <div className="puzzle-topbar-center">
          <ScorePanel score={score} roundNumber={roundNumber} />
        </div>
        <button
          className="finish-run"
          disabled={busy}
          onClick={() =>
            navigate('/results', {
              state: practiceResultState(
                score,
                window.location.pathname + window.location.search,
                runId,
                misses,
              ),
            })
          }
        >
          Finish
        </button>
      </header>

      <main className="puzzle-stage">
        {searchParams.get('category') && <p>Subject: {searchParams.get('category')}</p>}
        <div className="puzzle-head">
          <h2 className="puzzle-prompt">
            Flag every <em>AI image</em>. Use the hints.
          </h2>
        </div>

        {error && (
          <div role="alert" className="game-error">
            <p>{error}</p>
            {phase === 'loading' && (
              <button className="game-action" onClick={retry}>
                {restartRequired ? 'Start new run' : 'Try again'}
              </button>
            )}
          </div>
        )}
        {phase === 'loading' && !error && <div className="puzzle-loading">Loading puzzle…</div>}

        {puzzle && (phase === 'playing' || phase === 'revealing') && (
          <PuzzleBoard
            key={roundNumber}
            busy={busy}
            error={error}
            puzzle={puzzle}
            flagged={flagged}
            revealed={revealed}
            onToggleFlag={toggleFlag}
            onSubmit={submitPuzzle}
            phase={phase}
          />
        )}
      </main>

      {phase === 'revealing' && (
        <ResultOverlay correct={lastCorrect} breakdown={lastBreakdown} onContinue={loadNextRound} />
      )}

      <style>{pageStyles}</style>
    </div>
  );
}

export default function Puzzle() {
  return (
    <ErrorBoundary>
      <PuzzleInner />
    </ErrorBoundary>
  );
}

const pageStyles = `
  .puzzle-page { display: flex; flex-direction: column; min-height: 100vh; }

  .puzzle-topbar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 16px 32px; border-bottom: 1px solid var(--line);
    position: sticky; top: 0; z-index: 20;
    background: color-mix(in oklch, var(--bg) 86%, transparent);
    backdrop-filter: blur(14px);
    gap: 16px;
  }
  .brand { display: flex; align-items: baseline; gap: 12px; }
  .brand-name { font-family: var(--display); font-size: 22px; font-weight: 400; letter-spacing: -0.02em; font-style: italic; }
  .brand-name em { font-style: normal; color: var(--accent); }
  .brand-sep { width: 4px; height: 4px; border-radius: 99px; background: var(--accent); display: inline-block; transform: translateY(-4px); }
  .puzzle-topbar-center { flex: 1; display: flex; justify-content: center; }
  .icon-btn {
    width: 38px; height: 38px; border-radius: 99px; border: 1px solid var(--line);
    color: var(--ink-2); display: inline-flex; align-items: center; justify-content: center;
    transition: all 160ms ease; flex-shrink: 0;
  }
  .icon-btn:hover { color: var(--ink); border-color: var(--line-strong); }

  .puzzle-stage {
    flex: 1; display: flex; flex-direction: column; align-items: center;
    padding: 28px 40px 40px; max-width: 900px; width: 100%; margin: 0 auto; gap: 20px;
  }
  .puzzle-head {
    display: flex; justify-content: flex-start; align-items: center;
    gap: 16px; width: 100%;
  }
  .puzzle-prompt {
    font-family: var(--display); font-weight: 300;
    font-size: clamp(22px, 3vw, 36px);
    letter-spacing: -0.02em; margin: 0;
    font-variation-settings: "opsz" 96;
  }
  .puzzle-prompt em { font-style: italic; color: var(--accent); }

  .puzzle-loading {
    font-family: var(--mono); font-size: 12px; letter-spacing: 0.16em;
    text-transform: uppercase; color: var(--ink-3); margin-top: 60px;
  }

  @media (max-width: 720px) {
    .puzzle-stage { padding: 16px; }
    .puzzle-topbar { padding: 14px 16px; gap: 10px; }
    .puzzle-topbar-center { flex: 0 1 auto; min-width: 0; }
    .brand { gap: 8px; }
    .brand-name { font-size: 18px; }
    .puzzle-head { flex-direction: column; align-items: flex-start; gap: 12px; }
  }
`;
