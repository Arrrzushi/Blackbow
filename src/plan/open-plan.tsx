import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../data/use-store';
import type { PlanView } from '../engine/privacy';
import { countdown, deviceZone } from '../engine/time';
import type { ChecklistItem, Plan } from '../engine/types';
import { looseRibbonImage, paperOf, patchImage, weaveOf } from '../stage/pictures';
import { Field, IconButton, LineButton, RibbonButton } from '../ui/controls';
import { PaperSheet, useFrame } from '../ui/frame';
import { Icon } from '../ui/icons';
import { goBack } from '../ui/nav';
import { T } from '../ui/text';
import { color, GUTTER } from '../ui/theme';
import { Postcard } from './panel';
import { namesOf, whenLine } from './words';

/** Height of the bow at the top of a kept plan. */
const KEPT = 300;

/** Margins of the white inside, shared with the unwrapping animation. */
export function insideOf(width: number, height: number, top: number, wide = false) {
  if (wide) {
    const w = Math.min(640, width - 240);
    return { x: (width - w) / 2, y: 56, width: w, height: height - 56 };
  }
  return { x: 14, y: top + 62, width: width - 28, height: height - top - 62 };
}

/** The parcel after it has been untied: details and a checklist on the open paper. */
export function OpenPlan({ plan, view, now, calm }: { plan: Plan; view: PlanView; now: number; calm: boolean }) {
  const { me } = useBook();
  const { width, height, wide } = useFrame();
  const inset = useSafeAreaInsets();
  const paper = useMemo(() => {
    const p = paperOf(plan);
    return { ...p, ground: p.figure, figure: p.ground };
  }, [plan]);
  const inside = insideOf(width, height, inset.top, wide);
  const kept = plan.state === 'kept';
  const [sure, setSure] = useState(false);
  const started = now >= plan.startsAt;
  const left = countdown(plan.startsAt - now);
  const bow = useMemo(() => (kept ? patchImage(plan.id, paperOf(plan), plan.people.length, Math.round(inside.width), KEPT) : ''), [kept, plan, inside.width]);

  const ribbon = looseRibbonImage(Math.round(inside.width), 120, weaveOf(paper));

  return (
    <View style={styles.fill}>
      <Animated.View entering={calm ? undefined : FadeIn.duration(180)} style={StyleSheet.absoluteFill}>
        <PaperSheet paper={paper} width={width} height={height} scale={wide ? Math.max(1.5, height / 470) : (width / 300) * 1.3} />
      </Animated.View>
      <ScrollView contentContainerStyle={{ paddingTop: inside.y, paddingHorizontal: inside.x, minHeight: '100%' }} keyboardShouldPersistTaps="handled">
        <View style={[styles.sheet, wide && { paddingHorizontal: 48, paddingTop: 40 }, { paddingBottom: inset.bottom + 8 }]}>
          {kept ? <Image source={{ uri: bow }} style={{ width: inside.width, height: KEPT, marginTop: wide ? -40 : -24, marginLeft: wide ? -48 : 2 - GUTTER }} accessible={false} /> : null}
          <View style={{ gap: 4 }}>
            <T as="title">{plan.title}</T>
            {!kept && !started ? (
              <T as="strong">
                {[left.big, left.small, 'to go'].filter(Boolean).join(' ')}
              </T>
            ) : null}
          </View>
          <View style={styles.facts}>
            <Fact label="When" value={whenLine(plan, now, deviceZone())} />
            {plan.place ? <Fact label="Where" value={plan.place} /> : null}
            <Fact label="Who" value={namesOf(plan, view.holding, me)} />
          </View>
          <Checklist plan={plan} readOnly={kept} />
          {kept ? null : started ? (
            <View style={styles.end}>
              <T as="head">Did it happen?</T>
              <RibbonButton
                label="It did. Keep the bow"
                onPress={() => {
                  store.act(plan.id, { type: 'keep' });
                  router.dismissTo('/kept');
                }}
              />
              <LineButton label="It didn’t happen" onPress={() => store.act(plan.id, { type: 'did-not-happen' })} />
            </View>
          ) : (
            <T as="small" tone="soft">
              Once it has started you can sew the bow into your quilt.
            </T>
          )}
          {!kept && !started && plan.sample ? <LineButton label="Sample: skip to after it starts" onPress={() => store.moveSample(plan.id, 'after')} /> : null}
          {kept ? <Postcard plan={plan} quiet /> : null}
          {kept ? (
            <LineButton
              label={sure ? 'Press again to delete it' : 'Take it out of the quilt'}
              onPress={() => {
                if (!sure) return setSure(true);
                store.throwAway(plan.id);
                goBack();
              }}
            />
          ) : null}
          <Image source={{ uri: ribbon }} style={{ width: inside.width, height: 120, marginTop: 'auto', marginLeft: wide ? -48 : 2 - GUTTER }} accessible={false} />
        </View>
      </ScrollView>
      <View style={[styles.bar, { top: inset.top + 8 }]}>
        <IconButton icon="back" label="Back" onPress={goBack} style={styles.onPaper} />
        {plan.sample ? (
          <View style={styles.sample}>
            <T as="tiny">Sample plan</T>
          </View>
        ) : null}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <T as="label" tone="soft" style={{ width: 58 }}>
        {label}
      </T>
      <T selectable style={{ flex: 1 }}>
        {value}
      </T>
    </View>
  );
}

