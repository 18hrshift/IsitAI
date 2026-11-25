import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash, randomInt } from 'node:crypto';
import { atomicJson } from '../lib/atomicJson';
import type { ChallengeSeed, FriendAttempt, SharedChallengeResult } from '../../shared/challenge';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const lifetime = 7 * 86400000;
interface Challenge extends ChallengeSeed {
  id: string;
  expiresAt: string;
  host: string;
  attempts: Record<string, boolean[]>;
  sharedResults?: Record<string, { challengerResults: boolean[]; friendResults: boolean[] }>;
}
export class ChallengeError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
export class FriendChallengeService {
  private locks = new Map<string, Promise<unknown>>();
  constructor(
    private directory: string,
    private freshSeed: () => Promise<ChallengeSeed>,
    private dailySeed: (id: string) => Promise<ChallengeSeed>,
    private now = () => Date.now(),
  ) {}
  private async lock<T>(key: string, action: () => Promise<T>): Promise<T> {
    const pending = (this.locks.get(key) ?? Promise.resolve()).catch(() => undefined).then(action);
    this.locks.set(key, pending);
    try {
      return await pending;
    } finally {
      if (this.locks.get(key) === pending) this.locks.delete(key);
    }
  }
  private identity(value: unknown): string {
    if (typeof value !== 'string' || !/^[a-f0-9-]{36}$/i.test(value))
      throw new ChallengeError('Invalid browser identity');
    return value;
  }
  private file(id: string) {
    if (!/^[a-f0-9]{64}$/.test(id)) throw new ChallengeError('Invalid challenge link');
    return path.join(this.directory, `${id}.json`);
  }
  private async read(id: string): Promise<Challenge> {
    let record: Challenge;
    try {
      record = JSON.parse(await fs.readFile(this.file(id), 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT')
        throw new ChallengeError('This challenge could not be found.', 404);
      throw error;
    }
    if (Date.parse(record.expiresAt) <= this.now())
      throw new ChallengeError(
        'This challenge has expired. Start a new five-photo challenge.',
        410,
      );
    return record;
  }
  private async capacity() {
    await fs.mkdir(this.directory, { recursive: true });
    const names = (await fs.readdir(this.directory)).filter((name) =>
      /^[a-f0-9]{64}\.json$/.test(name),
    );
    let active = 0;
    for (const name of names) {
      const file = path.join(this.directory, name);
      const value = JSON.parse(await fs.readFile(file, 'utf8')) as Challenge;
      if (Date.parse(value.expiresAt) <= this.now()) await fs.unlink(file);
      else active++;
    }
    if (active >= 1000)
      throw new ChallengeError('Challenges are busy. Please try again later.', 503);
  }
  async create(
    player: unknown,
    requestId: unknown,
    dailyId?: unknown,
  ): Promise<{ challengeId: string }> {
    const playerId = this.identity(player);
    const nonce = this.identity(requestId);
    if (dailyId !== undefined && (typeof dailyId !== 'string' || !/^[a-f0-9]{64}$/.test(dailyId)))
      throw new ChallengeError('Invalid daily result');
    const id = hash(dailyId ? `daily:${dailyId}:${playerId}` : `fresh:${playerId}:${nonce}`);
    return this.lock('create', async () => {
      try {
        await this.read(id);
        return { challengeId: id };
      } catch (err) {
        if (!(err instanceof ChallengeError) || err.status !== 404) throw err;
      }
      await this.capacity();
      const seed = dailyId ? await this.dailySeed(dailyId as string) : await this.freshSeed();
      if (seed.rounds.length !== 5 || (dailyId && seed.guesses.length !== 5))
        throw new ChallengeError('Five usable photos are needed for a challenge.', 503);
      const host = hash(`${id}:${playerId}`);
      // Persist only image references, credits and notes, not generation prompts.
      const rounds = seed.rounds.map(({ pair, isAi, review }) => ({
        pair: {
          id: pair.id,
          realImageUrl: pair.realImageUrl,
          aiImageUrl: pair.aiImageUrl,
          category: pair.category,
          difficulty: pair.difficulty,
          isAiActuallyGenerated: pair.isAiActuallyGenerated,
          pixabayMeta: pair.pixabayMeta,
        },
        isAi,
        review,
      }));
      const record: Challenge = {
        id,
        rounds,
        guesses: [...seed.guesses],
        host,
        expiresAt: new Date(this.now() + lifetime).toISOString(),
        attempts: { [host]: [...seed.guesses] },
      };
      await atomicJson(this.file(id), record);
      return { challengeId: id };
    });
  }
  async checkInvitation(id: string): Promise<void> {
    const record = await this.read(id);
    if (record.attempts[record.host].length !== 5)
      throw new ChallengeError('The challenger is still playing.', 409);
  }
  async start(id: string, player: unknown): Promise<FriendAttempt> {
    const token = hash(`${id}:${this.identity(player)}`);
    return this.lock(id, async () => {
      const record = await this.read(id);
      if (record.attempts[record.host].length < 5 && token !== record.host)
        throw new ChallengeError(
          'The challenger is still playing. Try this link again shortly.',
          409,
        );
      if (!Object.hasOwn(record.attempts, token)) {
        if (Object.keys(record.attempts).length >= 500)
          throw new ChallengeError('This challenge is full. Start a fresh one.', 503);
        record.attempts[token] = [];
        await atomicJson(this.file(id), record);
      }
      return this.present(record, token);
    });
  }
  private guesses(record: Challenge, token: string) {
    if (!/^[a-f0-9]{64}$/.test(token) || !Object.hasOwn(record.attempts, token))
      throw new ChallengeError('This attempt could not be found.', 404);
    return record.attempts[token];
  }
  async answer(id: string, token: string, index: unknown, guessedAi: unknown) {
    if (
      !Number.isInteger(index) ||
      Number(index) < 0 ||
      Number(index) >= 5 ||
      typeof guessedAi !== 'boolean'
    )
      throw new ChallengeError('Choose Real photo or AI-generated.');
    return this.lock(id, async () => {
      const record = await this.read(id);
      const guesses = this.guesses(record, token);
      if (Number(index) > guesses.length)
        throw new ChallengeError('Answer the current photo first.', 409);
      if (index === guesses.length) {
        guesses.push(guessedAi);
        await atomicJson(this.file(id), record);
      }
      return this.present(record, token);
    });
  }
  async image(id: string, token: string, index: number, side?: string): Promise<string> {
    const record = await this.read(id);
    const guesses = this.guesses(record, token);
    if (!Number.isInteger(index) || index < 0 || index >= 5 || index > guesses.length)
      throw new ChallengeError('Photo unavailable', 403);
    if (side !== undefined && (index >= guesses.length || !['real', 'ai'].includes(side)))
      throw new ChallengeError('Answer this photo before viewing the comparison.', 403);
    const round = record.rounds[index];
    return (side ? side === 'ai' : round.isAi) ? round.pair.aiImageUrl : round.pair.realImageUrl;
  }
  async shareResult(id: string, token: string): Promise<{ resultId: string }> {
    return this.lock(id, async () => {
      const record = await this.read(id);
      const guesses = this.guesses(record, token);
      if (token === record.host)
        throw new ChallengeError('Share your challenge invitation to invite a friend.', 409);
      if (guesses.length !== 5 || record.attempts[record.host].length !== 5)
        throw new ChallengeError('Finish all five photos before sharing your result.', 409);
      // A separate public capability cannot be used as the private attempt token.
      const resultId = hash(`shared-result:${id}:${token}`);
      if (!record.sharedResults?.[resultId]) {
        record.sharedResults ??= {};
        record.sharedResults[resultId] = {
          challengerResults: record.attempts[record.host].map(
            (guess, i) => guess === record.rounds[i].isAi,
          ),
          friendResults: guesses.map((guess, i) => guess === record.rounds[i].isAi),
        };
        await atomicJson(this.file(id), record);
      }
      return { resultId };
    });
  }
  async sharedResult(id: string, resultId: string): Promise<SharedChallengeResult> {
    const record = await this.read(id);
    if (
      !/^[a-f0-9]{64}$/.test(resultId) ||
      !record.sharedResults ||
      !Object.hasOwn(record.sharedResults, resultId)
    )
      throw new ChallengeError('This shared result could not be found.', 404);
    const result = record.sharedResults[resultId];
    return {
      challengeId: id,
      resultId,
      expiresAt: record.expiresAt,
      challengerResults: [...result.challengerResults],
      friendResults: [...result.friendResults],
    };
  }
  private present(record: Challenge, token: string): FriendAttempt {
    const guesses = this.guesses(record, token);
    const prefix = `/api/challenges/${record.id}/attempt/${token}`;
    const answers = guesses.map((guessedAi, index) => {
      const { pair, isAi, review } = record.rounds[index];
      return {
        index,
        guessedAi,
        isAi,
        correct: guessedAi === isAi,
        realImageUrl: `${prefix}/review/${index}/real`,
        aiImageUrl: `${prefix}/review/${index}/ai`,
        explanation: `You saw ${isAi ? 'the AI image' : 'the real photo'}.`,
        comparisonNote: review?.details.length
          ? { title: review.title, details: review.details, focus: review.focus }
          : undefined,
        photographer: pair.pixabayMeta?.photographer,
        sourceUrl: pair.pixabayMeta?.pageURL?.startsWith('https://pixabay.com/')
          ? pair.pixabayMeta.pageURL
          : undefined,
      };
    });
    const completed = guesses.length === 5;
    return {
      challengeId: record.id,
      attemptId: token,
      totalRounds: 5,
      expiresAt: record.expiresAt,
      isHost: token === record.host,
      completed,
      correctCount: answers.filter((a) => a.correct).length,
      answers,
      current: completed
        ? null
        : { index: guesses.length, imageUrl: `${prefix}/image/${guesses.length}` },
      ...(completed
        ? {
            challengerResults: record.attempts[record.host].map(
              (guess, i) => guess === record.rounds[i].isAi,
            ),
          }
        : {}),
    };
  }
}

export function randomSides(): boolean[] {
  const sides = Array.from({ length: 5 }, () => Boolean(randomInt(2)));
  if (sides.every((side) => side === sides[0])) sides[randomInt(5)] = !sides[0];
  return sides;
}
