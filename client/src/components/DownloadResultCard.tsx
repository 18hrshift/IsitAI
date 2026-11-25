import React, { useRef, useState } from 'react';

export default function DownloadResultCard({
  challengeId,
  resultId,
}: {
  challengeId: string;
  resultId: string;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const locked = useRef(false);
  return (
    <div>
      <button
        className="game-action"
        disabled={busy}
        onClick={async () => {
          if (locked.current) return;
          locked.current = true;
          setBusy(true);
          setMessage('');
          try {
            const response = await fetch(
              `/api/challenges/${encodeURIComponent(challengeId)}/results/${encodeURIComponent(resultId)}/download.png`,
              { signal: AbortSignal.timeout(15000) },
            );
            if (!response.ok || response.headers.get('Content-Type')?.split(';')[0] !== 'image/png')
              throw new Error('Card unavailable');
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'spotslop-friend-results.png';
            document.body.append(link);
            try {
              link.click();
            } finally {
              link.remove();
              // Allow browsers time to begin saving before releasing the object URL.
              window.setTimeout(() => URL.revokeObjectURL(url), 60000);
            }
            setMessage('Result image ready. Share it with your result link.');
          } catch {
            setMessage(
              'Could not download the result image. Try again; the link may have expired.',
            );
          } finally {
            locked.current = false;
            setBusy(false);
          }
        }}
      >
        {busy ? 'Preparing image…' : 'Download result image'}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
