import React, { useEffect } from 'react';

interface ResultOverlayProps {
  correct: boolean;
  breakdown: string;
  onContinue: () => void;
}

const FLASH_MS = 1500;

export default function ResultOverlay({ correct, breakdown, onContinue }: ResultOverlayProps) {
  useEffect(() => {
    const t = setTimeout(onContinue, FLASH_MS);
    return () => clearTimeout(t);
  }, [onContinue]);

  return (
    <div
      className={`flash flash--${correct ? 'correct' : 'wrong'}`}
      onClick={onContinue}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onContinue(); }}
    >
      <div className="flash__bg" />
      <div className="flash__core">
        <h2 className="flash__verdict">{correct ? 'Correct' : 'Wrong'}</h2>
        <p className="flash__note">{breakdown}</p>
        <div className="flash__pill">
          <span className="flash__pill-label">Click to skip</span>
        </div>
      </div>
      <style>{flashStyles}</style>
    </div>
  );
}

const flashStyles = `
  .flash {
    position: fixed; inset: 0; z-index: 100;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer;
  }
  .flash__bg {
    position: absolute; inset: 0; opacity: 0.97;
    transition: background 240ms ease;
  }
  .flash--correct .flash__bg { background: color-mix(in oklch, var(--correct) 16%, var(--bg)); }
  .flash--wrong   .flash__bg { background: color-mix(in oklch, var(--wrong)   16%, var(--bg)); }
  .flash__core {
    position: relative; text-align: center;
    animation: flash-enter 280ms cubic-bezier(.2,1.3,.4,1) both;
  }
  @keyframes flash-enter {
    from { transform: translateY(10px) scale(.95); opacity: 0; }
    to   { transform: translateY(0)    scale(1);   opacity: 1; }
  }
  .flash__verdict {
    font-family: var(--display); font-style: italic;
    font-size: clamp(96px, 18vw, 220px); font-weight: 300;
    line-height: 0.88; letter-spacing: -0.04em; margin: 0;
    font-variation-settings: "opsz" 144, "SOFT" 100;
  }
  .flash--correct .flash__verdict { color: var(--correct); }
  .flash--wrong   .flash__verdict { color: var(--wrong); }
  .flash__note {
    font-family: var(--mono); font-size: 12px;
    letter-spacing: 0.18em; text-transform: uppercase;
    color: var(--ink-2); margin: 18px 0 0;
  }
  .flash__pill {
    display: inline-flex; margin-top: 28px;
    padding: 10px 22px; border-radius: var(--radius-xl);
    border: 1px solid var(--line); background: var(--panel);
  }
  .flash__pill-label {
    font-family: var(--mono); font-size: 10px;
    letter-spacing: 0.2em; text-transform: uppercase; color: var(--ink-3);
  }
`;
