import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useNow } from '../data/use-now';
import { store, useBook } from '../data/use-store';
import { paperFor } from '../engine/paper';
import { offersFor } from '../engine/quick';
import { addDays, dayNumber, deadlineOptions, deviceZone, formatWhen, MINUTE, monthName, toEpoch, wallTime, weekday, zoneCity, type DeadlineId } from '../engine/time';
import { MAX_PEOPLE } from '../engine/types';
import { listNames } from '../plan/words';
import { ParcelScreen, TagTitle } from '../stage/parcel-screen';
import { Choice, Field, IconButton, RibbonButton } from '../ui/controls';
import { useCalm } from '../ui/feel';
import { useFrame } from '../ui/frame';
import { goBack } from '../ui/nav';
import { T } from '../ui/text';
import { color, GUTTER } from '../ui/theme';
import { TimeTape } from '../wrap/time-tape';

const HEADS = ['What’s the plan?', 'When?', 'Who’s in on it?'];
const DAYS = 28;
const TAG = 540;
/** Side paddings of the hanging tag. */
const TAG_PAD = 52 + 36;
const QUARTER = 15;

export default function Wrap() {
  const given = useLocalSearchParams<{ from?: string; title?: string; at?: string; who?: string }>();
  const { me, people, plans } = useBook();
  const now = useNow(15000);
  const calm = useCalm();
  const { width, wide, tag } = useFrame(TAG);
  const room = wide ? tag.width - TAG_PAD : width;
  const tz = deviceZone();
  const today = wallTime(now, tz);

  // Wrapping something again starts from what it was.
  const [old] = useState(() => plans.find((p) => p.id === given.from));
  const [step, setStep] = useState(0);
  const [title, setTitle] = useState(old?.title ?? given.title ?? '');
  const [place, setPlace] = useState(old?.place ?? '');
  const [turn, setTurn] = useState(old?.paperTurn ?? 0);
  const [{ day, minutes }, setWhen] = useState(() => {
    const at = Number(given.at) || 0;
    if (at > now) {
      const w = wallTime(at, tz);
      return { day: dayNumber(at, tz) - dayNumber(now, tz), minutes: w.hour * 60 + Math.floor(w.minute / QUARTER) * QUARTER };
    }
    const w = old ? wallTime(old.startsAt, old.tz) : { hour: 19, minute: 30 };
    return { day: 1, minutes: w.hour * 60 + Math.floor(w.minute / QUARTER) * QUARTER };
  });
  const [deadlineId, setDeadlineId] = useState<DeadlineId | null>(null);
  const [picked, setPicked] = useState<string[]>(() => {
    const ids = given.who?.split(',') ?? old?.people.map((p) => p.id) ?? [];
    return people.filter((p) => ids.includes(p.id)).map((p) => p.id);
  });
  const [newName, setNewName] = useState('');
  const [tying, setTying] = useState(false);

  // Paper waits for a pause in typing, so it changes per word and not per letter.
  const [settled, setSettled] = useState(title);
  useEffect(() => {
    const t = setTimeout(() => setSettled(title), 420);
    return () => clearTimeout(t);
  }, [title]);

  const startsAt = toEpoch({ ...addDays(today, day), hour: Math.floor(minutes / 60), minute: minutes % 60 }, tz);
  const past = startsAt <= now + 20 * MINUTE;
  const offers = offersFor(settled, now, tz);
  const options = deadlineOptions(startsAt, tz, now);
  const deadline = options.find((o) => o.id === deadlineId) ?? options.find((o) => o.id === 'night-before') ?? options[0];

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
  const changeMinutes = useCallback((m: number) => setWhen((was) => ({ ...was, minutes: m })), []);

  const finish = () => {
    setTying(true);
    const plan = store.wrap({ title, place, startsAt, tz, deadline: deadline.at, friends, paperTurn: turn });
    if (old?.state === 'expired') store.throwAway(old.id);
    setTimeout(() => router.replace({ pathname: '/plan/[id]', params: { id: plan.id } }), calm ? 0 : 700);
  };

  if (!me) return <Redirect href="/welcome" />;
  const next = step < 2 ? <RibbonButton label={step === 0 ? 'Next, when' : 'Next, who'} disabled={!ready} onPress={() => setStep(step + 1)} /> : <RibbonButton label="Wrap it" disabled={!ready || tying} onPress={finish} />;

  return (
    <ParcelScreen
      form
      tagWidth={TAG}
      paper={paper}
      friends={friends}
      look={tying ? 'wrapped' : 'bare'}
      wound={step}
      bar={
        <>
          <IconButton icon={step === 0 ? 'close' : 'back'} label={step === 0 ? 'Stop wrapping' : 'Back a step'} onPress={back} style={styles.onPaper} />
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityHint="Swaps the wrapping paper" onPress={() => setTurn(turn + 1)} style={[styles.onPaper, styles.other, wide && { marginRight: width - tag.left + 10 }]}>
            <T as="label">Other paper</T>
          </Pressable>
        </>
      }
      about={
        <>
          <TagTitle faint={!title.trim()}>{title.trim() || 'Your plan'}</TagTitle>
          {step > 0 ? <T as={wide ? 'strong' : 'label'}>{formatWhen(startsAt, tz, now)}</T> : null}
          {place.trim() ? (
            <T as={wide ? 'body' : 'small'} tone="soft" numberOfLines={1}>
              {place.trim()}
            </T>
          ) : null}
          {step > 1 && friends.length > 0 ? (
            <T as={wide ? 'body' : 'small'} tone="soft" numberOfLines={2}>
              With {listNames(friends.map((f) => f.name))}
            </T>
          ) : null}
        </>
      }
      panel={
        tying ? null : (
          <>
            <View>
              <T as="small" tone="soft" accessibilityLiveRegion="polite">
                Step {step + 1} of 3
              </T>
              <T as="title">{HEADS[step]}</T>
            </View>
            {step === 0 ? (
              <>
                <Field label="Say it like a text" placeholder="Momos and a long walk" big value={title} onChangeText={setTitle} maxLength={60} autoFocus={!title} returnKeyType="next" onSubmitEditing={() => ready && setStep(1)} />
                <Field label="Where, if you know" placeholder="Gate 2, by the big tree" value={place} onChangeText={setPlace} maxLength={60} onSubmitEditing={() => ready && setStep(1)} />
                <T as="small" tone="soft">
                  The words pick the pattern, the hour picks the colours.
                </T>
              </>
            ) : step === 1 ? (
              <>
                <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Suggested times">
                  {offers.map((o) => (
                    <Choice
                      key={o.at}
                      label={o.label}
                      picked={o.at === startsAt}
                      onPress={() => {
                        const w = wallTime(o.at, tz);
                        setWhen({ day: dayNumber(o.at, tz) - dayNumber(now, tz), minutes: w.hour * 60 + w.minute });
                      }}
                    />
                  ))}
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={wide ? { flexGrow: 0 } : styles.bleed} contentContainerStyle={{ paddingHorizontal: wide ? 0 : GUTTER, gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel="Day">
                  {Array.from({ length: DAYS }, (_, i) => {
                    const w = addDays(today, i);
                    const on = i === day;
                    return (
                      <Pressable
                        key={i}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        aria-checked={on}
                        accessibilityLabel={`${weekday(w)} ${w.day} ${monthName(w)}`}
                        onPress={() => setWhen((was) => ({ ...was, day: i }))}
                        style={[styles.day, on && { backgroundColor: color.ink }]}
                      >
                        <T as="tiny" tone={on ? 'white' : 'soft'} maxFontSizeMultiplier={1.2}>
                          {i === 0 ? 'Today' : weekday(w)}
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
                <View style={wide ? null : styles.bleed}>
                  <TimeTape minutes={minutes} onChange={changeMinutes} width={room} calm={calm} />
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
                    <View style={styles.row}>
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
                  <View style={styles.row}>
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
                        : `${count} of you. If it doesn’t tie, nobody is told who didn’t pull.`}
                </T>
              </>
            )}
            {next}
          </>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  onPaper: { backgroundColor: '#FFFFFF' },
  other: { height: 44, borderRadius: 22, paddingHorizontal: 18, justifyContent: 'center' },
  bleed: { marginHorizontal: -GUTTER, flexGrow: 0 },
  day: { width: 60, minHeight: 74, alignItems: 'center', justifyContent: 'center', borderRadius: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
