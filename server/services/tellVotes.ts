import fs from 'node:fs/promises';
import type { Clue } from '../../shared/types';
import { atomicJson } from '../lib/atomicJson';

// Crowdsourced "what gave it away?" taps. After a round, players can tap the spot on an AI image
// that tipped them off. When enough different players tap the same place, that spot becomes a
// clue every later player sees — the crowd finds tells the pixel diff can't (garbled text, odd hands).

interface Vote {
  /** Hashed voter key — one vote per voter per pair; a new tap replaces the old one. */
  v: string;
  x: number;
  y: number;
  t: number;
}

/** Distinct voters needed before a spot is shown to everyone. */
export const CROWD_MIN_VOTES = 3;
/** Taps within this distance (fraction of image width) count as the same spot. */
const RADIUS = 0.08;
const MAX_VOTES_PER_PAIR = 200;
const MAX_CROWD_CLUES = 2;

export function clusterVotes(votes: { x: number; y: number }[], min = CROWD_MIN_VOTES): Clue[] {
  let left = [...votes];
  const clues: Clue[] = [];
  while (clues.length < MAX_CROWD_CLUES && left.length >= min) {
    // Densest tap: the one with the most other taps nearby.
    const near = (p: { x: number; y: number }) =>
      left.filter((q) => Math.hypot(q.x - p.x, q.y - p.y) <= RADIUS);
    let best = near(left[0]);
    for (const p of left.slice(1)) {
      const n = near(p);
      if (n.length > best.length) best = n;
    }
    if (best.length < min) break;
    const x = best.reduce((s, p) => s + p.x, 0) / best.length;
    const y = best.reduce((s, p) => s + p.y, 0) / best.length;
    const spread = Math.max(...best.map((p) => Math.hypot(p.x - x, p.y - y)));
    clues.push({
      x,
      y,
      r: Math.min(0.15, Math.max(0.06, spread * 1.4)),
      strength: Math.min(1, best.length / (min * 2)),
      label: `${best.length} players spotted this`,
    });
    left = left.filter((p) => !best.includes(p));
  }
  return clues;
}

/** Crowd clues first; diff clues that sit on the same spot are dropped. At most 3 in total. */
export function mergeClues(crowd: Clue[], diff: Clue[] = []): Clue[] {
  const rest = diff.filter(
    (d) => !crowd.some((c) => Math.hypot(c.x - d.x, c.y - d.y) < Math.max(c.r, d.r)),
  );
  return [...crowd, ...rest].slice(0, 3);
}

export class TellVoteStore {
  private votes: Record<string, Vote[]> = {};
  private cache = new Map<string, Clue[]>();
  constructor(
    private file: string,
    private now = () => Date.now(),
  ) {}

  async initialize() {
    try {
      const parsed = JSON.parse(await fs.readFile(this.file, 'utf8'));
      if (parsed?.version !== 1 || typeof parsed.votes !== 'object' || Array.isArray(parsed.votes))
        throw new Error('Invalid tell vote file');
      const next: Record<string, Vote[]> = {};
      for (const [id, list] of Object.entries(parsed.votes))
        if (Array.isArray(list))
          Object.defineProperty(next, id, {
            value: list.filter((v: Vote) => typeof v?.v === 'string' && inUnit(v.x) && inUnit(v.y)),
            enumerable: true,
          });
      this.votes = next;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  /** Records a tap and returns how many other players tapped near it. */
  async add(pairId: string, voter: string, x: number, y: number): Promise<{ agreed: number }> {
    const list = (Object.hasOwn(this.votes, pairId) ? this.votes[pairId] : []).filter(
      (v) => v.v !== voter,
    );
    list.push({ v: voter, x, y, t: this.now() });
    const next = { ...this.votes };
    Object.defineProperty(next, pairId, {
      value: list.slice(-MAX_VOTES_PER_PAIR),
      enumerable: true,
      writable: true,
    });
    await atomicJson(this.file, { version: 1, votes: next });
    this.votes = next;
    this.cache.delete(pairId);
    return {
      agreed: list.filter((v) => v.v !== voter && Math.hypot(v.x - x, v.y - y) <= RADIUS).length,
    };
  }

  clues(pairId: string): Clue[] {
    if (!Object.hasOwn(this.votes, pairId)) return [];
    let clues = this.cache.get(pairId);
    if (!clues) {
      clues = clusterVotes(this.votes[pairId]);
      this.cache.set(pairId, clues);
    }
    return clues;
  }
}

export const inUnit = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
