import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { detectClues } from './clueDetector';

const SIZE = 512;

// Textured "photo" with mild global jitter to mimic an img2img pass, plus optional local edit.
async function image(seed: number, jitter: number, patch?: { x: number; y: number; w: number }) {
  const px = Buffer.alloc(SIZE * SIZE * 3);
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const base = 120 + 60 * Math.sin(x / 23) * Math.cos(y / 31);
      let v = base + (rand() - 0.5) * jitter;
      if (patch && x >= patch.x && x < patch.x + patch.w && y >= patch.y && y < patch.y + patch.w)
        v = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 230 : 20; // rewritten detail
      const i = (y * SIZE + x) * 3;
      px[i] = px[i + 1] = px[i + 2] = Math.max(0, Math.min(255, v));
    }
  }
  return sharp(px, { raw: { width: SIZE, height: SIZE, channels: 3 } }).jpeg().toBuffer();
}

describe('detectClues', () => {
  it('circles the region the AI rewrote', async () => {
    const real = await image(1, 10);
    const ai = await image(2, 10, { x: 340, y: 90, w: 64 });
    const clues = await detectClues(real, ai);
    expect(clues.length).toBeGreaterThan(0);
    const [top] = clues;
    expect(top.x).toBeCloseTo((340 + 32) / SIZE, 1);
    expect(top.y).toBeCloseTo((90 + 32) / SIZE, 1);
  });

  it('finds nothing when the changes are uniform', async () => {
    const clues = await detectClues(await image(1, 10), await image(2, 10));
    expect(clues).toEqual([]);
  });
});
