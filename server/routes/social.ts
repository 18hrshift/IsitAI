import { Router } from 'express';
import { ChallengeError, FriendChallengeService } from '../services/friendChallenge';
import { escapeMarkup, renderSocialCard, resultDescription } from '../lib/socialCard';

export function publicSiteOrigin(value: string | undefined): string | undefined {
  if (!value?.trim()) return undefined;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    throw new Error('PUBLIC_SITE_URL must be an absolute site origin');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  )
    throw new Error(
      'PUBLIC_SITE_URL must be an HTTP(S) origin without credentials, path, query, or fragment',
    );
  return url.origin;
}

export function socialHtml(
  html: string,
  origin: string | undefined,
  pagePath: string,
  title: string,
  description: string,
  imagePath = '/api/share/challenge.png',
): string {
  const clean = html
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name="description"[\s\S]*?>/i, '');
  const meta = (name: string, content: string) =>
    `<meta property="${name}" content="${escapeMarkup(content)}" />`;
  const tags = [
    `<title>${escapeMarkup(title)}</title>`,
    `<meta name="description" content="${escapeMarkup(description)}" />`,
    meta('og:title', title),
    meta('og:description', description),
    meta('og:type', 'website'),
    meta('og:site_name', 'SpotSlop'),
    ...(origin
      ? [
          meta('og:url', origin + pagePath),
          meta('og:image', origin + imagePath),
          meta('og:image:width', '1200'),
          meta('og:image:height', '630'),
          meta('og:image:type', 'image/png'),
          meta('og:image:alt', description),
          '<meta name="twitter:card" content="summary_large_image" />',
          `<meta name="twitter:image" content="${escapeMarkup(origin + imagePath)}" />`,
        ]
      : []),
  ];
  return clean.replace('</head>', `${tags.join('\n')}\n</head>`);
}

export function createSocialImageRouter(origin?: string): Router {
  const router = Router();
  router.get('/challenge.png', async (_req, res) => {
    try {
      const png = await renderSocialCard(undefined, false, origin ? new URL(origin).host : '');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('png').send(png);
    } catch {
      res
        .status(503)
        .set('Cache-Control', 'no-store')
        .send('Preview unavailable. Please try again.');
    }
  });
  return router;
}

export function createSocialPageRouter(
  service: FriendChallengeService,
  html: string,
  origin?: string,
): Router {
  const router = Router();
  router.get(
    [
      '/',
      '/index.html',
      '/daily',
      '/challenge/new',
      '/challenge/:id',
      '/challenge/:id/result/:resultId',
    ],
    async (req, res) => {
      // Never derive absolute preview URLs from untrusted Host or forwarding headers.
      res.setHeader('Cache-Control', 'no-store');
      let title = 'SpotSlop — Can you beat my score?';
      let description =
        'Five photos. Real or AI? Play SpotSlop and challenge a friend to the same five.';
      let imagePath = '/api/share/challenge.png';
      let pagePath =
        req.path === '/daily' ? '/daily' : req.path === '/challenge/new' ? '/challenge/new' : '/';
      try {
        if (req.params.resultId) {
          const result = await service.sharedResult(req.params.id, req.params.resultId);
          title = 'SpotSlop — Friend challenge results';
          description = resultDescription(result);
          imagePath = `/api/challenges/${result.challengeId}/results/${result.resultId}/card.png`;
          pagePath = `/challenge/${result.challengeId}/result/${result.resultId}`;
        } else if (req.params.id) {
          await service.checkInvitation(req.params.id);
          pagePath = `/challenge/${req.params.id}`;
        }
      } catch (error) {
        res.status(error instanceof ChallengeError ? error.status : 503);
        title = 'SpotSlop — Challenge unavailable';
        description =
          'This challenge is unavailable. Start a fresh five-photo challenge on SpotSlop.';
      }
      // Always retain the SPA shell so expired links still offer recovery to human visitors.
      res.type('html').send(socialHtml(html, origin, pagePath, title, description, imagePath));
    },
  );
  return router;
}
