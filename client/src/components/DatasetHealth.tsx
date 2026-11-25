import React, { useState } from 'react';
import { BOARD_REQUIREMENTS, type DatasetHealth as HealthReport } from '@shared/datasetHealth';

export default function DatasetHealth({
  request,
  onReview,
}: {
  request: <T>(url: string, options?: RequestInit) => Promise<T>;
  onReview: (category: string, task: 'notes' | 'unreviewed') => void;
}) {
  const [report, setReport] = useState<HealthReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <section className="dataset-health" aria-labelledby="dataset-health-heading">
      <h3 id="dataset-health-heading">Dataset health</h3>
      <p>Find subjects that need more original photos or stronger review coverage.</p>
      <button
        className="game-action"
        disabled={busy}
        onClick={async () => {
          if (busy) return;
          setBusy(true);
          setError('');
          setReport(null);
          try {
            setReport(await request<HealthReport>('/api/admin/dataset-health'));
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? 'Checking dataset…' : 'Check dataset health'}
      </button>
      {error && <p role="alert">{error} Try checking again.</p>}
      {report && (
        <>
          <p role="status">
            {report.totals.playablePairs} playable pairs from {report.totals.sources} distinct
            source photos. {report.totals.unreviewedPlayable} playable pairs still unreviewed;{' '}
            {report.totals.missingNotesPlayable} lack comparison notes.
          </p>
          <p>
            {report.totals.pairs} total pairs · {report.totals.missingImages} with unavailable
            images · {report.totals.placeholders} placeholders · {report.totals.held} otherwise
            available generated pairs held out by editorial decisions.
          </p>
          <p>
            Unavailable-image and placeholder counts can overlap. Sources count original photos
            once, even with multiple AI variants. Difficulty counts can overlap when variants use
            different tiers. Availability reflects the server’s loaded collection; restart after
            changing image files outside the app.
          </p>
          <p>
            Checked{' '}
            <time dateTime={report.generatedAt}>
              {new Date(report.generatedAt).toLocaleString()}
            </time>
            . Check again after saving reviews.
          </p>
          <div className="health-subjects">
            {[...report.subjects]
              .sort(
                (a, b) =>
                  b.unreviewedPlayable - a.unreviewedPlayable ||
                  b.missingNotesPlayable - a.missingNotesPlayable ||
                  a.category.localeCompare(b.category),
              )
              .map((subject) => (
                <details key={subject.category}>
                  <summary>
                    {subject.category}: {subject.sources} sources · {subject.unreviewedPlayable}{' '}
                    unreviewed · {subject.missingNotesPlayable} missing notes
                  </summary>
                  <p>
                    {subject.playablePairs} playable pairs out of {subject.pairs}.{' '}
                    {subject.missingImages} unavailable; {subject.placeholders} placeholders;{' '}
                    {subject.held} held.
                  </p>
                  <p>
                    Sources by playing difficulty: easy {subject.difficulties.easy}, medium{' '}
                    {subject.difficulties.medium}, hard {subject.difficulties.hard}.
                  </p>
                  <ul>
                    {BOARD_REQUIREMENTS.map((board) => (
                      <li key={board.sources}>
                        {board.label}:{' '}
                        {subject.sources >= board.sources
                          ? 'enough source photos'
                          : `needs ${board.sources - subject.sources} more distinct source photos`}
                      </li>
                    ))}
                  </ul>
                  <p>
                    Board coverage above spans all difficulties. To avoid difficulty fallback, the
                    chosen tier needs the same number of sources. Single Guess and Same Scene need
                    one source; Mixed Pair needs two.
                  </p>
                  {!subject.sources && (
                    <p>
                      No focused practice is available for this subject yet. Add usable pairs or
                      resolve existing review holds.
                    </p>
                  )}
                  <div className="review-controls">
                    <button
                      className="game-action"
                      disabled={!subject.unreviewedPlayable}
                      onClick={() => onReview(subject.category, 'unreviewed')}
                    >
                      Review {subject.category} pairs
                    </button>
                    <button
                      className="game-action"
                      disabled={!subject.missingNotesPlayable}
                      onClick={() => onReview(subject.category, 'notes')}
                    >
                      Add {subject.category} notes
                    </button>
                  </div>
                </details>
              ))}
          </div>
        </>
      )}
      <style>{`
      .dataset-health { padding-block: 20px; border-block: 1px solid var(--color-border); margin-block: 20px; }
      .health-subjects { display: grid; gap: 12px; }
      .health-subjects details { padding: 12px; border: 1px solid var(--color-border); }
      .health-subjects summary { cursor: pointer; line-height: 1.6; overflow-wrap: anywhere; }
      .health-subjects ul { padding-left: 24px; line-height: 1.7; }
    `}</style>
    </section>
  );
}
