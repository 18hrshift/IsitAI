import React, { useState } from 'react';
import { PRACTICE_REVIEW_LIMIT, type PracticeMiss } from '@shared/practice';
import ImageCard from './ImageCard';
import ZoomModal from './ZoomModal';

export default function PracticeReview({ misses }: { misses: PracticeMiss[] }) {
  const [index, setIndex] = useState(0);
  const [side, setSide] = useState<'real' | 'ai' | null>(null);
  const miss = misses[index];
  const move = (next: number) => {
    setSide(null);
    setIndex(next);
  };
  const label = (isAi: boolean) => (isAi ? 'AI-generated' : 'Real photo');
  return (
    <section className="practice-review" aria-labelledby="practice-review-title">
      <h2 id="practice-review-title">Learn from your missed photos</h2>
      <p>Compare each photo with its paired version. Review keeps your original score.</p>
      {misses.length === PRACTICE_REVIEW_LIMIT && (
        <p>Showing your most recent {PRACTICE_REVIEW_LIMIT} missed photos.</p>
      )}
      <nav className="practice-review-nav" aria-label="Missed photos">
        <button className="results__btn" disabled={index === 0} onClick={() => move(index - 1)}>
          Previous miss
        </button>
        <p role="status">
          Missed photo {index + 1} of {misses.length}
        </p>
        <button
          className="results__btn"
          disabled={index === misses.length - 1}
          onClick={() => move(index + 1)}
        >
          Next miss
        </button>
      </nav>
      <div key={miss.id}>
        <h3>
          Round {miss.roundNumber} · Image {miss.imageNumber}
        </h3>
        <p>
          Your answer: {label(miss.guessedAi)}. Actual: {label(miss.isAi)}.
        </p>
        <div className="practice-review-pair">
          {(['real', 'ai'] as const).map((item) => (
            <div key={item}>
              <ImageCard
                src={item === 'real' ? miss.realImageUrl : miss.aiImageUrl}
                alt={`${item === 'real' ? 'real photo' : 'AI image'} from round ${miss.roundNumber}`}
                onZoom={() => setSide(item)}
                revealed={item === 'ai' && !!miss.clues?.length}
                revealLabel="What the AI changed"
                clues={item === 'ai' ? miss.clues : undefined}
              />
              <strong>
                {label(item === 'ai')}
                {miss.isAi === (item === 'ai') ? ' · You saw this' : ''}
              </strong>
            </div>
          ))}
        </div>
        {miss.comparisonNote ? (
          <aside aria-label="Photo comparison notes">
            <h3>{miss.comparisonNote.title}</h3>
            <ul>
              {miss.comparisonNote.details.map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
            <p>These notes compare this pair. Real photos can have unusual details too.</p>
          </aside>
        ) : (
          <p>
            No specific comparison notes for this pair yet. Compare the details at your own pace;
            there’s no single visual clue that always gives AI away.
          </p>
        )}
        {miss.photographer && (
          <p>
            Real photo:{' '}
            {miss.sourceUrl ? (
              <a href={miss.sourceUrl} target="_blank" rel="noreferrer">
                {miss.photographer} on Pixabay
              </a>
            ) : (
              miss.photographer
            )}
          </p>
        )}
      </div>
      {side && (
        <ZoomModal
          src={side === 'real' ? miss.realImageUrl : miss.aiImageUrl}
          alt={label(side === 'ai')}
          onClose={() => setSide(null)}
          caption={miss.comparisonNote?.title ?? 'Compare the details at your own pace.'}
          compare={{ realSrc: miss.realImageUrl, aiSrc: miss.aiImageUrl, clues: miss.clues }}
        />
      )}
      <style>{`
        .practice-review { width: 100%; max-width: 800px; display: grid; gap: 20px; text-align: left; }
        .practice-review p { margin-block: 12px; line-height: 1.6; }
        .practice-review-nav { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
        .practice-review-nav .results__btn { padding: 12px 16px; }
        .practice-review-nav button:disabled { opacity: .45; cursor: default; }
        .practice-review-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-block: 20px; }
        .practice-review-pair .photo { width: 100%; aspect-ratio: 4 / 3; }
        .practice-review-pair strong { display: block; margin-top: 8px; }
        .practice-review ul { padding-left: 24px; line-height: 1.6; }
        .practice-review li + li { margin-top: 8px; }
        @media (max-width: 480px) { .practice-review-pair { grid-template-columns: 1fr; } }
      `}</style>
    </section>
  );
}
