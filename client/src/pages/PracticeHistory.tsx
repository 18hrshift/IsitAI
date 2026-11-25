import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import SiteHeader from '../components/SiteHeader';
import {
  HISTORY_LIMIT,
  clearPracticeHistory,
  deletePracticeRun,
  practiceSettings,
  practiceTrends,
  readPracticeHistory,
} from '../lib/practiceHistory';

export default function PracticeHistory() {
  const [history, setHistory] = useState(readPracticeHistory);
  const [error, setError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [filter, setFilter] = useState('all');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    const refresh = () => setHistory(readPracticeHistory());
    window.addEventListener('storage', refresh);
    window.addEventListener('practice-history-changed', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('practice-history-changed', refresh);
    };
  }, []);
  const groups = practiceTrends(history.runs);
  const selectedFilter = groups.some((group) => group.key === filter) ? filter : 'all';
  const runs = history.runs.filter(
    (run) => selectedFilter === 'all' || practiceSettings(run.replayUrl)!.key === selectedFilter,
  );
  return (
    <div>
      <SiteHeader playing />
      <main className="practice-history">
        <h1 ref={heading} tabIndex={-1}>
          Your practice history
        </h1>
        <p>
          Your latest {HISTORY_LIMIT} finished runs stay in this browser. No account or upload.
          Photos and comparison notes aren’t stored in history. Clearing browser data removes these
          records.
        </p>
        {!history.available && (
          <p role="alert">Browser storage is unavailable. History can’t be read or saved here.</p>
        )}
        {error && <p role="alert">{error}</p>}
        {!history.runs.length ? (
          <section>
            <h2>No saved runs yet</h2>
            <p>Finish a practice run with at least one answered round to start your history.</p>
            <Link className="game-action" to="/">
              Choose a practice game
            </Link>
          </section>
        ) : (
          <>
            <section aria-labelledby="history-trends">
              <h2 id="history-trends">Progress by settings</h2>
              <p>
                Accuracy is the share of rounds completed correctly; grid modes require a perfect
                board. Each group compares the same selected mode, difficulty, subject, board size,
                and run type. Small collections may repeat photos or fall back to another
                difficulty.
              </p>
              <div className="history-trends">
                {groups.map((group) => (
                  <article key={group.key}>
                    <h3>{group.label}</h3>
                    <p>
                      <strong>{group.recent}%</strong> round accuracy across the latest{' '}
                      {Math.min(5, group.count)} runs.
                    </p>
                    <p>
                      {group.change === null
                        ? `${10 - group.count} more matching ${10 - group.count === 1 ? 'run' : 'runs'} needed to compare two groups of five.`
                        : `${group.change > 0 ? '+' : ''}${group.change} percentage points versus the previous five runs.`}
                    </p>
                  </article>
                ))}
              </div>
            </section>
            <section aria-labelledby="history-runs">
              <h2 id="history-runs">Recent runs</h2>
              <label>
                Filter by settings{' '}
                <select value={selectedFilter} onChange={(event) => setFilter(event.target.value)}>
                  <option value="all">All settings</option>
                  {groups.map((group) => (
                    <option key={group.key} value={group.key}>
                      {group.label}
                    </option>
                  ))}
                </select>
              </label>
              <ol className="history-runs">
                {runs.map((run) => (
                  <li key={run.id}>
                    <h3>{practiceSettings(run.replayUrl)!.label}</h3>
                    <time dateTime={run.finishedAt}>
                      {new Date(run.finishedAt).toLocaleString()}
                    </time>
                    <p>
                      {run.score.totalScore} points · {run.score.accuracy}% round accuracy ·{' '}
                      {run.score.correctCount}/{run.score.totalRounds} correct · Best streak{' '}
                      {run.score.bestStreak}
                    </p>
                    <div className="history-actions">
                      <Link className="game-action" to={run.replayUrl}>
                        Practice again
                      </Link>
                      <button
                        className="game-action"
                        onClick={() => {
                          setError('');
                          if (!deletePracticeRun(run.id))
                            setError(
                              'Could not delete this run. Browser storage may be unavailable.',
                            );
                        }}
                      >
                        Delete run
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
            <div className="history-actions">
              {confirmClear ? (
                <>
                  <p>Delete all practice history in this browser? Daily Five history will stay.</p>
                  <button
                    className="game-action"
                    onClick={() => {
                      setError('');
                      if (clearPracticeHistory()) setConfirmClear(false);
                      else setError('Could not clear history. Browser storage may be unavailable.');
                    }}
                  >
                    Delete all practice history
                  </button>
                  <button className="game-action" onClick={() => setConfirmClear(false)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button className="game-action" onClick={() => setConfirmClear(true)}>
                  Clear practice history
                </button>
              )}
            </div>
          </>
        )}
        <style>{`
      .practice-history { max-width: 960px; margin: 32px auto; padding: 0 20px 48px; display: grid; gap: 24px; }
      .practice-history h1 { font-size: clamp(28px, 5vw, 44px); }
      .practice-history p { line-height: 1.6; margin-block: 12px; }
      .practice-history select { max-width: 100%; padding: 10px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); }
      .history-trends { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 16px; }
      .history-trends article, .history-runs li { padding: 20px; border: 1px solid var(--line); overflow-wrap: anywhere; }
      .history-runs { list-style: none; display: grid; gap: 16px; margin-top: 20px; }
      .history-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
      .practice-history time { display: block; margin-top: 8px; color: var(--ink-3); }
    `}</style>
      </main>
    </div>
  );
}
