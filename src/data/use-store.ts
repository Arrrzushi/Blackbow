import { useSyncExternalStore } from 'react';
import type { Plan } from '../engine/types';
import { deviceRepository } from './repository';
import { remote } from './server';
import { createStore, type Net, type State } from './store';

export const store = createStore(deviceRepository, Date.now, remote);

export function useBook(): State {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

const QUIET: Net = {};
/** What is going on between this plan and the server. */
export function useNet(id: string): Net {
  return useBook().net[id] ?? QUIET;
}

export function usePlan(id: string | undefined): Plan | undefined {
  return useBook().plans.find((p) => p.id === id);
}
