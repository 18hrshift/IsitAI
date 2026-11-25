import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import type { PracticeRound } from '../shared/practice';
import type { DailyAttempt } from '../shared/daily';
import type { ReviewPage } from '../shared/reviews';
import type { SubjectAvailability } from '../shared/subjects';
import type { DatasetHealth } from '../shared/datasetHealth';
import type { FriendAttempt } from '../shared/challenge';

async function main() {
  const root = process.cwd();
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'spotslop-smoke-'));
  const token = randomUUID() + randomUUID();
  let child: ChildProcess | undefined;
  let logs = '';
  const port = await new Promise<number>((resolve) => {
    const probe = net.createServer().listen(0, '127.0.0.1', () => {
      const value = (probe.address() as net.AddressInfo).port;
      probe.close(() => resolve(value));
    });
  });
  const base = `http://127.0.0.1:${port}`;
  const stop = async () => {
    if (!child || child.exitCode !== null) return;
    const stopped = new Promise<void>((resolve) => child!.once('exit', () => resolve()));
    child.kill();
    await stopped;
  };
  const start = async () => {
    logs = '';
    const require = createRequire(path.join(root, 'package.json'));
    child = spawn(
      process.execPath,
      ['--import', pathToFileURL(require.resolve('tsx')).href, path.join(root, 'server/index.ts')],
      {
        cwd: directory,
        windowsHide: true,
        env: {
          ...process.env,
          PORT: String(port),
          NODE_ENV: 'production',
          PUBLIC_SITE_URL: base,
          USE_STATIC_FALLBACK: 'true',
          ADMIN_TOKEN: token,
          DAILY_DATA_DIR: path.join(directory, 'server/data/dataset/daily'),
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    child.stdout?.on('data', (data) => {
      logs += data;
    });
    child.stderr?.on('data', (data) => {
      logs += data;
    });
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error(`Preview exited: ${logs}`);
      try {
        if ((await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(500) })).ok) return;
      } catch {
        /* startup */
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Preview failed to start: ${logs}`);
  };
  const post = async <T>(url: string, body: unknown): Promise<T> => {
    const response = await fetch(base + url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, `${url}: ${await response.clone().text()}`);
    return response.json() as Promise<T>;
  };
  try {
    await fs.cp(path.join(root, 'server/assets/demo'), path.join(directory, 'server/assets/demo'), {
      recursive: true,
    });
    await fs.cp(path.join(root, 'dist/client'), path.join(directory, 'dist/client'), {
      recursive: true,
    });
    await fs.mkdir(path.join(directory, 'server/data/dataset'), { recursive: true });
    // Simulate a clean checkout: the tracked manifest exists, ignored full-size photos do not.
    await fs.copyFile(
      path.join(root, 'server/data/dataset/manifest.json'),
      path.join(directory, 'server/data/dataset/manifest.json'),
    );
    await start();
    assert.match(await (await fetch(`${base}/daily`)).text(), /<div id="root"><\/div>/);
    assert.equal((await fetch(`${base}/api/admin/status`)).status, 401);
    assert.equal(
      (await fetch(`${base}/api/admin/status`, { headers: { Authorization: `Bearer ${token}` } }))
        .status,
      200,
    );
    assert.equal((await fetch(`${base}/api/images/local/manifest.json`)).status, 400);
    assert.equal(
      (await fetch(`${base}/api/images/proxy?url=http://127.0.0.1/private`)).status,
      400,
    );
    assert.equal((await fetch(`${base}/api/images/pair`)).status, 404);
    const subjects = (await (
      await fetch(`${base}/api/images/subjects`)
    ).json()) as SubjectAvailability[];
    assert.equal(subjects.length, 16);
    const subject = subjects.find((s) => s.sources > 0)!;
    assert.ok(subject);
    const focused = await post<{ sessionId: string }>('/api/session/start', {
      mode: 'single-guess',
    });
    const focusedRound = await post<PracticeRound>(`/api/session/${focused.sessionId}/round`, {
      category: subject.category,
    });
    assert.equal(focusedRound.images.length, 1);
    assert.equal(focusedRound.images[0].isAi, undefined);
    console.log('PASS focused practice: available subject counts and hidden-answer round creation');
    const adminHeaders = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
    assert.equal((await fetch(`${base}/api/admin/dataset-health`)).status, 401);
    const health = (await (
      await fetch(`${base}/api/admin/dataset-health`, { headers: adminHeaders })
    ).json()) as DatasetHealth;
    assert.equal(health.subjects.length, 16);
    for (const item of health.subjects)
      assert.equal(item.sources, subjects.find((s) => s.category === item.category)?.sources);
    const queue = (await (
      await fetch(
        `${base}/api/admin/reviews?category=${subject.category}&eligibility=playable&notes=missing`,
        { headers: adminHeaders },
      )
    ).json()) as ReviewPage;
    assert.ok(
      queue.items.every(
        (item) =>
          item.playable && item.pair.category === subject.category && !item.review?.details.length,
      ),
    );
    assert.equal(
      queue.total,
      health.subjects.find((s) => s.category === subject.category)?.missingNotesPlayable,
    );
    assert.equal(
      (await fetch(`${base}/api/admin/reviews?category=unknown`, { headers: adminHeaders })).status,
      400,
    );
    console.log(
      'PASS dataset health: authenticated report matches gameplay counts and filtered review queues',
    );
    assert.equal((await fetch(`${base}/api/admin/reviews`)).status, 401);
    const collection = (await (
      await fetch(`${base}/api/admin/reviews`, { headers: adminHeaders })
    ).json()) as ReviewPage;
    assert.ok(collection.items.length > 0 && collection.items.length <= 24);
    const reviewedId = collection.items[0].pair.id;
    const reviewEndpoint = `${base}/api/admin/reviews/${encodeURIComponent(reviewedId)}`;
    const reviewBody = JSON.stringify({
      revision: 0,
      review: {
        status: 'pending',
        title: 'Smoke review',
        details: ['Compare the pair.'],
        difficulty: 'hard',
      },
    });
    assert.equal(
      (
        await fetch(reviewEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: reviewBody,
        })
      ).status,
      401,
    );
    assert.equal(
      (await fetch(reviewEndpoint, { method: 'POST', headers: adminHeaders, body: reviewBody }))
        .status,
      200,
    );
    assert.equal(
      (await fetch(reviewEndpoint, { method: 'POST', headers: adminHeaders, body: reviewBody }))
        .status,
      409,
    );
    assert.equal(
      (
        await fetch(reviewEndpoint, {
          method: 'POST',
          headers: adminHeaders,
          body: JSON.stringify({ revision: 1, review: { status: 'invalid', details: [] } }),
        })
      ).status,
      400,
    );
    for (const mode of [
      'single-guess',
      'side-by-side',
      'side-by-side-mixed',
      'grid-hunt',
      'grid-puzzle',
      'minesweeper',
    ]) {
      const { sessionId } = await post<{ sessionId: string }>('/api/session/start', { mode });
      const endpoint = `/api/session/${sessionId}/round`;
      let round = await post<PracticeRound>(endpoint, { size: 3 });
      assert.ok(round.images.every((i) => i.isAi === undefined && i.adjacentAi === undefined));
      assert.equal(round.misses, undefined);
      for (const image of round.images) {
        const response = await fetch(base + image.url);
        assert.equal(response.status, 200);
        assert.match(response.headers.get('content-type') ?? '', /^image\//);
        assert.ok((await response.arrayBuffer()).byteLength > 1000);
      }
      const answerUrl = `${endpoint}/${round.id}/answer`;
      if (mode === 'minesweeper') {
        for (const image of round.images) {
          round = await post<PracticeRound>(answerUrl, { cellId: image.id, flaggedIds: [] });
          if (round.completed) break;
        }
      } else {
        round = await post<PracticeRound>(
          answerUrl,
          mode === 'single-guess' ? { guessedAi: true } : { selectedIds: [round.images[0].id] },
        );
      }
      assert.equal(round.completed, true);
      assert.equal(round.score.totalRounds, 1);
      assert.ok(round.images.every((i) => typeof i.isAi === 'boolean'));
      assert.deepEqual(await post(answerUrl, { correct: true, won: true }), round);
      const next = await post<PracticeRound>(endpoint, { afterRoundId: round.id, size: 3 });
      // Comparisons remain usable after advancing, independent of opaque round image IDs.
      for (const miss of round.misses ?? []) {
        assert.notEqual(miss.guessedAi, miss.isAi);
        for (const url of [miss.realImageUrl, miss.aiImageUrl]) {
          const image = await fetch(base + url);
          assert.equal(image.status, 200);
          assert.match(image.headers.get('content-type') ?? '', /^image\//);
          assert.ok((await image.arrayBuffer()).byteLength > 1000);
        }
      }
      assert.equal(next.roundNumber, 2);
      assert.equal(
        (await post<PracticeRound>(endpoint, { afterRoundId: round.id, size: 3 })).id,
        next.id,
      );
      console.log(
        `PASS ${mode}: images, hidden answers, scoring, retry, next round, missed-photo comparisons`,
      );
    }
    const playerId = randomUUID();
    let daily = await post<DailyAttempt>('/api/daily/start', { playerId });
    for (let index = 0; index < 5; index++) {
      daily = await post<DailyAttempt>(`/api/daily/attempt/${daily.attemptId}/answer`, {
        index,
        guessedAi: true,
      });
    }
    assert.equal(daily.completed, true);
    assert.match(
      await (await fetch(`${base}/daily/${daily.date}?score=${daily.correctCount}`)).text(),
      /<div id="root"><\/div>/,
    );
    const sharedDaily = await post<DailyAttempt>('/api/daily/start', {
      playerId: randomUUID(),
      date: daily.date,
    });
    assert.equal(sharedDaily.date, daily.date);
    assert.equal(sharedDaily.current?.index, 0);
    assert.notEqual(sharedDaily.attemptId, daily.attemptId);
    const dailyInvite = await post<{ challengeId: string }>('/api/challenges/new', {
      playerId,
      requestId: randomUUID(),
      dailyAttemptId: daily.attemptId,
    });
    const dailyHost = await post<FriendAttempt>(
      `/api/challenges/${dailyInvite.challengeId}/start`,
      { playerId },
    );
    assert.equal(dailyHost.correctCount, daily.correctCount);
    assert.deepEqual(
      dailyHost.challengerResults,
      daily.answers.map((answer) => answer.correct),
    );
    const freshInvite = await post<{ challengeId: string }>('/api/challenges/new', {
      playerId,
      requestId: randomUUID(),
    });
    const challengePath = `/api/challenges/${freshInvite.challengeId}`;
    let hostRun = await post<FriendAttempt>(`${challengePath}/start`, { playerId });
    const hostImage = Buffer.from(
      await (await fetch(base + hostRun.current!.imageUrl)).arrayBuffer(),
    );
    for (let index = 0; index < 5; index++)
      hostRun = await post<FriendAttempt>(`${challengePath}/attempt/${hostRun.attemptId}/answer`, {
        index,
        guessedAi: true,
      });
    const friendId = randomUUID();
    let friendRun = await post<FriendAttempt>(`${challengePath}/start`, { playerId: friendId });
    assert.equal(friendRun.challengerResults, undefined);
    assert.equal(friendRun.answers.length, 0);
    assert.equal(
      (
        await fetch(`${base}${challengePath}/attempt/${friendRun.attemptId}/share`, {
          method: 'POST',
        })
      ).status,
      409,
    );
    const friendImage = Buffer.from(
      await (await fetch(base + friendRun.current!.imageUrl)).arrayBuffer(),
    );
    assert.ok(friendImage.equals(hostImage));
    assert.equal(
      (await fetch(`${base}${challengePath}/attempt/${friendRun.attemptId}/review/0/real`)).status,
      403,
    );
    for (let index = 0; index < 5; index++)
      friendRun = await post<FriendAttempt>(
        `${challengePath}/attempt/${friendRun.attemptId}/answer`,
        { index, guessedAi: false },
      );
    assert.deepEqual(
      friendRun.challengerResults,
      hostRun.answers.map((answer) => answer.correct),
    );
    assert.equal((await fetch(base + friendRun.answers[0].realImageUrl)).status, 200);
    const resultLink = await post<{ resultId: string }>(
      `${challengePath}/attempt/${friendRun.attemptId}/share`,
      { score: 999 },
    );
    const publicResultPath = `${challengePath}/results/${resultLink.resultId}`;
    const publicResult = await (await fetch(base + publicResultPath)).json();
    const inviteHtml = await (await fetch(`${base}/challenge/${freshInvite.challengeId}`)).text();
    assert.ok(inviteHtml.includes(`content="${base}/api/share/challenge.png"`));
    const resultPagePath = `/challenge/${freshInvite.challengeId}/result/${resultLink.resultId}`;
    const resultHtml = await (await fetch(base + resultPagePath)).text();
    assert.ok(
      resultHtml.includes(
        `Challenger: ${hostRun.correctCount}/5. Friend: ${friendRun.correctCount}/5.`,
      ),
    );
    assert.ok(resultHtml.includes(`content="${base}${publicResultPath}/card.png"`));
    assert.ok(!resultHtml.includes(friendRun.attemptId));
    assert.ok(!resultHtml.includes('guessedAi'));
    for (const [file, width, height] of [
      ['card.png', 1200, 630],
      ['download.png', 1080, 1080],
    ] as const) {
      const response = await fetch(`${base}${publicResultPath}/${file}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'image/png');
      assert.equal(response.headers.get('cache-control'), 'no-store');
      const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
      assert.equal(metadata.width, width);
      assert.equal(metadata.height, height);
    }
    assert.equal(
      (await fetch(`${base}${challengePath}/results/${friendRun.attemptId}/card.png`)).status,
      404,
    );
    assert.deepEqual(
      publicResult.friendResults,
      friendRun.answers.map((answer) => answer.correct),
    );
    assert.deepEqual(
      publicResult.challengerResults,
      hostRun.answers.map((answer) => answer.correct),
    );
    assert.deepEqual(Object.keys(publicResult).sort(), [
      'challengeId',
      'challengerResults',
      'expiresAt',
      'friendResults',
      'resultId',
    ]);
    assert.notEqual(resultLink.resultId, friendRun.attemptId);
    assert.equal(
      (await fetch(`${base}${challengePath}/attempt/${resultLink.resultId}/review/0/real`)).status,
      404,
    );
    assert.equal(
      (await fetch(`${base}${challengePath}/results/${friendRun.attemptId}`)).status,
      404,
    );
    const interrupted = await post<{ sessionId: string }>('/api/session/start', {
      mode: 'single-guess',
    });
    await stop();
    await start();
    assert.deepEqual(await (await fetch(base + publicResultPath)).json(), publicResult);
    assert.equal(await (await fetch(base + resultPagePath)).text(), resultHtml);
    assert.equal((await fetch(`${base}${publicResultPath}/download.png`)).status, 200);
    console.log(
      'PASS social sharing: server-rendered metadata, spoiler-free previews, PNG downloads, private-token rejection, restart recovery',
    );
    console.log(
      'PASS result replies: completed-only sharing, private-token separation, score-only public data, persisted public link',
    );
    assert.deepEqual(
      await post<FriendAttempt>(`${challengePath}/start`, { playerId: friendId }),
      friendRun,
    );
    console.log(
      'PASS friend challenges: fresh and daily invitations, identical photos, gated results and review, persistent comparison after restart',
    );
    const savedReviews = (await (
      await fetch(`${base}/api/admin/reviews?status=pending`, { headers: adminHeaders })
    ).json()) as ReviewPage;
    assert.equal(
      savedReviews.items.find((entry) => entry.pair.id === reviewedId)?.review?.title,
      'Smoke review',
    );
    console.log(
      'PASS editorial review: authenticated editing, validation, stale-edit conflict, persistence across restart',
    );
    const expired = await fetch(`${base}/api/session/${interrupted.sessionId}/round`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    assert.equal(expired.status, 404);
    assert.equal((await expired.json()).code, 'SESSION_EXPIRED');
    const resumed = await post<DailyAttempt>('/api/daily/start', { playerId });
    assert.equal(resumed.completed, true);
    assert.equal(resumed.correctCount, daily.correctCount);
    assert.equal(resumed.attemptId, daily.attemptId);
    console.log('PASS Daily Five: complete run survives server restart on persistent storage');
    console.log(
      'PASS interrupted practice: restart returns a recoverable session-expired response',
    );
    console.log(
      'PASS fresh-checkout startup, production SPA, admin authentication, restricted images',
    );
  } finally {
    await stop();
    // Only remove the temporary directory created by this smoke run.
    if (
      path.dirname(directory) === path.resolve(os.tmpdir()) &&
      path.basename(directory).startsWith('spotslop-smoke-')
    ) {
      await fs.rm(directory, { recursive: true, force: true });
    }
  }
}
main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
