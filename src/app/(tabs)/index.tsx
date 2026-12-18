import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../../data/use-store';
import { useNow } from '../../data/use-now';
import { viewFor, type PlanView } from '../../engine/privacy';
import { hash } from '../../engine/random';
import type { Plan, Person } from '../../engine/types';
import { statusLine } from '../../plan/words';
import { looseRibbonImage, PAD, paperOf, parcelImage, type StillLook } from '../../stage/pictures';
import { LineButton, RibbonButton } from '../../ui/controls';
import { useFrame } from '../../ui/frame';
import { Tag } from '../../ui/tag';
import { T } from '../../ui/text';
import { GUTTER } from '../../ui/theme';

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];

function summary(views: PlanView[]): string {
  const waiting = views.filter((v) => v.state === 'pulling' && v.you.canPull).length;
  const today = views.filter((v) => v.you.canUntie).length;
  if (today > 0) return today === 1 ? 'One parcel can be opened today.' : `${NUMBERS[today] ?? today} parcels can be opened today.`;
  if (waiting === 1) return 'One ribbon is waiting for your end.';
  if (waiting > 1) return `${NUMBERS[waiting] ?? waiting} ribbons are waiting for your end.`;
  return 'Nothing is waiting on you.';
}

export default function Table() {
  const { me, plans } = useBook();
  const now = useNow();
  const inset = useSafeAreaInsets();
  const { width, height } = useFrame();

  const pile = useMemo(() => plans.filter((p) => p.state !== 'kept').sort((a, b) => b.createdAt - a.createdAt), [plans]);
  const views = pile.map((p) => viewFor(p, me?.id ?? '', now));
  const samples = pile.some((p) => p.sample);

  const w = Math.min(width * 0.68, 300);
  const h = w * 0.84;
  const drop = h * 1.02;
  const last = pile.length - 1;

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={{ paddingTop: inset.top + 18, paddingBottom: 28, minHeight: '100%' }}>
        <View style={styles.head}>
          <T as="title">Black Bow</T>
          {pile.length > 0 ? <T tone="soft">{summary(views)}</T> : null}
        </View>
        {pile.length === 0 ? (
          <Empty width={width} height={height} />
        ) : (
          <View style={{ height: PAD + last * drop + h + 72 }}>
            {pile.map((plan, i) => (
              <Parcel key={plan.id} plan={plan} view={views[i]} me={me} now={now} index={i} count={pile.length} width={w} height={h} top={i * drop} room={width} />
            ))}
          </View>
        )}
        {samples ? (
          <View style={styles.note}>
            <T as="small" tone="soft">
              Parcels marked “sample” are made up, and so are the friends in them.
            </T>
            <LineButton label="Clear the samples" onPress={() => store.clearSamples()} />
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.foot}>
        <RibbonButton label="Wrap a plan" onPress={() => router.push('/wrap')} />
      </View>
    </View>
  );
}

function lookOf(v: PlanView): StillLook {
  if (v.state === 'tied') return 'bow';
  if (v.state === 'loosened') return 'loosened';
  return v.state === 'pulling' || v.state === 'wrapped' ? 'knot' : 'bare';
}

const LIFT = { transitionProperty: 'transform', transitionDuration: 160, transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1) } as const;

interface ParcelProps {
  plan: Plan;
  view: PlanView;
  me: Person | null;
  now: number;
  index: number;
  count: number;
  width: number;
  height: number;
  top: number;
  room: number;
}

function Parcel({ plan, view, me, now, index, count, width, height, top, room }: ParcelProps) {
  const [down, setDown] = useState(false);
  const paper = useMemo(() => paperOf(plan), [plan]);
  const look = lookOf(view);
  const uri = useMemo(() => parcelImage(paper, look, Math.round(width), Math.round(height)), [paper, look, width, height]);
  // Dropped on the table by hand: left, right, left, never quite straight.
  const h = hash(plan.id);
  const slack = room - width - GUTTER * 2 - 10;
  const left = GUTTER + 5 + (index % 2 === 0 ? ((h >> 3) % 10) / 50 : 0.8 + ((h >> 3) % 10) / 50) * slack;
  const tilt = (index % 2 === 0 ? -1 : 1) * (1.5 + ((h >> 9) % 30) / 10);
  const line = statusLine(plan, view, me, now);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}. ${line}.${plan.sample ? ' Sample plan.' : ''}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={{ position: 'absolute', left, top, width, height, zIndex: count - index }}
    >
      <Animated.View style={[LIFT, { transform: [{ rotate: `${down ? tilt * 0.4 : tilt}deg` }, { scale: down ? 1.025 : 1 }] }]}>
        <Image source={{ uri }} style={{ position: 'absolute', left: -PAD, top: -PAD, width: width + PAD * 2, height: height + PAD * 2 }} accessible={false} />
        <View style={{ height, justifyContent: 'flex-end', alignItems: index % 2 === 0 ? 'flex-start' : 'flex-end' }}>
          <Tag tilt={-tilt * 0.5} style={{ maxWidth: width + 14, marginBottom: -56, marginHorizontal: -6 }}>
            <T as="tag" numberOfLines={2}>
              {plan.title}
            </T>
            <T as="tiny" tone="soft" numberOfLines={2}>
              {line}
              {plan.sample ? ', sample' : ''}
            </T>
          </Tag>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function Empty({ width, height }: { width: number; height: number }) {
  return (
    <View style={[styles.empty, { minHeight: height * 0.5 }]}>
      <Image source={{ uri: looseRibbonImage(width, 150) }} style={{ width, height: 150, marginLeft: -GUTTER, marginBottom: 12 }} accessible={false} />
      <T as="head">The table is clear</T>
      <T tone="soft">Wrap something small. Dinner, a walk, the film you keep putting off. Everyone gets an end of the ribbon, and it is only on once all of them are pulled.</T>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  head: { paddingHorizontal: GUTTER, paddingBottom: 22, gap: 2 },
  note: { paddingHorizontal: GUTTER, paddingTop: 26 },
  foot: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 6, backgroundColor: '#FFFFFF' },
  empty: { paddingHorizontal: GUTTER, justifyContent: 'center', gap: 10 },
});