function Checklist({ plan, readOnly }: { plan: Plan; readOnly: boolean }) {
  const [text, setText] = useState('');
  if (readOnly && plan.checklist.length === 0) return null;
  const add = () => {
    if (!text.trim()) return;
    store.act(plan.id, { type: 'item-add', id: `${Date.now().toString(36)}${plan.checklist.length}`, text });
    setText('');
  };
  return (
    <View style={{ gap: 6 }}>
      <T as="head">To bring and do</T>
      <View>
        {plan.checklist.map((item) => (
          <Item key={item.id} item={item} planId={plan.id} readOnly={readOnly} />
        ))}
      </View>
      {readOnly ? null : (
        <Field
          label={plan.checklist.length === 0 ? 'Nothing on the list yet' : 'Add another'}
          placeholder="Cards, a speaker, book the table"
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
          submitBehavior="submit"
          maxLength={80}
          returnKeyType="done"
          end={text.trim() ? <IconButton icon="plus" label="Add to the list" onPress={add} /> : null}
        />
      )}
    </View>
  );
}

function Item({ item, planId, readOnly }: { item: ChecklistItem; planId: string; readOnly: boolean }) {
  return (
    <View style={styles.item}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: item.done, disabled: readOnly }}
        accessibilityLabel={item.text}
        disabled={readOnly}
        onPress={() => store.act(planId, { type: 'item-toggle', id: item.id })}
        style={styles.tick}
      >
        <View style={[styles.box, item.done && { backgroundColor: color.ink }]}>{item.done ? <Icon name="check" size={16} color="#FFFFFF" /> : null}</View>
        <T style={[{ flex: 1 }, item.done && styles.done]}>{item.text}</T>
      </Pressable>
      {readOnly ? null : <IconButton icon="close" label={`Remove ${item.text}`} onPress={() => store.act(planId, { type: 'item-remove', id: item.id })} />}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  sheet: { flexGrow: 1, backgroundColor: '#FFFFFF', paddingHorizontal: GUTTER - 2, paddingTop: 24, gap: 24 },
  facts: { gap: 8 },
  fact: { flexDirection: 'row', gap: 10, alignItems: 'baseline' },
  end: { gap: 10, paddingTop: 6 },
  item: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: color.line },
  tick: { flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 24, height: 24, borderWidth: 2, borderColor: color.ink, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  done: { color: color.soft, textDecorationLine: 'line-through' },
  bar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  onPaper: { backgroundColor: '#FFFFFF' },
  sample: { backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 5 },
});
