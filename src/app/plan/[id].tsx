import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLive } from '../../data/use-live';
import { store, useBook, usePlan } from '../../data/use-store';
import { useNow } from '../../data/use-now';
import { viewFor, type PlanView } from '../../engine/privacy';
import { deviceZone } from '../../engine/time';
import type { Plan } from '../../engine/types';
import { insideOf, OpenPlan } from '../../plan/open-plan';
import { Panel } from '../../plan/panel';
import { MoreSheet, PlayEnds } from '../../plan/sheets';
import { whenLine } from '../../plan/words';
import { ParcelScreen, TagTitle } from '../../stage/parcel-screen';
import { paperOf } from '../../stage/pictures';
import { type Look, type RibbonStageRef } from '../../stage/ribbon-stage';
import { IconButton, RibbonButton } from '../../ui/controls';
import { useCalm } from '../../ui/feel';
import { useFrame } from '../../ui/frame';
import { goBack } from '../../ui/nav';
import { Screen } from '../../ui/screen';
import { T } from '../../ui/text';

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useBook();
  const plan = usePlan(id);
  const now = useNow(1000);
  const calm = useCalm();
  const [opening, setOpening] = useState(false);
  const watched = useMemo(() => (plan ? [plan] : []), [plan]);
  useLive(watched);
  if (!plan || !me) {
    return (
      <Screen title="Not on this table" loose>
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

function Wrapped({ plan, view, now, calm, opening, setOpening }: { plan: Plan; view: PlanView; now: number; calm: boolean; opening: boolean; setOpening: (on: boolean) => void }) {
  const { me } = useBook();
  const { width, height, wide } = useFrame();
  const inset = useSafeAreaInsets();
  const stageRef = useRef<RibbonStageRef>(null);
  const [sheet, setSheet] = useState<'none' | 'more' | 'play'>('none');
  const [refused, setRefused] = useState(false);

  const meId = me?.id ?? '';
  const friends = useMemo(() => plan.people.filter((p) => p.id !== meId), [plan.people, meId]);
  const paper = useMemo(() => paperOf(plan), [plan]);
  const tied = view.state === 'tied' || view.state === 'loosened';
  // Loop 0 is yours, then friends in order. Whoever let go, their loop slips.
  const gone = useMemo(() => [meId, ...friends.map((f) => f.id)].flatMap((id, i) => (tied && plan.letGo.includes(id) ? [i] : [])), [tied, plan.letGo, friends, meId]);
  const inside = useMemo(() => insideOf(width, height, inset.top, wide), [width, height, inset.top, wide]);

  // If it tied while this phone was away, it still gets to see it happen.
  const [held, setHeld] = useState(tied && !plan.celebrated);
  const [fresh, setFresh] = useState(false);
  const wasTied = useRef(tied);
  const celebrate = useCallback(() => {
    setHeld(false);
    setFresh(true);
    store.celebrate(plan.id);
  }, [plan.id]);
  useEffect(() => {
    if (!tied || plan.celebrated) return;
    const wait = wasTied.current ? 900 : 0;
    wasTied.current = true;
    const pullTight = setTimeout(() => setHeld(false), wait);
    // The words change when the bow snaps. This is for when nothing moves, or a slow phone.
    const anyway = setTimeout(celebrate, calm ? wait : wait + 6000);
    return () => {
      clearTimeout(pullTight);
      clearTimeout(anyway);
    };
  }, [tied, plan.celebrated, celebrate, calm]);

  const look: Look = opening ? 'bow' : held ? 'held' : view.state === 'pulling' && view.you.pulled ? 'held' : LOOKS[view.state];

  useEffect(() => {
    if (!refused) return;
    const t = setTimeout(() => setRefused(false), 4000);
    return () => clearTimeout(t);
  }, [refused]);

  const pull = useCallback(() => void store.act(plan.id, { type: 'pull', by: meId }), [plan.id, meId]);
  const letGo = useCallback(() => void store.act(plan.id, { type: 'let-go', by: meId }), [plan.id, meId]);
  const untied = useCallback(() => {
    setOpening(true);
    store.act(plan.id, { type: 'untie', by: meId });
  }, [plan.id, meId, setOpening]);
  const handRound = () => (plan.sample ? setSheet('play') : router.push({ pathname: '/pass/[id]', params: { id: plan.id } }));

  return (
    <ParcelScreen
      ref={stageRef}
      paper={paper}
      look={look}
      friends={friends}
      // There is more to say when it did not tie, and the ribbon lies higher.
      words={look === 'dropped' ? 330 : undefined}
      showNames={view.state === 'pulling'}
      gone={gone}
      canPull={view.you.canPull}
      canUntie={view.you.canUntie || opening}
      opening={opening}
      inside={inside}
      onCommit={pull}
      onSnap={() => tied && !plan.celebrated && celebrate()}
      onUntied={untied}
      onOpened={() => setOpening(false)}
      onRefuse={() => setRefused(true)}
      bar={
        <>
          <IconButton icon="back" label="Back" onPress={goBack} style={styles.onPaper} />
          <View style={{ flex: 1 }} />
          {plan.sample ? (
            <View style={styles.sample}>
              <T as="tiny">Sample plan</T>
            </View>
          ) : null}
          <IconButton icon="more" label="More" onPress={() => setSheet('more')} style={styles.onPaper} />
        </>
      }
      about={
        <>
          <TagTitle>{plan.title}</TagTitle>
          <T as={wide ? 'strong' : 'label'}>{whenLine(plan, now, deviceZone())}</T>
          {plan.place ? (
            <T as={wide ? 'body' : 'small'} tone="soft" numberOfLines={2}>
              {plan.place}
            </T>
          ) : null}
        </>
      }
      panel={<Panel plan={plan} view={view} now={now} onPull={() => stageRef.current?.pull()} onHandRound={handRound} onLetGo={letGo} refused={refused} tying={tied && !plan.celebrated} fresh={fresh} />}
    >
      <MoreSheet plan={plan} view={view} now={now} open={sheet === 'more'} onClose={() => setSheet('none')} onLetGo={letGo} onHandRound={handRound} />
      <PlayEnds plan={plan} open={sheet === 'play' && view.state === 'pulling'} onClose={() => setSheet('none')} />
    </ParcelScreen>
  );
}

const styles = StyleSheet.create({
  onPaper: { backgroundColor: '#FFFFFF' },
  sample: { backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 3 },
});
