import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLive } from '../../data/use-live';
import { useNow } from '../../data/use-now';
import { store, useBook } from '../../data/use-store';
import { viewFor, type PlanView } from '../../engine/privacy';
import { quickPlans, type Quick } from '../../engine/quick';
import { hash } from '../../engine/random';
import { deviceZone, formatClock, wallTime } from '../../engine/time';
import type { Plan } from '../../engine/types';
import { statusLine } from '../../plan/words';
import { PAD, paperOf, parcelImage, scrapImage, type StillLook } from '../../stage/pictures';
import { layoutTable, type Spot } from '../../table/layout';
import { QuickSheet } from '../../table/quick-sheet';
import { IconButton, LineButton, RibbonButton, SoundButton } from '../../ui/controls';
import { useFrame } from '../../ui/frame';
import { LooseEnd, Trail } from '../../ui/loose-end';
import { Tag } from '../../ui/tag';
import { T } from '../../ui/text';
import { GUTTER } from '../../ui/theme';

const NUMBERS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const count = (n: number) => NUMBERS[n] ?? String(n);

/** The most useful true thing about the table right now. */
function headline(plans: Plan[], views: PlanView[]): string {
  const tied = views.filter((v, i) => v.state === 'tied' && !plans[i].celebrated).length;
  const today = views.filter((v) => v.you.canUntie).length;
  const waiting = views.filter((v) => v.state === 'pulling' && v.you.canPull).length;
  const unsent = views.filter((v) => v.state === 'wrapped').length;
  if (tied > 0) return tied === 1 ? 'A bow just tied. Go and look' : `${count(tied)} bows just tied. Go and look`;
  if (today > 0) return today === 1 ? 'One parcel can be opened today' : `${count(today)} parcels can be opened today`;
  if (waiting > 0) return waiting === 1 ? 'One ribbon is waiting for your end' : `${count(waiting)} ribbons are waiting for your end`;
  if (unsent > 0) return unsent === 1 ? 'One parcel still has its ends tucked in' : `${count(unsent)} parcels still have their ends tucked in`;
  return plans.length > 0 ? 'Nothing is waiting on you' : 'The table is clear';
}

export default function Table() {
  const { me, plans } = useBook();
  const now = useNow();
  const inset = useSafeAreaInsets();
  const { width, height: screen, wide } = useFrame();
  const tz = deviceZone();
  const [quick, setQuick] = useState<Quick | null>(null);

  const pile = useMemo(() => plans.filter((p) => p.state !== 'kept').sort((a, b) => b.createdAt - a.createdAt), [plans]);
  useLive(pile);
  const views = pile.map((p) => viewFor(p, me?.id ?? '', now));
  const samples = pile.some((p) => p.sample);
  const items = useMemo(() => pile.map((p) => ({ shape: paperOf(p).shape, hand: hash(p.id) })), [pile]);
  const { spots, height, trail } = useMemo(() => layoutTable(items, width, wide), [items, width, wide]);
  const edge = wide ? 56 : GUTTER;

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={{ paddingTop: wide ? 18 : inset.top + 10, paddingBottom: 28, minHeight: '100%' }}>
        <View style={[styles.head, { paddingHorizontal: edge }, wide && styles.headWide]}>
          <View style={wide ? styles.saying : { gap: 6 }}>
            {wide ? null : (
              <View style={styles.brand}>
                <T as="tag" accessibilityRole="text" style={{ flex: 1 }}>
                  Black Bow
                </T>
                <SoundButton />
                <IconButton icon="gear" label="Settings" onPress={() => router.push('/settings')} style={{ marginRight: -10 }} />
              </View>
            )}
            <T as={wide ? 'hero' : 'title'}>{headline(pile, views)}</T>
            {pile.length === 0 ? <T>Start with something small. Everyone gets an end of the ribbon, and it’s only on once all of them are pulled.</T> : null}
            {wide ? (
              <View style={styles.actions}>
                <RibbonButton label="Wrap a plan" onPress={() => router.push('/wrap')} style={{ minWidth: 230 }} />
                {store.online ? <LineButton label="Join with a code" onPress={() => router.push('/join')} /> : null}
              </View>
            ) : null}
          </View>
          <Scraps now={now} tz={tz} wide={wide} room={width - edge * 2} onPick={setQuick} />
        </View>

        {pile.length > 0 ? (
          <View style={{ height, marginTop: wide ? 24 : 18, overflow: 'hidden' }}>
            <Trail points={trail} width={width} height={Math.round(height)} half={wide ? 17 : 11} />
            {pile.map((plan, i) => (
              <Parcel key={plan.id} plan={plan} view={views[i]} line={statusLine(plan, views[i], me, now)} spot={spots[i]} wide={wide} />
            ))}
          </View>
        ) : (
          <LooseEnd width={width} height={Math.round(wide ? Math.max(260, screen - 470) : Math.max(220, screen - 500))} wide={wide} />
        )}

        {samples || (store.online && !wide) ? (
          <View style={{ paddingHorizontal: edge, paddingTop: 22 }}>
            {samples ? (
              <>
                <T as="small" tone="soft">
                  Parcels marked “sample” are made up, and so are the friends in them.
                </T>
                <LineButton label="Clear the samples" onPress={() => store.clearSamples()} />
              </>
            ) : null}
            {store.online && !wide ? <LineButton label="Join with a code" onPress={() => router.push('/join')} /> : null}
          </View>
        ) : null}
      </ScrollView>
      {wide ? null : (
        <View style={styles.foot}>
          <RibbonButton label="Wrap a plan" onPress={() => router.push('/wrap')} />
        </View>
      )}
      {quick ? <QuickSheet quick={quick} now={now} onClose={() => setQuick(null)} /> : null}
    </View>
  );
}

