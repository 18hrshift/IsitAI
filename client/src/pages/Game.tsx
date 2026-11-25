import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import type { GameMode } from '@shared/types';
import { useGame } from '../hooks/useGame';
import GameBoard from '../components/GameBoard';
import ScorePanel from '../components/ScorePanel';
import ResultOverlay from '../components/ResultOverlay';
import ErrorBoundary from '../components/ErrorBoundary';
import { ROUNDS_PER_GAME } from '../lib/constants';
import { practiceResultState } from '../lib/practiceHistory';

const VALID_MODES: GameMode[] = [
  'single-guess',
  'side-by-side',
  'side-by-side-mixed',
  'grid-hunt',
  'minesweeper',
];

const MODE_PROMPTS: Record<GameMode, React.ReactNode> = {
  'single-guess': (
    <>
      Real — or <em>AI</em>?
    </>
  ),
  'side-by-side': (
    <>
      Which one is <em>AI</em>?
    </>
  ),
  'side-by-side-mixed': (
    <>
      Which one is <em>AI</em>?
    </>
  ),
  'grid-hunt': (
    <>
      Catch every <em>AI photo</em>.
    </>
  ),
  'grid-puzzle': (
    <>
      Flag every <em>AI image</em>.
    </>
  ),
  minesweeper: (
    <>
      Clear the board. Avoid the <em>AI</em>.
    </>
  ),
};

function GameInner() {
  const { mode } = useParams<{ mode: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const game = useGame();

  const [marks, setMarks] = useState<Array<'correct' | 'wrong'>>([]);

  const gameMode = mode as GameMode;
  const endless = searchParams.get('endless') === 'true';

  useEffect(() => {
    if (!mode || !VALID_MODES.includes(gameMode)) {
      navigate('/');
      return;
    }
    const difficulty = searchParams.get('diff') || undefined;
    game.startGame(gameMode, difficulty, endless, searchParams.get('category') || undefined);
    setMarks([]);
  }, []);

  useEffect(() => {
    if (game.isGameOver)
      navigate('/results', {
        state: practiceResultState(
          game.score.score,
          window.location.pathname + window.location.search,
          game.runId,
          game.misses,
        ),
      });
  }, [game.isGameOver, game.score.score, game.misses, game.runId, navigate]);

  useEffect(() => {
    if (game.round.phase === 'revealing' && game.round.lastCorrect !== null) {
      setMarks((prev) => {
        const next = [...prev];
        next[game.round.roundNumber - 1] = game.round.lastCorrect! ? 'correct' : 'wrong';
        return next;
      });
    }
  }, [game.round.phase, game.round.lastCorrect, game.round.roundNumber]);

  const roundNum = game.round.roundNumber;
  useEffect(() => {
    if (roundNum === 0) setMarks([]);
  }, [roundNum]);
  const replayUrl = window.location.pathname + window.location.search;

  return (
    <div className="game-page">
      <header className="game-topbar">
        <div className="brand">
          <span className="brand-sep" />
          <span className="brand-name">SpotSlop</span>
        </div>
        <div className="game-topbar-center">
          {endless ? (
            <ScorePanel score={game.score.score} roundNumber={roundNum} />
          ) : (
            <ScorePanel
              score={game.score.score}
              roundNumber={roundNum}
              totalRounds={ROUNDS_PER_GAME}
            />
          )}
        </div>
        <button
          className="finish-run"
          disabled={game.busy}
          onClick={() =>
            navigate('/results', {
              state: practiceResultState(game.score.score, replayUrl, game.runId, game.misses),
            })
          }
        >
          Finish
        </button>
      </header>

      <main className="game-stage">
        {searchParams.get('category') && <p>Subject: {searchParams.get('category')}</p>}
        <div className="game-head">
          <h2 className="game-prompt">
            {MODE_PROMPTS[gameMode] ?? (
              <>
                Is it <em>AI</em>?
              </>
            )}
          </h2>
          {!endless && (
            <div className="round-meter">
              {Array.from({ length: ROUNDS_PER_GAME }).map((_, i) => {
                let cls = 'round-dot';
                if (marks[i] === 'correct') cls += ' correct';
                else if (marks[i] === 'wrong') cls += ' wrong';
                else if (i === roundNum - 1) cls += ' current';
                return <span key={i} className={cls} />;
              })}
            </div>
          )}
        </div>

        {game.error && (
          <div className="game-error" role="alert">
            <p>{game.error}</p>
            {game.round.phase !== 'playing' && (
              <button className="game-action" onClick={game.retry}>
                {game.restartRequired ? 'Start new run' : 'Try again'}
              </button>
            )}
          </div>
        )}
        <GameBoard
          key={game.data?.id ?? 'loading'}
          busy={game.busy}
          error={game.error}
          mode={gameMode}
          images={game.round.images}
          phase={game.round.phase}
          lastCorrect={game.round.lastCorrect}
          onSingleGuess={game.answerSingle}
          onSideBySidePick={game.answerSideBySide}
          onGridSubmit={game.answerGrid}
        />
      </main>

      {game.round.phase === 'revealing' && game.round.lastCorrect !== null && (
        <ResultOverlay
          label={!endless && roundNum >= ROUNDS_PER_GAME ? 'See results' : 'Next round'}
          correct={game.round.lastCorrect}
          breakdown={game.round.lastBreakdown || ''}
          onContinue={game.loadNextRound}
        />
      )}

      <style>{gameStyles}</style>
    </div>
  );
}

export default function Game() {
  return (
    <ErrorBoundary>
      <GameInner />
    </ErrorBoundary>
  );
}

const gameStyles = `
  .game-page { display: flex; flex-direction: column; min-height: 100vh; }

  .game-topbar {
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
  .game-topbar-center { flex: 1; display: flex; justify-content: center; }
  .icon-btn {
    width: 38px; height: 38px; border-radius: 99px; border: 1px solid var(--line);
    color: var(--ink-2); display: inline-flex; align-items: center; justify-content: center;
    transition: all 160ms ease; flex-shrink: 0;
  }
  .icon-btn:hover { color: var(--ink); border-color: var(--line-strong); }

  .game-stage {
    flex: 1; display: flex; flex-direction: column; align-items: center;
    padding: 28px 40px 40px; max-width: 1440px; width: 100%; margin: 0 auto; gap: 20px;
  }
  .game-head {
    display: flex; justify-content: space-between; align-items: center;
    gap: 16px; width: 100%;
  }
  .game-prompt {
    font-family: var(--display); font-weight: 300;
    font-size: clamp(28px, 3.6vw, 42px);
    letter-spacing: -0.02em; margin: 0;
    font-variation-settings: "opsz" 96;
  }
  .game-prompt em { font-style: italic; color: var(--accent); }

  .round-meter { display: flex; gap: 4px; align-items: center; flex-shrink: 0; }
  .round-dot { width: 22px; height: 4px; border-radius: 2px; background: var(--line); transition: background 200ms ease; }
  .round-dot.correct { background: var(--correct); }
  .round-dot.wrong   { background: var(--wrong); }
  .round-dot.current { background: var(--accent); height: 6px; }

  @media (max-width: 720px) {
    .game-stage { padding: 20px 16px; }
    .game-topbar { padding: 14px 16px; gap: 10px; }
    .game-topbar-center { flex: 0 1 auto; min-width: 0; }
    .brand { gap: 8px; }
    .brand-name { font-size: 18px; }
    .game-head { flex-direction: column; align-items: flex-start; gap: 12px; }
    .round-meter { flex-wrap: wrap; }
  }
`;
