import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNow } from '../data/use-now';
import { store, useBook } from '../data/use-store';
import { decodeInvite, type Invite } from '../engine/link';
import { deviceZone, formatWhenInline } from '../engine/time';
import { readCode, type Card } from '../engine/wire';
import { whenLine } from '../plan/words';
import { ParcelScreen, TagTitle } from '../stage/parcel-screen';
import { paperOf } from '../stage/pictures';
import { Choice, Field, IconButton, LineButton, RibbonButton } from '../ui/controls';
import { useFrame } from '../ui/frame';
import { goBack } from '../ui/nav';
import { Screen } from '../ui/screen';
import { T } from '../ui/text';

const PROBLEMS = {
  damaged: 'Part of the link is missing. Ask for it again, and copy the whole thing.',
  'newer-version': 'This invite was made with a newer Black Bow. Update the app, then open it again.',
  closed: 'The deadline for this one has passed, so there is nothing left to pull.',
} as const;

/** Where an invite lands. A short code opens a shared plan, a long link carries the plan itself. */
export default function Join() {
  const { c, d } = useLocalSearchParams<{ c?: string; d?: string }>();
  if (d) return <FromLink packed={d} />;
  const code = readCode(c ?? '');
  return code ? <FromCode key={code} code={code} /> : <AskCode wrong={!!c} />;
}

const toTable = () => router.replace('/');
const open = (id: string) => router.replace({ pathname: '/plan/[id]', params: { id } });

function AskCode({ wrong }: { wrong: boolean }) {
  const [text, setText] = useState('');
  const code = readCode(text);
  const [tried, setTried] = useState(wrong);
  const go = () => (code ? router.setParams({ c: code }) : setTried(true));
  if (!store.online) {
    return (
      <Screen title="Nothing to join here" loose>
        <T>This build of Black Bow has no server, so there are no codes to look up. Ask whoever wrapped the plan for the full link.</T>
        <RibbonButton label="Go to the table" onPress={toTable} />
      </Screen>
    );
  }
  return (
    <Screen title="Join with a code">
      <T>Eight letters and numbers, from whoever wrapped the plan.</T>
      <Field
        big
        label="Code"
        placeholder="BQ7K M2XT"
        value={text}
        onChangeText={(t) => {
          setText(t);
          setTried(false);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        autoFocus
        maxLength={12}
        onSubmitEditing={go}
      />
      {tried && !code ? (
        <T as="strong" tone="wrong" accessibilityRole="alert">
          That isn’t a whole code. They have eight characters and no vowels, zeros or ones.
        </T>
      ) : null}
      <RibbonButton label="Find the parcel" disabled={!text.trim()} onPress={go} />
    </Screen>
  );
}

type Found = { card: Card } | { trouble: 'offline' | 'missing' } | null;

function FromCode({ code }: { code: string }) {
  const { plans } = useBook();
  const now = useNow();
  const [found, setFound] = useState<Found>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let on = true;
    void store.look(code).then((got) => {
      if (on) setFound(got.ok ? { card: got.value } : { trouble: got.why === 'offline' ? 'offline' : 'missing' });
    });
    return () => {
      on = false;
    };
  }, [code, tries]);

  const here = plans.find((p) => p.shared?.code === code);
  if (here) return <Already title={here.title} id={here.id} />;
  if (!store.online) return <AskCode wrong={false} />;
  if (!found) {
    return (
      <Screen title="Finding the parcel" loose>
        <T>Looking up your invite.</T>
      </Screen>
    );
  }
  if ('trouble' in found) {
    return found.trouble === 'offline' ? (
      <Screen title="Can’t reach it right now" loose>
        <T>The server didn’t answer. Your invite is fine, so check your connection and try again.</T>
        <RibbonButton label="Try again" onPress={() => (setFound(null), setTries(tries + 1))} />
        <LineButton label="Go to the table" onPress={toTable} />
      </Screen>
    ) : (
      <Screen title="No parcel with that code" loose>
        <T>Either a letter is off, or the plan is over and its parcel has been cleared away.</T>
        <RibbonButton label="Type the code again" onPress={() => router.setParams({ c: '' })} />
        <LineButton label="Go to the table" onPress={toTable} />
      </Screen>
    );
  }
  const { card } = found;
  if (card.state === 'expired' || (card.state === 'pulling' && card.deadline <= now)) return <Closed />;
  return (
    <Pick
      invite={card}
      now={now}
      note={card.state === 'pulling' ? `It has to tie by ${formatWhenInline(card.deadline, deviceZone(), now)}. Nobody sees whether you pull.` : 'This one has already tied.'}
      take={async (seat) => {
        const r = await store.join(code, seat);
        if (r.ok) open(r.planId);
        return r.ok;
      }}
    />
  );
}

