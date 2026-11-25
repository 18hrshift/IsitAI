import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { sampleGuess } from '../lib/playMetrics';

export default function PhotoExample() {
  const [pick, setPick] = useState<'real' | 'ai' | null>(null);
  const revealed = pick !== null;
  function choose(side: 'real' | 'ai') {
    if (revealed) return;
    setPick(side);
    sampleGuess();
  }
  return (
    <figure className="photo-example">
      <div className="example-heading">
        <strong>Tap the real photograph.</strong>
        <span>PRACTICE PAIR / 01</span>
      </div>
      <div className="example-photos">
        <button
          type="button"
          aria-label="Choose photo 1 as the photograph"
          disabled={revealed}
          onClick={() => choose('real')}
        >
          <img
            src="/images/example-real.webp"
            alt="Fog drifting between forested mountain ridges"
            width="850"
            height="850"
          />
          <span>{revealed ? 'Real photo' : 'Photo 01'}</span>
        </button>
        <button
          type="button"
          aria-label="Choose photo 2 as the photograph"
          disabled={revealed}
          onClick={() => choose('ai')}
        >
          <img
            src="/images/example-ai.webp"
            alt="An alternative view of a misty mountain forest"
            width="850"
            height="850"
          />
          <span>{revealed ? 'AI-generated' : 'Photo 02'}</span>
        </button>
      </div>
      <figcaption>
        <div role="status">
          <strong>
            {revealed
              ? pick === 'real'
                ? 'You spotted it!'
                : 'The left one is real.'
              : 'Which one is the photograph?'}
          </strong>
          <span>
            {revealed
              ? 'Look above the highest ridge. The photo has a flat band of cloud. The AI version breaks it into puffy shapes.'
              : 'One is a photograph. One is made by AI.'}
          </span>
        </div>
        {revealed && (
          <Link className="btn-primary" to="/daily">
            Play today's five
          </Link>
        )}
      </figcaption>
      <p className="example-credit">
        Practice example · Photo by{' '}
        <a
          href="https://pixabay.com/photos/fog-forest-mountains-clouds-foggy-1220491/"
          target="_blank"
          rel="noreferrer"
        >
          MonicaVolpin / Pixabay
        </a>
      </p>
    </figure>
  );
}
