import sharp from 'sharp';
import type { Clue } from '../../shared/types';

// Our AI images are Flux img2img edits of the exact real photo we store, so the two files are
// pixel-aligned. Diffing them shows where the model actually changed the scene; the strongest
// localized changes are where the AI tells (warped text, melted detail, odd textures) live.

export const CLUE_VERSION = 1;

const SIZE = 256; // analysis resolution; clues are returned normalized 0..1
const MAX_CLUES = 3;
const MIN_Z = 4.5; // how far above the image-wide baseline a region must stand out
const MIN_R = 0.05;
const MAX_R = 0.22;

async function load(buf: Buffer): Promise<Float32Array> {
  const { data } = await sharp(buf)
    .resize(SIZE, SIZE, { fit: 'fill' })
    .blur(0.8) // soften JPEG blocking so it doesn't read as change
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const out = new Float32Array(SIZE * SIZE * 3);
  for (let i = 0; i < out.length; i++) out[i] = data[i];
  return out;
}

function luma(rgb: Float32Array): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < out.length; i++)
    out[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  return out;
}

// Sobel gradient magnitude — structural changes (letters, fingers, edges) show up here even
// when overall colour is preserved.
function gradient(l: Float32Array): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      const p = (dx: number, dy: number) => l[(y + dy) * SIZE + x + dx];
      const gx = p(1, -1) + 2 * p(1, 0) + p(1, 1) - p(-1, -1) - 2 * p(-1, 0) - p(-1, 1);
      const gy = p(-1, 1) + 2 * p(0, 1) + p(1, 1) - p(-1, -1) - 2 * p(0, -1) - p(1, -1);
      out[y * SIZE + x] = Math.hypot(gx, gy);
    }
  }
  return out;
}

function boxBlur(src: Float32Array, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let s = 0;
      let n = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(SIZE - 1, x + r); k++, n++) s += src[y * SIZE + k];
      tmp[y * SIZE + x] = s / n;
    }
  }
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      let s = 0;
      let n = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(SIZE - 1, y + r); k++, n++) s += tmp[k * SIZE + x];
      out[y * SIZE + x] = s / n;
    }
  }
  return out;
}

function median(values: Float32Array): number {
  const sorted = Float32Array.from(values).sort();
  return sorted[sorted.length >> 1];
}

/** Per-pixel "how much did the AI change this spot" map, normalized to a robust z-score. */
export async function changeMap(realBuf: Buffer, aiBuf: Buffer): Promise<Float32Array> {
  const [real, ai] = await Promise.all([load(realBuf), load(aiBuf)]);
  const color = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < color.length; i++) {
    const dr = real[i * 3] - ai[i * 3];
    const dg = real[i * 3 + 1] - ai[i * 3 + 1];
    const db = real[i * 3 + 2] - ai[i * 3 + 2];
    color[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }
  const gReal = gradient(luma(real));
  const gAi = gradient(luma(ai));
  const struct = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < struct.length; i++) struct[i] = Math.abs(gReal[i] - gAi[i]) / 4;

  const combined = new Float32Array(SIZE * SIZE);
  for (let i = 0; i < combined.length; i++) combined[i] = color[i] + struct[i];
  const smooth = boxBlur(combined, 6);

  // Every img2img pass (and the VAE round trip) shifts the whole image a little. Measure that
  // background change and keep only what clearly stands out from it.
  const med = median(smooth);
  const dev = new Float32Array(smooth.length);
  for (let i = 0; i < smooth.length; i++) dev[i] = Math.abs(smooth[i] - med);
  const mad = median(dev) * 1.4826 + 1e-3;
  const z = new Float32Array(smooth.length);
  for (let i = 0; i < smooth.length; i++) z[i] = (smooth[i] - med) / mad;
  return z;
}

export async function detectClues(realBuf: Buffer, aiBuf: Buffer): Promise<Clue[]> {
  const z = await changeMap(realBuf, aiBuf);
  const clues: Clue[] = [];

  for (let n = 0; n < MAX_CLUES; n++) {
    let peak = 0;
    for (let i = 1; i < z.length; i++) if (z[i] > z[peak]) peak = i;
    const peakZ = z[peak];
    if (peakZ < MIN_Z) break;

    // Grow the region around the peak; if it sprawls, raise the bar until only its core is left.
    let region = grow(z, peak, Math.max(MIN_Z * 0.6, peakZ * 0.45));
    for (let f = 0.55; region.halfDiag > MAX_R * 1.2 && f <= 0.85; f += 0.1)
      region = grow(z, peak, peakZ * f);
    const { cx, cy, halfDiag, seen } = region;
    const tooBroad = halfDiag > MAX_R * 1.6; // the whole scene changed — not a pin-pointable clue
    const r = Math.min(MAX_R, Math.max(MIN_R, halfDiag * 1.1));

    if (!tooBroad && !clues.some((c) => Math.hypot(c.x - cx, c.y - cy) < (c.r + r) * 0.8)) {
      clues.push({
        x: round(cx),
        y: round(cy),
        r: round(r),
        strength: round(Math.min(1, peakZ / 20)),
      });
    }

    // Suppress this region (plus a margin) and look for the next one.
    const pr = Math.ceil((r + 0.04) * SIZE);
    const px = Math.round(cx * SIZE);
    const py = Math.round(cy * SIZE);
    for (let y = Math.max(0, py - pr); y < Math.min(SIZE, py + pr); y++)
      for (let x = Math.max(0, px - pr); x < Math.min(SIZE, px + pr); x++) z[y * SIZE + x] = 0;
    for (let i = 0; i < z.length; i++) if (seen[i]) z[i] = 0;
  }

  return clues;
}

function grow(z: Float32Array, peak: number, cutoff: number) {
  const seen = new Uint8Array(z.length);
  const stack = [peak];
  seen[peak] = 1;
  let minX = SIZE, minY = SIZE, maxX = 0, maxY = 0;
  let sx = 0, sy = 0, sw = 0;
  while (stack.length) {
    const i = stack.pop()!;
    const x = i % SIZE;
    const y = (i / SIZE) | 0;
    const w = z[i];
    sx += x * w; sy += y * w; sw += w;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    for (const j of [i - 1, i + 1, i - SIZE, i + SIZE]) {
      if (j < 0 || j >= z.length || seen[j]) continue;
      if (Math.abs((j % SIZE) - x) > 1) continue; // no row wrap
      if (z[j] >= cutoff) {
        seen[j] = 1;
        stack.push(j);
      }
    }
  }
  return {
    cx: sx / sw / SIZE,
    cy: sy / sw / SIZE,
    halfDiag: Math.hypot(maxX - minX + 1, maxY - minY + 1) / 2 / SIZE,
    seen,
  };
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}
