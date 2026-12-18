import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook, usePlan } from '../../data/use-store';
import { useNow } from '../../data/use-now';
import { viewFor, type PlanView } from '../../engine/privacy';
import { deviceZone } from '../../engine/time';
import type { Plan } from '../../engine/types';
import { insideOf, OpenPlan } from '../../plan/open-plan';
import { Panel } from '../../plan/panel';
import { MoreSheet, PlayEnds } from '../../plan/sheets';
import { whenLine } from '../../plan/words';
import { layoutStage } from '../../stage/layout';
import { paperOf } from '../../stage/pictures';
import { RibbonStage, type Look, type RibbonStageRef } from '../../stage/ribbon-stage';
import { IconButton, RibbonButton } from '../../ui/controls';
import { useCalm } from '../../ui/feel';
import { useFrame } from '../../ui/frame';
import { goBack } from '../../ui/nav';
import { Screen } from '../../ui/screen';
import { Tag } from '../../ui/tag';
import { T } from '../../ui/text';

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useBook();
  const plan = usePlan(id);
  const now = useNow(1000);
  const calm = useCalm();
  const [opening, setOpening] = useState(false);
  if (!plan || !me) {
    return (
      <Screen title="Not on this table">
        <T>This parcel was cleared away, or it lives on another phone.</T>
        <RibbonButton label="Back to the table" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const view = viewFor(plan, me.id, now);
  if ((plan.state === 'undone' && !opening) || plan.state === 'kept') return <OpenPlan plan={plan} view={view} now={now} calm={calm} />;
  return <Wrapped plan={plan} view={view} now={now} calm={calm} opening={opening} setOpening={setOpening} />;
}

const LOOKS: Record<Plan['state'], Look> = {
  wrapped: 'wrapped',
  pulling: 'slack',
  tied: 'bow',
  loosened: 'loosened',
  undone: 'bow',
  kept: 'bow',
  expired: 'dropped',
};

/** Space kept for the words, so the ribbon never jumps when they change. */
const PANEL = 178;
/** Narrow phones wrap the same words onto one more line. */
const PANEL_NARROW = 212;

function Wrapped({ plan, view, now, calm, opening, setOpening }: { plan: Plan; view: PlanView; now: number; calm: boolean; opening: boolean; setOpening: (on: boolean) => void }) {
  const { me } = useBook();
  const { width, height, fontScale } = useFrame();
  const inset = useSafeAreaInsets();
  const stageRef = useRef<RibbonStageRef>(null);
  const [tag, setTag] = useState<{ bottom: number; x: number; y: number } | null>(null);
  const [sheet, setSheet] = useState<'none' | 'more' | 'play'>('none');
  const [refused, setRefused] = useState(false);

  const friends = useMemo(() => plan.people.filter((p) => p.id !== me?.id), [plan.people, me?.id]);
  const paper = useMemo(() => paperOf(plan), [plan]);
  const stageHeight = Math.max(430, height - (width < 380 ? PANEL_NARROW : PANEL) * Math.min(1.5, fontScale) - inset.bottom);
  const loosened = view.state === 'loosened';
  const top = (tag?.bottom ?? 0) + 16;
  const { box, stage, closer, labels } = useMemo(() => layoutStage(width, stageHeight, top, friends.length, loosened), [width, stageHeight, top, friends.length, loosened]);
  const inside = useMemo(() => insideOf(width, height, inset.top), [width, height, inset.top]);

  const look: Look = opening ? 'bow' : view.state === 'pulling' && view.you.pulled ? 'held' : LOOKS[view.state];

  useEffect(() => {
    if (!refused) return;
    const t = setTimeout(() => setRefused(false), 4000);
    return () => clearTimeout(t);
  }, [refused]);

  const meId = me?.id ?? '';
  const pull = useCallback(() => void store.act(plan.id, { type: 'pull', by: meId }), [plan.id, meId]);
  const letGo = useCallback(() => void store.act(plan.id, { type: 'let-go', by: meId }), [plan.id, meId]);
  const untied = useCallback(() => {
    setOpening(true);
    store.act(plan.id, { type: 'untie', by: meId });
  }, [plan.id, meId, setOpening]);
  const handRound = () => (plan.sample ? setSheet('play') : router.push({ pathname: '/pass/[id]', params: { id: plan.id } }));
  const names = view.state === 'pulling';

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={{ minHeight: height, paddingBottom: inset.bottom + 12 }} bounces={false} scrollEnabled={fontScale > 1.15 || height < 700}>
        <View style={{ height: stageHeight, zIndex: 1 }} pointerEvents="box-none">
          {tag ? (
            <RibbonStage
              ref={stageRef}
              paper={paper}
              box={box}
              stage={stage}
              closer={closer}
              drawHeight={height}
              look={look}
              canPull={view.you.canPull}
              canUntie={view.you.canUntie || opening}
              string={opening ? null : tag}
              calm={calm}
              inside={inside}
              onCommit={pull}
              onUntied={untied}
              onOpened={() => setOpening(false)}
              onRefuse={() => setRefused(true)}
            />
          ) : null}
          {names
            ? labels.map((l, i) => (
                <View key={friends[i].id} style={[styles.name, { top: l.y + 30 }, l.side === 'left' ? { left: 10 } : { right: 10 }]} pointerEvents="none">
                  <T as="label" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                    {friends[i].name}
                  </T>
                </View>
              ))
            : null}
        </View>
        {opening ? null : <Panel plan={plan} view={view} now={now} onPull={() => stageRef.current?.pull()} onHandRound={handRound} onLetGo={letGo} refused={refused} />}
      </ScrollView>
      {opening ? null : (
        <View style={[styles.bar, { top: inset.top + 6 }]} pointerEvents="box-none">
          <IconButton icon="back" label="Back" onPress={goBack} />
          <View style={{ flex: 1 }} />
          {plan.sample ? (
            <T as="tiny" style={styles.sample}>
              Sample plan
            </T>
          ) : null}
          <IconButton icon="more" label="More" onPress={() => setSheet('more')} />
        </View>
      )}
      <View
        style={[styles.tag, { top: inset.top + 54, opacity: opening ? 0 : 1 }]}
        pointerEvents="none"
        onLayout={(e) => {
          const { y, height: h, x } = e.nativeEvent.layout;
          setTag((was) => (was && Math.abs(was.bottom - (y + h)) < 1 ? was : { bottom: y + h, x: x + 12, y: y + h / 2 }));
        }}
      >
        <Tag tilt={-1.2}>
          <T as="head" numberOfLines={3}>
            {plan.title}
          </T>
          <T as="label">{whenLine(plan, now, deviceZone())}</T>
          {plan.place ? (
            <T as="small" tone="soft" numberOfLines={2}>
              {plan.place}
            </T>
          ) : null}
        </Tag>
      </View>
      <MoreSheet plan={plan} view={view} now={now} open={sheet === 'more'} onClose={() => setSheet('none')} onLetGo={letGo} onHandRound={handRound} />
      <PlayEnds plan={plan} open={sheet === 'play' && view.state === 'pulling'} onClose={() => setSheet('none')} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', alignItems: 'center' },
  sample: { borderWidth: 1.5, borderColor: '#000000', paddingHorizontal: 8, paddingVertical: 3, marginRight: 4 },
  tag: { position: 'absolute', left: 22, maxWidth: '84%' },
  name: { position: 'absolute', maxWidth: 92, paddingHorizontal: 7, paddingTop: 1, paddingBottom: 2, backgroundColor: '#FFFFFF', borderRadius: 3, zIndex: 2 },
});
