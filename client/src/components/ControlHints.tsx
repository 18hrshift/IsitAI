import React from 'react';

export interface ControlAction {
  id: string;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'primary' | 'danger';
}

interface ControlHintsProps {
  desktop: string;
  touch: string;
  actions?: ControlAction[];
  className?: string;
}

export default function ControlHints({ desktop, touch, actions = [], className = '' }: ControlHintsProps) {
  return (
    <div className={`control-hints ${className}`.trim()}>
      <div className="control-hints__text">
        <span className="control-hints__copy control-hints__copy--desktop">{desktop}</span>
        <span className="control-hints__copy control-hints__copy--touch">{touch}</span>
      </div>
      {actions.length > 0 && (
        <div className="control-hints__actions" role="toolbar" aria-label="Board actions">
          {actions.map(action => (
            <button
              key={action.id}
              className={`control-hints__action control-hints__action--${action.tone ?? 'default'}`}
              onClick={action.onClick}
              disabled={action.disabled}
              title={action.hint}
              type="button"
            >
              <span>{action.label}</span>
              {action.hint && <kbd>{action.hint}</kbd>}
            </button>
          ))}
        </div>
      )}
      <style>{styles}</style>
    </div>
  );
}

const styles = `
  .control-hints {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .control-hints__text {
    min-width: 0;
    color: var(--ink-3);
    font-family: var(--mono);
    font-size: 10px;
    letter-spacing: 0.1em;
    line-height: 1.5;
    text-transform: uppercase;
  }
  .control-hints__copy--touch { display: none; }
  .control-hints__actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    flex-wrap: wrap;
  }
  .control-hints__action {
    min-height: 38px;
    border: 1px solid var(--line);
    border-radius: 99px;
    background: var(--panel);
    color: var(--ink-2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 8px 13px;
    font-size: 13px;
    font-weight: 600;
    transition: border-color 160ms ease, background 160ms ease, transform 100ms ease;
  }
  .control-hints__action:hover:not(:disabled) {
    border-color: var(--line-strong);
    color: var(--ink);
  }
  .control-hints__action:active:not(:disabled) { transform: translateY(1px); }
  .control-hints__action:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .control-hints__action--primary {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .control-hints__action--danger {
    border-color: color-mix(in oklch, var(--wrong) 50%, var(--line));
    color: var(--wrong);
  }
  .control-hints__action kbd {
    min-width: 20px;
    padding: 2px 5px;
    border-radius: 5px;
    background: color-mix(in oklch, var(--bg) 68%, transparent);
    color: currentColor;
    font-family: var(--mono);
    font-size: 10px;
    font-weight: 700;
  }
  @media (hover: none), (pointer: coarse) {
    .control-hints {
      position: sticky;
      bottom: 10px;
      z-index: 15;
      align-items: stretch;
      flex-direction: column;
      padding: 10px;
      border: 1px solid var(--line);
      border-radius: 16px;
      background: color-mix(in oklch, var(--bg) 88%, transparent);
      backdrop-filter: blur(14px);
      box-shadow: 0 16px 40px rgba(0,0,0,0.22);
    }
    .control-hints__copy--desktop { display: none; }
    .control-hints__copy--touch { display: inline; }
    .control-hints__actions {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(82px, 1fr));
      width: 100%;
    }
    .control-hints__action {
      min-height: 44px;
      padding: 10px 12px;
    }
    .control-hints__action kbd { display: none; }
  }
`;
