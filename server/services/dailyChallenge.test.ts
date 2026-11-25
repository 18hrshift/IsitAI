import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { DailyChallengeService, selectDailyRounds, photoSourceKey } from './dailyChallenge';
import type { DailyPhotoReview } from '../content/dailyReviews';
import type { ImagePair } from '../../shared/types';

describe('Daily Five persistence and scoring', () => {
  let root: string;
  let pairs: ImagePair[];
  let now: Date;
  let service: DailyChallengeService;
  const createService = () =>
    new DailyChallengeService({
      directory: path.join(root, 'daily'),
      datasetDirectory: root,
      loadPairs: async () => pairs,
      now: () => now,
    });
  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-daily-test-'));
    now = new Date('2026-09-26T23:59:00Z');
    pairs = Array.from({ length: 8 }, (_, i) => ({
      id: String(i),
      realImageUrl: `/api/images/local/real${i}.jpg`,
      aiImageUrl: `/api/images/local/ai${i}.jpg`,
      category: 'nature',
      difficulty: i < 3 ? 'easy' : i < 6 ? 'medium' : 'hard',
      isAiActuallyGenerated: true,
    }));
    await Promise.all(
      pairs.flatMap((_, i) =>
        ['real', 'ai'].map((side) => fs.writeFile(path.join(root, `${side}${i}.jpg`), 'fixture')),
      ),
    );
    service = createService();
  });
  afterEach(async () => {
    const resolved = path.resolve(root);
    if (
      path.dirname(resolved) !== path.resolve(os.tmpdir()) ||
      !path.basename(resolved).startsWith('spotslop-daily-test-')
    )
      throw new Error('Unsafe cleanup target');
    await fs.rm(resolved, { recursive: true, force: true });
  });
  it('selects the same five regardless of manifest order, with a difficulty ramp', () => {
    const rounds = selectDailyRounds('2026-09-26', pairs);
    expect(selectDailyRounds('2026-09-26', [...pairs].reverse())).toEqual(rounds);
    expect(rounds.map((r) => r.pair.difficulty)).toEqual([
      'easy',
      'easy',
      'medium',
      'medium',
      'hard',
    ]);
    expect(new Set(rounds.map((r) => r.pair.id)).size).toBe(5);
  });
  it('freezes the daily snapshot across dataset changes and server restarts', async () => {
    await service.summary();
    const image = await service.image('2026-09-26', 0);
    pairs = [];
    expect(await createService().image('2026-09-26', 0)).toBe(image);
    expect((await createService().summary()).totalRounds).toBe(5);
  });
  it('uses live editorial decisions for new days without changing frozen notes or images', async () => {
    let reviews: Record<string, DailyPhotoReview> = Object.fromEntries(
      pairs.map((p) => [
        p.id,
        { status: 'include', title: 'Original note', details: ['Original observation'] },
      ]),
    );
    const live = new DailyChallengeService({
      directory: path.join(root, 'daily'),
      datasetDirectory: root,
      loadPairs: async () => pairs,
      now: () => now,
      getReviews: () => reviews,
    });
    const run = await live.start(randomUUID());
    const firstImage = await live.image(run.date, 0);
    reviews = Object.fromEntries(
      pairs.map((p) => [p.id, { status: 'pending', title: 'Changed note', details: [] }]),
    );
    expect(await live.image(run.date, 0)).toBe(firstImage);
    const answered = await live.answer(run.attemptId, 0, true);
    expect(answered.answers[0].comparisonNote?.title).toBe('Original note');
    now = new Date('2026-09-27T12:00:00Z');
    await expect(live.summary()).rejects.toMatchObject({ status: 503 });
  });
  it('hides answers until guessed and persists the first concurrent answer', async () => {
    const player = randomUUID();
    const started = await service.start(player);
    await expect(service.challengeSeed(started.attemptId)).rejects.toMatchObject({ status: 409 });
    expect(started.answers).toEqual([]);
    expect(started.current).toEqual({ index: 0, imageUrl: '/api/daily/2026-09-26/image/0' });
    await expect(service.reviewImage(started.attemptId, 0, 'real')).rejects.toMatchObject({
      status: 403,
    });
    const [first, retry] = await Promise.all([
      service.answer(started.attemptId, 0, true),
      service.answer(started.attemptId, 0, false),
    ]);
    expect(first.answers).toEqual(retry.answers);
    expect(first.answers[0].guessedAi).toBe(true);
    expect(first.answers[0].correct).toBe(first.answers[0].isAi);
    expect((await createService().start(player)).answers).toEqual(first.answers);
    expect(await service.reviewImage(started.attemptId, 0, 'real')).toMatch(/real\d\.jpg$/);
  });
  it('rejects skipped rounds, malformed guesses, and invalid paths', async () => {
    const run = await service.start(randomUUID());
    await expect(service.answer(run.attemptId, 2, false)).rejects.toMatchObject({ status: 409 });
    await expect(
      service.answer(run.attemptId, 0, 'false' as unknown as boolean),
    ).rejects.toMatchObject({ status: 400 });
    await expect(service.image('../secret', 0)).rejects.toMatchObject({ status: 400 });
    await expect(service.reviewImage('../secret', 0, 'real')).rejects.toMatchObject({
      status: 400,
    });
  });
  it('opens a new run at UTC midnight while allowing the old five to finish', async () => {
    const player = randomUUID();
    const old = await service.start(player);
    now = new Date('2026-09-27T00:00:01Z');
    const fresh = await service.start(player);
    expect(fresh.date).toBe('2026-09-27');
    expect(fresh.attemptId).not.toBe(old.attemptId);
    let finished = old;
    for (let i = 0; i < 5; i++) finished = await service.answer(old.attemptId, i, false);
    expect(finished.completed).toBe(true);
    expect(finished.current).toBeNull();
    expect(finished.correctCount).toBe(finished.answers.filter((a) => a.correct).length);
    expect((await service.start(player)).answers).toHaveLength(0);
  });
  it('opens an identical archived puzzle and rejects unpublished dates', async () => {
    const original = await service.start(randomUUID());
    now = new Date('2026-09-27T12:00:00Z');
    const guest = await service.start(randomUUID(), original.date);
    expect(guest.current).toEqual(original.current);
    expect(guest.attemptId).not.toBe(original.attemptId);
    for (const date of ['2026-09-25', '2026-09-28']) {
      await expect(service.start(randomUUID(), date)).rejects.toMatchObject({ status: 404 });
    }
  });
  it('freezes a Saturday teaser while keeping its images closed until midnight', async () => {
    now = new Date('2026-09-25T12:00:00Z');
    const reviews = Object.fromEntries(
      pairs.map((p) => [
        p.id,
        {
          status: 'include' as const,
          title: 'Compare',
          details: ['Look closely'],
          focus: { x: 0.4, y: 0.6 },
        },
      ]),
    );
    const themed = new DailyChallengeService({
      directory: path.join(root, 'daily'),
      datasetDirectory: root,
      loadPairs: async () => pairs,
      reviews,
      now: () => now,
    });
    let run = await themed.start(randomUUID());
    for (let index = 0; index < 5; index++) run = await themed.answer(run.attemptId, index, true);
    expect(run.tomorrowTheme).toContain('nature');
    await expect(themed.image('2026-09-26', 0)).rejects.toMatchObject({ status: 404 });
    await expect(themed.start(randomUUID(), '2026-09-26')).rejects.toMatchObject({ status: 404 });
    now = new Date('2026-09-26T00:00:00Z');
    pairs = [];
    let saturday = await themed.start(randomUUID());
    expect(saturday.theme).toBe(run.tomorrowTheme);
    saturday = await themed.answer(saturday.attemptId, 0, true);
    expect(saturday.answers[0].comparisonNote?.focus).toEqual({ x: 0.4, y: 0.6 });
  });
  it('combines concurrent metrics into one daily count', async () => {
    await Promise.all(
      Array.from({ length: 3 }, () => service.countMetric('2026-09-26', 'shared_open')),
    );
    expect(
      JSON.parse(await fs.readFile(path.join(root, 'daily/metrics/2026-09-26.json'), 'utf8')),
    ).toEqual({ shared_open: 3 });
  });
  it('excludes missing files and placeholder pairs', async () => {
    pairs = pairs.slice(0, 5);
    pairs[0].isAiActuallyGenerated = false;
    await expect(service.summary()).rejects.toMatchObject({ status: 503 });
    pairs[0].isAiActuallyGenerated = true;
    await fs.unlink(path.join(root, 'ai0.jpg'));
    await expect(service.summary()).rejects.toMatchObject({ status: 503 });
  });
  it('reveals notes only after answering and freezes them in the daily snapshot', async () => {
    const reviews: Record<string, DailyPhotoReview> = Object.fromEntries(
      pairs.map((p) => [
        p.id,
        {
          status: 'include',
          title: 'Inspected detail',
          details: ['Compare the window frame.'],
        },
      ]),
    );
    const withReviews = () =>
      new DailyChallengeService({
        directory: path.join(root, 'daily'),
        datasetDirectory: root,
        loadPairs: async () => pairs,
        now: () => now,
        reviews,
      });
    const run = await withReviews().start(randomUUID());
    expect(JSON.stringify(run)).not.toContain('Inspected detail');
    for (const review of Object.values(reviews)) review.details = ['Changed later.'];
    const answered = await withReviews().answer(run.attemptId, 0, true);
    expect(answered.answers[0].comparisonNote).toEqual({
      title: 'Inspected detail',
      details: ['Compare the window frame.'],
    });
  });
});

