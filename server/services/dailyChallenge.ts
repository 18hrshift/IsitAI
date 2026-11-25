import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import type { ImagePair, Difficulty } from '../../shared/types';
import { DAILY_ROUNDS, type DailyAttempt, type DailySummary } from '../../shared/daily';
import { DAILY_REVIEWS, type DailyPhotoReview } from '../content/dailyReviews';
import type { ChallengeSeed } from '../../shared/challenge';

import { PLAY_EVENTS, type PlayEvent } from '../../shared/playMetrics';

interface DailyRound {
  pair: ImagePair;
  isAi: boolean;
  review?: DailyPhotoReview | null;
}

interface Challenge {
  theme?: string;
  date: string;
  rounds: DailyRound[];
}
interface SavedAttempt {
  id: string;
  date: string;
  guesses: boolean[];
}
interface Options {
  directory: string;
  datasetDirectory: string;
  loadPairs: () => Promise<ImagePair[]>;
  now?: () => Date;
  reviews?: Record<string, DailyPhotoReview>;
  getReviews?: () => Record<string, DailyPhotoReview>;
}

export class DailyError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
export const dailyDate = (now: Date) => now.toISOString().slice(0, 10);
const validDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !Number.isNaN(Date.parse(date)) &&
  new Date(date).toISOString().slice(0, 10) === date;

// Selection is deterministic; the stored snapshot freezes it even if the dataset grows.
export const photoSourceKey = (pair: ImagePair) =>
  pair.pixabayMeta?.pixabayId ? `pixabay:${pair.pixabayMeta.pixabayId}` : pair.realImageUrl;

export function selectDailyRounds(
  date: string,
  pairs: ImagePair[],
  options: {
    reviews?: Record<string, DailyPhotoReview>;
    recentSources?: Set<string>;
  } = {},
): DailyRound[] {
  const reviews = options.reviews ?? DAILY_REVIEWS;
  const blockedSources = new Set(
    [...Object.values(DAILY_REVIEWS), ...Object.values(reviews)]
      .filter((r) => r.status === 'exclude' && r.sourceId)
      .map((r) => `pixabay:${r.sourceId}`),
  );
  pairs = pairs.filter(
    (p) =>
      !['exclude', 'pending'].includes(reviews[p.id]?.status ?? '') &&
      !blockedSources.has(photoSourceKey(p)),
  );
  const ranked = [...pairs].sort((a, b) =>
    hash(`${date}:${a.id}`).localeCompare(hash(`${date}:${b.id}`)),
  );
  const selected: ImagePair[] = [];
  const ramp: Difficulty[] = ['easy', 'easy', 'medium', 'medium', 'hard'];
  for (const difficulty of ramp) {
    const unused = ranked.filter(
      (p) =>
        !selected.some(
          (s) =>
            s.id === p.id ||
            s.realImageUrl === p.realImageUrl ||
            photoSourceKey(s) === photoSourceKey(p),
        ),
    );
    const tier = unused.filter((p) => (reviews[p.id]?.difficulty ?? p.difficulty) === difficulty);
    const choices = tier.length ? tier : unused;
    // Prefer fresh source photos, then a new subject, then an inspected pair.
    // The date hash above breaks ties deterministically on every server restart.
    const score = (p: ImagePair) =>
      (options.recentSources?.has(photoSourceKey(p)) ? 100 : 0) +
      (selected.some((s) => s.category === p.category) ? 10 : 0) +
      (reviews[p.id]?.status === 'include' ? 0 : 1);
    const pair = [...choices].sort((a, b) => score(a) - score(b))[0];
    if (!pair)
      throw new DailyError(
        'Daily Five needs five available photo pairs. Please try regular play.',
        503,
      );
    selected.push(pair);
  }
  const rounds = selected.map((pair, index) => ({
    pair,
    isAi: parseInt(hash(`side:${date}:${index}`).slice(0, 8), 16) % 2 === 0,
    review: reviews[pair.id] ?? null,
  }));
  // Avoid an all-real or all-AI day without promising a guessable fixed ratio.
  if (rounds.every((r) => r.isAi === rounds[0].isAi)) {
    const index = parseInt(hash(`mix:${date}`).slice(0, 8), 16) % DAILY_ROUNDS;
    rounds[index].isAi = !rounds[index].isAi;
  }
  return rounds;
}

export class DailyChallengeService {
  private readonly now: () => Date;
  private locks = new Map<string, Promise<unknown>>();
  constructor(private options: Options) {
    this.now = options.now ?? (() => new Date());
  }

