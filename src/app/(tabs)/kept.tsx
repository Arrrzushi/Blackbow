import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useBook } from '../../data/use-store';
import { formatDay } from '../../engine/time';
import type { Plan } from '../../engine/types';
import { paperOf, patchImage } from '../../stage/pictures';
import { layoutQuilt, type Patch } from '../../table/quilt';
import { LineButton } from '../../ui/controls';
import { useFrame } from '../../ui/frame';
import { LooseEnd } from '../../ui/loose-end';
import { T } from '../../ui/text';
import { color, GUTTER } from '../../ui/theme';

/** Every plan that happened gives its paper and its bow to one quilt. */
export default function Kept() {
  const { plans } = useBook();
  const inset = useSafeAreaInsets();
  const { width, height: screen, wide } = useFrame();
  const kept = useMemo(() => plans.filter((p) => p.state === 'kept').sort((a, b) => b.startsAt - a.startsAt), [plans]);
  // Where the quilt starts, and on a phone the tabs below it.
  const [head, setHead] = useState(0);
  const top = head + (wide ? 78 + inset.top : inset.top + inset.bottom + 74);
  const { patches, height } = useMemo(() => layoutQuilt(kept.length, width, wide, screen - top - 1), [kept.length, width, wide, screen, top]);
  const empty = kept.length === 0;
  const bare = Math.round(Math.max(260, screen - top));
  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: wide ? 18 : inset.top + 18 }}>
      <View onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))} style={[styles.head, wide && { paddingHorizontal: 56, paddingBottom: 34 }]}>
        <T as={wide ? 'hero' : 'title'}>{empty ? 'Your quilt starts with one plan' : kept.length === 1 ? 'One that happened' : `${kept.length} that happened`}</T>
        <T tone="soft" style={{ maxWidth: 560 }}>
          {empty ? 'When a plan happens, its paper and its bow get sewn in here. One loop for each of you.' : 'Every plan gets a square. Press one to see who, where and what was on the list.'}
        </T>
        {empty ? <LineButton label="Back to the table" onPress={() => router.replace('/')} /> : null}
      </View>
      {empty ? (
        <View style={{ height: bare, overflow: 'hidden' }}>
          <EmptyQuilt width={width} height={bare} cols={wide ? 5 : 3} />
          <View style={StyleSheet.absoluteFill}>
            <LooseEnd width={width} height={bare} wide={wide} />
          </View>
        </View>
      ) : (
        <View style={{ height }}>
          {patches.map((p) => {
            const plan = p.index === null ? null : kept[p.index];
            return plan ? <Square key={plan.id} plan={plan} patch={p} wide={wide} /> : <Cloth key={`${p.x},${p.y}`} patch={p} />;
          })}
        </View>
      )}
    </ScrollView>
  );
}

const LIFT = { transitionProperty: 'transform', transitionDuration: 320, transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1) } as const;

function Square({ plan, patch, wide }: { plan: Plan; patch: Patch; wide: boolean }) {
  const [up, setUp] = useState(false);
  const { x, y, width, height } = patch;
  const uri = useMemo(() => patchImage(plan.id, paperOf(plan), plan.people.length, width, height), [plan, width, height]);
  // Always a date, never "yesterday". This is for looking back on.
  const date = formatDay(plan.startsAt, plan.tz, plan.startsAt - 9e8);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}, ${date}${plan.sample ? ', sample' : ''}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      onPressIn={() => setUp(true)}
      onPressOut={() => setUp(false)}
      onHoverIn={() => setUp(true)}
      onHoverOut={() => setUp(false)}
      style={{ position: 'absolute', left: x, top: y, width, height, overflow: 'hidden', justifyContent: 'flex-end' }}
    >
      <Animated.View style={[LIFT, StyleSheet.absoluteFill, { transform: [{ scale: up ? 1.035 : 1 }] }]}>
        <Image source={{ uri }} style={{ width, height }} accessible={false} />
      </Animated.View>
      <Stitches width={width} height={height} ink="#FFFFFF" />
      <View style={[styles.label, wide && { margin: 26, paddingHorizontal: 14, paddingVertical: 9 }, width < 170 && { margin: 14, paddingHorizontal: 8, paddingVertical: 4 }]}>
        <T as="tag" numberOfLines={3} style={width < 170 && { fontSize: 17, lineHeight: 20 }}>
          {plan.title}
        </T>
        <T as={wide ? 'small' : 'tiny'} tone="soft">
          {date}
          {plan.sample ? ', sample' : ''}
        </T>
      </View>
    </Pressable>
  );
}

/** Two rows of running stitch, the dark one under the light one so it shows on any paper. */
function Stitches({ width, height, ink }: { width: number; height: number; ink: string }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden>
      <Rect x={9} y={10.4} width={width - 18} height={height - 18} fill="none" stroke="#2A0A3C" strokeOpacity={0.35} strokeWidth={2.6} strokeDasharray="10 7" strokeLinecap="round" />
      <Rect x={9} y={9} width={width - 18} height={height - 18} fill="none" stroke={ink} strokeWidth={2.6} strokeDasharray="10 7" strokeLinecap="round" />
    </Svg>
  );
}

function Cloth({ patch }: { patch: Patch }) {
  const { x, y, width, height } = patch;
  return (
    <View style={{ position: 'absolute', left: x, top: y, width, height, backgroundColor: color.hush, justifyContent: 'center', alignItems: 'center' }}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} aria-hidden>
        <Rect x={9} y={9} width={width - 18} height={height - 18} fill="none" stroke="#A79DB0" strokeWidth={2.6} strokeDasharray="10 7" strokeLinecap="round" />
      </Svg>
      <T tone="soft" center style={{ maxWidth: 170 }}>
        Room for the next one
      </T>
    </View>
  );
}

function EmptyQuilt({ width, height, cols }: { width: number; height: number; cols: number }) {
  const w = width / cols;
  const rows = Math.ceil(height / w);
  let d = '';
  for (let c = 1; c < cols; c++) d += `M${c * w} 0V${rows * w}`;
  for (let r = 0; r <= rows; r++) d += `M0 ${r * w + 1.5}H${width}`;
  return (
    <Svg width={width} height={rows * w} aria-hidden>
      <Rect width={width} height={rows * w} fill={color.hush} />
      <Path d={d} stroke="#A79DB0" strokeWidth={2.6} strokeDasharray="10 7" strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  head: { paddingHorizontal: GUTTER, paddingBottom: 22, gap: 6 },
  label: { alignSelf: 'flex-start', margin: 18, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#FFFFFF', borderRadius: 2 },
});
