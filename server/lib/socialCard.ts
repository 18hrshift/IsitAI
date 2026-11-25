import sharp from 'sharp';
import type { SharedChallengeResult } from '../../shared/challenge';

type Scores = Pick<SharedChallengeResult, 'challengerResults' | 'friendResults'>;
export function escapeMarkup(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
}
export function resultDescription(result: Scores): string {
  return `Challenger: ${result.challengerResults.filter(Boolean).length}/5. Friend: ${result.friendResults.filter(Boolean).length}/5. Five photos, two sets of eyes.`;
}

// Only public correctness flags enter this renderer. It never loads photo files or URLs.
export function socialCardSvg(result?: Scores, square = false, site = ''): string {
  const width = square ? 1080 : 1200;
  const height = square ? 1080 : 630;
  const ink = '#242321';
  const rust = '#a6472b';
  const text = (x: number, y: number, size: number, value: string, color = ink, weight = 400) =>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${escapeMarkup(value)}</text>`;
  const rows = result
    ? [
        { label: 'CHALLENGER', values: result.challengerResults },
        { label: 'FRIEND', values: result.friendResults },
      ]
        .map((row, rowIndex) => {
          const x = square ? 72 : 64 + rowIndex * 564;
          const y = square ? 385 + rowIndex * 262 : 314;
          const size = square ? 72 : 64;
          return (
            text(x, y, 22, row.label, '#66615b', 700) +
            text(
              x,
              y + (square ? 83 : 72),
              square ? 76 : 64,
              `${row.values.filter(Boolean).length}/5`,
              ink,
              700,
            ) +
            row.values
              .map((hit, i) => {
                const left = x + i * (size + 12);
                const top = y + (square ? 108 : 93);
                const middle = left + size / 2;
                const center = top + size / 2;
                return (
                  `<rect x="${left}" y="${top}" width="${size}" height="${size}" rx="8" fill="${hit ? '#386451' : '#e7ded3'}"/>` +
                  (hit
                    ? `<path d="M ${middle - 15} ${center} l 10 11 l 20 -23" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`
                    : `<path d="M ${middle - 11} ${center - 11} l 22 22 m 0 -22 l -22 22" fill="none" stroke="#655e56" stroke-width="4" stroke-linecap="round"/>`)
                );
              })
              .join('')
          );
        })
        .join('')
    : text(64, 250, 72, 'Can you beat', ink, 700) +
      text(64, 336, 72, 'my score?', rust, 700) +
      text(68, 403, 27, 'Five photos. Real or AI?') +
      `<rect x="815" y="172" width="270" height="156" rx="12" fill="#e7ded3" transform="rotate(-8 950 250)"/>` +
      `<rect x="839" y="302" width="270" height="156" rx="12" fill="${ink}" transform="rotate(7 974 380)"/>` +
      text(869, 265, 48, 'REAL?', ink, 700) +
      text(939, 405, 48, 'AI?', '#faf7f1', 700);
  const winner =
    result &&
    (result.challengerResults.filter(Boolean).length === result.friendResults.filter(Boolean).length
      ? 'A tie. Rematch?'
      : result.friendResults.filter(Boolean).length >
          result.challengerResults.filter(Boolean).length
        ? 'The friend takes this round.'
        : 'The challenger takes this round.');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="${width}" height="${height}" fill="#f7f3eb"/>
    <rect width="${width}" height="12" fill="${rust}"/>
    <g font-family="DejaVu Sans, Arial, sans-serif">
      ${text(64, 93, 38, 'SpotSlop', ink, 700)}
      ${text(width - 310, 89, 18, 'THE FRIEND CHALLENGE', '#66615b', 700)}
      <path d="M64 125 H${width - 64}" stroke="#d8cfc2" stroke-width="2"/>
      ${
        result
          ? text(64, square ? 225 : 215, square ? 49 : 48, winner || '', ink, 700) +
            text(64, square ? 281 : 262, 24, 'Five photos. Two sets of eyes.', '#66615b')
          : ''
      }
      ${rows}
      <path d="M64 ${height - 100} H${width - 64}" stroke="#d8cfc2" stroke-width="2"/>
      ${text(64, height - 53, 23, result ? 'Spotted it? Pass it on.' : 'Play the same five. Compare your scores.', rust, 700)}
      <text x="${width - 64}" y="${height - 53}" font-size="20" fill="#66615b" text-anchor="end"${site.length > 26 ? ' textLength="360" lengthAdjust="spacingAndGlyphs"' : ''}>${escapeMarkup(site)}</text>
    </g>
  </svg>`;
}

// Bound both retained PNGs and concurrent encodes; identical requests share one encode.
const cache = new Map<string, Promise<Buffer>>();
let encoding = 0;
export function renderSocialCard(result?: Scores, square = false, site = ''): Promise<Buffer> {
  const key = JSON.stringify([result?.challengerResults, result?.friendResults, square, site]);
  const existing = cache.get(key);
  if (existing) return existing;
  if (encoding >= 4) return Promise.reject(new Error('Card renderer busy'));
  encoding++;
  const pending = sharp(Buffer.from(socialCardSvg(result, square, site)))
    .png()
    .toBuffer()
    .catch((error) => {
      cache.delete(key);
      throw error;
    })
    .finally(() => {
      encoding--;
    });
  cache.set(key, pending);
  if (cache.size > 64) cache.delete(cache.keys().next().value!);
  return pending;
}
