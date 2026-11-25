import { isIP } from 'node:net';
import type { Express } from 'express';

// Trust only explicitly configured peers. Never enable blanket proxy trust or
// trust a hop count: a shorter/direct route would let clients invent their IP.
export function configureTrustedProxy(app: Express, value = process.env.TRUSTED_PROXY_CIDRS): void {
  app.set('trust proxy', false);
  if (!value?.trim()) return;
  const ranges = value.split(',').map((range) => range.trim());
  for (const range of ranges) {
    const parts = range.split('/');
    const version = isIP(parts[0]);
    const prefix = parts[1];
    if (
      !version ||
      parts.length > 2 ||
      (prefix !== undefined &&
        (!/^\d+$/.test(prefix) ||
          Number(prefix) < 1 ||
          Number(prefix) > (version === 4 ? 32 : 128)))
    ) {
      throw new Error(
        'TRUSTED_PROXY_CIDRS must contain specific IP addresses or CIDR ranges, separated by commas. Catch-all ranges are not allowed.',
      );
    }
  }
  app.set('trust proxy', ranges);
}
