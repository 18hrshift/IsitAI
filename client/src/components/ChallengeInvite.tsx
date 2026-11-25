import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createFriendChallenge } from '../lib/api';
import { dailyPlayer } from '../lib/dailyProgress';
import ShareLink from './ShareLink';

function requestId() {
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function ChallengeLink({ id, score }: { id: string; score?: number }) {
  const url = `${window.location.origin}/challenge/${id}`;
  const text = `Can you spot the fakes?${score === undefined ? '' : ` I scored ${score}/5.`} Play the same five photos:`;
  return (
    <ShareLink
      title="SpotSlop — Can you beat my score?"
      text={text}
      url={url}
      shareLabel="Share challenge"
      copyLabel="Copy challenge invitation"
      fieldLabel="Invitation"
      copiedMessage="Challenge copied. Paste it into a message to a friend."
      fallbackMessage="Copy the invitation below to share it."
      hint="No answers in the invitation. Links last seven days."
    />
  );
}
export default function ChallengeInvite({ dailyAttemptId }: { dailyAttemptId?: string }) {
  const navigate = useNavigate();
  const [nonce] = useState(requestId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [id, setId] = useState<string | null>(null);
  return (
    <section aria-label="Challenge a friend">
      {id ? (
        <ChallengeLink id={id} />
      ) : (
        <button
          className="game-action game-action--primary"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError('');
            try {
              const result = await createFriendChallenge(dailyPlayer().id, nonce, dailyAttemptId);
              if (dailyAttemptId) setId(result.challengeId);
              else navigate(`/challenge/${result.challengeId}`);
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? 'Preparing challenge…'
            : dailyAttemptId
              ? 'Challenge a friend to these five'
              : 'Play five to set a challenge'}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
