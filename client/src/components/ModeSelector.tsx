import React from 'react';
import type { GameMode, GameDifficultySelector } from '@shared/types';

interface ModeSelectorProps {
  onSelect: (mode: GameMode, difficulty: GameDifficultySelector) => void;
}

const MODES: Array<{ mode: GameMode; title: string; desc: string; icon: string }> = [
  {
    mode: 'single-guess',
    title: 'Single Guess',
    desc: 'One image. Real or AI? Trust your instincts.',
    icon: '[1]',
  },
  {
    mode: 'side-by-side',
    title: 'Side by Side',
    desc: 'Two images. One is fake. Find it.',
    icon: '[2]',
  },
  {
    mode: 'grid-hunt',
    title: 'Grid Hunt',
    desc: 'A grid of images. Tag every AI. Miss nothing.',
    icon: '[G]',
  },
];

export default function ModeSelector({ onSelect }: ModeSelectorProps) {
  const [difficulty, setDifficulty] = React.useState<GameDifficultySelector>('random');

  const difficulties: { value: GameDifficultySelector; label: string }[] = [
    { value: 'random', label: 'Mixed' },
    { value: 'easy', label: 'Easy' },
    { value: 'medium', label: 'Medium' },
    { value: 'hard', label: 'Hard' },
  ];

  return (
    <div className="mode-selector-wrapper">
      <div className="difficulty-tabs">
        {difficulties.map((d) => (
          <button
            key={d.value}
            className={`difficulty-tab ${difficulty === d.value ? 'difficulty-tab--active' : ''}`}
            onClick={() => setDifficulty(d.value)}
          >
            {d.label}
          </button>
        ))}
      </div>

      <div className="mode-selector">
        {MODES.map(({ mode, title, desc, icon }) => (
          <button
            key={mode}
            className="mode-card"
            onClick={() => onSelect(mode, difficulty)}
          >
          <span className="mode-card__icon">{icon}</span>
          <span className="mode-card__title">{title}</span>
          <span className="mode-card__desc">{desc}</span>
        </button>
      ))}
      </div>

      <style>{`
        .mode-selector-wrapper {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: var(--space-6);
          width: 100%;
        }
        .difficulty-tabs {
          display: inline-flex;
          align-items: center;
          background: var(--color-bg-card);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-full);
          padding: 4px;
        }
        .difficulty-tab {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          font-weight: 600;
          color: var(--color-text-secondary);
          padding: var(--space-2) var(--space-6);
          border-radius: var(--radius-full);
          transition: all var(--transition-fast);
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }
        .difficulty-tab:hover {
          color: var(--color-text-primary);
        }
        .difficulty-tab--active {
          background: var(--color-accent);
          color: var(--color-bg) !important;
        }
        .mode-selector {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
          gap: var(--space-4);
          width: 100%;
          max-width: 900px;
        }
        .mode-card {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: var(--space-3);
          padding: var(--space-6);
          background: var(--color-bg-card);
          border: 1px solid var(--color-border);
          border-radius: var(--radius-lg);
          text-align: left;
          transition: all var(--transition-fast);
        }
        .mode-card:hover {
          background: var(--color-bg-card-hover);
          border-color: var(--color-accent);
          box-shadow: 0 0 24px var(--color-accent-dim);
          transform: translateY(-2px);
        }
        .mode-card__icon {
          font-family: var(--font-mono);
          font-size: var(--text-sm);
          color: var(--color-accent);
          background: var(--color-accent-dim);
          padding: var(--space-1) var(--space-2);
          border-radius: var(--radius-sm);
        }
        .mode-card__title {
          font-family: var(--font-display);
          font-size: var(--text-xl);
          font-weight: 700;
          color: var(--color-text-primary);
        }
        .mode-card__desc {
          font-size: var(--text-sm);
          color: var(--color-text-secondary);
          line-height: 1.5;
        }
      `}</style>
    </div>
  );
}
