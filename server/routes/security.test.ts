import express from 'express';
import type { Server } from 'node:http';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { adminAuth } from '../lib/adminAuth';
import { createAdminRouter } from './admin';
import { createImageRouter } from './images';
import { writeRateLimit } from '../lib/rateLimit';
import type { ImagePool } from '../services/imagePool';

let server: Server;
let base: string;
const token = 'test-only-token-'.repeat(3);
const startGeneration = vi.fn();
const setTarget = vi.fn(async () => undefined);
beforeAll(async () => {
  const pool = {
    getDetailedStatus: () => ({ totalPairs: 5 }),
    startGeneration,
    setTarget,
    getStats: () => ({ total: 5 }),
  } as unknown as ImagePool;
  const app = express();
  app.use(express.json());
  app.get('/disabled', adminAuth(''), (_req, res) => res.json({ ok: true }));
  const old = process.env.ADMIN_TOKEN;
  process.env.ADMIN_TOKEN = token;
  app.use('/admin', createAdminRouter(pool));
  if (old === undefined) delete process.env.ADMIN_TOKEN;
  else process.env.ADMIN_TOKEN = old;
  app.use('/images', createImageRouter(pool));
  app.post('/limited', writeRateLimit(2), (_req, res) => res.json({ ok: true }));
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
});
it('disables admin without configuration and rejects unauthenticated API calls', async () => {
  expect((await fetch(`${base}/disabled`)).status).toBe(503);
  expect((await fetch(`${base}/admin/status`)).status).toBe(401);
  expect(
    (
      await fetch(`${base}/admin/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"difficulty":"easy"}',
      })
    ).status,
  ).toBe(401);
  expect(startGeneration).not.toHaveBeenCalled();
  expect(
    (await fetch(`${base}/admin/status`, { headers: { Authorization: `Bearer ${token}` } })).status,
  ).toBe(200);
});
it('validates authenticated admin mutations and catches persistence errors', async () => {
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  for (const target of [1.5, '12junk', -1, 100001, null])
    expect(
      (
        await fetch(`${base}/admin/target`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ difficulty: 'easy', target }),
        })
      ).status,
    ).toBe(400);
  expect(setTarget).not.toHaveBeenCalled();
  setTarget.mockRejectedValueOnce(new Error('disk full'));
  expect(
    (
      await fetch(`${base}/admin/target`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ difficulty: 'easy', target: 10 }),
      })
    ).status,
  ).toBe(500);
});
it('blocks unsafe proxies, metadata files, and removed answer-key endpoints', async () => {
  expect((await fetch(`${base}/images/proxy?url=http://127.0.0.1/private`)).status).toBe(400);
  expect((await fetch(`${base}/images/local/manifest.json`)).status).toBe(400);
  expect((await fetch(`${base}/images/local/daily/example.json`)).status).toBe(400);
  expect((await fetch(`${base}/images/pair`)).status).toBe(404);
});
it('limits writes without accepting forged forwarding headers as a new identity', async () => {
  expect((await fetch(`${base}/limited`, { method: 'POST' })).status).toBe(200);
  expect((await fetch(`${base}/limited`, { method: 'POST' })).status).toBe(200);
  const response = await fetch(`${base}/limited`, {
    method: 'POST',
    headers: { 'X-Forwarded-For': '203.0.113.1' },
  });
  expect(response.status).toBe(429);
  expect(response.headers.get('retry-after')).toBeTruthy();
});
