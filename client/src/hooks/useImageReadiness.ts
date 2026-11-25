import { useEffect, useState } from 'react';

export function useImageReadiness(urls: string[]) {
  const identity = urls.join('\n');
  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setFailed(false);
    const timeout = window.setTimeout(() => {
      if (!cancelled) setFailed(true);
    }, 15_000);
    const pending = identity
      ? identity.split('\n').map(
          (url) =>
            new Promise<void>((resolve, reject) => {
              const image = new Image();
              image.onload = () => resolve();
              image.onerror = () => reject(new Error('Image unavailable'));
              image.src = url;
            }),
        )
      : [];
    Promise.all(pending)
      .then(() => {
        if (!cancelled) {
          setReady(pending.length > 0);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [identity, attempt]);
  return { ready, failed, attempt, retry: () => setAttempt((n) => n + 1) };
}
