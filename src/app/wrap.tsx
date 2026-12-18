import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../data/use-store';
import { useNow } from '../data/use-now';
import { paperFor } from '../engine/paper';
import { addDays, dayNumber, deadlineOptions, deviceZone, formatWhen, MINUTE, monthName, toEpoch, wallTime, weekday, zoneCity, type DeadlineId } from '../engine/time';
import { MAX_PEOPLE } from '../engine/types';
import { Choice, Field, IconButton, LineButton, RibbonButton } from '../ui/controls';
import { useCalm } from '../ui/feel';
import { useFrame } from '../ui/frame';
import { goBack } from '../ui/nav';
import { T } from '../ui/text';
import { color, GUTTER } from '../ui/theme';
import { TimeTape } from '../wrap/time-tape';
import { WrapParcel } from '../wrap/wrap-parcel';

const HEADS = ['What’s the plan?', 'When?', 'Who’s in on it?'];
const DAYS = 28;

export default function Wrap() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const { me, people, plans } = useBook();
  const now = useNow(15000);
  const calm = useCalm();
  const inset = useSafeAreaInsets();
  const { width, height } = useFrame();
  const tz = deviceZone();

  // Wrapping something again starts from what it was.
  const [old] = useState(() => plans.find((p) => p.id === from));
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(old?.title ?? '');
  const [place, setPlace] = useState(old?.place ?? '');
  const [turn, setTurn] = useState(old?.paperTurn ?? 0);
  const [day, setDay] = useState(1);
  const [minutes, setMinutes] = useState(() => {
    if (!old) return 19 * 60;
    const w = wallTime(old.startsAt, old.tz);
    return w.hour * 60 + Math.floor(w.minute / 15) * 15;
  });
  const [deadlineId, setDeadlineId] = useState<DeadlineId>('night-before');
  const [picked, setPicked] = useState<string[]>(() => old?.people.filter((p) => p.id !== me?.id && people.some((q) => q.id === p.id)).map((p) => p.id) ?? []);
  const [newName, setNewName] = useState('');
  const [tying, setTying] = useState(false);

  // Paper waits for a pause in typing, so it changes per word and not per letter.
  const [settled, setSettled] = useState(title);
  useEffect(() => {
    const t = setTimeout(() => setSettled(title), 260);
    return () => clearTimeout(t);
  }, [title]);

  const today = wallTime(now, tz);
  const startsAt = toEpoch({ ...addDays(today, day), hour: Math.floor(minutes / 60), minute: minutes % 60 }, tz);
  const past = startsAt <= now + 20 * MINUTE;
  const options = deadlineOptions(startsAt, tz, now);
  const deadline = options.find((o) => o.id === deadlineId) ?? options[Math.min(1, options.length - 1)];

  const hour = Math.floor(minutes / 60);
  const count = picked.length + 1;
  const paper = useMemo(() => paperFor({ title: settled, hour, people: Math.max(2, count), turn }), [settled, hour, count, turn]);

  const friends = people.filter((p) => picked.includes(p.id));
  const full = picked.length >= MAX_PEOPLE - 1;
  const ready = [title.trim().length > 0, !past, picked.length > 0][step];

  const toggle = (id: string) => setPicked((was) => (was.includes(id) ? was.filter((x) => x !== id) : was.length < MAX_PEOPLE - 1 ? [...was, id] : was));
  const addFriend = () => {
    const p = store.addPerson(newName);
    if (!p) return;
    setNewName('');
    if (!full) setPicked((was) => [...was, p.id]);
  };
  const back = () => (step === 0 ? goBack() : setStep(step - 1));
  const changeMinutes = useCallback((m: number) => setMinutes(m), []);

  const finish = () => {
    setTying(true);
    const plan = store.wrap({ title, place, startsAt, tz, deadline: deadline.at, friends, paperTurn: turn });
    if (old?.state === 'expired') store.throwAway(old.id);
    setTimeout(() => router.replace({ pathname: '/plan/[id]', params: { id: plan.id } }), calm ? 0 : 620);
  };

  const parcelHeight = Math.max(170, Math.min(250, height * 0.28));
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      <View style={[styles.bar, { paddingTop: inset.top + 6 }]}>
        <IconButton icon={step === 0 ? 'close' : 'back'} label={step === 0 ? 'Stop wrapping' : 'Back a step'} onPress={back} />
        <T as="small" tone="soft" accessibilityLiveRegion="polite" style={{ flex: 1 }}>
          Step {step + 1} of 3
        </T>
        <LineButton label="Other paper" hint="Swaps the wrapping paper" onPress={() => setTurn(turn + 1)} />
      </View>
      <WrapParcel paper={paper} width={width} height={parcelHeight} wound={tying ? 3 : step} calm={calm} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <T as="title">{HEADS[step]}</T>
        {step === 0 ? (
          <>
            <Field label="Say it like a text" placeholder="Momos and a long walk" big value={title} onChangeText={setTitle} maxLength={60} autoFocus={!old} returnKeyType="next" />
            <Field label="Where, if you know" placeholder="Gate 2, by the big tree" value={place} onChangeText={setPlace} maxLength={60} onSubmitEditing={() => ready && setStep(1)} />
            <T as="small" tone="soft">
              The words pick the pattern, the hour picks the colours, and more people make a busier print.
            </T>
          </>
        ) : step === 1 ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Day">
              {Array.from({ length: DAYS }, (_, i) => {
                const w = addDays(today, i);
                const on = i === day;
                const name = i === 0 ? 'Today' : i === 1 ? 'Tmrw' : weekday(w);
                return (
                  <Pressable
                    key={i}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    aria-checked={on}
                    accessibilityLabel={`${weekday(w)} ${w.day} ${monthName(w)}`}
                    onPress={() => setDay(i)}
                    style={[styles.day, on && { backgroundColor: color.ink }]}
                  >
                    <T as="tiny" tone={on ? 'white' : 'soft'} maxFontSizeMultiplier={1.2}>
                      {name}
                    </T>
                    <T as="head" tone={on ? 'white' : 'ink'} maxFontSizeMultiplier={1.2}>
                      {w.day}
                    </T>
                    <T as="tiny" tone={on ? 'white' : 'soft'} maxFontSizeMultiplier={1.2}>
                      {monthName(w)}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.bleed}>
              <TimeTape minutes={minutes} onChange={changeMinutes} width={width} calm={calm} />
            </View>
            {past ? (
              <T tone="wrong" as="strong" accessibilityRole="alert">
                {dayNumber(startsAt, tz) === dayNumber(now, tz) ? 'That’s too soon to get anyone to pull. Pick a later time.' : 'That time has passed.'}
              </T>
            ) : (
              <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Deadline">
                <T as="label" tone="soft">
                  It has to tie by
                </T>
                <View style={styles.wrapRow}>
                  {options.map((o) => (
                    <Choice key={o.id} label={o.label} detail={formatWhen(o.at, tz, now)} picked={o.id === deadline.id} onPress={() => setDeadlineId(o.id)} />
                  ))}
                </View>
                <T as="small" tone="soft">
                  Times are in this phone’s zone, {zoneCity(tz)}. Friends elsewhere see both clocks.
                </T>
              </View>
            )}
          </>
        ) : (
          <>
            {people.length > 0 ? (
              <View style={styles.wrapRow}>
                {people.map((p) => {
                  const on = picked.includes(p.id);
                  return <Choice key={p.id} role="checkbox" label={p.name} detail={p.sample ? 'Sample' : undefined} picked={on} disabled={full && !on} onPress={() => toggle(p.id)} />;
                })}
              </View>
            ) : null}
            <Field
              label={people.length > 0 ? 'Someone else' : 'Add the first friend'}
              placeholder="First name"
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={addFriend}
              submitBehavior="submit"
              maxLength={24}
              autoCapitalize="words"
              end={newName.trim() ? <IconButton icon="plus" label={`Add ${newName.trim()}`} onPress={addFriend} /> : null}
            />
            <T as="small" tone={picked.length === 1 ? 'ink' : 'soft'}>
              {picked.length === 0
                ? 'Between one and five friends.'
                : picked.length === 1
                  ? 'With only two of you, a ribbon that doesn’t tie tells you who didn’t pull. Add a third and it can’t.'
                  : full
                    ? 'Six ends is all a ribbon has.'
                    : `${count} of you. If it doesn’t tie, nobody can tell who didn’t pull.`}
            </T>
          </>
        )}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: inset.bottom + 14 }]}>
        {step < 2 ? (
          <RibbonButton label={step === 0 ? 'Next, when' : 'Next, who'} disabled={!ready} onPress={() => setStep(step + 1)} />
        ) : (
          <RibbonButton label="Wrap it" disabled={!ready || tying} onPress={finish} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: GUTTER },
  body: { paddingHorizontal: GUTTER, paddingTop: 2, paddingBottom: 24, gap: 18 },
  bleed: { marginHorizontal: -GUTTER, flexGrow: 0 },
  day: { width: 60, minHeight: 74, alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  foot: { paddingHorizontal: GUTTER, paddingTop: 10 },
});
