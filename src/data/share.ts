import * as Linking from 'expo-linking';
import { Platform, Share } from 'react-native';
import { encodeInvite } from '../engine/link';
import { formatWhenInline } from '../engine/time';
import type { Plan } from '../engine/types';

export function inviteUrl(plan: Plan): string {
  return Linking.createURL('/join', { queryParams: { d: encodeInvite(plan) } });
}

export type Shared = 'shared' | 'copied' | 'cancelled' | 'failed';

/** System share sheet. In a browser without one, the link goes on the clipboard. */
export async function sharePlan(plan: Plan, now: number): Promise<Shared> {
  const url = inviteUrl(plan);
  const message = `${plan.title}, ${formatWhenInline(plan.startsAt, plan.tz, now)}. Pull your end by ${formatWhenInline(plan.deadline, plan.tz, now)} if you are in.`;
  try {
    if (Platform.OS === 'web') {
      const nav = globalThis.navigator;
      if (typeof nav.share === 'function') {
        await nav.share({ title: plan.title, text: message, url });
        return 'shared';
      }
      await nav.clipboard.writeText(`${message}\n${url}`);
      return 'copied';
    }
    const result = await Share.share({ message: `${message}\n${url}` });
    return result.action === Share.dismissedAction ? 'cancelled' : 'shared';
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
