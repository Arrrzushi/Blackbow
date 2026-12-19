import { useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { INKS, printSheet, type Paper } from '../engine/paper';
import { Tag } from './tag';
import { GUTTER, WIDE } from './theme';

export interface Frame {
  width: number;
  height: number;
  fontScale: number;
  wide: boolean;
  /** On wide screens, where the hanging tag starts and how wide it is. */
  tag: { left: number; width: number };
}

export function useFrame(tagWidth = 460): Frame {
  const { width, height, fontScale } = useWindowDimensions();
  const w = Math.min(tagWidth, width * 0.42);
  return {
    width,
    height,
    fontScale: Math.max(1, fontScale),
    wide: width >= WIDE,
    tag: { left: width - w - Math.min(64, width * 0.04), width: w },
  };
}

/** A flat sheet of wrapping paper. */
export function PaperSheet({ paper, width, height, scale = 1, style }: { paper: Paper; width: number; height: number; scale?: number; style?: StyleProp<ViewStyle> }) {
  const sheet = useMemo(() => printSheet(paper, width, height, scale), [paper, width, height, scale]);
  return (
    <Svg width={width} height={height} style={style} aria-hidden>
      <Rect width={width} height={height} fill={sheet.ground} />
      {sheet.layers.map((l, i) => (
        <Path key={i} d={l.d} fill={INKS[l.ink]} opacity={l.opacity} />
      ))}
    </Svg>
  );
}

/** Phones: the words on the white table. Grows up over the paper when it needs to. */
export function BottomSheet({ min, max, children }: { min: number; max: number; children: ReactNode }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={[styles.sheet, { minHeight: min, maxHeight: Math.max(min, max) }]} pointerEvents="box-none">
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={[styles.words, { paddingBottom: inset.bottom + 14 }]} bounces={false} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </View>
  );
}

/** Wide screens only: the words, on a big gift tag at the right of the paper. */
export function HangingTag({ frame, children, onHole }: { frame: Frame; children: ReactNode; onHole?: (at: { x: number; y: number }) => void }) {
  const place = (e: LayoutChangeEvent) => {
    const { height } = e.nativeEvent.layout;
    // The tag is centred, unless it is taller than the window.
    onHole?.({ x: frame.tag.left + 18, y: Math.max(32, (frame.height - height) / 2) + height / 2 });
  };
  return (
    <View style={[styles.side, { left: frame.tag.left - 12, width: frame.tag.width + 24 }]} pointerEvents="box-none">
      <ScrollView contentContainerStyle={styles.middle} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" pointerEvents="box-none">
        <View onLayout={place}>
          <Tag cut={34} style={styles.big}>
            {children}
          </Tag>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 2, backgroundColor: '#FFFFFF' },
  words: { paddingHorizontal: GUTTER, paddingTop: 4, gap: 10, width: '100%', maxWidth: 620, alignSelf: 'center' },
  side: { position: 'absolute', top: 0, bottom: 0, zIndex: 3 },
  middle: { minHeight: '100%', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 32 },
  big: { paddingVertical: 40, paddingLeft: 52, paddingRight: 36, gap: 18 },
});
