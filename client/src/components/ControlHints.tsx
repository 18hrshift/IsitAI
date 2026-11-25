import React from 'react';

export interface ControlAction {
  id: string;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  tone?: 'default' | 'primary' | 'danger';
}

export function ActionButtons({ actions }: { actions: ControlAction[] }) {
  return (
    <div className="game-actions">
      {actions.map((action) => (
        <button
          key={action.id}
          type="button"
          className={`game-action game-action--${action.tone ?? 'default'}`}
          onClick={action.onClick}
          disabled={action.disabled}
          aria-pressed={action.pressed}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

export default function ControlHints({
  desktop,
  touch,
  actions = [],
  className = '',
}: {
  desktop: string;
  touch?: string;
  actions?: ControlAction[];
  className?: string;
}) {
  return (
    <div className={`control-hints ${className}`}>
      <p className="control-hints__text">{touch ?? desktop}</p>
      {actions.length > 0 && <ActionButtons actions={actions} />}
    </div>
  );
}
