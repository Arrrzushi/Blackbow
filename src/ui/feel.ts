import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { store, useBook } from '../data/use-store';
import { play } from './sound';
import type { Sound } from './sounds';

export type Feel = 'tick' | 'catch' | 'snap' | 'untie' | 'paper' | 'refuse';

const SOUNDS: Record<Feel, Sound> = { tick: 'tick-1', catch: 'catch', snap: 'tie', untie: 'untie', paper: 'paper', refuse: 'refuse' };

/** Something happened to the ribbon: a small knock in the hand and a sound. tight is 0 to 1. */
export function feel(kind: Feel, tight = 0) {
  play(kind === 'tick' ? (tight > 0.7 ? 'tick-3' : tight > 0.4 ? 'tick-2' : 'tick-1') : SOUNDS[kind]);
  if (Platform.OS === 'web' || kind === 'paper' || !store.get().settings.haptics) return;
  const done =
    kind === 'tick'
      ? Haptics.selectionAsync()
      : kind === 'catch' || kind === 'untie'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : kind === 'snap'
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
          : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  done.catch(() => undefined);
}

/** The time tape clicks in the hand but stays quiet, since it moves a lot. */
export function click() {
  if (Platform.OS !== 'web' && store.get().settings.haptics) Haptics.selectionAsync().catch(() => undefined);
}

/** True when the phone or the app asks for less movement. */
export function useCalm(): boolean {
  const system = useReducedMotion();
  const { settings } = useBook();
  return system || settings.calm;
}