const QUICK_PEOPLE = Array.from({ length: 4 });

/** Three offcuts of paper. Each is a plan that only needs a yes. */
function Scraps({ now, tz, wide, room, onPick }: { now: number; tz: string; wide: boolean; room: number; onPick: (q: Quick) => void }) {
  const gap = wide ? 18 : 10;
  const w = wide ? Math.min(196, (room * 0.46 - gap * 2) / 3) : Math.floor((room - gap * 2) / 3);
  const h = Math.round(wide ? w * 1.06 : w * 1.12);
  return (
    <View style={{ gap: 8 }}>
      <T as="label" tone="soft">
        Ready in two taps
      </T>
      <View style={{ flexDirection: 'row', gap }}>
        {quickPlans(now, tz).map((q, i) => (
          <Scrap key={q.id} quick={q} width={w} height={h} tilt={[-1.6, 1.1, -0.7][i]} wide={wide} when={formatClock(wallTime(q.startsAt, tz))} onPress={() => onPick(q)} />
        ))}
      </View>
    </View>
  );
}

const LIFT = { transitionProperty: 'transform', transitionDuration: 170, transitionTimingFunction: cubicBezier(0.23, 1, 0.32, 1) } as const;

function Scrap({ quick, when, width, height, tilt, wide, onPress }: { quick: Quick; when: string; width: number; height: number; tilt: number; wide: boolean; onPress: () => void }) {
  const [up, setUp] = useState(false);
  const tz = deviceZone();
  const paper = useMemo(() => paperOf({ title: quick.title, startsAt: quick.startsAt, tz, people: QUICK_PEOPLE, paperTurn: 0 }), [quick.title, quick.startsAt, tz]);
  const uri = useMemo(() => scrapImage(paper, width, height), [paper, width, height]);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${quick.title}, ${when}`}
      accessibilityHint="Opens a plan that is ready to hand out"
      onPress={onPress}
      onPressIn={() => setUp(true)}
      onPressOut={() => setUp(false)}
      onHoverIn={() => setUp(true)}
      onHoverOut={() => setUp(false)}
      style={{ width, height }}
    >
      <Animated.View style={[LIFT, { width, height, justifyContent: 'flex-end', transform: [{ rotate: `${up ? 0 : tilt}deg` }, { translateY: up ? -4 : 0 }] }]}>
        <Image source={{ uri }} style={{ position: 'absolute', left: -6, top: -5, width: width + 12, height: height + 14 }} accessible={false} />
        <View style={[styles.slip, wide && { margin: 12, paddingHorizontal: 12, paddingVertical: 8 }, width < 95 && { margin: 5, paddingHorizontal: 6 }]}>
          <T as="strong" style={wide ? undefined : width < 95 ? { fontSize: 13, lineHeight: 16 } : { fontSize: 15, lineHeight: 18 }} maxFontSizeMultiplier={1.3}>
            {quick.title}
          </T>
          <T as="tiny" tone="soft" maxFontSizeMultiplier={1.3}>
            {when}
          </T>
        </View>
      </Animated.View>
    </Pressable>
  );
}

function lookOf(plan: Plan, v: PlanView): StillLook {
  // A bow you have not seen tie yet keeps its secret until you go and look.
  if (v.state === 'tied') return plan.celebrated ? 'bow' : 'knot';
  if (v.state === 'loosened') return 'loosened';
  return v.state === 'pulling' || v.state === 'wrapped' ? 'knot' : 'bare';
}

function Parcel({ plan, view, line, spot, wide }: { plan: Plan; view: PlanView; line: string; spot: Spot; wide: boolean }) {
  const { me } = useBook();
  const [up, setUp] = useState(false);
  const paper = useMemo(() => paperOf(plan), [plan]);
  const look = lookOf(plan, view);
  const meId = me?.id;
  const gone = useMemo(() => {
    const order = [meId, ...plan.people.filter((p) => p.id !== meId).map((p) => p.id)];
    return look === 'loosened' ? order.flatMap((id, i) => (id && plan.letGo.includes(id) ? [i] : [])) : [];
  }, [look, plan, meId]);
  const { x, y, width, height, tilt, tag } = spot;
  const uri = useMemo(() => parcelImage({ id: plan.id, paper, look, people: plan.people.length, gone }, width), [plan.id, paper, look, plan.people.length, gone, width]);
  const left = Math.min(x, tag.x);
  const right = Math.max(x + width, tag.x + tag.width);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${plan.title}. ${line}.${plan.sample ? ' Sample plan.' : ''}`}
      onPress={() => router.push({ pathname: '/plan/[id]', params: { id: plan.id } })}
      onPressIn={() => setUp(true)}
      onPressOut={() => setUp(false)}
      onHoverIn={() => setUp(true)}
      onHoverOut={() => setUp(false)}
      style={{ position: 'absolute', left, top: y, width: right - left, height: tag.side === 'below' ? height + 76 : height }}
    >
      <Animated.View style={[LIFT, { position: 'absolute', left: x - left, top: 0, width, height, transform: [{ rotate: `${up ? tilt * 0.3 : tilt}deg` }, { scale: up ? 1.025 : 1 }] }]}>
        <Image source={{ uri }} style={{ position: 'absolute', left: -PAD, top: -PAD, width: width + PAD * 2, height: height + PAD * 2 }} accessible={false} />
      </Animated.View>
      <View style={[{ position: 'absolute', left: tag.x - left, top: tag.y - y, width: tag.width }, tag.side === 'left' && { alignItems: 'flex-start' }]}>
        <Tag tilt={-tilt * 0.5} style={{ maxWidth: '100%', alignSelf: tag.side === 'left' ? 'flex-end' : 'flex-start' }}>
          <T as="tag" numberOfLines={3}>
            {plan.title}
          </T>
          <T as={wide ? 'small' : 'tiny'} tone="soft" numberOfLines={3}>
            {line}
            {plan.sample ? ', sample' : ''}
          </T>
        </Tag>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  head: { gap: 18 },
  headWide: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 48 },
  brand: { flexDirection: 'row', alignItems: 'center' },
  saying: { flex: 1, maxWidth: 680, gap: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 28, paddingTop: 10 },
  slip: { margin: 7, paddingHorizontal: 8, paddingTop: 5, paddingBottom: 6, backgroundColor: '#FFFFFF', borderRadius: 2 },
  foot: { paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 6, backgroundColor: '#FFFFFF' },
});
