import React from 'react';
import type { PhotoReview } from '@shared/reviews';
export default function GuidedCrops({
  focus,
  realSrc,
  aiSrc,
}: {
  focus: NonNullable<PhotoReview['focus']>;
  realSrc: string;
  aiSrc: string;
}) {
  return (
    <div className="guided-crops">
      {(
        [
          ['Real photo', realSrc],
          ['AI-generated', aiSrc],
        ] as const
      ).map(([label, src]) => (
        <figure key={label}>
          <div>
            <img
              src={src}
              alt={label + ' detail'}
              style={{
                left: 50 - 250 * focus.x + '%',
                top: 50 - 250 * focus.y + '%',
              }}
            />
          </div>
          <figcaption>{label}</figcaption>
        </figure>
      ))}
    </div>
  );
}
