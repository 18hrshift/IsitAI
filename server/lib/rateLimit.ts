import type { RequestHandler } from 'express';

// Fixed windows and a capped map bound both request work and limiter memory.
// Express ignores forwarding headers unless the connecting peer is explicitly trusted.
export function writeRateLimit(
  limit = 120,
  windowMs = 60_000,
  now = () => Date.now(),
): RequestHandler {
  const buckets = new Map<string, { count: number; resets: number }>();
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    const time = now();
    for (const [key, bucket] of buckets) if (bucket.resets <= time) buckets.delete(key);
    const key = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    let bucket = buckets.get(key);
    if (!bucket && buckets.size < 10_000) {
      bucket = { count: 0, resets: time + windowMs };
      buckets.set(key, bucket);
    }
    if (!bucket || ++bucket.count > limit) {
      res.setHeader(
        'Retry-After',
        Math.max(1, Math.ceil(((bucket?.resets ?? time + windowMs) - time) / 1000)),
      );
      res.status(429).json({ error: 'Too many requests. Wait a minute and try again.' });
      return;
    }
    next();
  };
}
