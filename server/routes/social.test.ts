import express from 'express';
import type { Server } from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { FriendChallengeService } from '../services/friendChallenge';
import {
  createSocialImageRouter,
  createSocialPageRouter,
  publicSiteOrigin,
  socialHtml,
} from './social';
import { createChallengeRouter } from './challenges';
import { socialCardSvg } from '../lib/socialCard';
import type { ChallengeSeed } from '../../shared/challenge';

let server: Server;
let base: string;
let directory: string;
let service: FriendChallengeService;
let now = Date.parse('2026-09-28T12:00:00Z');
const origin = 'https://game.example';
const shell =
  '<html><head><title>Old</title><meta name="description" content="Old" /></head><body><div id="root"></div><script src="/assets/app.js"></script></body></html>';
const results = {
  challengerResults: [true, false, true, false, true],
  friendResults: [false, true, true, false, false],
};
let id: string;
let publicId: string;
let privateId: string;
beforeAll(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-social-'));
  const seed = async (): Promise<ChallengeSeed> => ({
    guesses: [],
    rounds: Array.from({ length: 5 }, (_, i) => ({
      isAi: i % 2 === 0,
      pair: {
        id: `secret-pair-${i}`,
        realImageUrl: `/secret-real-${i}.png`,
        aiImageUrl: `/secret-ai-${i}.png`,
        category: 'nature',
        difficulty: 'easy' as const,
        isAiActuallyGenerated: true,
      },
    })),
  });
  service = new FriendChallengeService(directory, seed, seed, () => now);
  const host = randomUUID();
  id = (await service.create(host, randomUUID())).challengeId;
  const hostRun = await service.start(id, host);
  for (let i = 0; i < 5; i++) await service.answer(id, hostRun.attemptId, i, true);
  const friend = await service.start(id, randomUUID());
  privateId = friend.attemptId;
  for (let i = 0; i < 5; i++) await service.answer(id, privateId, i, i === 2 || i === 3);
  publicId = (await service.shareResult(id, privateId)).resultId;
  const app = express();
  app.use('/api/challenges', createChallengeRouter(service, origin));
  app.use('/api/share', createSocialImageRouter(origin));
  app.use(createSocialPageRouter(service, shell, origin));
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  if (
    path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) ||
    !path.basename(directory).startsWith('spotslop-social-')
  )
    throw new Error('Unsafe cleanup');
  await fs.rm(directory, { recursive: true, force: true });
});
it('serves crawler-readable invitations without creating attempts or exposing answers', async () => {
  const before = await fs.readFile(path.join(directory, `${id}.json`), 'utf8');
  const response = await fetch(`${base}/challenge/${id}?score=999`, {
    headers: {
      Host: 'evil.example',
      'X-Forwarded-Host': 'evil.example',
      'X-Forwarded-Proto': 'http',
    },
  });
  const html = await response.text();
  expect(response.status).toBe(200);
  expect(html).toContain('Can you beat my score?');
  expect(html).toContain(`content="${origin}/challenge/${id}"`);
  expect(html).toContain(`content="${origin}/api/share/challenge.png"`);
  expect(html).toContain('<div id="root"></div>');
  expect(html.match(/<title>/g)).toHaveLength(1);
  for (const value of ['secret-', privateId, 'evil.example', '999', 'challengerResults'])
    expect(html).not.toContain(value);
  expect(await fs.readFile(path.join(directory, `${id}.json`), 'utf8')).toBe(before);
});
it('uses only published scores in result metadata and returns wide and square PNGs', async () => {
  const response = await fetch(`${base}/challenge/${id}/result/${publicId}`);
  const html = await response.text();
  expect(html).toContain('Challenger: 3/5. Friend: 2/5.');
  expect(html).toContain(`${origin}/api/challenges/${id}/results/${publicId}/card.png`);
  expect(html).not.toContain(privateId);
  expect(html).not.toContain('secret-');
  for (const [file, width, height] of [
    ['card.png', 1200, 630],
    ['download.png', 1080, 1080],
  ] as const) {
    const image = await fetch(`${base}/api/challenges/${id}/results/${publicId}/${file}`);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('no-store');
    const metadata = await sharp(Buffer.from(await image.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ width, height, format: 'png' });
    if (file === 'download.png')
      expect(image.headers.get('content-disposition')).toContain(
        'attachment; filename="spotslop-friend-results.png"',
      );
  }
  const generic = await fetch(`${base}/api/share/challenge.png`);
  expect(generic.headers.get('content-type')).toBe('image/png');
});
it('rejects private tokens as result-image capabilities and retains an error SPA for missing links', async () => {
  expect((await fetch(`${base}/api/challenges/${id}/results/${privateId}/card.png`)).status).toBe(
    404,
  );
  const response = await fetch(`${base}/challenge/${id}/result/${'0'.repeat(64)}`);
  const html = await response.text();
  expect(response.status).toBe(404);
  expect(html).toContain('Challenge unavailable');
  expect(html).toContain('<div id="root"></div>');
  expect(html).not.toContain('Friend: 2/5');
});
it('does not advertise an unfinished host challenge or publish a guest result by visiting a URL', async () => {
  const created = await service.create(randomUUID(), randomUUID());
  const response = await fetch(`${base}/challenge/${created.challengeId}`);
  expect(response.status).toBe(409);
  expect(await response.text()).toContain('Challenge unavailable');
  const guest = await service.start(id, randomUUID());
  for (let i = 0; i < 5; i++) await service.answer(id, guest.attemptId, i, true);
  const before = await fs.readFile(path.join(directory, `${id}.json`), 'utf8');
  expect((await fetch(`${base}/challenge/${id}/result/${guest.attemptId}`)).status).toBe(404);
  expect(
    (await fetch(`${base}/api/challenges/${id}/results/${guest.attemptId}/download.png`)).status,
  ).toBe(404);
  expect(await fs.readFile(path.join(directory, `${id}.json`), 'utf8')).toBe(before);
});
it('checks expiry again even after PNGs have been rendered and cached', async () => {
  const saved = now;
  now += 7 * 86400000;
  try {
    for (const route of [
      `/challenge/${id}`,
      `/challenge/${id}/result/${publicId}`,
      `/api/challenges/${id}/results/${publicId}/card.png`,
      `/api/challenges/${id}/results/${publicId}/download.png`,
    ])
      expect((await fetch(base + route)).status).toBe(410);
  } finally {
    now = saved;
  }
});
it('validates the configured origin and escapes metadata and vector text', () => {
  expect(publicSiteOrigin(undefined)).toBeUndefined();
  expect(publicSiteOrigin(' https://game.example/ ')).toBe(origin);
  for (const invalid of [
    'javascript:alert(1)',
    'ftp://game.example',
    'https://user:pass@game.example',
    'https://game.example/path',
    'https://game.example/?x=1',
    'https://game.example/#hash',
  ])
    expect(() => publicSiteOrigin(invalid)).toThrow();
  const html = socialHtml(shell, undefined, '/', '"><script>alert(1)</script>', 'Test & text');
  expect(html).not.toContain('<script>alert(1)</script>');
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toContain('og:image');
  const svg = socialCardSvg(results, true, '"><script>bad</script>');
  expect(svg).not.toContain('<script>');
  expect(svg).not.toMatch(/<image|href=|foreignObject/);
  expect(svg).toContain('3/5');
  expect(svg).toContain('2/5');
});
