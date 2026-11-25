import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';

// Disabled by default on every interface, including localhost and LAN previews.
export function adminAuth(token = process.env.ADMIN_TOKEN): RequestHandler {
  return (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!token || token.length < 32) {
      res
        .status(503)
        .json({ error: 'Admin is disabled. Configure ADMIN_TOKEN with at least 32 characters.' });
      return;
    }
    const supplied = req.get('authorization') ?? '';
    const digest = (s: string) => createHash('sha256').update(s).digest();
    if (!timingSafeEqual(digest(supplied), digest(`Bearer ${token}`))) {
      res.status(401).json({ error: 'Enter a valid admin token.' });
      return;
    }
    next();
  };
}
