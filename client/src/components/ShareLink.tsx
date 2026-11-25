import React, { useRef, useState } from 'react';

interface Props {
  title: string;
  text: string;
  url: string;
  shareLabel: string;
  copyLabel: string;
  fieldLabel: string;
  copiedMessage: string;
  fallbackMessage: string;
  hint: string;
}

export default function ShareLink(props: Props) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const data = { title: props.title, text: props.text, url: props.url };
  let canShare = typeof navigator.share === 'function';
  try {
    if (canShare && navigator.canShare) canShare = navigator.canShare(data);
  } catch {
    canShare = false;
  }
  const copyText = `${props.text} ${props.url}`;
  return (
    <div className="challenge-share">
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {canShare && (
          <button
            className="game-action game-action--primary"
            disabled={busy}
            onClick={async () => {
              if (locked.current) return;
              locked.current = true;
              setBusy(true);
              try {
                // Keep this call in the click: awaiting a network request loses user activation.
                await navigator.share(data);
                setMessage('Share dialog closed. You can share again or copy the link.');
              } catch (error) {
                setMessage(
                  (error as Error)?.name === 'AbortError'
                    ? 'Sharing canceled.'
                    : 'Sharing is unavailable. Use the copy button or select the text below.',
                );
              } finally {
                locked.current = false;
                setBusy(false);
              }
            }}
          >
            {props.shareLabel}
          </button>
        )}
        <button
          className={`game-action${canShare ? '' : ' game-action--primary'}`}
          disabled={busy}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(copyText);
              setMessage(props.copiedMessage);
            } catch {
              setMessage(props.fallbackMessage);
            }
          }}
        >
          {props.copyLabel}
        </button>
      </div>
      <label>
        {props.fieldLabel}
        <textarea
          readOnly
          value={copyText}
          onFocus={(event) => event.currentTarget.select()}
          style={{
            width: '100%',
            minHeight: 110,
            marginBlock: 12,
            padding: 12,
            background: 'var(--panel)',
            color: 'var(--ink)',
          }}
        />
      </label>
      <p role="status">{message || props.hint}</p>
    </div>
  );
}
