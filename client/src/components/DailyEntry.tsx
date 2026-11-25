import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DailyAttempt } from '@shared/daily';
import { startDaily } from '../lib/api';
import { dailyPlayer, saveDailyResult } from '../lib/dailyProgress';

export default function DailyEntry() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DailyAttempt | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      void startDaily(dailyPlayer().id)
        .then((value) => {
          if (active) {
            setSummary(value);
            setError(false);
            saveDailyResult(value);
          }
        })
        .catch(() => {
          if (active) {
            setSummary(null);
            setError(true);
          }
        });
    };
    refresh();
    window.addEventListener('focus', refresh);
    const timer = window.setInterval(refresh, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const label = summary?.completed
    ? `View today's result · ${summary.correctCount}/5`
    : summary?.answers.length
      ? `Continue · Photo ${summary.answers.length + 1} of 5`
      : 'Play today’s five';
  return (
    <div className="daily-entry">
      <div className="daily-entry-top">
        <strong>Daily Five</strong>
        <span>{summary ? summary.date : 'A NEW CHALLENGE DAILY'}</span>
      </div>
      <p>
        {summary?.completed
          ? 'Today’s challenge is complete on this browser. A new one arrives at midnight UTC.'
          : 'Five photos. Decide which are real and which are AI.'}
      </p>
      <button className="btn-primary" onClick={() => navigate('/daily')}>
        {error ? 'Retry daily challenge' : label}
      </button>
      <span role={error ? 'status' : undefined}>
        {error
          ? 'Could not connect to the daily game. Open it to retry.'
          : 'No time limit. No account needed.'}
      </span>
    </div>
  );
}