/** Without a server the plan arrives inside the link and lives on this device. */
function FromLink({ packed }: { packed: string }) {
  const { plans } = useBook();
  const now = useNow();
  const decoded = useMemo(() => decodeInvite(packed), [packed]);
  if (!decoded.ok) {
    return (
      <Screen title="This invite won’t open" loose>
        <T>{PROBLEMS[decoded.why]}</T>
        <RibbonButton label="Go to the table" onPress={toTable} />
      </Screen>
    );
  }
  const { invite } = decoded;
  if (plans.some((p) => p.id === invite.id)) return <Already title={invite.title} id={invite.id} />;
  if (invite.deadline <= now) return <Closed />;
  return (
    <Pick
      invite={invite}
      now={now}
      note="This plan lives on one phone at a time. Your copy stays here and a pull on it doesn’t reach the others, so meet up and pass one phone round."
      take={async (seat) => {
        const r = store.accept(invite, seat);
        if (r.ok) open(r.planId);
        return r.ok;
      }}
    />
  );
}

function Closed() {
  return (
    <Screen title="Too late for this one" loose>
      <T>{PROBLEMS.closed}</T>
      <RibbonButton label="Go to the table" onPress={toTable} />
    </Screen>
  );
}

function Already({ title, id }: { title: string; id: string }) {
  return (
    <Screen title={title}>
      <T>This parcel is already on your table.</T>
      <RibbonButton label="Open it" onPress={() => open(id)} />
    </Screen>
  );
}

/** The parcel, and one question: which of these names is yours? */
function Pick({ invite, now, note, take }: { invite: Invite | Card; now: number; note: string; take: (seat: string) => Promise<boolean> }) {
  const { me } = useBook();
  const { wide } = useFrame();
  const [who, setWho] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const paper = useMemo(() => paperOf(invite), [invite]);
  const from = invite.people.find((p) => p.id === invite.wrapperId)?.name ?? 'A friend';
  const seats = invite.people.filter((p) => p.id !== invite.wrapperId);
  const accept = async () => {
    const name = invite.people.find((p) => p.id === who)?.name;
    if (!who || !name) return;
    setBusy(true);
    setFailed(false);
    if (!me) store.onboard(name, false);
    if (!(await take(who))) {
      setBusy(false);
      setFailed(true);
    }
  };
  return (
    <ParcelScreen
      paper={paper}
      friends={seats}
      look="wrapped"
      words={230 + Math.max(0, seats.length - 3) * 24}
      bar={<IconButton icon="close" label="Not now" onPress={goBack} style={styles.onPaper} />}
      about={
        <>
          <TagTitle>{invite.title}</TagTitle>
          <T as={wide ? 'strong' : 'label'}>{whenLine(invite, now, deviceZone())}</T>
          {invite.place ? (
            <T as={wide ? 'body' : 'small'} tone="soft" numberOfLines={2}>
              {invite.place}
            </T>
          ) : null}
        </>
      }
      panel={
        <>
          <View style={{ gap: 3 }}>
            <T as="head">{seats.length === 1 ? `${from} wrapped this for you` : `${from} wrapped this. Which one are you?`}</T>
            <T>{note}</T>
          </View>
          <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Which one are you?">
            {seats.map((p) => (
              <Choice key={p.id} label={p.name} picked={who === p.id} onPress={() => setWho(p.id)} />
            ))}
          </View>
          {failed ? (
            <T as="strong" tone="wrong" accessibilityRole="alert">
              That didn’t go through. Check your connection and try again.
            </T>
          ) : null}
          <RibbonButton label={busy ? 'Taking your end' : 'Take my end'} disabled={!who || busy} onPress={() => void accept()} />
        </>
      }
    />
  );
}

const styles = StyleSheet.create({
  onPaper: { backgroundColor: '#FFFFFF' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
