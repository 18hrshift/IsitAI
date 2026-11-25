import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { randomUUID } from 'node:crypto';
import { FriendChallengeService } from './friendChallenge';
import type { ChallengeSeed } from '../../shared/challenge';
import * as atomic from '../lib/atomicJson';

let directory: string;
let now: number;
let service: FriendChallengeService;
const host = randomUUID();
const guest = randomUUID();
const seed: ChallengeSeed = {
  guesses: [],
  rounds: Array.from({ length: 5 }, (_, i) => ({
    pair: {
      id: `pair-${i}`,
      realImageUrl: `/api/images/local/${i}_real.webp`,
      aiImageUrl: `/api/images/local/${i}_ai.webp`,
      difficulty: 'easy',
      category: 'nature',
      isAiActuallyGenerated: true,
    },
    isAi: i % 2 === 0,
    review: { status: 'include', title: 'Frozen note', details: ['Compare the branches.'] },
  })),
};
const createService = () =>
  new FriendChallengeService(
    directory,
    async () => structuredClone(seed),
    async () => ({ ...structuredClone(seed), guesses: [true, true, true, true, true] }),
    () => now,
  );
beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-friends-test-'));
  now = Date.parse('2026-09-28T12:00:00Z');
  service = createService();
});
afterEach(async () => {
  vi.restoreAllMocks();
  if (
    path.dirname(path.resolve(directory)) !== path.resolve(os.tmpdir()) ||
    !path.basename(directory).startsWith('spotslop-friends-test-')
  )
    throw new Error('Unsafe cleanup');
  await fs.rm(directory, { recursive: true, force: true });
});
async function ready() {
  const { challengeId: id } = await service.create(host, randomUUID());
  let attempt = await service.start(id, host);
  for (let i = 0; i < 5; i++) attempt = await service.answer(id, attempt.attemptId, i, true);
  return { id, attempt };
}
it('shares only completed guest correctness under a separate public token and survives restart', async () => {
  const { id, attempt: hostAttempt } = await ready();
  let attempt = await service.start(id, guest);
  await expect(service.shareResult(id, attempt.attemptId)).rejects.toMatchObject({ status: 409 });
  await expect(service.shareResult(id, hostAttempt.attemptId)).rejects.toMatchObject({
    status: 409,
  });
  for (let i = 0; i < 5; i++) attempt = await service.answer(id, attempt.attemptId, i, false);
  const [a, b] = await Promise.all([
    service.shareResult(id, attempt.attemptId),
    service.shareResult(id, attempt.attemptId),
  ]);
  expect(a).toEqual(b);
  expect(a.resultId).not.toBe(attempt.attemptId);
  const shared = await service.sharedResult(id, a.resultId);
  expect(Object.keys(shared).sort()).toEqual([
    'challengeId',
    'challengerResults',
    'expiresAt',
    'friendResults',
    'resultId',
  ]);
  expect(shared.friendResults).toEqual(attempt.answers.map((answer) => answer.correct));
  expect(shared.challengerResults).toEqual(hostAttempt.answers.map((answer) => answer.correct));
  expect(JSON.stringify(shared)).not.toMatch(/guessedAi|isAi|imageUrl|pair-|Frozen note/);
  expect(JSON.stringify(shared)).not.toContain(attempt.attemptId);
  await expect(service.image(id, a.resultId, 0, 'real')).rejects.toMatchObject({ status: 404 });
  await expect(service.answer(id, a.resultId, 0, true)).rejects.toMatchObject({ status: 404 });
  expect(await createService().sharedResult(id, a.resultId)).toEqual(shared);
  const other = await ready();
  await expect(service.sharedResult(other.id, a.resultId)).rejects.toMatchObject({ status: 404 });
  now += 7 * 86400000;
  await expect(service.sharedResult(id, a.resultId)).rejects.toMatchObject({ status: 410 });
});
it('does not publish a result when its persistence fails and supports retry', async () => {
  const { id } = await ready();
  let attempt = await service.start(id, guest);
  for (let i = 0; i < 5; i++) attempt = await service.answer(id, attempt.attemptId, i, true);
  vi.spyOn(atomic, 'atomicJson').mockRejectedValueOnce(new Error('Disk full'));
  await expect(service.shareResult(id, attempt.attemptId)).rejects.toThrow('Disk full');
  const stored = JSON.parse(await fs.readFile(path.join(directory, `${id}.json`), 'utf8'));
  expect(stored.sharedResults).toBeUndefined();
  const { resultId } = await service.shareResult(id, attempt.attemptId);
  expect((await service.sharedResult(id, resultId)).friendResults).toHaveLength(5);
});
it('uses identical frozen photos and hides challenger results until the guest finishes', async () => {
  const { id, attempt: hostAttempt } = await ready();
  let attempt = await service.start(id, guest);
  expect(attempt.challengerResults).toBeUndefined();
  expect(JSON.stringify(attempt)).not.toMatch(/_real|_ai|pair-|Frozen note/);
  expect(await service.image(id, attempt.attemptId, 0)).toBe(
    await service.image(id, hostAttempt.attemptId, 0),
  );
  await expect(service.image(id, attempt.attemptId, 0, 'real')).rejects.toMatchObject({
    status: 403,
  });
  await expect(service.image(id, attempt.attemptId, 1)).rejects.toMatchObject({ status: 403 });
  await expect(service.answer(id, attempt.attemptId, 1, true)).rejects.toMatchObject({
    status: 409,
  });
  for (let i = 0; i < 5; i++) {
    attempt = await service.answer(id, attempt.attemptId, i, false);
    if (i < 4) expect(attempt.challengerResults).toBeUndefined();
  }
  expect(attempt.correctCount).toBe(2);
  expect(attempt.challengerResults).toEqual([true, false, true, false, true]);
  expect(attempt.answers[0].comparisonNote?.title).toBe('Frozen note');
  expect(await createService().start(id, guest)).toEqual(attempt);
});
it('deduplicates creation and answers and prevents joining an unfinished host', async () => {
  const nonce = randomUUID();
  const [a, b] = await Promise.all([service.create(host, nonce), service.create(host, nonce)]);
  expect(a).toEqual(b);
  await expect(service.start(a.challengeId, guest)).rejects.toMatchObject({ status: 409 });
  const attempt = await service.start(a.challengeId, host);
  const [first, duplicate] = await Promise.all([
    service.answer(a.challengeId, attempt.attemptId, 0, true),
    service.answer(a.challengeId, attempt.attemptId, 0, false),
  ]);
  expect(first).toEqual(duplicate);
  expect(first.answers[0].guessedAi).toBe(true);
  await expect(service.answer(a.challengeId, 'f'.repeat(64), 0, true)).rejects.toMatchObject({
    status: 404,
  });
});
it('copies a completed daily without exposing its private attempt ID', async () => {
  const dailyId = 'a'.repeat(64);
  const { challengeId } = await service.create(host, randomUUID(), dailyId);
  expect(challengeId).not.toBe(dailyId);
  const joined = await service.start(challengeId, guest);
  expect(joined.completed).toBe(false);
  expect(JSON.stringify(joined)).not.toContain(dailyId);
  expect((await service.start(challengeId, host)).correctCount).toBe(3);
});
it('keeps the saved first answer after a disk failure and accepts a later retry', async () => {
  const { id } = await ready();
  const attempt = await service.start(id, guest);
  vi.spyOn(atomic, 'atomicJson').mockRejectedValueOnce(new Error('Disk full'));
  await expect(service.answer(id, attempt.attemptId, 0, true)).rejects.toThrow('Disk full');
  expect((await service.start(id, guest)).answers).toEqual([]);
  expect((await service.answer(id, attempt.attemptId, 0, true)).answers).toHaveLength(1);
});
it('expires challenges and cleans only expired challenge records when creating a new one', async () => {
  const { id } = await ready();
  await fs.writeFile(path.join(directory, 'keep.txt'), 'keep');
  now += 7 * 86400000;
  await expect(service.start(id, guest)).rejects.toMatchObject({ status: 410 });
  await service.create(host, randomUUID());
  await expect(fs.stat(path.join(directory, `${id}.json`))).rejects.toMatchObject({
    code: 'ENOENT',
  });
  expect(await fs.readFile(path.join(directory, 'keep.txt'), 'utf8')).toBe('keep');
  await expect(service.start('../outside', host)).rejects.toMatchObject({ status: 400 });
});
