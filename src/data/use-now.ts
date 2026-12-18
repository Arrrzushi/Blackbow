import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { store } from './use-store';

/** The current time, refreshed every few seconds and whenever the app comes back. */
export function useNow(every = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => {
      store.settleAll();
      setNow(Date.now());
    };
    const timer = setInterval(tick, every);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') tick();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [every]);
  return now;
}
