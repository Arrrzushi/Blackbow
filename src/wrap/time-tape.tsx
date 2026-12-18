import { useCallback, useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { formatClock } from '../engine/time';
import { IconButton } from '../ui/controls';
import { feel } from '../ui/feel';
import { T } from '../ui/text';
import { font } from '../ui/theme';

const STEP = 15;
const LAST = (24 * 60) / STEP - 1;
/** Points per quarter of an hour. */
const GAP = 15;
const HEIGHT = 62;

/** A length of black ribbon marked like a tape measure. Slide it to set the time. */
export function TimeTape({ minutes, onChange, width, calm }: { minutes: number; onChange: (minutes: number) => void; width: number; calm: boolean }) {
  const index = Math.round(minutes / STEP);
  const x = useSharedValue(-index * GAP);
  const from = useSharedValue(0);
  const dragging = useSharedValue(false);
  const latest = useRef(index);

  const pick = useCallback(
    (i: number) => {
      if (latest.current === i) return;
      latest.current = i;
      feel('tick');
      onChange(i * STEP);
    },
    [onChange],
  );
  useEffect(() => {
    latest.current = index;
    if (!dragging.get()) x.set(calm ? -index * GAP : withSpring(-index * GAP, { duration: 260, dampingRatio: 1 }));
  }, [index, calm, dragging, x]);

  useAnimatedReaction(
    () => Math.min(LAST, Math.max(0, Math.round(-x.value / GAP))),
    (now, before) => {
      if (before !== null && now !== before && dragging.value) scheduleOnRN(pick, now);
    },
  );

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-6, 6])
        .failOffsetY([-14, 14])
        .onStart(() => {
          'worklet';
          dragging.value = true;
          from.value = x.value;
        })
        .onUpdate((e) => {
          'worklet';
          const raw = from.value + e.translationX;
          const end = -LAST * GAP;
          // Past either end the tape stretches instead of stopping dead.
          x.value = raw > 0 ? raw * 0.3 : raw < end ? end + (raw - end) * 0.3 : raw;
        })
        .onEnd((e) => {
          'worklet';
          const thrown = x.value + e.velocityX * 0.12;
          const to = Math.min(LAST, Math.max(0, Math.round(-thrown / GAP)));
          x.value = withSpring(-to * GAP, { duration: 380, dampingRatio: 0.9, velocity: e.velocityX }, () => {
            'worklet';
            dragging.value = false;
          });
          scheduleOnRN(pick, to);
        }),
    [dragging, from, pick, x],
  );
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  const move = (by: number) => {
    const to = Math.min(LAST, Math.max(0, index + by));
    if (to !== index) onChange(to * STEP);
  };
  const clock = formatClock({ hour: Math.floor(minutes / 60), minute: minutes % 60 });
  const total = LAST * GAP;

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.read}>
        <IconButton icon="minus" label="15 minutes earlier" onPress={() => move(-1)} />
        <T as="title" center style={{ minWidth: 150, fontVariant: ['tabular-nums'] }} accessibilityLiveRegion="polite">
          {clock}
        </T>
        <IconButton icon="plus" label="15 minutes later" onPress={() => move(1)} />
      </View>
      <GestureDetector gesture={pan}>
        <View
          style={[styles.window, { width }]}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Start time"
          accessibilityValue={{ text: clock }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e: AccessibilityActionEvent) => move(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        >
          <Animated.View style={[{ position: 'absolute', left: width / 2, top: 0 }, slide]}>
            <Svg width={total + 400} height={HEIGHT} style={{ marginLeft: -200 }} viewBox={`-200 0 ${total + 400} ${HEIGHT}`}>
              <Rect x={-200} y={0} width={total + 400} height={HEIGHT} fill="#000000" />
              <Rect x={-200} y={8} width={total + 400} height={7} fill="#34343B" />
              {Array.from({ length: LAST + 1 }, (_, i) => (
                <Rect key={i} x={i * GAP - 1} y={i % 4 === 0 ? 34 : 46} width={2} height={i % 4 === 0 ? 28 : 16} fill="#FFFFFF" opacity={i % 4 === 0 ? 1 : 0.65} />
              ))}
              {Array.from({ length: 24 }, (_, h) => (
                <SvgText key={h} x={h * 4 * GAP} y={29} fill="#FFFFFF" fontFamily={font.strong} fontSize={14} textAnchor="middle">
                  {formatClock({ hour: h, minute: 0 })}
                </SvgText>
              ))}
            </Svg>
          </Animated.View>
          <View style={styles.needle} pointerEvents="none" />
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  read: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  window: { height: HEIGHT + 10, overflow: 'hidden', touchAction: 'pan-y', userSelect: 'none', cursor: 'grab' } as object,
  needle: { position: 'absolute', left: '50%', marginLeft: -2.5, top: 35, width: 5, height: HEIGHT - 25, backgroundColor: '#F0307C' },
});
