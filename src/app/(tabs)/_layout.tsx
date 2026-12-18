import { Redirect, Tabs } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBook } from '../../data/use-store';
import { Icon, type IconName } from '../../ui/icons';
import { T } from '../../ui/text';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Table', icon: 'pile' },
  kept: { label: 'Kept', icon: 'bow' },
  people: { label: 'People', icon: 'people' },
};

export default function TabsLayout() {
  const { me } = useBook();
  const inset = useSafeAreaInsets();
  if (!me) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{ headerShown: false, animation: 'none', sceneStyle: { backgroundColor: '#FFFFFF' } }}
      tabBar={({ state, navigation }) => (
        <View style={[styles.bar, { paddingBottom: Math.max(inset.bottom, 6) }]} accessibilityRole="tablist">
          {state.routes.map((route, i) => {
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
                style={styles.tab}
              >
                <View style={[styles.mark, on && styles.markOn]} />
                <Icon name={tab.icon} color={on ? '#000000' : '#5C5662'} />
                <T as="tiny" tone={on ? 'ink' : 'soft'} maxFontSizeMultiplier={1.4}>
                  {tab.label}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}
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
  mark: { position: 'absolute', top: 0, width: 34, height: 4 },
  markOn: { backgroundColor: '#000000' },
});
