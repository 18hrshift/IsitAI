import React, { useEffect, useRef, useState } from 'react';
import type { PhotoReview, ReviewPage, ReviewPair } from '@shared/reviews';
import GuidedCrops from './GuidedCrops';
import { SUBJECTS } from '@shared/subjects';
import DatasetHealth from './DatasetHealth';

type Request = <T>(url: string, options?: RequestInit) => Promise<T>;
const imageUrl = (url: string) =>
  url.startsWith('/api/images/') ? url : `/api/images/proxy?url=${encodeURIComponent(url)}`;
const statusName = (status?: string) =>
  ({ include: 'Approved', exclude: 'Excluded', pending: 'Needs review' })[status ?? ''] ??
  'Unreviewed';

export default function ContentReview({ request }: { request: Request }) {
  const [status, setStatus] = useState('all');
  const [notes, setNotes] = useState('all');
  const [category, setCategory] = useState('all');
  const [eligibility, setEligibility] = useState('all');
  const collectionHeading = useRef<HTMLHeadingElement>(null);
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [page, setPage] = useState<ReviewPage | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ReviewPair | null>(null);
  useEffect(() => {
    let active = true;
    setPage(null);
    setError('');
    request<ReviewPage>(
      `/api/admin/reviews?${new URLSearchParams({ status, notes, offset: String(offset), category, eligibility })}`,
    )
      .then((value) => {
        if (active) setPage(value);
      })
      .catch((err) => {
        if (active) setError((err as Error).message);
      });
    return () => {
      active = false;
    };
  }, [request, status, notes, offset, refresh, category, eligibility]);
  return (
    <section className="content-review" aria-labelledby="content-review-title">
      <h2 id="content-review-title">Content review</h2>
      <p>
        Approve photo pairs, adjust difficulty, and explain what changed. Saved changes apply to new
        practice boards and future daily selections. Existing daily challenges stay unchanged.
      </p>
      {selected ? (
        <ReviewEditor
          key={selected.pair.id}
          entry={selected}
          request={request}
          onClose={() => {
            setSelected(null);
            setRefresh((n) => n + 1);
          }}
        />
      ) : (
        <>
          <DatasetHealth
            request={request}
            onReview={(subject, task) => {
              setCategory(subject);
              setEligibility('playable');
              setStatus(task === 'unreviewed' ? 'unreviewed' : 'all');
              setNotes(task === 'notes' ? 'missing' : 'all');
              setOffset(0);
              setRefresh((n) => n + 1);
              collectionHeading.current?.focus();
              collectionHeading.current?.scrollIntoView?.({ block: 'start' });
            }}
          />
          <h3 ref={collectionHeading} tabIndex={-1}>
            Review collection
          </h3>
          <div className="review-controls">
            <label>
              Subject
              <select
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="all">All subjects</option>
                {SUBJECTS.map((subject) => (
                  <option key={subject} value={subject}>
                    {subject}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Eligibility
              <select
                value={eligibility}
                onChange={(e) => {
                  setEligibility(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="all">All pairs</option>
                <option value="playable">Playable pairs only</option>
              </select>
            </label>
            <label>
              Review status{' '}
              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="all">All statuses</option>
                <option value="unreviewed">Unreviewed</option>
                <option value="include">Approved</option>
                <option value="exclude">Excluded</option>
                <option value="pending">Needs review</option>
              </select>
            </label>
            <label>
              Comparison notes{' '}
              <select
                value={notes}
                onChange={(e) => {
                  setNotes(e.target.value);
                  setOffset(0);
                }}
              >
                <option value="all">All pairs</option>
                <option value="missing">Missing notes</option>
              </select>
            </label>
            <button className="game-action" onClick={() => setRefresh((n) => n + 1)}>
              Reload collection
            </button>
          </div>
          {error ? (
            <p role="alert">{error}</p>
          ) : !page ? (
            <p role="status">Loading review collection…</p>
          ) : (
            <>
              <p role="status">
                {page.total} matching pairs
                {page.items.length ? ` · ${offset + 1}–${offset + page.items.length}` : ''}
              </p>
              {!page.items.length && <p>No pairs match these filters.</p>}
              <div className="review-collection">
                {page.items.map((entry) => (
                  <button
                    key={entry.pair.id}
                    className="review-thumb"
                    onClick={() => setSelected(entry)}
                  >
                    <div>
                      {[entry.pair.realImageUrl, entry.pair.aiImageUrl].map((url, i) => (
                        <img
                          key={i}
                          src={imageUrl(url)}
                          alt={i ? 'AI-generated' : 'Real photo'}
                          loading="lazy"
                        />
                      ))}
                    </div>
                    <span>
                      {entry.pair.category} · {entry.review?.difficulty ?? entry.pair.difficulty} ·{' '}
                      {statusName(entry.review?.status)}
                    </span>
                    <small>
                      {entry.pair.id}
                      {!entry.available ? ' · Images unavailable' : ''}
                    </small>
                  </button>
                ))}
              </div>
              <nav className="review-controls" aria-label="Review collection pages">
                <button
                  className="game-action"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - 24))}
                >
                  Previous page
                </button>
                <button
                  className="game-action"
                  disabled={offset + 24 >= page.total}
                  onClick={() => setOffset(offset + 24)}
                >
                  Next page
                </button>
              </nav>
            </>
          )}
        </>
      )}
      <style>{`
      .content-review { margin-block: 24px; padding: 20px; border: 1px solid var(--color-border); }
      .content-review p { line-height: 1.6; margin-block: 12px; }
      .review-controls { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; margin-block: 16px; }
      .content-review label { display: grid; gap: 6px; }
      .content-review select, .content-review input, .content-review textarea { padding: 8px; max-width: 100%; background: var(--color-bg-card); color: var(--color-text-primary); border: 1px solid var(--color-border); }
      .review-collection { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 16px; }
      .review-thumb { border: 1px solid var(--color-border); padding: 8px; text-align: left; overflow-wrap: anywhere; }
      .review-thumb div { display: grid; grid-template-columns: 1fr 1fr; }
      .review-thumb img { width: 100%; aspect-ratio: 4/3; object-fit: cover; }
      .review-thumb span, .review-thumb small { display: block; margin-top: 8px; }
      .review-editor { display: grid; gap: 16px; }
      .review-editor fieldset { display: grid; gap: 16px; min-width: 0; border: 0; }
      .review-editor textarea { width: 100%; min-height: 130px; }
      .review-compare { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
      .review-compare figure > div { overflow: hidden; aspect-ratio: 4/3; background: #171717; }
      .review-compare img { width: 100%; height: 100%; object-fit: contain; }
      .review-compare figcaption { margin-top: 8px; }
      .review-editor h3 { overflow-wrap: anywhere; }
      @media (max-width: 520px) { .review-compare { grid-template-columns: 1fr; } .content-review { padding: 12px; } }
    `}</style>
    </section>
  );
}

function ReviewEditor({
  entry,
  request,
  onClose,
}: {
  entry: ReviewPair;
  request: Request;
  onClose: () => void;
}) {
  const initial: PhotoReview = entry.review ?? { status: 'pending', title: '', details: [] };
  const [review, setReview] = useState(initial);
  const [details, setDetails] = useState(initial.details.join('\n'));
  const [revision, setRevision] = useState(entry.revision);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(50);
  const [y, setY] = useState(50);
  const [retry, setRetry] = useState(0);
  const [imageError, setImageError] = useState(false);
  const edit = (update: Partial<PhotoReview>) => {
    setReview((r) => ({ ...r, ...update }));
    setDirty(true);
    setMessage('');
  };
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  return (
    <form
      className="review-editor"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        setMessage('');
        try {
          const result = await request<{ review: PhotoReview; revision: number }>(
            `/api/admin/reviews/${encodeURIComponent(entry.pair.id)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                revision,
                review: {
                  ...review,
                  details: details
                    .split('\n')
                    .map((line) => line.trim())
                    .filter(Boolean),
                },
              }),
            },
          );
          setReview(result.review);
          setDetails(result.review.details.join('\n'));
          setRevision(result.revision);
          setDirty(false);
          setMessage('Review saved.');
        } catch (err) {
          setError((err as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>{entry.pair.id}</h3>
      <div className="review-controls">
        <label>
          Shared zoom {zoom}×
          <input
            type="range"
            min="1"
            max="4"
            step="0.25"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          />
        </label>
        <label>
          Horizontal position
          <input
            type="range"
            min="0"
            max="100"
            value={x}
            onChange={(e) => setX(Number(e.target.value))}
          />
        </label>
        <label>
          Vertical position
          <input
            type="range"
            min="0"
            max="100"
            value={y}
            onChange={(e) => setY(Number(e.target.value))}
          />
        </label>
        <button
          type="button"
          className="game-action"
          onClick={() => {
            setZoom(1);
            setX(50);
            setY(50);
          }}
        >
          Reset view
        </button>
      </div>
      <div className="review-compare">
        {[entry.pair.realImageUrl, entry.pair.aiImageUrl].map((url, i) => (
          <figure key={`${i}-${retry}`}>
            <div>
              <img
                src={imageUrl(url)}
                alt={i ? 'AI-generated comparison' : 'Original real photo'}
                onError={() => setImageError(true)}
                style={{ transform: `scale(${zoom})`, transformOrigin: `${x}% ${y}%` }}
              />
            </div>
            <figcaption>{i ? 'AI-generated' : 'Real photo'}</figcaption>
          </figure>
        ))}
      </div>
      {imageError && (
        <p role="alert">
          An image could not load.{' '}
          <button
            type="button"
            className="game-action"
            onClick={() => {
              setImageError(false);
              setRetry((n) => n + 1);
            }}
          >
            Retry images
          </button>
        </p>
      )}
      {entry.pair.pixabayMeta && <p>Real photo: {entry.pair.pixabayMeta.photographer}</p>}
      <fieldset disabled={busy}>
        <label>
          Review decision
          <select
            value={review.status}
            onChange={(e) => edit({ status: e.target.value as PhotoReview['status'] })}
          >
            <option value="pending">Needs review — hold out of new games</option>
            <option value="include">Approved</option>
            <option value="exclude">Excluded</option>
          </select>
        </label>
        <p>
          Unreviewed pairs may still appear as fallback content. Saving “Needs review” explicitly
          holds this pair. Existing source-wide exclusions remain in force.
        </p>
        <label>
          Playing difficulty
          <select
            value={review.difficulty ?? ''}
            onChange={(e) =>
              edit({ difficulty: (e.target.value || undefined) as PhotoReview['difficulty'] })
            }
          >
            <option value="">Original ({entry.pair.difficulty})</option>
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={Boolean(review.focus)}
            onChange={(e) => edit({ focus: e.target.checked ? { x: 0.5, y: 0.5 } : undefined })}
          />{' '}
          Show a guided detail after the guess
        </label>
        {review.focus && (
          <>
            {(['x', 'y'] as const).map((axis) => (
              <label key={axis}>
                {axis === 'x' ? 'Detail horizontal center' : 'Detail vertical center'}
                <input
                  type="range"
                  min="20"
                  max="80"
                  value={Math.round(review.focus![axis] * 100)}
                  onChange={(e) =>
                    edit({ focus: { ...review.focus!, [axis]: Number(e.target.value) / 100 } })
                  }
                />
              </label>
            ))}
            <GuidedCrops
              focus={review.focus}
              realSrc={imageUrl(entry.pair.realImageUrl)}
              aiSrc={imageUrl(entry.pair.aiImageUrl)}
            />
          </>
        )}
        <label>
          Comparison title
          <input
            maxLength={160}
            value={review.title}
            onChange={(e) => edit({ title: e.target.value })}
          />
        </label>
        <label>
          Comparison notes — one observation per line, up to 8 lines of 600 characters
          <textarea
            maxLength={4807}
            value={details}
            onChange={(e) => {
              setDetails(e.target.value);
              setDirty(true);
              setMessage('');
            }}
          />
        </label>
        <label>
          Internal review reason
          <textarea
            maxLength={600}
            value={review.reason ?? ''}
            onChange={(e) => edit({ reason: e.target.value })}
          />
        </label>
        <div className="review-controls">
          <button className="game-action" type="submit">
            {busy ? 'Saving…' : 'Save review'}
          </button>
          <button className="game-action" type="button" onClick={onClose}>
            {dirty ? 'Discard changes and return' : 'Back to collection'}
          </button>
        </div>
      </fieldset>
      {dirty && <p>Unsaved changes</p>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error} Your draft is still here.</p>}
    </form>
  );
}