  // Serialize each record within this single-server deployment. Disk writes are atomic.
  private async exclusive<T>(key: string, action: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    const pending = previous.catch(() => undefined).then(action);
    this.locks.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.locks.get(key) === pending) this.locks.delete(key);
    }
  }

  private async read<T>(file: string): Promise<T | null> {
    try {
      return JSON.parse(await fs.readFile(file, 'utf8')) as T;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw err;
    }
  }
  private async write(file: string, value: unknown): Promise<void> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    const temporary = `${file}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(temporary, JSON.stringify(value), 'utf8');
      await fs.rename(temporary, file);
    } finally {
      await fs.unlink(temporary).catch(() => undefined);
    }
  }

  private imagePath(url: string): string {
    const prefix = '/api/images/local/';
    if (!url.startsWith(prefix)) throw new DailyError('Daily images must be stored locally.', 503);
    const root = path.resolve(this.options.datasetDirectory);
    const file = path.resolve(root, url.slice(prefix.length));
    if (!file.startsWith(root + path.sep)) throw new DailyError('Invalid image path.');
    return file;
  }
  private async challenge(date: string, create = false): Promise<Challenge> {
    if (!validDate(date)) throw new DailyError('Invalid challenge date.');
    return this.exclusive(`challenge:${date}`, async () => {
      const file = path.join(this.options.directory, 'challenges', `${date}.json`);
      const saved = await this.read<Challenge>(file);
      if (saved) return saved;
      if (!create) throw new DailyError('This daily challenge is unavailable.', 404);
      const pairs = await this.options.loadPairs();
      // Missing files and placeholder AI images never enter a daily challenge.
      const available = await Promise.all(
        pairs
          .filter((p) => p.isAiActuallyGenerated)
          .map(async (pair) => {
            try {
              const files = await Promise.all([
                fs.stat(this.imagePath(pair.realImageUrl)),
                fs.stat(this.imagePath(pair.aiImageUrl)),
              ]);
              return files.every((file) => file.isFile() && file.size > 0) ? pair : null;
            } catch {
              return null;
            }
          }),
      );
      const eligible = available.filter((p): p is ImagePair => p !== null);
      const reviews = this.options.getReviews?.() ?? this.options.reviews ?? DAILY_REVIEWS;
      const reviewed = eligible.filter(
        (p) => reviews[p.id]?.status === 'include' && reviews[p.id]?.details.length,
      );
      const options = { reviews, recentSources: await this.recentSources(date) };
      let theme: string | undefined;
      let rounds: DailyRound[] | undefined;
      if (new Date(date).getUTCDay() === 6 && reviewed.length >= DAILY_ROUNDS) {
        try {
          rounds = selectDailyRounds(date, reviewed, options);
          const subjects = [...new Set(rounds.map((r) => r.pair.category))].slice(0, 2);
          theme = `Saturday detail hunt · ${subjects.join(' and ')}. Can you find what changed?`;
        } catch (err) {
          if (!(err instanceof DailyError && err.status === 503)) throw err;
        }
      }
      const result = {
        date,
        theme,
        rounds: rounds ?? selectDailyRounds(date, eligible, options),
      };
      await this.write(file, result);
      return result;
    });
  }

  private async recentSources(date: string): Promise<Set<string>> {
    const past = await Promise.all(
      Array.from({ length: 7 }, (_, index) => {
        const day = dailyDate(new Date(Date.parse(`${date}T00:00:00Z`) - (index + 1) * 86400000));
        return this.read<Challenge>(path.join(this.options.directory, 'challenges', `${day}.json`));
      }),
    );
    return new Set(
      past.flatMap((challenge) => challenge?.rounds.map((r) => photoSourceKey(r.pair)) ?? []),
    );
  }

  private summaryFor(date: string): DailySummary {
    return {
      date,
      totalRounds: DAILY_ROUNDS,
      resetsAt: new Date(Date.parse(date + 'T00:00:00Z') + 86400000).toISOString(),
      serverTime: this.now().toISOString(),
    };
  }
  async countMetric(day: string, event: PlayEvent): Promise<void> {
    const age = Date.parse(dailyDate(this.now())) - Date.parse(day);
    if (
      typeof day !== 'string' ||
      !validDate(day) ||
      age < 0 ||
      age > 8 * 86400000 ||
      !PLAY_EVENTS.includes(event)
    )
      throw new DailyError('Invalid play metric.');
    const file = path.join(this.options.directory, 'metrics', day + '.json');
    await this.exclusive(file, async () => {
      const counts = (await this.read<Partial<Record<PlayEvent, number>>>(file)) ?? {};
      counts[event] = (counts[event] ?? 0) + 1;
      await this.write(file, counts);
    });
  }
  async summary(): Promise<DailySummary> {
    const date = dailyDate(this.now());
    await this.challenge(date, true);
    return this.summaryFor(date);
  }
  private attemptFile(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new DailyError('Invalid daily run.', 400);
    return path.join(this.options.directory, 'attempts', `${id}.json`);
  }
  private async savedAttempt(id: string): Promise<SavedAttempt> {
    const saved = await this.read<SavedAttempt>(this.attemptFile(id));
    if (!saved) throw new DailyError('This daily run could not be found.', 404);
    return saved;
  }
  private async present(saved: SavedAttempt): Promise<DailyAttempt> {
    const challenge = await this.challenge(saved.date);
    const answers = saved.guesses.map((guessedAi, index) => {
      const { pair, isAi } = challenge.rounds[index];
      // Legacy snapshots predate review notes. New snapshots freeze their notes,
      // including null, so later editorial changes do not alter that day's reveal.
      const review =
        challenge.rounds[index].review === undefined
          ? (this.options.getReviews?.() ?? this.options.reviews ?? DAILY_REVIEWS)[pair.id]
          : challenge.rounds[index].review;
      const sourceUrl = pair.pixabayMeta?.pageURL;
      return {
        index,
        guessedAi,
        isAi,
        correct: guessedAi === isAi,
        realImageUrl: `/api/daily/attempt/${saved.id}/review/${index}/real`,
        aiImageUrl: `/api/daily/attempt/${saved.id}/review/${index}/ai`,
        explanation: isAi
          ? 'You saw the AI image. Compare it with the real photo from this pair.'
          : 'You saw the real photo. Compare it with the AI image from this pair.',
        comparisonNote: review?.details.length
          ? { title: review.title, details: review.details, focus: review.focus }
          : undefined,
        photographer: pair.pixabayMeta?.photographer,
        sourceUrl: sourceUrl?.startsWith('https://pixabay.com/') ? sourceUrl : undefined,
      };
    });
    const completed = answers.length === DAILY_ROUNDS;
    const summary = this.summaryFor(saved.date);
    let tomorrowTheme: string | undefined;
    if (
      completed &&
      saved.date === dailyDate(this.now()) &&
      new Date(summary.resetsAt).getUTCDay() === 6
    ) {
      try {
        tomorrowTheme = (await this.challenge(summary.resetsAt.slice(0, 10), true)).theme;
      } catch (err) {
        // An unavailable preview must never block a completed result.
        if (!(err instanceof DailyError)) console.error('[daily preview]', err);
      }
    }
    return {
      ...summary,
      theme: challenge.theme,
      tomorrowTheme,
      attemptId: saved.id,
      answers,
      completed,
      correctCount: answers.filter((a) => a.correct).length,
      current: completed
        ? null
        : { index: answers.length, imageUrl: `/api/daily/${saved.date}/image/${answers.length}` },
    };
  }
  async start(playerId: string, date = dailyDate(this.now())): Promise<DailyAttempt> {
    if (typeof playerId !== 'string' || !/^[a-f0-9-]{36}$/i.test(playerId))
      throw new DailyError('Invalid browser identity.');
    if (typeof date !== 'string' || !validDate(date))
      throw new DailyError('Invalid challenge date.');
    const today = dailyDate(this.now());
    if (date > today) throw new DailyError('This challenge has not opened yet.', 404);
    await this.challenge(date, date === today);
    const id = hash(`daily-player:${date}:${playerId}`);
    return this.exclusive(`attempt:${id}`, async () => {
      const file = this.attemptFile(id);
      let attempt = await this.read<SavedAttempt>(file);
      if (!attempt) {
        attempt = { id, date, guesses: [] };
        await this.write(file, attempt);
      }
      return this.present(attempt);
    });
  }
  async answer(id: string, index: number, guessedAi: boolean): Promise<DailyAttempt> {
    this.attemptFile(id);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= DAILY_ROUNDS ||
      typeof guessedAi !== 'boolean'
    )
      throw new DailyError('Choose Real photo or AI-generated.');
    return this.exclusive(`attempt:${id}`, async () => {
      const saved = await this.savedAttempt(id);
      if (index > saved.guesses.length)
        throw new DailyError('Answer the current photo first.', 409);
      // A retry, double tap, or stale tab returns the first recorded answer unchanged.
      if (index === saved.guesses.length) {
        saved.guesses.push(guessedAi);
        await this.write(this.attemptFile(id), saved);
      }
      return this.present(saved);
    });
  }
  async image(date: string, index: number): Promise<string> {
    if (!Number.isInteger(index) || index < 0 || index >= DAILY_ROUNDS)
      throw new DailyError('Invalid photo.');
    if (validDate(date) && date > dailyDate(this.now()))
      throw new DailyError('This challenge has not opened yet.', 404);
    const { rounds } = await this.challenge(date);
    const round = rounds[index];
    return this.imagePath(round.isAi ? round.pair.aiImageUrl : round.pair.realImageUrl);
  }
  async reviewImage(id: string, index: number, side: string): Promise<string> {
    const saved = await this.savedAttempt(id);
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= saved.guesses.length ||
      !['real', 'ai'].includes(side)
    )
      throw new DailyError('Answer this photo before viewing the comparison.', 403);
    const { rounds } = await this.challenge(saved.date);
    return this.imagePath(
      side === 'real' ? rounds[index].pair.realImageUrl : rounds[index].pair.aiImageUrl,
    );
  }
  async challengeSeed(id: string): Promise<ChallengeSeed> {
    const saved = await this.savedAttempt(id);
    if (saved.guesses.length !== DAILY_ROUNDS)
      throw new DailyError('Finish Daily Five before challenging a friend.', 409);
    const snapshot = await this.challenge(saved.date);
    return structuredClone({ rounds: snapshot.rounds, guesses: saved.guesses });
  }
}
