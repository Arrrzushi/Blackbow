import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { store, useBook } from '../data/use-store';

export type Feel = 'tick' | 'catch' | 'snap' | 'refuse';

export function feel(kind: Feel) {
  if (Platform.OS === 'web' || !store.get().settings.haptics) return;
  const done =
    kind === 'tick'
      ? Haptics.selectionAsync()
      : kind === 'catch'
        ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
        : kind === 'snap'
          ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)
          : Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  done.catch(() => undefined);
}

/** True when the phone or the app asks for less movement. */
export function useCalm(): boolean {
  const system = useReducedMotion();
  const { settings } = useBook();
  return system || settings.calm;
}
