import express from 'express';
import type { Server } from 'node:http';
import { afterEach, expect, it } from 'vitest';
import { configureTrustedProxy } from './trustedProxy';
import { writeRateLimit } from './rateLimit';

const servers: Server[] = [];
afterEach(async () => {
  await Promise.all(
    servers
      .splice(0)
      .map(
        (server) =>
          new Promise<void>((resolve, reject) =>
            server.close((err) => (err ? reject(err) : resolve())),
          ),
      ),
  );
});
async function preview(trusted: string) {
  const app = express();
  configureTrustedProxy(app, trusted);
  app.post('/', writeRateLimit(1), (req, res) => res.json({ ip: req.ip }));
  const server = await new Promise<Server>((resolve) => {
    const instance = app.listen(0, '127.0.0.1', () => resolve(instance));
  });
  servers.push(server);
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  return (ip: string) => fetch(url, { method: 'POST', headers: { 'X-Forwarded-For': ip } });
}
it.each(['', '192.0.2.0/24'])(
  'ignores spoofed forwarding headers from an untrusted peer (%s)',
  async (trusted) => {
    const request = await preview(trusted);
    expect((await request('203.0.113.1')).status).toBe(200);
    expect((await request('203.0.113.2')).status).toBe(429);
  },
);
it('separates clients behind a trusted proxy and ignores spoofed earlier hops', async () => {
  const request = await preview('127.0.0.1/32');
  const first = await request('203.0.113.1');
  expect(first.status).toBe(200);
  expect((await first.json()).ip).toBe('203.0.113.1');
  expect((await request('203.0.113.2')).status).toBe(200);
  expect((await request('198.51.100.99, 203.0.113.1')).status).toBe(429);
});
it('rejects invalid and blanket trust configuration', () => {
  for (const value of [
    'true',
    '1',
    'loopback',
    '*',
    '0.0.0.0/0',
    '::/0',
    '127.0.0.1/33',
    '::1/129',
    '127.0.0.1,',
    '127.0.0.1/8/4',
  ]) {
    expect(() => configureTrustedProxy(express(), value)).toThrow('TRUSTED_PROXY_CIDRS');
  }
  expect(() => configureTrustedProxy(express(), '127.0.0.1/32, ::1/128')).not.toThrow();
});
