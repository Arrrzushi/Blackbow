import { Redirect, router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../data/use-store';
import { layoutStage } from '../stage/layout';
import { RibbonStage, type RibbonStageRef } from '../stage/ribbon-stage';
import { Field, LineButton, RibbonButton } from '../ui/controls';
import { useCalm } from '../ui/feel';
import { useFrame } from '../ui/frame';
import { T } from '../ui/text';
import { GUTTER } from '../ui/theme';

const PAPER = { family: 'blossom', ground: 'lipstick', figure: 'marigold', repeat: 58, tilt: 0.1, seed: 4 } as const;
const PANEL = 196;

/** First run. The one gesture the app is about, before anything else. */
export default function Welcome() {
  const { me } = useBook();
  const { width, height, fontScale } = useFrame();
  const inset = useSafeAreaInsets();
  const calm = useCalm();
  const ref = useRef<RibbonStageRef>(null);
  const [look, setLook] = useState<'slack' | 'bow'>('slack');
  const [name, setName] = useState('');
  const [head, setHead] = useState(0);

  const stageHeight = Math.max(420, height - PANEL * Math.min(1.5, fontScale) - inset.bottom);
  const { box, stage, closer } = useMemo(() => layoutStage(width, stageHeight, head + 20, 2, false), [width, stageHeight, head]);

  if (me) return <Redirect href="/" />;
  const start = (samples: boolean) => {
    store.onboard(name, samples);
    router.replace('/');
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <ScrollView contentContainerStyle={{ minHeight: height, paddingBottom: inset.bottom + 16 }} bounces={false} keyboardShouldPersistTaps="handled">
        <View style={{ height: stageHeight, zIndex: 1 }} pointerEvents="box-none">
          {head > 0 ? (
            <RibbonStage
              ref={ref}
              paper={PAPER}
              box={box}
              stage={stage}
              closer={closer}
              drawHeight={height}
              look={look}
              canPull={look === 'slack'}
              canUntie={false}
              calm={calm}
              inside={{ x: 0, y: 0, width, height }}
              onCommit={() => setLook('bow')}
            />
          ) : null}
          <View style={[styles.head, { paddingTop: inset.top + 30 }]} pointerEvents="none" onLayout={(e) => setHead(Math.round(e.nativeEvent.layout.height))}>
            <T as="title" style={{ maxWidth: 340 }}>
              A plan isn’t real until everyone pulls
            </T>
          </View>
        </View>
        <View style={styles.panel}>
          {look === 'slack' ? (
            <>
              <T>Black Bow is for small plans with people you already know. Two friends have pulled their ends. The last one is yours.</T>
              <LineButton label="Pull without dragging" onPress={() => ref.current?.pull()} />
            </>
          ) : (
            <>
              <Field label="It’s on. What do your friends call you?" placeholder="First name" value={name} onChangeText={setName} maxLength={24} autoCapitalize="words" autoComplete="given-name" returnKeyType="done" onSubmitEditing={() => name.trim() && start(true)} />
              <RibbonButton label="Start with sample plans" disabled={!name.trim()} onPress={() => start(true)} />
              <LineButton label="Start with a clear table" disabled={!name.trim()} onPress={() => start(false)} />
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  head: { position: 'absolute', left: 0, right: 0, paddingHorizontal: GUTTER },
  panel: { paddingHorizontal: GUTTER, gap: 10 },
});
