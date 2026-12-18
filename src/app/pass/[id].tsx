import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook, usePlan } from '../../data/use-store';
import { useNow } from '../../data/use-now';
import { viewFor } from '../../engine/privacy';
import { deviceZone } from '../../engine/time';
import type { Person, Plan } from '../../engine/types';
import { whenLine } from '../../plan/words';
import { layoutStage } from '../../stage/layout';
import { paperOf } from '../../stage/pictures';
import { RibbonStage, type RibbonStageRef } from '../../stage/ribbon-stage';
import { IconButton, LineButton, RibbonButton } from '../../ui/controls';
import { useCalm } from '../../ui/feel';
import { PaperSheet, useFrame } from '../../ui/frame';
import { goBack } from '../../ui/nav';
import { Screen } from '../../ui/screen';
import { T } from '../../ui/text';
import { GUTTER } from '../../ui/theme';

/**
 * One phone, everyone's turn. Each person gets a cover with their name, then
 * the ribbon on their own. Pulling and not pulling end on the same screen, so
 * whoever takes the phone next learns nothing.
 */
export default function Pass() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = usePlan(id);
  // The order is fixed at the start, so nothing jumps while the phone is moving.
  const [people] = useState(() => plan?.people ?? []);
  const [turn, setTurn] = useState(0);
  const [stage, setStage] = useState<'cover' | 'ribbon'>('cover');
  if (!plan || people.length === 0) {
    return (
      <Screen title="Not on this table">
        <RibbonButton label="Back to the table" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const done = turn >= people.length;
  const person = people[turn];
  const next = () => {
    setStage('cover');
    setTurn((t) => t + 1);
  };
  if (stage === 'ribbon' && person) return <Turn key={person.id} plan={plan} person={person} onDone={next} />;
  return <Cover plan={plan} person={done ? null : person} first={turn === 0} onGo={() => (done ? goBack() : setStage('ribbon'))} />;
}

function Cover({ plan, person, first, onGo }: { plan: Plan; person: Person | null; first: boolean; onGo: () => void }) {
  const { width, height } = useFrame();
  const inset = useSafeAreaInsets();
  const { me } = useBook();
  const paper = useMemo(() => paperOf(plan), [plan]);
  const mine = person?.id === me?.id;
  return (
    <View style={styles.fill}>
      <PaperSheet paper={paper} width={width} height={height} scale={(width / 300) * 1.4} style={StyleSheet.absoluteFill} />
      <View style={[styles.close, { top: inset.top + 8 }]}>
        <IconButton icon="close" label="Stop passing the phone" onPress={goBack} style={{ backgroundColor: '#FFFFFF' }} />
      </View>
      <View style={styles.card}>
        <T as="title">{person ? (mine ? 'Your turn' : `Hand it to ${person.name}`) : 'That’s everyone'}</T>
        <T>
          {person
            ? first
              ? 'Everyone gets the phone once, alone. Pull or don’t. Both look the same to the next person.'
              : 'Put it face down on the way. What the last person did is not on this screen or any other.'
            : 'Put the phone where you can all see it, then look.'}
        </T>
        <RibbonButton label={person ? (mine ? 'Show me my end' : `I’m ${person.name}`) : 'See if it tied'} onPress={onGo} />
      </View>
    </View>
  );
}

function Turn({ plan, person, onDone }: { plan: Plan; person: Person; onDone: () => void }) {
  const { width, height, fontScale } = useFrame();
  const inset = useSafeAreaInsets();
  const now = useNow();
  const calm = useCalm();
  const ref = useRef<RibbonStageRef>(null);
  const [start] = useState(() => viewFor(plan, person.id, now).you);
  const [pulled, setPulled] = useState(start.pulled);
  const [head, setHead] = useState(0);
  const paper = useMemo(() => paperOf(plan), [plan]);
  const stageHeight = Math.max(420, height - 170 * Math.min(1.5, fontScale) - inset.bottom);
  const { box, stage, closer } = useMemo(() => layoutStage(width, stageHeight, head + 8, plan.people.length - 1, false), [width, stageHeight, head, plan.people.length]);
  const closed = plan.state !== 'pulling' && !pulled;
  return (
    <View style={styles.fill}>
      <View style={{ height: stageHeight, zIndex: 1 }} pointerEvents="box-none">
        {head > 0 ? (
          <RibbonStage
            ref={ref}
            paper={paper}
            box={box}
            stage={stage}
            closer={closer}
            drawHeight={height}
            look={pulled ? 'held' : 'slack'}
            canPull={!pulled && !closed}
            canUntie={false}
            calm={calm}
            inside={{ x: 0, y: 0, width, height }}
            onCommit={() => {
              setPulled(true);
              store.act(plan.id, { type: 'pull', by: person.id });
            }}
          />
        ) : null}
        <View style={[styles.head, { paddingTop: inset.top + 24 }]} pointerEvents="none" onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))}>
          <T as="head" numberOfLines={2}>
            {plan.title}
          </T>
          <T as="label">{whenLine(plan, now, deviceZone())}</T>
        </View>
      </View>
      <View style={styles.panel}>
        {closed ? (
          <>
            <T>The deadline passed while the phone was going round.</T>
            <RibbonButton label="Pass it on" onPress={onDone} />
          </>
        ) : pulled ? (
          <>
            <T>You’re in, {person.name}. Nobody else will see that unless it ties.</T>
            <RibbonButton label="Pass it on" onPress={onDone} />
          </>
        ) : (
          <>
            <T>{person.name}, pull your end if you’re in. If you’re not, just pass it on.</T>
            <RibbonButton label="Pass it on" onPress={onDone} />
            <LineButton label="Pull without dragging" onPress={() => ref.current?.pull()} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  close: { position: 'absolute', right: 14 },
  card: { marginTop: 'auto', marginBottom: 'auto', marginHorizontal: GUTTER, backgroundColor: '#FFFFFF', padding: GUTTER, gap: 14 },
  head: { position: 'absolute', left: 0, right: 0, paddingHorizontal: GUTTER, gap: 2 },
  panel: { paddingHorizontal: GUTTER, gap: 8 },
});
