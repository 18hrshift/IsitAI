import React, { useRef, useState } from 'react';
import type { FriendAttempt } from '@shared/challenge';
import { shareFriendResult } from '../lib/api';
import ShareLink from './ShareLink';
import DownloadResultCard from './DownloadResultCard';

export default function SendChallengeResult({ attempt }: { attempt: FriendAttempt }) {
  const [resultId, setResultId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState('');
  const score = attempt.challengerResults?.filter(Boolean).length ?? 0;
  const text = `I finished your SpotSlop challenge! My score: ${attempt.correctCount}/5. Yours: ${score}/5. Compare our results:`;
  return (
    <section className="challenge-share" aria-label="Send your result back">
      <p>
        Send your challenger the comparison. Anyone with this link can see both scores and which
        photos each player spotted. Photos and real/AI answers stay hidden.
      </p>
      {!resultId ? (
        <button
          className="game-action game-action--primary"
          disabled={busy}
          onClick={async () => {
            if (locked.current) return;
            locked.current = true;
            setBusy(true);
            setError('');
            try {
              const result = await shareFriendResult(attempt.challengeId, attempt.attemptId);
              setResultId(result.resultId);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              locked.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? 'Preparing result link…' : 'Send my result back'}
        </button>
      ) : (
        <>
          <ShareLink
            title="SpotSlop — Our results"
            text={text}
            url={`${window.location.origin}/challenge/${attempt.challengeId}/result/${resultId}`}
            shareLabel="Share result reply"
            copyLabel="Copy result reply"
            fieldLabel="Result reply"
            copiedMessage="Result copied. Paste it into your reply."
            fallbackMessage="Copy the reply below to send your result."
            hint="Your result link is ready. It expires with the original challenge."
          />
          <DownloadResultCard challengeId={attempt.challengeId} resultId={resultId} />
        </>
      )}
      {error && <p role="alert">{error} You can try again.</p>}
    </section>
  );
}
