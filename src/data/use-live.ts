import { useEffect, useMemo } from 'react';
import type { Plan } from '../engine/types';
import { listen } from './server';
import { store } from './use-store';

const SOCKETS = 8;
const POLL = 20_000;

/** Keeps these plans up to date with the server while a screen shows them. */
export function useLive(plans: Plan[]): void {
  const live = plans
    .filter((p) => p.shared && p.state !== 'kept' && p.state !== 'expired')
    .slice(0, SOCKETS)
    .map((p) => `${p.id} ${p.shared?.code} ${p.shared?.token}`)
    .join('\n');
  const list = useMemo(() => (live ? live.split('\n').map((l) => l.split(' ')) : []), [live]);
  useEffect(() => {
    const stops = list.map(([id, code, token]) => {
      let poll: ReturnType<typeof setInterval> | undefined;
      const calm = () => {
        clearInterval(poll);
        poll = undefined;
      };
      const stop = listen(code, token, {
        answer: (answer) => {
          calm();
          store.hear(id, answer);
        },
        skew: (ms) => store.setSkew(ms),
        gone: () => void store.refresh(id),
        down: () => {
          if (poll) return;
          void store.refresh(id);
          poll = setInterval(() => void store.refresh(id), POLL);
        },
      });
      return () => {
        calm();
        stop();
      };
    });
    return () => stops.forEach((s) => s());
  }, [list]);
}
