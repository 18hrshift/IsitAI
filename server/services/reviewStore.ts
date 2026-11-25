import fs from 'node:fs/promises';
import type { PhotoReview, SavedPhotoReview } from '../../shared/reviews';
import { DAILY_REVIEWS } from '../content/dailyReviews';
import { atomicJson } from '../lib/atomicJson';

export class ReviewError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function validateReview(value: unknown): PhotoReview {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new ReviewError('Invalid review');
  const v = value as Record<string, unknown>;
  const text = (key: string, max: number) => {
    const result = v[key] ?? '';
    if (typeof result !== 'string' || result.length > max)
      throw new ReviewError(`${key} must be at most ${max} characters`);
    return result.trim();
  };
  if (!['include', 'exclude', 'pending'].includes(v.status as string))
    throw new ReviewError('Invalid review status');
  if (v.difficulty !== undefined && !['easy', 'medium', 'hard'].includes(v.difficulty as string))
    throw new ReviewError('Invalid difficulty');
  if (
    !Array.isArray(v.details) ||
    v.details.length > 8 ||
    v.details.some((d) => typeof d !== 'string' || d.length > 600)
  )
    throw new ReviewError('Use at most 8 notes, each at most 600 characters');
  const details = (v.details as string[]).map((d) => d.trim()).filter(Boolean);
  const title = text('title', 160);
  if (details.length && !title) throw new ReviewError('Give comparison notes a title');
  let focus: PhotoReview['focus'];
  if (v.focus !== undefined) {
    const point = v.focus as Partial<NonNullable<PhotoReview['focus']>> | null;
    if (
      !point ||
      typeof point.x !== 'number' ||
      typeof point.y !== 'number' ||
      ![point.x, point.y].every((n) => Number.isFinite(n) && n >= 0.2 && n <= 0.8)
    )
      throw new ReviewError('Choose a crop center between 20% and 80% on both axes');
    focus = { x: point.x, y: point.y };
  }
  return {
    focus,
    status: v.status as PhotoReview['status'],
    difficulty: v.difficulty as PhotoReview['difficulty'],
    title,
    details,
    reason: text('reason', 600),
  };
}

export class ReviewStore {
  private saved: Record<string, SavedPhotoReview> = {};
  private pending = Promise.resolve();
  constructor(private file: string) {}
  async initialize() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (
        !parsed ||
        parsed.version !== 1 ||
        !parsed.reviews ||
        typeof parsed.reviews !== 'object' ||
        Array.isArray(parsed.reviews)
      )
        throw new Error('Invalid review file');
      const next: Record<string, SavedPhotoReview> = {};
      for (const [id, value] of Object.entries(parsed.reviews)) {
        const entry = value as SavedPhotoReview;
        const review = validateReview(entry);
        if (
          !Number.isSafeInteger(entry.revision) ||
          entry.revision < 1 ||
          typeof entry.updatedAt !== 'string'
        )
          throw new Error('Invalid review revision');
        Object.defineProperty(next, id, {
          value: { ...review, revision: entry.revision, updatedAt: entry.updatedAt },
          enumerable: true,
        });
      }
      this.saved = next;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  get(id: string): PhotoReview | undefined {
    const baseId = Object.hasOwn(DAILY_REVIEWS, id) ? id : id.replace(/^(demo-)+/, '');
    const base = Object.hasOwn(DAILY_REVIEWS, baseId) ? DAILY_REVIEWS[baseId] : undefined;
    const override = Object.hasOwn(this.saved, id) ? this.saved[id] : undefined;
    // A saved review is a complete replacement. In particular, no difficulty means
    // the original pair difficulty, even when the built-in review had an override.
    const review = override ? { ...override, sourceId: base?.sourceId } : base;
    return review ? structuredClone(review) : undefined;
  }
  revision(id: string) {
    return Object.hasOwn(this.saved, id) ? this.saved[id].revision : 0;
  }
  all(ids: string[]): Record<string, PhotoReview> {
    return {
      ...DAILY_REVIEWS,
      ...Object.fromEntries(
        ids.flatMap((id) => {
          const review = this.get(id);
          return review ? [[id, review]] : [];
        }),
      ),
    };
  }
  async save(id: string, value: unknown, expectedRevision: unknown): Promise<SavedPhotoReview> {
    const review = validateReview(value);
    if (!Number.isSafeInteger(expectedRevision) || Number(expectedRevision) < 0)
      throw new ReviewError('Invalid review revision');
    let result!: SavedPhotoReview;
    const pending = this.pending
      .catch(() => undefined)
      .then(async () => {
        if (this.revision(id) !== expectedRevision)
          throw new ReviewError(
            'This review changed in another window. Reload the collection before saving again.',
            409,
          );
        result = {
          ...review,
          revision: Number(expectedRevision) + 1,
          updatedAt: new Date().toISOString(),
        };
        const next = { ...this.saved, [id]: result };
        await atomicJson(this.file, { version: 1, reviews: next });
        this.saved = next;
      });
    this.pending = pending;
    await pending;
    return structuredClone(result);
  }
}
