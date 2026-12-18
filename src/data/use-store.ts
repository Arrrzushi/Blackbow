import { useSyncExternalStore } from 'react';
import type { Plan } from '../engine/types';
import { deviceRepository } from './repository';
import { createStore, type State } from './store';

export const store = createStore(deviceRepository);

export function useBook(): State {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

export function usePlan(id: string | undefined): Plan | undefined {
  return useBook().plans.find((p) => p.id === id);
}
