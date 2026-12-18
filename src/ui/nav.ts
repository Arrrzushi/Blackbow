import { router } from 'expo-router';

/** Back, or home when a link dropped someone straight into the middle. */
export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}
