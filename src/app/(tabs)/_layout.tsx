import { Redirect, router, Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBook } from '../../data/use-store';
import { IconButton, SoundButton } from '../../ui/controls';
import { useFrame } from '../../ui/frame';
import { Icon, type IconName } from '../../ui/icons';
import { T } from '../../ui/text';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Table', icon: 'pile' },
  kept: { label: 'Kept', icon: 'bow' },
  people: { label: 'People', icon: 'people' },
};

/** Phones get a bar under the thumb. Laptops get their own along the top. */
export default function TabsLayout() {
  const { me } = useBook();
  const inset = useSafeAreaInsets();
  const { wide } = useFrame();
  if (!me) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'none', tabBarPosition: wide ? 'top' : 'bottom', sceneStyle: { backgroundColor: '#FFFFFF' } }}
      tabBar={({ state, navigation }) => {
        const tabs = state.routes.map((route, i) => {
          const tab = TABS[route.name];
          if (!tab) return null;
          const on = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              onPress={() => {
                const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) navigation.navigate(route.name);
              }}
              style={wide ? styles.topTab : styles.tab}
            >
              <View style={[styles.mark, wide && styles.topMark, on && styles.markOn]} />
              {wide ? null : <Icon name={tab.icon} color={on ? '#000000' : '#5C5662'} />}
              <T as={wide ? 'strong' : 'tiny'} tone={on ? 'ink' : 'soft'} maxFontSizeMultiplier={1.4}>
                {tab.label}
              </T>
            </Pressable>
          );
        });
        if (!wide) {
          return (
            <View style={[styles.bar, { paddingBottom: Math.max(inset.bottom, 6) }]} accessibilityRole="tablist">
              {tabs}
            </View>
          );
        }
        return (
          <View style={[styles.top, { paddingTop: inset.top + 14 }]}>
            <T as="head" accessibilityRole="text">
              Black Bow
            </T>
            <View style={styles.topTabs} accessibilityRole="tablist">
              {tabs}
            </View>
            <SoundButton />
            <IconButton icon="gear" label="Settings" onPress={() => router.push('/settings')} />
          </View>
        );
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Table' }} />
      <Tabs.Screen name="kept" options={{ title: 'Kept' }} />
      <Tabs.Screen name="people" options={{ title: 'People' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: '#FFFFFF' },
  tab: { flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 2 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 56, paddingBottom: 10, backgroundColor: '#FFFFFF' },
  topTabs: { flexDirection: 'row', gap: 4, marginLeft: 34, marginRight: 'auto' },
  topTab: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  mark: { position: 'absolute', top: 0, width: 34, height: 4 },
  topMark: { top: 'auto', bottom: 3, left: 14, right: 14, width: 'auto' },
  markOn: { backgroundColor: '#000000' },
});
