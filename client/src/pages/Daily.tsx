import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import type { DailyAttempt, DailyReveal } from '@shared/daily';
import { useDaily } from '../hooks/useDaily';
import { dailyHistory, dailyShare, dailyStats } from '../lib/dailyProgress';
import GuidedCrops from '../components/GuidedCrops';
import ImageCard from '../components/ImageCard';
import SiteHeader from '../components/SiteHeader';
import ZoomModal from '../components/ZoomModal';
import { ActionButtons, type ControlAction } from '../components/ControlHints';
import ChallengeInvite from '../components/ChallengeInvite';

function ResetTime({ attempt, reload }: { attempt: DailyAttempt; reload: () => void }) {
  const [remaining, setRemaining] = useState('');
  useEffect(() => {
    const offset = Date.parse(attempt.serverTime) - Date.now();
    const update = () => {
      const seconds = Math.max(
        0,
        Math.floor((Date.parse(attempt.resetsAt) - Date.now() - offset) / 1000),
      );
      setRemaining(
        seconds
          ? `${Math.floor(seconds / 3600)}h ${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}m ${String(seconds % 60).padStart(2, '0')}s`
          : 'Ready now',
      );
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [attempt.resetsAt, attempt.serverTime]);
  return (
    <div className="daily-reset">
      <p>
        Next Daily Five: <strong>{remaining}</strong>
        <br />
        <span>A new challenge at midnight UTC.</span>
      </p>
      {remaining === 'Ready now' && (
        <button className="game-action" onClick={reload}>
          Play the new Daily Five
        </button>
      )}
    </div>
  );
}

export function Comparison({ reveal }: { reveal: DailyReveal }) {
  const [detail, setDetail] = useState(false);
  const focus = reveal.comparisonNote?.focus;
  const [side, setSide] = useState<'real' | 'ai' | null>(null);
  return (
    <>
      <div className="daily-comparison">
        <div>
          <ImageCard
            src={reveal.realImageUrl}
            alt="the real photo"
            onZoom={() => setSide('real')}
          />
          <strong>Real photo{!reveal.isAi ? ' · You saw this' : ''}</strong>
        </div>
        <div>
          <ImageCard src={reveal.aiImageUrl} alt="the AI image" onZoom={() => setSide('ai')} />
          <strong>AI-generated{reveal.isAi ? ' · You saw this' : ''}</strong>
        </div>
      </div>
      {reveal.comparisonNote && (
        <aside className="daily-comparison-note" aria-label="Photo comparison notes">
          <span className="daily-eyebrow">What changed</span>
          <h2>{reveal.comparisonNote.title}</h2>
          {focus && (
            <>
              <button
                className="game-action"
                aria-expanded={detail}
                onClick={() => setDetail(!detail)}
              >
                {detail ? 'Hide detail' : 'Show me the detail'}
              </button>
              {detail && (
                <GuidedCrops
                  focus={focus}
                  realSrc={reveal.realImageUrl}
                  aiSrc={reveal.aiImageUrl}
                />
              )}
            </>
          )}
          <ul>
            {reveal.comparisonNote.details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
          <p>These notes compare this pair. Real photos can have unusual details too.</p>
        </aside>
      )}
      {side && (
        <ZoomModal
          src={side === 'real' ? reveal.realImageUrl : reveal.aiImageUrl}
          alt={side === 'real' ? 'Real photo' : 'AI-generated'}
          onClose={() => setSide(null)}
          caption={reveal.comparisonNote?.title ?? 'Drag to see what the AI changed.'}
          compare={{ realSrc: reveal.realImageUrl, aiSrc: reveal.aiImageUrl }}
        />
      )}
    </>
  );
}

function DailyResults({
  attempt,
  reload,
  dated,
  score,
}: {
  attempt: DailyAttempt;
  reload: () => void;
  dated: boolean;
  score?: number;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [revisit, setRevisit] = useState<number | null>(null);
  const share = dailyShare(attempt, window.location.origin);
  const today = attempt.serverTime.slice(0, 10);
  const archived = attempt.date < today;
  const stats = dailyStats(dailyHistory(), today);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(share);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };
  const title =
    attempt.correctCount === 5
      ? 'A perfect five!'
      : attempt.correctCount >= 3
        ? 'Sharp eyes.'
        : 'Some convincing fakes today.';
  return (
    <section className="daily-results">
      <p className="daily-eyebrow">Daily Five complete · {attempt.date}</p>
      <h1 tabIndex={-1} ref={heading}>
        {title}
      </h1>
      <p className="daily-score">
        <strong>{attempt.correctCount}</strong> / 5 spotted
      </p>
      {score !== undefined && (
        <p>
          You scored {attempt.correctCount}/5. Your friend scored {score}/5.{' '}
          {attempt.correctCount === score
            ? 'A tie!'
            : attempt.correctCount > score
              ? 'You beat their score!'
              : 'Your friend took this one.'}
        </p>
      )}
      <div className="daily-squares" aria-label={`${attempt.correctCount} of 5 correct`}>
        {attempt.answers.map((answer) => (
          <span
            key={answer.index}
            className={answer.correct ? 'hit' : 'miss'}
            aria-label={`Photo ${answer.index + 1}: ${answer.correct ? 'correct' : 'missed'}`}
          >
            {answer.correct ? '✓' : '×'}
          </span>
        ))}
      </div>
      <button className="game-action game-action--primary" onClick={copy}>
        {copied ? 'Result copied!' : 'Copy result to challenge a friend'}
      </button>
      <p className="daily-muted" role="status">
        {copied
          ? 'Paste it into a message whenever you’re ready.'
          : 'Just your score and five squares. No photo spoilers.'}
      </p>
      {copyFailed && (
        <label className="daily-copy">
          Copy this result:
          <textarea readOnly value={share} onFocus={(event) => event.currentTarget.select()} />
        </label>
      )}
      <div className="daily-stats" aria-label="Your daily history on this browser">
        <div>
          <strong>{stats.played}</strong>
          <span>Days played</span>
        </div>
        <div>
          <strong>{stats.streak}</strong>
          <span>Day streak</span>
        </div>
        <div>
          <strong>{stats.best}/5</strong>
          <span>Best score</span>
        </div>
      </div>
      <p className="daily-muted">Your daily history is saved on this browser.</p>
      {archived ? (
        <p>
          Past Daily Five ·{' '}
          <Link className="game-action" to="/daily">
            Play today's five
          </Link>
        </p>
      ) : (
        <>
          {attempt.tomorrowTheme && (
            <p>
              <strong>Tomorrow’s Daily Five</strong>
              <br />
              {attempt.tomorrowTheme}
            </p>
          )}
          <ResetTime
            attempt={attempt}
            reload={dated ? () => window.location.assign('/daily') : reload}
          />
        </>
      )}
      <ChallengeInvite dailyAttemptId={attempt.attemptId} />
      <Link className="game-action" to="/game/single-guess?diff=easy">
        Keep playing in practice
      </Link>
      <details className="daily-revisit">
        <summary>Take another look at these photos</summary>
        <div className="daily-photo-recap">
          {attempt.answers.map((answer) => (
            <button
              key={answer.index}
              className="daily-recap-photo"
              aria-pressed={revisit === answer.index}
              aria-label={`Review photo ${answer.index + 1}: ${answer.correct ? 'correct' : 'missed'}`}
              onClick={() => setRevisit(answer.index)}
            >
              <img
                src={answer.isAi ? answer.aiImageUrl : answer.realImageUrl}
                alt=""
                loading="lazy"
              />
              <span>
                {answer.index + 1} · {answer.correct ? 'Correct' : 'Missed'}
              </span>
            </button>
          ))}
        </div>
        {revisit !== null && <Comparison key={revisit} reveal={attempt.answers[revisit]} />}
      </details>
    </section>
  );
}

export function DailyPhoto({
  attempt,
  busy,
  error,
  answer,
  label = 'Daily Five',
}: {
  attempt: Pick<DailyAttempt, 'current'>;
  busy: boolean;
  error: string | null;
  answer: (value: boolean) => void;
  label?: string;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const photoHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    photoHeading.current?.focus();
  }, []);
  const src = attempt.current!.imageUrl;
  useEffect(() => {
    let active = true;
    setReady(false);
    setFailed(false);
    const image = new Image();
    const timer = window.setTimeout(() => {
      if (!active) return;
      active = false;
      setFailed(true);
    }, 15000);
    image.onload = () => {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      setReady(true);
    };
    image.onerror = () => {
      if (!active) return;
      active = false;
      window.clearTimeout(timer);
      setFailed(true);
    };
    image.src = src;
    return () => {
      active = false;
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
    };
  }, [src, retry]);
  const actions: ControlAction[] = [
    { id: 'real', label: 'Real photo', disabled: busy || !ready, onClick: () => answer(false) },
    { id: 'ai', label: 'AI-generated', disabled: busy || !ready, onClick: () => answer(true) },
  ];
  return (
    <section className="daily-photo">
      <p className="daily-eyebrow">Photo {attempt.current!.index + 1} of 5</p>
      <h1 ref={photoHeading} tabIndex={-1}>
        Real photo or AI?
      </h1>
      <p className="daily-muted">
        {attempt.current!.index === 0
          ? 'Open the photo for a closer look. Your answer is final; take your time.'
          : 'Take a closer look, then trust your eye.'}
      </p>
      <div className="daily-photo-frame">
        <ImageCard key={retry} src={src} alt={`${label} photo`} onZoom={() => setZoomed(true)} />
      </div>
      {failed && (
        <div className="game-error" role="alert">
          This photo couldn’t load. Check your connection and try again; your answer hasn’t been
          submitted.
          <button className="game-action" onClick={() => setRetry((n) => n + 1)}>
            Retry photo
          </button>
        </div>
      )}
      <div className="daily-answer-bar">
        <ActionButtons actions={actions} />
        {error && <p role="alert">{error}</p>}
        {(busy || (!ready && !failed)) && (
          <p role="status">{busy ? 'Saving your answer…' : 'Loading photo…'}</p>
        )}
      </div>
      {zoomed && (
        <ZoomModal
          src={src}
          alt={`${label} · Photo ${attempt.current!.index + 1}`}
          onClose={() => setZoomed(false)}
          notice={error}
          caption={busy ? 'Saving your answer…' : 'Choose when you’re ready.'}
          actions={actions}
        />
      )}
    </section>
  );
}

function DailyReview({ reveal, next }: { reveal: DailyReveal; next: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <section className={`daily-review ${reveal.correct ? 'review-correct' : 'review-missed'}`}>
      <p className="daily-eyebrow">Photo {reveal.index + 1} of 5 · The reveal</p>
      <h1 ref={heading} tabIndex={-1}>
        {reveal.correct ? 'You spotted it!' : 'A closer look.'}
      </h1>
      <p role="status">
        {reveal.correct ? 'Correct.' : 'Not this time.'} {reveal.explanation}
      </p>
      <Comparison reveal={reveal} />
      <p className="daily-muted">
        {reveal.comparisonNote
          ? 'Open either image for a closer look.'
          : 'Open either image to compare the details. There’s no single visual clue that always gives AI away.'}
      </p>
      {reveal.photographer && (
        <p className="daily-credit">
          Real photo:{' '}
          {reveal.sourceUrl ? (
            <a href={reveal.sourceUrl} target="_blank" rel="noreferrer">
              {reveal.photographer} on Pixabay
            </a>
          ) : (
            reveal.photographer
          )}
        </p>
      )}
      <div className="daily-review-actions">
        <button className="game-action game-action--primary" onClick={next}>
          {reveal.index === 4 ? 'See my Daily Five result' : 'Next photo'}
        </button>
      </div>
    </section>
  );
}

export function DatedDaily() {
  const { date } = useParams();
  const [params] = useSearchParams();
  const value = params.get('score') ?? '';
  return <Daily key={date} date={date} score={/^[0-5]$/.test(value) ? Number(value) : undefined} />;
}

export default function Daily({ date, score }: { date?: string; score?: number }) {
  const daily = useDaily(date, score !== undefined);
  return (
    <div className="daily-page">
      <SiteHeader playing />
      <main className="daily-main">
        {!daily.saved && (
          <p className="game-error" role="status">
            This browser can’t save your progress. Keep this tab open to finish your five.
          </p>
        )}
        {daily.loading ? (
          <p className="daily-loading" role="status">
            Getting your five ready…
          </p>
        ) : !daily.attempt ? (
          <div className="game-error" role="alert">
            <p>{daily.error}</p>
            <button className="game-action" onClick={daily.reload}>
              Try again
            </button>
            {date && <Link to="/daily">Play today's five</Link>}
            <Link to="/game/single-guess?diff=easy">Play a practice round</Link>
          </div>
        ) : (
          <>
            {daily.complete && daily.error && (
              <p className="game-error" role="alert">
                {daily.error}
              </p>
            )}
            {!daily.complete && date && (
              <p className="daily-eyebrow">
                Daily Five · {date}
                {score !== undefined && ` · Your friend scored ${score}/5. Can you beat it?`}
              </p>
            )}
            {!daily.complete && daily.attempt.theme && <p>{daily.attempt.theme}</p>}
            {!daily.complete && (
              <ol className="daily-progress" aria-label="Daily progress">
                {Array.from({ length: 5 }, (_, i) => (
                  <li
                    key={i}
                    className={
                      daily.attempt!.answers[i]
                        ? daily.attempt!.answers[i].correct
                          ? 'hit'
                          : 'miss'
                        : 'pending'
                    }
                    aria-current={
                      i === daily.attempt?.current?.index && !daily.review ? 'step' : undefined
                    }
                    aria-label={`Photo ${i + 1}: ${daily.attempt!.answers[i] ? (daily.attempt!.answers[i].correct ? 'correct' : 'missed') : 'not answered'}`}
                  >
                    {daily.attempt!.answers[i]
                      ? daily.attempt!.answers[i].correct
                        ? '✓'
                        : '×'
                      : i + 1}
                  </li>
                ))}
              </ol>
            )}
            {daily.complete ? (
              <DailyResults
                dated={Boolean(date)}
                score={score}
                attempt={daily.attempt}
                reload={daily.reload}
              />
            ) : daily.review ? (
              <DailyReview key={daily.review.index} reveal={daily.review} next={daily.next} />
            ) : (
              daily.attempt.current && (
                <DailyPhoto
                  key={daily.attempt.current.index}
                  attempt={daily.attempt}
                  busy={daily.busy}
                  error={daily.error}
                  answer={daily.answer}
                />
              )
            )}
          </>
        )}
      </main>
    </div>
  );
}
