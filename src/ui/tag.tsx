import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

/** A gift tag: two corners cut off around a punched hole. */
export function Tag({ children, tilt = 0, hole = 'left', style }: { children: ReactNode; tilt?: number; hole?: 'left' | 'top'; style?: StyleProp<ViewStyle> }) {
  const [{ w, h }, setSize] = useState({ w: 0, h: 0 });
  const cut = 16;
  const top = hole === 'top';
  const d = top
    ? `M${cut} 1H${w - cut}L${w - 1} ${cut}V${h - 4}Q${w - 1} ${h - 1} ${w - 4} ${h - 1}H4Q1 ${h - 1} 1 ${h - 4}V${cut}Z`
    : `M${cut} 1H${w - 4}Q${w - 1} 1 ${w - 1} 4V${h - 4}Q${w - 1} ${h - 1} ${w - 4} ${h - 1}H${cut}L1 ${h - cut}V${cut}Z`;
  return (
    <View
      onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={[styles.tag, top ? styles.top : styles.left, { transform: [{ rotate: `${tilt}deg` }] }, style]}
    >
      {w > 0 ? (
        <Svg width={w + 8} height={h + 12} style={styles.back} aria-hidden>
          <Path d={d} fill="#2A1438" opacity={0.06} transform="translate(0 5)" />
          <Path d={d} fill="#2A1438" opacity={0.08} transform="translate(0 3)" />
          <Path d={d} fill="#2A1438" opacity={0.12} transform="translate(0 1.5)" />
          <Path d={d} fill="#FFFFFF" stroke="#E3DCE9" strokeWidth={1} />
          <Circle cx={top ? w / 2 : 13} cy={top ? 13 : h / 2} r={4} fill="#000000" />
          <Circle cx={top ? w / 2 : 13} cy={top ? 13 : h / 2} r={6.5} fill="none" stroke="#CFC6D6" strokeWidth={1.5} />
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
  back: { position: 'absolute', left: 0, top: 0, overflow: 'visible' },
});
