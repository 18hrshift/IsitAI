import sharp from 'sharp';

// For hard pairs the light img2img pass often leaves nothing a player could spot. Instead we pick a
// small patch of *structured* detail (lettering, railings, window grids, edges — not foliage or sky)
// and let Flux redraw just that patch at high strength. Colours and lighting blend in, but the
// structure comes back subtly wrong: the classic AI tell, at a location we know.

export interface TellRegion {
  x: number;
  y: number;
  r: number;
  /** How much breakable structure the spot has (relative; for logging). */
  score: number;
}

const SIZE = 256;
const MARGIN = 0.14; // keep plants away from the edges, where players look least
const EDGE_CAP = 24;

function blur(src: Float32Array, r: number): Float32Array {
  const t = new Float32Array(src.length);
  const o = new Float32Array(src.length);
  for (let y = 0; y < SIZE; y++) {
    let s = 0;
    for (let x = -r; x < SIZE; x++) {
      if (x + r < SIZE) s += src[y * SIZE + x + r];
      if (x - r - 1 >= 0) s -= src[y * SIZE + x - r - 1];
      if (x >= 0) t[y * SIZE + x] = s / (Math.min(SIZE - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < SIZE; x++) {
    let s = 0;
    for (let y = -r; y < SIZE; y++) {
      if (y + r < SIZE) s += t[(y + r) * SIZE + x];
      if (y - r - 1 >= 0) s -= t[(y - r - 1) * SIZE + x];
      if (y >= 0) o[y * SIZE + x] = s / (Math.min(SIZE - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return o;
}

/** Score map: edge energy weighted by how oriented (line-like) the edges are. */
async function structureMap(image: Buffer, radius: number): Promise<Float32Array> {
  const { data } = await sharp(image).resize(SIZE, SIZE, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const n = SIZE * SIZE;
  const jxx = new Float32Array(n);
  const jyy = new Float32Array(n);
  const jxy = new Float32Array(n);
  for (let y = 1; y < SIZE - 1; y++) {
    for (let x = 1; x < SIZE - 1; x++) {
      const i = y * SIZE + x;
      // Cap edge strength so one bright contrast edge (a neon tube, a horizon) can't outscore a
      // patch full of fine structure like lettering or railings.
      const rawX = data[i + 1] - data[i - 1];
      const rawY = data[i + SIZE] - data[i - SIZE];
      const mag = Math.hypot(rawX, rawY);
      const k = mag > EDGE_CAP ? EDGE_CAP / mag : 1;
      const gx = rawX * k;
      const gy = rawY * k;
      jxx[i] = gx * gx;
      jyy[i] = gy * gy;
      jxy[i] = gx * gy;
    }
  }
  const [bxx, byy, bxy] = [blur(jxx, 3), blur(jyy, 3), blur(jxy, 3)];
  const local = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const energy = bxx[i] + byy[i];
    const coherence = Math.sqrt((bxx[i] - byy[i]) ** 2 + 4 * bxy[i] ** 2) / (energy + 1e-3);
    local[i] = Math.sqrt(energy) * Math.sqrt(coherence);
  }
  return blur(local, radius);
}

/**
 * The `count` most promising, well-separated spots to plant a tell, best first. The picker is a
 * heuristic, so callers plant several and let a reviewer keep the one that worked.
 */
export async function chooseTellRegions(image: Buffer, count = 3, r = 0.08): Promise<TellRegion[]> {
  const radius = Math.round(r * SIZE);
  const score = await structureMap(image, radius);
  const lo = Math.round(MARGIN * SIZE);
  const hi = SIZE - lo;
  const regions: TellRegion[] = [];
  while (regions.length < count) {
    let best = 0;
    let bi = -1;
    for (let y = lo; y < hi; y++)
      for (let x = lo; x < hi; x++)
        if (score[y * SIZE + x] > best) {
          best = score[y * SIZE + x];
          bi = y * SIZE + x;
        }
    if (bi < 0) break;
    const px = bi % SIZE;
    const py = (bi / SIZE) | 0;
    regions.push({ x: px / SIZE, y: py / SIZE, r, score: Math.round(best * 10) / 10 });
    // Suppress around this spot so the next one is somewhere else in the image.
    for (let y = Math.max(0, py - radius * 3); y < Math.min(SIZE, py + radius * 3); y++)
      for (let x = Math.max(0, px - radius * 3); x < Math.min(SIZE, px + radius * 3); x++) score[y * SIZE + x] = 0;
  }
  return regions;
}

/** Soft-edged white circle on black, at the image's resolution, for ComfyUI's LoadImageMask. */
export async function tellMask(region: Pick<TellRegion, 'x' | 'y' | 'r'>, width = 1024, height = 1024): Promise<Buffer> {
  const cx = region.x * width;
  const cy = region.y * height;
  const r = region.r * Math.min(width, height);
  const svg = `<svg width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/><circle cx="${cx}" cy="${cy}" r="${r * 0.8}" fill="#fff"/></svg>`;
  return sharp(Buffer.from(svg))
    .blur(Math.max(1, r * 0.2)) // feather so the patch blends into its surroundings
    .greyscale()
    .png()
    .toBuffer();
}
