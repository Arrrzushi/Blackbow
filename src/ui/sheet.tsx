import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './controls';
import { T } from './text';
import { COLUMN, GUTTER, WIDE } from './theme';

export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE;
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.wrap, wide && { justifyContent: 'center' }]}>
        <Pressable style={styles.shade} onPress={onClose} accessibilityLabel="Close" accessibilityRole="button" />
        <View style={[styles.sheet, wide && styles.card]} accessibilityViewIsModal>
          <View style={styles.head}>
            <T as="head" style={{ flex: 1 }}>
              {title}
            </T>
            <IconButton icon="close" label="Close" onPress={onClose} style={{ marginRight: -10 }} />
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: inset.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(30, 10, 45, 0.42)' },
  sheet: { width: '100%', maxWidth: COLUMN, maxHeight: '86%', backgroundColor: '#FFFFFF', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  card: { borderRadius: 6, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: GUTTER, paddingRight: GUTTER, paddingTop: 16, paddingBottom: 10, gap: 12 },
});
