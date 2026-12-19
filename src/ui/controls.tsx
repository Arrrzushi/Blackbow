import { useId, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { store, useBook } from '../data/use-store';
import { Icon, type IconName } from './icons';
import { T } from './text';
import { color, font } from './theme';

const PRESS = { transitionProperty: 'transform', transitionDuration: 130, transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1) } as const;

interface ButtonProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  hint?: string;
  style?: StyleProp<ViewStyle>;
}

/** The one loud button: a length of black satin, cut at both ends. */
export function RibbonButton({ label, onPress, disabled, hint, style }: ButtonProps) {
  // Ids must differ, or a button on a hidden tab takes the fill away from the visible one.
  const satin = `satin${useId().replace(/\W/g, '')}`;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [down, setDown] = useState(false);
  const { w, h } = size;
  const notch = 13;
  const cut = `M0 0H${w}L${w - notch} ${h / 2}L${w} ${h}H0L${notch} ${h / 2}Z`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={style}
    >
      <Animated.View
        onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
        style={[styles.ribbon, PRESS, { transform: [{ scaleX: down ? 0.97 : 1 }] }]}
      >
        {w > 0 ? (
          <Svg width={w} height={h} style={StyleSheet.absoluteFill} aria-hidden>
            <Defs>
              <LinearGradient id={satin} x1="0" y1="0" x2="0.06" y2="1">
                <Stop offset="0" stopColor="#1D1D21" />
                <Stop offset="0.2" stopColor="#47474F" />
                <Stop offset="0.36" stopColor="#121214" />
                <Stop offset="0.8" stopColor="#000000" />
                <Stop offset="1" stopColor="#1A1A1E" />
              </LinearGradient>
            </Defs>
            <Path d={cut} fill={disabled ? '#B9B2BF' : `url(#${satin})`} />
          </Svg>
        ) : null}
        <T as="strong" tone="white" center style={disabled ? { color: '#000000' } : undefined}>
          {label}
        </T>
      </Animated.View>
    </Pressable>
  );
}

/** A quiet button: words on a thin black line. */
export function LineButton({ label, onPress, disabled, hint, style }: ButtonProps) {
  const [down, setDown] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[styles.lineHit, style]}
    >
      <View style={[styles.line, down && { borderBottomColor: color.line }, disabled && { opacity: 0.45 }]}>
        <T as="label">{label}</T>
      </View>
    </Pressable>
  );
}

export function IconButton({ icon, label, onPress, style }: { icon: IconName; label: string; onPress: () => void; style?: StyleProp<ViewStyle> }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[styles.icon, down && { backgroundColor: color.hush }, style]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

/** Sound on or off, one tap from anywhere the ribbon makes a noise. */
export function SoundButton({ style }: { style?: StyleProp<ViewStyle> }) {
  const { sound } = useBook().settings;
  return <IconButton icon={sound ? 'sound' : 'mute'} label={sound ? 'Turn sound off' : 'Turn sound on'} onPress={() => store.changeSettings({ sound: !sound })} style={style} />;
}

interface FieldProps extends TextInputProps {
  label: string;
  /** Sits inside the field on the right. */
  end?: ReactNode;
  big?: boolean;
}

export function Field({ label, end, big, style, ...rest }: FieldProps) {
  const [focus, setFocus] = useState(false);
  return (
    <View>
      <T as="label" tone="soft">
        {label}
      </T>
      <View style={[styles.field, focus && { borderBottomColor: color.ink }]}>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor="#79727F"
          selectionColor={color.focus}
          maxFontSizeMultiplier={1.6}
          {...rest}
          onFocus={(e) => {
            setFocus(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocus(false);
            rest.onBlur?.(e);
          }}
          style={[styles.input, big && styles.inputBig, style]}
        />
        {end}
      </View>
    </View>
  );
}

/** Two sides of one choice. Picked is black and ticked, never colour alone. */
export function Choice({ label, detail, picked, onPress, role = 'radio', disabled }: { label: string; detail?: string; picked: boolean; onPress: () => void; role?: 'radio' | 'checkbox'; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: picked, disabled }}
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, picked && styles.choicePicked, disabled && { opacity: 0.45 }]}
    >
      <View style={{ flexShrink: 1 }}>
        <T as="label" tone={picked ? 'white' : 'ink'} numberOfLines={1}>
          {label}
        </T>
        {detail ? (
          <T as="tiny" style={{ fontFamily: font.text, color: picked ? '#E6E0EA' : color.soft }}>
            {detail}
          </T>
        ) : null}
      </View>
      {picked ? <Icon name="check" size={18} color="#FFFFFF" /> : null}
    </Pressable>
  );
}

export function Toggle({ label, detail, on, onChange }: { label: string; detail?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} accessibilityLabel={label} accessibilityHint={detail} onPress={() => onChange(!on)} style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <T as="strong">{label}</T>
        {detail ? (
          <T as="small" tone="soft">
            {detail}
          </T>
        ) : null}
      </View>
      <View style={[styles.track, on && { backgroundColor: color.ink }]}>
        <Animated.View style={[styles.thumb, on && { backgroundColor: '#FFFFFF' }, { ...PRESS, transform: [{ translateX: on ? 22 : 0 }] }]}>
          {on ? <Icon name="check" size={14} /> : null}
        </Animated.View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  ribbon: { minHeight: 56, paddingVertical: 14, paddingHorizontal: 30, justifyContent: 'center' },
  lineHit: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  line: { borderBottomWidth: 2, borderBottomColor: color.ink, paddingBottom: 1 },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  field: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: color.line },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 8, fontFamily: font.text, fontSize: 18, color: color.ink, outlineWidth: 0 },
  inputBig: { fontFamily: font.tag, fontSize: 26, minHeight: 54 },
  choice: { minHeight: 48, paddingHorizontal: 15, paddingVertical: 8, borderWidth: 2, borderColor: color.ink, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, borderRadius: 4 },
  choicePicked: { backgroundColor: color.ink },
  toggle: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 10 },
  track: { width: 52, height: 30, borderRadius: 15, borderWidth: 2, borderColor: color.ink, padding: 2 },
  thumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: color.ink, alignItems: 'center', justifyContent: 'center' },
});
