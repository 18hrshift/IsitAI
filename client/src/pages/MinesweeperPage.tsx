import React, { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMinesweeper } from '../hooks/useMinesweeper';
import MinesweeperBoard from '../components/MinesweeperBoard';
import ScorePanel from '../components/ScorePanel';
import ResultOverlay from '../components/ResultOverlay';
import ErrorBoundary from '../components/ErrorBoundary';
import Icon from '../lib/icons';
import { MINESWEEPER_ROUNDS } from '../lib/constants';

function MinesweeperInner() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    phase, board, cellStatus, roundNumber,
    lastBreakdown, lastWon, score, isGameOver,
    startGame, revealCell, toggleFlag, loadNextRound,
  } = useMinesweeper();

  useEffect(() => {
    const diff = searchParams.get('diff') || undefined;
    startGame(diff);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (isGameOver) navigate('/results', { state: { score } });
  }, [isGameOver, score, navigate]);

  return (
    <div className="ms-page">
      <header className="ms-topbar">
        <div className="brand">
          <span className="brand-sep" />
          <span className="brand-name">IsIt<em>AI</em></span>
        </div>
        <div className="ms-topbar-center">
          <ScorePanel score={score} roundNumber={roundNumber} totalRounds={MINESWEEPER_ROUNDS} />
        </div>
        <button className="icon-btn" title="Exit game" onClick={() => navigate('/')}>
          <Icon name="close" size={16} />
        </button>
      </header>

      <main className="ms-stage">
        <div className="ms-head">
          <h2 className="ms-prompt">
            Clear the board. Avoid the <em>AI</em>.
          </h2>
          <div className="round-meter">
            {Array.from({ length: MINESWEEPER_ROUNDS }, (_, i) => (
              <span
                key={i}
                className={`round-dot${i < roundNumber - 1 ? ' correct' : i === roundNumber - 1 && phase !== 'loading' ? ' current' : ''}`}
              />
            ))}
          </div>
        </div>

        {phase === 'loading' && (
          <div className="ms-loading">Loading board…</div>
        )}

        {board && (phase === 'playing' || phase === 'revealing') && (
          <MinesweeperBoard
            board={board}
            cellStatus={cellStatus}
            phase={phase}
            onReveal={revealCell}
            onFlag={toggleFlag}
          />
        )}
      </main>

      {phase === 'revealing' && (
        <ResultOverlay
          correct={lastWon}
          breakdown={lastBreakdown}
          onContinue={loadNextRound}
        />
      )}

      <style>{pageStyles}</style>
    </div>
  );
}

export default function MinesweeperPage() {
  return (
    <ErrorBoundary>
      <MinesweeperInner />
    </ErrorBoundary>
  );
}

const pageStyles = `
  .ms-page { display: flex; flex-direction: column; min-height: 100vh; }
  .ms-topbar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 16px 32px; border-bottom: 1px solid var(--line);
    position: sticky; top: 0; z-index: 20;
    background: color-mix(in oklch, var(--bg) 86%, transparent);
    backdrop-filter: blur(14px); gap: 16px;
  }
  .brand { display: flex; align-items: baseline; gap: 12px; }
  .brand-name { font-family: var(--display); font-size: 22px; font-weight: 400; letter-spacing: -0.02em; font-style: italic; }
  .brand-name em { font-style: normal; color: var(--accent); }
  .brand-sep { width: 4px; height: 4px; border-radius: 99px; background: var(--accent); display: inline-block; transform: translateY(-4px); }
  .ms-topbar-center { flex: 1; display: flex; justify-content: center; }
  .icon-btn { width: 38px; height: 38px; border-radius: 99px; border: 1px solid var(--line); color: var(--ink-2); display: inline-flex; align-items: center; justify-content: center; transition: all 160ms ease; flex-shrink: 0; }
  .icon-btn:hover { color: var(--ink); border-color: var(--line-strong); }
  .ms-stage { flex: 1; display: flex; flex-direction: column; align-items: center; padding: 28px 40px 40px; max-width: 900px; width: 100%; margin: 0 auto; gap: 20px; }
  .ms-head { display: flex; justify-content: space-between; align-items: center; gap: 16px; width: 100%; }
  .ms-prompt { font-family: var(--display); font-weight: 300; font-size: clamp(22px, 3vw, 36px); letter-spacing: -0.02em; margin: 0; font-variation-settings: "opsz" 96; }
  .ms-prompt em { font-style: italic; color: var(--accent); }
  .round-meter { display: flex; gap: 4px; align-items: center; flex-shrink: 0; }
  .round-dot { width: 22px; height: 4px; border-radius: 2px; background: var(--line); transition: background 200ms ease; }
  .round-dot.correct { background: var(--correct); }
  .round-dot.current { background: var(--accent); height: 6px; }
  .ms-loading { font-family: var(--mono); font-size: 12px; letter-spacing: 0.16em; text-transform: uppercase; color: var(--ink-3); margin-top: 60px; }
  @media (max-width: 720px) {
    .ms-stage { padding: 16px; }
    .ms-topbar { padding: 14px 20px; }
    .ms-topbar-center { display: none; }
    .ms-head { flex-direction: column; align-items: flex-start; gap: 12px; }
  }
`;
