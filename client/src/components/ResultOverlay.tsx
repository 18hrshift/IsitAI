import React, { useEffect } from 'react';
import { haptic } from '../lib/haptic';

interface ResultOverlayProps {
  correct: boolean;
  breakdown: string;
  onContinue: () => void;
}

const STUDY_MS = 4000;

export default function ResultOverlay({ correct, breakdown, onContinue }: ResultOverlayProps) {
  useEffect(() => {
    haptic(correct ? 'success' : 'error');
    const t = setTimeout(onContinue, STUDY_MS);
    return () => clearTimeout(t);
  }, [onContinue, correct]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onContinue();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onContinue]);

  return (
    <div
      className={`study study--${correct ? 'correct' : 'wrong'}`}
      role="status"
      aria-live="polite"
    >
      <div className="study__panel">
        <div className="study__copy">
          <h2 className="study__verdict">{correct ? 'Correct' : 'Wrong'}</h2>
          <p className="study__note">{breakdown}</p>
        </div>
        <button className="study__button" type="button" onClick={onContinue}>
          Continue
        </button>
      </div>
      <style>{studyStyles}</style>
    </div>
  );
}

const studyStyles = `
  .study {
    position: fixed; inset: auto 0 0; z-index: 100;
    display: flex; justify-content: center;
    padding: 16px max(16px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    pointer-events: none;
  }
  .study__panel {
    width: min(720px, 100%);
    display: flex; align-items: center; justify-content: space-between; gap: 18px;
    padding: 14px 16px 14px 18px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-md);
    background: color-mix(in oklch, var(--panel) 92%, var(--bg));
    box-shadow: 0 18px 60px oklch(0 0 0 / 0.32);
    pointer-events: auto;
    animation: study-enter 220ms ease-out both;
  }
  .study--correct .study__panel {
    border-color: color-mix(in oklch, var(--correct) 46%, var(--line));
  }
  .study--wrong .study__panel {
    border-color: color-mix(in oklch, var(--wrong) 46%, var(--line));
  }
  @keyframes study-enter {
    from { transform: translateY(12px); opacity: 0; }
    to   { transform: translateY(0); opacity: 1; }
  }
  .study__copy { min-width: 0; }
  .study__verdict {
    font-family: var(--display); font-style: italic;
    font-size: 30px; font-weight: 360;
    line-height: 1; margin: 0 0 6px;
    font-variation-settings: "opsz" 96, "SOFT" 100;
  }
  .study--correct .study__verdict { color: var(--correct); }
  .study--wrong   .study__verdict { color: var(--wrong); }
  .study__note {
    font-family: var(--mono); font-size: 12px;
    letter-spacing: 0.08em; text-transform: uppercase;
    color: var(--ink-2); margin: 0;
    overflow-wrap: anywhere;
  }
  .study__button {
    min-height: 44px;
    padding: 0 18px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--line-strong);
    background: var(--ink);
    color: var(--bg);
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    flex-shrink: 0;
    transition: transform 120ms ease, opacity 120ms ease;
  }
  .study__button:hover { opacity: 0.86; }
  .study__button:active { transform: translateY(1px); }

  @media (max-width: 560px) {
    .study__panel {
      align-items: stretch;
      flex-direction: column;
      gap: 12px;
    }
    .study__button { width: 100%; }
  }
`;
