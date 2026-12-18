import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { goBack } from './nav';
import { IconButton } from './controls';
import { T } from './text';
import { GUTTER } from './theme';

/** A plain reading screen with a back button and a title. */
export function Screen({ title, children, back = true }: { title: string; children: ReactNode; back?: boolean }) {
  const inset = useSafeAreaInsets();
  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: inset.top + 8, paddingBottom: inset.bottom + 40 }} keyboardShouldPersistTaps="handled">
      <View style={styles.bar}>{back ? <IconButton icon="back" label="Back" onPress={goBack} /> : null}</View>
      <View style={styles.body}>
        <T as="title">{title}</T>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { minHeight: 44, paddingHorizontal: GUTTER - 10, flexDirection: 'row' },
  body: { paddingHorizontal: GUTTER, paddingTop: 6, gap: 18 },
});
