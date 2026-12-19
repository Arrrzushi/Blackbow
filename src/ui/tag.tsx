import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/** A gift tag: two corners cut off around a punched hole. */
export function Tag({ children, tilt = 0, hole = 'left', cut = 16, style }: { children: ReactNode; tilt?: number; hole?: 'left' | 'top'; cut?: number; style?: StyleProp<ViewStyle> }) {
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const top = hole === 'top';
  // Bigger tags get a bigger punched hole.
  const eye = cut * 0.8;
  const d = top
    ? `M${cut} 1H${w - cut}L${w - 1} ${cut}V${h - 4}Q${w - 1} ${h - 1} ${w - 4} ${h - 1}H4Q1 ${h - 1} 1 ${h - 4}V${cut}Z`
    : `M${cut} 1H${w - 4}Q${w - 1} 1 ${w - 1} 4V${h - 4}Q${w - 1} ${h - 1} ${w - 4} ${h - 1}H${cut}L1 ${h - cut}V${cut}Z`;
  return (
    <View
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[styles.tag, top ? styles.top : styles.left, { transform: [{ rotate: `${tilt}deg` }] }, style]}
    >
      {/* Grows with the words straight away, a frame before the cut shape can. */}
      <View style={[styles.body, top ? { top: cut } : { left: cut }]} />
      {w > 0 ? (
        <Svg width={w + 8} height={h + 12} style={styles.back} aria-hidden>
          <Path d={d} fill="#2A1438" opacity={0.06} transform="translate(0 5)" />
          <Path d={d} fill="#2A1438" opacity={0.08} transform="translate(0 3)" />
          <Path d={d} fill="#2A1438" opacity={0.12} transform="translate(0 1.5)" />
          <Path d={d} fill="#FFFFFF" stroke="#E3DCE9" strokeWidth={1} />
          <Circle cx={top ? w / 2 : eye} cy={top ? eye : h / 2} r={cut / 4} fill="#000000" />
          <Circle cx={top ? w / 2 : eye} cy={top ? eye : h / 2} r={cut * 0.4} fill="none" stroke="#CFC6D6" strokeWidth={cut / 11} />
        </Svg>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { paddingVertical: 11, paddingRight: 16 },
  left: { paddingLeft: 29 },
  top: { paddingTop: 26, paddingLeft: 16 },
  body: { position: 'absolute', left: 1, right: 1, top: 1, bottom: 1, backgroundColor: '#FFFFFF' },
  back: { position: 'absolute', left: 0, top: 0, overflow: 'visible' },
});
