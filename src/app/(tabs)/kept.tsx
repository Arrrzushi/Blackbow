import { router } from 'expo-router';
import { useMemo } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBook } from '../../data/use-store';
import { hash } from '../../engine/random';
import { formatDay } from '../../engine/time';
import type { Plan } from '../../engine/types';
import { keepsakeImage, looseRibbonImage, paperOf } from '../../stage/pictures';
import { useFrame } from '../../ui/frame';
import { T } from '../../ui/text';
import { GUTTER } from '../../ui/theme';

export default function Kept() {
  const { plans } = useBook();
  const inset = useSafeAreaInsets();
  const { width } = useFrame();
  const kept = useMemo(() => plans.filter((p) => p.state === 'kept').sort((a, b) => b.startsAt - a.startsAt), [plans]);
  const gap = 18;
  const w = Math.floor((width - GUTTER * 2 - gap) / 2);
  // Two uneven columns, the way things get pinned up over time.
  const columns = [kept.filter((_, i) => i % 2 === 0), kept.filter((_, i) => i % 2 === 1)];
  return (
    <ScrollView style={styles.fill} contentContainerStyle={{ paddingTop: inset.top + 18, paddingBottom: 40 }}>
      <View style={styles.head}>
        <T as="title">Kept</T>
        <T tone="soft">{kept.length === 0 ? 'When a plan happens, its bow ends up here.' : 'Bows from plans that happened.'}</T>
      </View>
      {kept.length === 0 ? <Image source={{ uri: looseRibbonImage(width, 150) }} style={{ width, height: 150, marginTop: 40 }} accessible={false} /> : null}
      <View style={[styles.wall, { gap }]}>
        {columns.map((column, c) => (
          <View key={c} style={{ width: w, gap: 26, paddingTop: c === 1 ? 44 : 0 }}>
            {column.map((plan) => (
              <Keepsake key={plan.id} plan={plan} width={w} />
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function Keepsake({ plan, width }: { plan: Plan; width: number }) {
  const paper = useMemo(() => paperOf(plan), [plan]);
  const seed = hash(plan.id);
  const height = Math.round(width * (1.02 + ((seed >> 4) % 5) * 0.05));
  const uri = useMemo(() => keepsakeImage(paper, seed, width, height), [paper, seed, width, height]);
  const day = formatDay(plan.startsAt, plan.tz, plan.endedAt ?? plan.startsAt);
  const date = day === 'Today' || day === 'Tonight' || day === 'Yesterday' ? formatDay(plan.startsAt, plan.tz, plan.startsAt - 9e8) : day;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}, ${date}${plan.sample ? ', sample' : ''}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
    >
      <Image source={{ uri }} style={{ width, height, transform: [{ rotate: `${((seed >> 8) % 40) / 10 - 2}deg` }] }} accessible={false} />
      <T as="tag" numberOfLines={3} style={{ marginTop: 6 }}>
        {plan.title}
      </T>
      <T as="small" tone="soft">
        {date}
        {plan.sample ? ', sample' : ''}
      </T>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  head: { paddingHorizontal: GUTTER, paddingBottom: 22, gap: 2 },
  wall: { flexDirection: 'row', paddingHorizontal: GUTTER },
});
