import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { goBack } from './nav';
import { IconButton } from './controls';
import { useFrame } from './frame';
import { LooseEnd } from './loose-end';
import { T } from './text';
import { COLUMN, GUTTER } from './theme';

/** A plain reading screen with a back button and a title. */
export function Screen({ title, children, loose = false }: { title: string; children: ReactNode; /** Nothing to show here but a loose ribbon. */ loose?: boolean }) {
  const inset = useSafeAreaInsets();
  const { width, height, wide } = useFrame();
  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: inset.top + 8, paddingBottom: inset.bottom + 40 }} keyboardShouldPersistTaps="handled">
      <View style={styles.bar}><IconButton icon="back" label="Back" onPress={goBack} /></View>
      <View style={styles.body}>
        <T as="title">{title}</T>
        {children}
      </View>
      {loose ? (
        <View style={{ marginTop: 24 }}>
          <LooseEnd width={width} height={Math.round(Math.max(220, height - 430))} wide={wide} />
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { minHeight: 44, paddingHorizontal: GUTTER - 10, flexDirection: 'row' },
  body: { width: '100%', maxWidth: COLUMN + GUTTER * 2, alignSelf: 'center', paddingHorizontal: GUTTER, paddingTop: 6, gap: 18 },
});
