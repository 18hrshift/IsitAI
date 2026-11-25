import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { FriendAttempt } from '@shared/challenge';
import { answerFriendChallenge, startFriendChallenge } from '../lib/api';
import { dailyPlayer } from '../lib/dailyProgress';
import SiteHeader from '../components/SiteHeader';
import ChallengeInvite, { ChallengeLink } from '../components/ChallengeInvite';
import { Comparison, DailyPhoto } from './Daily';
import SendChallengeResult from '../components/SendChallengeResult';

export default function Challenge() {
  const { id = 'new' } = useParams();
  return (
    <div className="daily-page">
      <SiteHeader playing />
      <main className="daily-main">
        {id === 'new' ? (
          <section className="daily-results">
            <h1>Can your friends spot the fakes?</h1>
            <p>
              Play five photos, then share your challenge. Your friends get the same photos and
              compare results after finishing. No account needed.
            </p>
            <ChallengeInvite />
          </section>
        ) : (
          <ChallengePlay key={id} id={id} />
        )}
      </main>
    </div>
  );
}
function ChallengePlay({ id }: { id: string }) {
  const [player] = useState(dailyPlayer);
  const [attempt, setAttempt] = useState<FriendAttempt | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [revisit, setRevisit] = useState<number | null>(null);
  const pending = useRef<Promise<FriendAttempt> | null>(null);
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    setError('');
    if (!pending.current) pending.current = startFriendChallenge(id, player.id);
    pending.current
      .then((next) => {
        if (!active) return;
        setAttempt(next);
        setReviewed(next.completed ? next.answers.length : Math.max(0, next.answers.length - 1));
      })
      .catch((err) => {
        if (active) {
          setError((err as Error).message);
          pending.current = null;
        }
      });
    return () => {
      active = false;
    };
  }, [id, player.id, reload]);
  const complete = attempt?.completed && reviewed === 5;
  const review = attempt && attempt.answers.length > reviewed ? attempt.answers.at(-1) : undefined;
  useEffect(() => {
    heading.current?.focus();
  }, [complete, review?.index]);
  const answer = async (guessedAi: boolean) => {
    if (!attempt?.current || locked.current || review) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      setAttempt(
        await answerFriendChallenge(id, attempt.attemptId, attempt.current.index, guessedAi),
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  if (!attempt)
    return (
      <section className="daily-results">
        <h1>Friend challenge</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="game-action" onClick={() => setReload((n) => n + 1)}>
              Try again
            </button>
            <Link className="game-action" to="/challenge/new">
              Start a new challenge
            </Link>
          </>
        ) : (
          <p role="status">Getting your five photos ready…</p>
        )}
      </section>
    );
  const challengerScore = attempt.challengerResults?.filter(Boolean).length ?? 0;
  return (
    <>
      {!player.saved && (
        <p role="status">
          This browser can’t save your identity. Keep this tab open to retain your challenge
          progress.
        </p>
      )}
      {!complete && (
        <p>
          {attempt.isHost
            ? 'Set your score, then challenge a friend.'
            : 'Play the same five photos as your challenger. Their results stay hidden until you finish.'}
        </p>
      )}
      {complete ? (
        <section className="daily-results">
          <h1 ref={heading} tabIndex={-1}>
            {attempt.isHost
              ? 'Your challenge is ready.'
              : attempt.correctCount > challengerScore
                ? 'You beat the challenge!'
                : attempt.correctCount === challengerScore
                  ? 'A tie!'
                  : 'Your challenger spotted more.'}
          </h1>
          <p className="daily-score">
            <strong>{attempt.correctCount}</strong> / 5 spotted
          </p>
          {!attempt.isHost && (
            <>
              <p>Challenger: {challengerScore}/5. Compare where your eyes agreed.</p>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <caption>Photo-by-photo results</caption>
                <thead>
                  <tr>
                    <th>Photo</th>
                    <th>You</th>
                    <th>Challenger</th>
                  </tr>
                </thead>
                <tbody>
                  {attempt.answers.map((result, i) => (
                    <tr key={i}>
                      <th scope="row">{i + 1}</th>
                      <td>{result.correct ? 'Spotted' : 'Missed'}</td>
                      <td>{attempt.challengerResults?.[i] ? 'Spotted' : 'Missed'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {attempt.isHost ? (
            <ChallengeLink id={id} score={attempt.correctCount} />
          ) : (
            <SendChallengeResult attempt={attempt} />
          )}
          <p>
            Available until {new Date(attempt.expiresAt).toLocaleString()}. Scores belong to browser
            identities; this is a friendly comparison, not a ranked competition.
          </p>
          <Link className="game-action game-action--primary" to="/challenge/new">
            Start a fresh rematch
          </Link>
          <details className="daily-revisit">
            <summary>Review the five photos</summary>
            <div className="review-controls">
              {attempt.answers.map((result) => (
                <button
                  className="game-action"
                  key={result.index}
                  aria-pressed={revisit === result.index}
                  onClick={() => setRevisit(result.index)}
                >
                  Photo {result.index + 1}
                </button>
              ))}
            </div>
            {revisit !== null && <Comparison key={revisit} reveal={attempt.answers[revisit]} />}
          </details>
          <Link className="game-action" to="/">
            Back to practice
          </Link>
        </section>
      ) : review ? (
        <section className="daily-review">
          <h1 ref={heading} tabIndex={-1}>
            {review.correct ? 'You spotted it!' : 'A closer look.'}
          </h1>
          <p>{review.explanation}</p>
          <Comparison reveal={review} />
          <button
            className="game-action game-action--primary"
            onClick={() => setReviewed(attempt.answers.length)}
          >
            {attempt.completed ? 'Compare results' : 'Next photo'}
          </button>
        </section>
      ) : (
        <DailyPhoto
          key={attempt.current?.index}
          attempt={attempt}
          busy={busy}
          error={error || null}
          answer={answer}
          label="Friend challenge"
        />
      )}
    </>
  );
}