describe('daily editorial selection', () => {
  const pairs: ImagePair[] = Array.from({ length: 30 }, (_, i) => ({
    id: `pair-${i}`,
    realImageUrl: `/real-${i}`,
    aiImageUrl: `/ai-${i}`,
    category: (['animals', 'food', 'architecture', 'landscape', 'portrait'] as const)[i % 5],
    difficulty: i < 10 ? 'easy' : i < 20 ? 'medium' : 'hard',
    isAiActuallyGenerated: true,
    pixabayMeta: {
      pixabayId: i + 1,
      photographer: 'Test',
      photographerUrl: '',
      pageURL: '',
      tags: '',
    },
  }));
  it('avoids recent source photos, including alternate generated versions', () => {
    const first = selectDailyRounds('2026-09-26', pairs);
    const recentSources = new Set(first.map((r) => photoSourceKey(r.pair)));
    const variants = first.map((r, i) => ({
      ...r.pair,
      id: `variant-${i}`,
      realImageUrl: `/variant-${i}`,
    }));
    const next = selectDailyRounds('2026-09-27', [...pairs, ...variants], { recentSources });
    expect(next.every((r) => !recentSources.has(photoSourceKey(r.pair)))).toBe(true);
    expect(new Set(next.map((r) => r.pair.category)).size).toBe(5);
    expect(new Set(next.map((r) => photoSourceKey(r.pair))).size).toBe(5);
  });
  it('honors review exclusions, source-wide holds, and adjusted difficulty', () => {
    const reviews: Record<string, DailyPhotoReview> = {
      [pairs[0].id]: { status: 'exclude', sourceId: 1, title: '', details: [] },
      [pairs[1].id]: {
        status: 'include',
        difficulty: 'hard',
        title: 'Finale',
        details: ['Look closer.'],
      },
    };
    const result = selectDailyRounds(
      '2026-09-27',
      [...pairs, { ...pairs[0], id: 'other-version' }].map((pair) => ({
        ...pair,
        category: 'nature' as const,
      })),
      { reviews },
    );
    expect(result.some((r) => photoSourceKey(r.pair) === 'pixabay:1')).toBe(false);
    expect(result[4].pair.id).toBe(pairs[1].id);
    expect(result.slice(0, 4).some((r) => r.pair.id === pairs[1].id)).toBe(false);
  });
  it('includes both real and AI images and remains deterministic', () => {
    for (let day = 1; day <= 30; day++) {
      const date = `2026-09-${String(day).padStart(2, '0')}`;
      const rounds = selectDailyRounds(date, pairs);
      expect(new Set(rounds.map((r) => r.isAi)).size).toBe(2);
      expect(selectDailyRounds(date, [...pairs].reverse())).toEqual(rounds);
    }
  });
  it('uses recent photos when necessary instead of making a small dataset unplayable', () => {
    const five = pairs.filter((_, i) => [0, 1, 12, 13, 24].includes(i));
    expect(
      selectDailyRounds('2026-09-27', five, { recentSources: new Set(five.map(photoSourceKey)) }),
    ).toHaveLength(5);
  });
});
