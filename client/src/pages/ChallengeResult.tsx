import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { SharedChallengeResult } from '@shared/challenge';
import { fetchSharedResult } from '../lib/api';
import SiteHeader from '../components/SiteHeader';
import ShareLink from '../components/ShareLink';
import DownloadResultCard from '../components/DownloadResultCard';

export default function ChallengeResult() {
  const { id = '', resultId = '' } = useParams();
  const [result, setResult] = useState<SharedChallengeResult | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    setError('');
    fetchSharedResult(id, resultId)
      .then((value) => {
        if (active) setResult(value);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [id, resultId, retry]);
  useEffect(() => {
    heading.current?.focus();
  }, [result]);
  const host = result?.challengerResults.filter(Boolean).length ?? 0;
  const friend = result?.friendResults.filter(Boolean).length ?? 0;
  const sharedMisses =
    result?.friendResults.flatMap((correct, i) =>
      !correct && !result.challengerResults[i] ? [i + 1] : [],
    ) ?? [];
  return (
    <div className="daily-page">
      <SiteHeader playing />
      <main className="daily-main">
        <section className="daily-results">
          <h1 ref={heading} tabIndex={-1}>
            {!result
              ? 'Friend challenge results'
              : host === friend
                ? 'A tie. Same score, same eyes?'
                : friend > host
                  ? 'The friend takes this round.'
                  : 'The challenger takes this round.'}
          </h1>
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button className="game-action" onClick={() => setRetry((n) => n + 1)}>
                Try again
              </button>
            </>
          ) : !result ? (
            <p role="status">Loading the comparison…</p>
          ) : (
            <>
              <div className="shared-scorecard" aria-label="Shared result card">
                {[
                  { label: 'Challenger', results: result.challengerResults, score: host },
                  { label: 'Friend', results: result.friendResults, score: friend },
                ].map((row) => (
                  <div key={row.label}>
                    <h2>
                      {row.label}: {row.score}/5
                    </h2>
                    <div className="daily-squares" aria-label={`${row.label} photo results`}>
                      {row.results.map((correct, i) => (
                        <span
                          key={i}
                          className={correct ? 'hit' : 'miss'}
                          aria-label={`Photo ${i + 1}: ${correct ? 'spotted' : 'missed'}`}
                        >
                          {correct ? '✓' : '×'}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                <p>
                  {sharedMisses.length
                    ? `Both missed ${sharedMisses.length === 1 ? 'photo' : 'photos'} ${sharedMisses.join(', ')}.`
                    : host === 5 && friend === 5
                      ? 'Both spotted all five!'
                      : 'No photo fooled both players.'}
                </p>
              </div>
              <table className="shared-result-table">
                <caption>Photo-by-photo comparison</caption>
                <thead>
                  <tr>
                    <th scope="col">Photo</th>
                    <th scope="col">Challenger</th>
                    <th scope="col">Friend</th>
                  </tr>
                </thead>
                <tbody>
                  {result.friendResults.map((correct, i) => (
                    <tr key={i}>
                      <th scope="row">{i + 1}</th>
                      <td>{result.challengerResults[i] ? 'Spotted' : 'Missed'}</td>
                      <td>{correct ? 'Spotted' : 'Missed'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p>
                Scores only—no photos or real/AI answers. Available until{' '}
                {new Date(result.expiresAt).toLocaleString()}.
              </p>
              <Link className="game-action" to={`/challenge/${id}`}>
                Open the original challenge
              </Link>
              <ShareLink
                title="SpotSlop — Friend challenge results"
                text={`Challenger: ${host}/5. Friend: ${friend}/5. Five photos, two sets of eyes. Compare our results:`}
                url={`${window.location.origin}/challenge/${id}/result/${resultId}`}
                shareLabel="Share results"
                copyLabel="Copy result link"
                fieldLabel="Result link"
                copiedMessage="Result link copied."
                fallbackMessage="Copy the result link below to share it."
                hint="Anyone with this link can see these scores and result marks."
              />
              <DownloadResultCard challengeId={id} resultId={resultId} />
            </>
          )}
          <Link className="game-action game-action--primary" to="/challenge/new">
            Start a fresh rematch
          </Link>
          <style>{`
      .shared-scorecard { width: 100%; padding: 20px; border: 1px solid var(--line); background: var(--panel); }
      .shared-scorecard > div + div { margin-top: 24px; }
      .shared-scorecard .daily-squares { margin-top: 12px; }
      .shared-result-table { width: 100%; border-collapse: collapse; }
      .shared-result-table th, .shared-result-table td { padding: 10px 6px; border-bottom: 1px solid var(--line); }
      .shared-result-table caption { margin-bottom: 12px; }
    `}</style>
        </section>
      </main>
    </div>
  );
}
