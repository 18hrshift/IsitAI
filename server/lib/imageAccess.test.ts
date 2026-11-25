import { afterEach, expect, it, vi } from 'vitest';
import { allowedImageUrl, datasetImagePath, fetchImage } from './imageAccess';
afterEach(() => vi.unstubAllGlobals());

it('rejects internal hosts, credential tricks, ports, schemes, and unapproved subdomains', () => {
  for (const url of [
    'http://cdn.pixabay.com/a.jpg',
    'https://127.0.0.1/a',
    'https://[::1]/a',
    'https://cdn.pixabay.com.evil.test/a',
    'https://cdn.pixabay.com@localhost/a',
    'https://user:pass@cdn.pixabay.com/a',
    'https://cdn.pixabay.com:444/a',
    'file:///etc/passwd',
  ]) {
    expect(() => allowedImageUrl(url)).toThrow();
  }
  expect(allowedImageUrl('https://cdn.pixabay.com/photo.jpg').hostname).toBe('cdn.pixabay.com');
});
it('only resolves image files within the dataset', () => {
  for (const file of [
    '../secret.jpg',
    'manifest.json',
    'daily/challenges.json',
    '..\\secret.jpg',
    '/etc/photo.jpg',
  ])
    expect(() => datasetImagePath(file)).toThrow();
  expect(datasetImagePath('easy/nature/photo.webp')).toContain('photo.webp');
});
it('validates redirect destinations before making another request', async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/private' } }),
    );
  vi.stubGlobal('fetch', fetch);
  await expect(fetchImage('https://picsum.photos/id/10/100')).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});
it('rejects non-images and oversized upstream payloads', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(new Response('html', { headers: { 'content-type': 'text/html' } }))
      .mockResolvedValueOnce(
        new Response('', {
          headers: { 'content-type': 'image/jpeg', 'content-length': '999999999' },
        }),
      ),
  );
  await expect(fetchImage('https://cdn.pixabay.com/photo.jpg')).rejects.toThrow();
  await expect(fetchImage('https://cdn.pixabay.com/photo.jpg')).rejects.toThrow();
});
it('enforces the size limit even when content-length is absent', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response(new Uint8Array(12 * 1024 * 1024 + 1), {
          headers: { 'content-type': 'image/jpeg' },
        }),
      ),
  );
  await expect(fetchImage('https://cdn.pixabay.com/photo.jpg')).rejects.toThrow('size limit');
});
