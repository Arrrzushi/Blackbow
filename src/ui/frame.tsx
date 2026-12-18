import { useMemo } from 'react';
import { useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { INKS, printSheet, type Paper } from '../engine/paper';
import { COLUMN } from './theme';

/** Size of the app itself, which on a wide browser window is a phone-wide column. */
export function useFrame() {
  const { width, height, fontScale } = useWindowDimensions();
  return { width: Math.min(width, COLUMN), height, fontScale: Math.max(1, fontScale), wide: width > COLUMN + 120 };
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
