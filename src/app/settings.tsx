import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SERVER } from '../data/server';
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
        <Toggle label="Sound" detail={Platform.OS === 'ios' ? 'Satin, paper and a small chime. The silent switch wins' : 'Satin, paper and a small chime when it ties'} on={settings.sound} onChange={(sound) => store.changeSettings({ sound })} />
        {Platform.OS === 'web' ? null : (
          <Toggle label="Feel the ribbon" detail="Small taps that get closer together as you pull" on={settings.haptics} onChange={(haptics) => store.changeSettings({ haptics })} />
        )}
        <Toggle label="Less movement" detail="Ribbons go straight to where they end up. Follows your system setting too" on={settings.calm} onChange={(calm) => store.changeSettings({ calm })} />
      </View>
      <View style={styles.group}>
        <T as="head">{store.online ? 'Plans between phones' : 'One phone at a time'}</T>
        {store.online ? (
          <>
            <T>Handing out the ends puts that plan on the server at {SERVER.replace(/^https?:\/\//, '')}, so friends can pull on their own phones. Everything else stays here.</T>
            <T>The server deletes every pull when a plan ties or its deadline passes. The plan itself goes two days after a deadline it missed, or a week after the day.</T>
          </>
        ) : (
          <>
            <T>This build has no server. Plans, names and pulls stay on this phone, and a pull here does not show up on another one.</T>
            <T>To tie a plan for real, pass one phone round the group. Everyone gets a private turn. To pull from your own phones, someone has to run the small free server that comes with the code.</T>
          </>
        )}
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
        <T>Every plan, name and kept bow on this phone goes, and there is no backup.</T>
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
