import { router } from 'expo-router';
import { RibbonButton } from '../ui/controls';
import { Screen } from '../ui/screen';
import { T } from '../ui/text';

export default function NotFound() {
  return (
    <Screen title="Nothing wrapped here" loose>
      <T>That address doesn’t lead to a screen.</T>
      <RibbonButton label="Go to the table" onPress={() => router.replace('/')} />
    </Screen>
  );
}
