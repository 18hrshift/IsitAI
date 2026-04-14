import { useState, useRef, useCallback, useEffect } from 'react';
import { TIMER_DURATION_MS } from '../lib/constants';

interface UseTimerReturn {
  timeRemaining: number;
  isRunning: boolean;
  progress: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

export function useTimer(duration: number = TIMER_DURATION_MS): UseTimerReturn {
  const [timeRemaining, setTimeRemaining] = useState(duration);
  const [isRunning, setIsRunning] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clear = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const start = useCallback(() => {
    clear();
    setIsRunning(true);
    intervalRef.current = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 100) {
          clear();
          setIsRunning(false);
          return 0;
        }
        return prev - 100;
      });
    }, 100);
  }, [clear]);

  const pause = useCallback(() => {
    clear();
    setIsRunning(false);
  }, [clear]);

  const reset = useCallback(() => {
    clear();
    setTimeRemaining(duration);
    setIsRunning(false);
  }, [clear, duration]);

  useEffect(() => clear, [clear]);

  const progress = timeRemaining / duration;

  return { timeRemaining, isRunning, progress, start, pause, reset };
}
