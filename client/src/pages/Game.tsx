import React, { useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import type { GameMode } from '@shared/types';
import { useGame } from '../hooks/useGame';
import GameBoard from '../components/GameBoard';
import ScorePanel from '../components/ScorePanel';
import TimerBar from '../components/TimerBar';
import ResultOverlay from '../components/ResultOverlay';
import ErrorBoundary from '../components/ErrorBoundary';

const VALID_MODES: GameMode[] = ['single-guess', 'side-by-side', 'grid-hunt'];

function GameInner() {
  const { mode } = useParams<{ mode: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const game = useGame();

  const gameMode = mode as GameMode;

  useEffect(() => {
    if (!mode || !VALID_MODES.includes(gameMode)) {
      navigate('/');
      return;
    }

    const difficulty = searchParams.get('diff') || undefined;
    game.startGame(gameMode, difficulty);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (game.isGameOver) {
      navigate('/results', {
        state: { score: game.score.score },
      });
    }
  }, [game.isGameOver, game.score.score, navigate]);

  return (
    <div className="game-page">
      <header className="game-page__header">
        <button className="game-page__back" onClick={() => navigate('/')}>
          &larr; EXIT
        </button>
        <ScorePanel score={game.score.score} />
      </header>

      <TimerBar progress={game.timer.progress} timeRemaining={game.timer.timeRemaining} />

      <main className="game-page__main">
        <GameBoard
          mode={gameMode}
          pair={game.round.pair}
          gridImages={game.round.gridImages}
          phase={game.round.phase}
          lastCorrect={game.round.lastCorrect}
          onSingleGuess={game.answerSingle}
          onSideBySidePick={game.answerSideBySide}
          onGridSubmit={game.answerGrid}
        />
      </main>

      {game.round.phase === 'revealing' && game.round.lastCorrect !== null && (
        <ResultOverlay
          correct={game.round.lastCorrect}
          breakdown={game.round.lastBreakdown || ''}
          onContinue={game.loadNextRound}
        />
      )}

      <style>{`
        .game-page {
          display: flex;
          flex-direction: column;
          min-height: 100vh;
          padding: var(--space-4);
          gap: var(--space-4);
        }
        .game-page__header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: var(--space-4);
        }
        .game-page__back {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-text-muted);
          padding: var(--space-2) var(--space-3);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-md);
          transition: all var(--transition-fast);
          letter-spacing: 0.05em;
        }
        .game-page__back:hover {
          color: var(--color-text-primary);
          border-color: var(--color-border-active);
        }
        .game-page__main {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--space-4) 0;
        }
        @media (max-width: 600px) {
          .game-page__header {
            flex-direction: column;
          }
        }
      `}</style>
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
