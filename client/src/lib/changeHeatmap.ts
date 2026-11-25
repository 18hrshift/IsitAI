// Builds a "what the AI changed" heatmap from a real photo and its AI version. They are
// pixel-aligned (the AI image is an img2img edit of the real one), so a per-pixel difference shows
// exactly where the model rewrote the scene. Runs in the browser — nothing to store or precompute.

const SIZE = 192;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${src}`));
    img.src = src;
  });
}

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.filter = 'blur(0.6px)'; // soften JPEG noise so it doesn't read as change
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

function boxBlur(src: Float32Array, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < SIZE; y++) {
    let s = 0;
    for (let x = -r; x < SIZE; x++) {
      if (x + r < SIZE) s += src[y * SIZE + x + r];
      if (x - r - 1 >= 0) s -= src[y * SIZE + x - r - 1];
      if (x >= 0) tmp[y * SIZE + x] = s / (Math.min(SIZE - 1, x + r) - Math.max(0, x - r) + 1);
    }
  }
  for (let x = 0; x < SIZE; x++) {
    let s = 0;
    for (let y = -r; y < SIZE; y++) {
      if (y + r < SIZE) s += tmp[(y + r) * SIZE + x];
      if (y - r - 1 >= 0) s -= tmp[(y - r - 1) * SIZE + x];
      if (y >= 0) out[y * SIZE + x] = s / (Math.min(SIZE - 1, y + r) - Math.max(0, y - r) + 1);
    }
  }
  return out;
}

/** Returns a PNG data URL: transparent where nothing changed, glowing where the AI rewrote things. */
export async function changeHeatmap(realSrc: string, aiSrc: string): Promise<string> {
  const [real, ai] = (await Promise.all([loadImage(realSrc), loadImage(aiSrc)])).map(pixels);
  const n = SIZE * SIZE;
  const diff = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const dr = real[i * 4] - ai[i * 4];
    const dg = real[i * 4 + 1] - ai[i * 4 + 1];
    const db = real[i * 4 + 2] - ai[i * 4 + 2];
    diff[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }
  const smooth = boxBlur(boxBlur(diff, 2), 3);

  // Stretch to this image's own range: most of the distribution is the background shift
  // every img2img pass causes, the top ~20% is where the AI really rewrote things. A fixed
  // threshold would show nothing on pairs where the whole scene changed.
  const sorted = Float32Array.from(smooth).sort();
  const floor = Math.max(sorted[Math.floor(n * 0.8)], 6);
  const top = Math.max(sorted[Math.floor(n * 0.995)], floor + 12);

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const out = ctx.createImageData(SIZE, SIZE);
  for (let i = 0; i < n; i++) {
    const t = Math.min(1, Math.max(0, (smooth[i] - floor) / (top - floor)));
    // yellow → red as change gets stronger
    out.data[i * 4] = 255;
    out.data[i * 4 + 1] = Math.round(225 * (1 - t) + 45 * t);
    out.data[i * 4 + 2] = Math.round(70 * (1 - t));
    out.data[i * 4 + 3] = t < 0.12 ? 0 : Math.round(30 + 215 * t ** 1.4);
  }
  ctx.putImageData(out, 0, 0);
  return canvas.toDataURL('image/png');
}
