import { Redirect, router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../data/use-store';
import { INKS, paperFor } from '../engine/paper';
import { layoutStage } from '../stage/layout';
import { RibbonStage, type RibbonStageRef } from '../stage/ribbon-stage';
import { Field, LineButton, RibbonButton } from '../ui/controls';
import { useCalm } from '../ui/feel';
import { BottomSheet, HangingTag, useFrame } from '../ui/frame';
import { Tag } from '../ui/tag';
import { T } from '../ui/text';

/** Plans to show the papers with. The words print the paper. */
const SHOW = [
  { title: 'Momos on Friday', hour: 19 },
  { title: 'Film tonight', hour: 21, turn: 11 },
  { title: 'Football on Sunday', hour: 8 },
  { title: 'Kites, if it’s windy', hour: 15 },
  { title: 'Chai now', hour: 17 },
].map((s) => ({ title: s.title, paper: paperFor({ ...s, people: 3 }) }));
const FRIENDS = 3;
const PANEL = 152;

/** First run. The one gesture the app is about, before anything else. */
export default function Welcome() {
  const { me } = useBook();
  const frame = useFrame(540);
  const { width, height, fontScale, wide } = frame;
  const inset = useSafeAreaInsets();
  const calm = useCalm();
  const ref = useRef<RibbonStageRef>(null);
  const [look, setLook] = useState<'wrapped' | 'slack' | 'bow'>('wrapped');
  const [name, setName] = useState('');
  const [head, setHead] = useState(0);
  const [hole, setHole] = useState<{ x: number; y: number } | null>(null);
  const [sheet, setSheet] = useState(0);
  const [held, setHeld] = useState(false);
  const [asked, setAsked] = useState(false);

  // It arrives wrapped, hands out its ends, then shows a few more papers.
  useEffect(() => {
    const t = setTimeout(() => setLook((l) => (l === 'wrapped' ? 'slack' : l)), calm ? 0 : 520);
    return () => clearTimeout(t);
  }, [calm]);
  useEffect(() => {
    if (calm || held || look !== 'slack' || sheet >= SHOW.length) return;
    const t = setTimeout(() => setSheet((s) => s + 1), sheet === 0 ? 2600 : 2900);
    return () => clearTimeout(t);
  }, [calm, held, look, sheet]);

  const { title, paper } = SHOW[sheet % SHOW.length];
  const stageHeight = wide ? height : Math.max(440, height - PANEL * Math.min(1.5, fontScale) - inset.bottom);
  const { box, stage } = useMemo(
    () => layoutStage({ width, height: stageHeight, top: head + 10, friends: FRIENDS, tagLeft: wide ? frame.tag.left : undefined }),
    [width, stageHeight, head, wide, frame.tag.left],
  );

  const ready = wide ? hole !== null : head > 0;
  // Someone quick can ask before the ends are out. The pull waits for them.
  useEffect(() => {
    if (asked && ready && look === 'slack') ref.current?.pull();
  }, [asked, ready, look]);

  if (me) return <Redirect href="/" />;
  const start = (samples: boolean) => {
    store.onboard(name, samples);
    router.replace('/');
  };
  const tied = look === 'bow';
  const words = tied ? (
    <>
      <T as={wide ? 'title' : 'head'}>It’s on</T>
      <Field label="What do your friends call you?" placeholder="First name" value={name} onChangeText={setName} maxLength={24} autoCapitalize="words" autoComplete="given-name" returnKeyType="done" onSubmitEditing={() => name.trim() && start(true)} />
      <RibbonButton label="Start with sample plans" disabled={!name.trim()} onPress={() => start(true)} />
      <LineButton label="Start with a clear table" disabled={!name.trim()} onPress={() => start(false)} />
    </>
  ) : (
    <>
      {wide ? <T as="hero">A plan isn’t real until everyone pulls</T> : null}
      <T>Three friends have pulled their ends. The last one is yours. {wide ? 'Take the cut end of the ribbon and pull it down.' : 'Pull it down.'}</T>
      <LineButton label="Pull without dragging" onPress={() => setAsked(true)} />
    </>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <View style={styles.fill}>
        {/* The colour of the paper, until the canvas has drawn its first frame. */}
        <View style={[styles.under, { height: box.y + box.height + box.depth, backgroundColor: INKS[paper.ground] }]} />
        <View style={{ height: stageHeight }} pointerEvents="box-none">
          {ready ? (
            <RibbonStage
              ref={ref}
              paper={paper}
              box={box}
              stage={stage}
              drawHeight={height}
              look={look}
              canPull={look === 'slack'}
              canUntie={false}
              string={wide ? hole : null}
              calm={calm}
              inside={{ x: 0, y: 0, width, height }}
              onGrab={() => setHeld(true)}
              onCommit={() => setLook('bow')}
            />
          ) : null}
          {wide ? null : (
            <View style={[styles.head, { paddingTop: inset.top + 18 }]} pointerEvents="none" onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))}>
              <Tag tilt={-1.4} cut={22} style={styles.headTag}>
                <T as="hero">A plan isn’t real until everyone pulls</T>
              </Tag>
            </View>
          )}
          <View style={[styles.eg, wide ? { left: 40, bottom: 40 } : { right: 14, top: head + 2 }]} pointerEvents="none">
            <Tag tilt={wide ? -2 : 2}>
              <T as="tag">{title}</T>
            </Tag>
          </View>
        </View>
        {wide ? null : (
          <BottomSheet min={height - stageHeight} max={height * 0.62}>
            {words}
          </BottomSheet>
        )}
      </View>
      {wide ? (
        <HangingTag frame={frame} onHole={setHole}>
          {words}
        </HangingTag>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  under: { position: 'absolute', left: 0, right: 0, top: 0 },
  head: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 16, zIndex: 2 },
  headTag: { paddingLeft: 40, paddingRight: 18, paddingVertical: 14 },
  eg: { position: 'absolute', zIndex: 2 },
});
