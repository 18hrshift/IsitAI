import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { clusterVotes, mergeClues, TellVoteStore } from './tellVotes';
import { PracticeService } from './practice';
import type { ImagePair } from '../../shared/types';

describe('crowd tells', () => {
  it('needs three nearby taps before circling a spot, and labels it with the count', () => {
    const near = [
      { x: 0.3, y: 0.3 },
      { x: 0.32, y: 0.31 },
    ];
    expect(clusterVotes([...near, { x: 0.8, y: 0.8 }])).toEqual([]);
    const [clue, ...rest] = clusterVotes([...near, { x: 0.29, y: 0.33 }, { x: 0.8, y: 0.8 }]);
    expect(rest).toEqual([]);
    expect(clue.x).toBeCloseTo(0.303, 2);
    expect(clue.label).toBe('3 players spotted this');
  });

  it('puts crowd clues first and drops diff clues on the same spot', () => {
    const crowd = [{ x: 0.5, y: 0.5, r: 0.08, strength: 1, label: '4 players spotted this' }];
    const diff = [
      { x: 0.52, y: 0.5, r: 0.1, strength: 1 },
      { x: 0.1, y: 0.1, r: 0.1, strength: 0.5 },
    ];
    expect(mergeClues(crowd, diff)).toEqual([crowd[0], diff[1]]);
  });

  it('keeps one vote per voter, persists, and only accepts AI images from finished rounds', async () => {
    const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), 'tells-')), 'votes.json');
    const tells = new TellVoteStore(file);
    const pair = (i: number): ImagePair => ({
      id: `pair-${i}`,
      realImageUrl: `/api/images/local/demo/${i}_real.webp`,
      aiImageUrl: `/api/images/local/demo/${i}_ai.webp`,
      category: 'nature',
      difficulty: 'hard',
      isAiActuallyGenerated: true,
    });
    const service = new PracticeService(
      { getRandomPairs: vi.fn(async (n: number) => Array.from({ length: n }, (_, i) => pair(i))) },
      undefined,
      undefined,
      undefined,
      tells,
    );
    const { sessionId } = service.start('grid-hunt');
    const round = await service.next(sessionId, { size: 3 });
    const ai = round.images.find((img) =>
      service.image(sessionId, round.id, img.id).includes('_ai'),
    )!;
    const tap = (voter: string, x = 0.4) =>
      service.markTell(sessionId, round.id, ai.id, voter, { x, y: 0.6 });

    await expect(tap('a')).rejects.toMatchObject({ status: 404 }); // round not finished
    const done = service.answer(sessionId, round.id, { selectedIds: [] });
    const aiView = done.images.find((img) => img.id === ai.id)!;
    expect(aiView.compare?.tellUrl).toBe(
      `/api/session/${sessionId}/round/${round.id}/tell/${ai.id}`,
    );
    expect(done.images.find((img) => !img.isAi)?.compare?.tellUrl).toBeUndefined();
    await expect(
      service.markTell(sessionId, round.id, ai.id, 'a', { x: 2, y: 0 }),
    ).rejects.toMatchObject({ status: 400 });

    expect(await tap('a', 0.9)).toEqual({ agreed: 0 });
    expect(await tap('a')).toEqual({ agreed: 0 }); // replaces a's first tap
    expect(await tap('b')).toEqual({ agreed: 1 });
    expect(await tap('c')).toEqual({ agreed: 2 });

    const reloaded = new TellVoteStore(file);
    await reloaded.initialize();
    const pairId = `pair-${service.image(sessionId, round.id, ai.id).match(/(\d+)_ai/)![1]}`;
    expect(reloaded.clues(pairId)).toMatchObject([
      { x: expect.closeTo(0.4), y: expect.closeTo(0.6), label: '3 players spotted this' },
    ]);
    // Next view of the round includes the crowd clue on that AI image.
    const again = service.answer(sessionId, round.id, { selectedIds: [] });
    expect(again.images.find((img) => img.id === ai.id)?.clues?.[0].label).toBe(
      '3 players spotted this',
    );
  });
});
