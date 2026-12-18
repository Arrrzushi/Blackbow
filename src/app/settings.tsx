import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { store, useBook } from '../data/use-store';
import { LineButton, RibbonButton, Toggle } from '../ui/controls';
import { Screen } from '../ui/screen';
import { Sheet } from '../ui/sheet';
import { T } from '../ui/text';

export default function Settings() {
  const { settings, plans, people } = useBook();
  const [sure, setSure] = useState(false);
  const samples = plans.some((p) => p.sample) || people.some((p) => p.sample);
  return (
    <Screen title="Settings">
      <View>
        {Platform.OS === 'web' ? null : (
          <Toggle label="Feel the ribbon" detail="Small taps that get closer together as you pull" on={settings.haptics} onChange={(haptics) => store.changeSettings({ haptics })} />
        )}
        <Toggle label="Less movement" detail="Ribbons go straight to where they end up. Follows your system setting too" on={settings.calm} onChange={(calm) => store.changeSettings({ calm })} />
      </View>
      <View style={styles.group}>
        <T as="head">What this version can’t do</T>
        <T>There is no server behind it. Plans, names and pulls stay on this phone, and a pull on one phone does not show up on another.</T>
        <T>An invite link carries a copy of the plan. To tie it for real, pass one phone round the group. Everyone gets a private turn.</T>
      </View>
      <View style={styles.group}>
        <T as="head">Privacy</T>
        <LineButton label="How who-pulled stays private" onPress={() => router.push('/privacy')} />
      </View>
      <View style={styles.group}>
        <T as="head">Sample plans</T>
        <T>Six made-up plans with made-up friends, for trying every state.</T>
        {samples ? <LineButton label="Clear the samples" onPress={() => store.clearSamples()} /> : <LineButton label="Put samples on the table" onPress={() => store.loadSamples()} />}
      </View>
      <View style={styles.group}>
        <T as="head">Start over</T>
        <LineButton label="Delete everything on this phone" onPress={() => setSure(true)} />
      </View>
      <T as="small" tone="soft">
        Set in Sansita Swashed by Omnibus-Type and Atkinson Hyperlegible Next by the Braille Institute, both under the SIL Open Font License.
      </T>
      <Sheet open={sure} title="Delete everything?" onClose={() => setSure(false)}>
        <T>Every plan, name and kept bow goes. There is no copy anywhere else.</T>
        <RibbonButton
          label="Delete everything"
          onPress={async () => {
            setSure(false);
            await store.wipe();
            router.dismissTo('/');
          }}
        />
        <LineButton label="Keep it all" onPress={() => setSure(false)} />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({ group: { gap: 8, paddingTop: 10 } });
