import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { store, useBook } from '../data/use-store';
import { lastCrew, quickDeadline, quickTimes, type Quick } from '../engine/quick';
import { deviceZone, formatDay, formatWhenInline } from '../engine/time';
import { MAX_PEOPLE } from '../engine/types';
import { boxSize, PAD, paperOf, parcelImage } from '../stage/pictures';
import { Choice, Field, IconButton, LineButton, RibbonButton } from '../ui/controls';
import { Sheet } from '../ui/sheet';
import { T } from '../ui/text';

/** The second of the two taps. Everything is filled in already, and can be changed. */
export function QuickSheet({ quick, now, onClose }: { quick: Quick; now: number; onClose: () => void }) {
  const { me, people, plans } = useBook();
  const tz = deviceZone();
  const [times] = useState(() => quickTimes(quick, now, tz));
  const [at, setAt] = useState(quick.startsAt);
  const [picked, setPicked] = useState(() => lastCrew(plans, people, me?.id ?? ''));
  const [name, setName] = useState('');
  const full = picked.length >= MAX_PEOPLE - 1;
  const deadline = quickDeadline(at, tz, now);
  const paper = useMemo(
    () => paperOf({ title: quick.title, startsAt: at, tz, people: Array.from({ length: Math.max(2, picked.length + 1) }), paperTurn: 0 }),
    [quick.title, at, tz, picked.length],
  );
  const width = 128;
  const size = boxSize(paper, width);
  const toggle = (id: string) => setPicked((was) => (was.includes(id) ? was.filter((x) => x !== id) : full ? was : [...was, id]));
  const add = () => {
    const person = store.addPerson(name);
    if (!person) return;
    setName('');
    if (!full) setPicked((was) => [...was, person.id]);
  };
  const go = () => {
    const plan = store.wrap({ title: quick.title, place: '', startsAt: at, tz, deadline, friends: people.filter((p) => picked.includes(p.id)), paperTurn: 0 });
    if (store.online && !plan.sample) void store.handOut(plan.id);
    else store.act(plan.id, { type: 'hand-out' });
    onClose();
    router.push({ pathname: '/plan/[id]', params: { id: plan.id } });
  };
  return (
    <Sheet open title={quick.title} onClose={onClose}>
      <View style={styles.top}>
        <Image source={{ uri: parcelImage({ id: quick.id, paper, look: 'knot', people: picked.length + 1 }, width) }} style={{ width: width + PAD * 2, height: size.height + PAD * 2, margin: -PAD }} accessible={false} />
        <View style={styles.when}>
          <T as="label">{formatDay(at, tz, now)}</T>
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Time">
            {times.map((t) => (
              <Choice key={t.at} label={t.label} picked={t.at === at} onPress={() => setAt(t.at)} />
            ))}
          </View>
        </View>
      </View>
      {people.length > 0 ? (
        <View style={{ gap: 8 }}>
          <T as="label" tone="soft">
            With
          </T>
          <View style={styles.row}>
            {people.map((p) => {
              const on = picked.includes(p.id);
              return <Choice key={p.id} role="checkbox" label={p.name} picked={on} disabled={full && !on} onPress={() => toggle(p.id)} />;
            })}
          </View>
        </View>
      ) : (
        <Field label="With" placeholder="First name" value={name} onChangeText={setName} onSubmitEditing={add} submitBehavior="submit" maxLength={24} autoCapitalize="words" end={name.trim() ? <IconButton icon="plus" label={`Add ${name.trim()}`} onPress={add} /> : null} />
      )}
      <RibbonButton label="Hand out the ends" disabled={picked.length === 0} onPress={go} />
      <T as="small" tone="soft">
        It has to tie by {formatWhenInline(deadline, tz, now)}.{picked.length === 1 ? ' With only two of you, a ribbon that doesn’t tie tells you who didn’t pull.' : ''}
      </T>
      <LineButton
        label="Change the words, place or day"
        onPress={() => {
          onClose();
          router.push({ pathname: '/wrap', params: { title: quick.title, at: String(at), who: picked.join(',') } });
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 20, paddingTop: 4, paddingBottom: 8 },
  when: { flex: 1, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
