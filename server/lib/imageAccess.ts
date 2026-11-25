import path from 'node:path';

const IMAGE_HOSTS = new Set([
  'cdn.pixabay.com',
  'images.unsplash.com',
  'images.pexels.com',
  'picsum.photos',
  'fastly.picsum.photos',
]);
const MAX_BYTES = 12 * 1024 * 1024;

export function allowedImageUrl(value: unknown): URL {
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Invalid image URL');
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.port ||
    !IMAGE_HOSTS.has(url.hostname)
  ) {
    throw new Error('Image source is not allowed');
  }
  return url;
}

// Validate every redirect before issuing a request; never forward credentials.
export async function fetchImage(value: string): Promise<{ bytes: Buffer; contentType: string }> {
  let url = allowedImageUrl(value);
  const signal = AbortSignal.timeout(10_000);
  for (let redirects = 0; redirects <= 3; redirects++) {
    const response = await fetch(url, { redirect: 'manual', signal });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location) throw new Error('Missing image redirect');
      url = allowedImageUrl(new URL(location, url).href);
      continue;
    }
    const contentType = response.headers.get('content-type')?.split(';')[0].trim() ?? '';
    if (
      !response.ok ||
      !['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'].includes(contentType) ||
      Number(response.headers.get('content-length')) > MAX_BYTES
    ) {
      await response.body?.cancel();
      throw new Error('Invalid image response');
    }
    if (!response.body) throw new Error('Empty image response');
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    try {
      while (!signal.aborted) {
        const { done, value: chunk } = await reader.read();
        if (done) break;
        length += chunk.length;
        if (length > MAX_BYTES) throw new Error('Image exceeds size limit');
        chunks.push(chunk);
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
    signal.throwIfAborted();
    return { bytes: Buffer.concat(chunks), contentType };
  }
  throw new Error('Too many image redirects');
}

export function datasetImagePath(relative: string): string {
  const root = path.resolve(process.cwd(), 'server', 'data', 'dataset');
  const file = path.resolve(root, relative);
  if (
    !file.startsWith(root + path.sep) ||
    !/\.(jpe?g|png|webp|avif)$/i.test(file) ||
    relative.includes('\\')
  ) {
    throw new Error('Invalid image path');
  }
  return file;
}
