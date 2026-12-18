import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { store, useBook } from '../data/use-store';
import { decodeInvite } from '../engine/link';
import { deviceZone, formatWhenInline } from '../engine/time';
import { whenLine } from '../plan/words';
import { PAD, paperOf, parcelImage } from '../stage/pictures';
import { Choice, Field, RibbonButton } from '../ui/controls';
import { Screen } from '../ui/screen';
import { T } from '../ui/text';

const PROBLEMS = {
  damaged: 'Part of the link is missing. Ask for it again, and copy the whole thing.',
  'newer-version': 'This invite was made with a newer Black Bow. Update the app, then open it again.',
  closed: 'The deadline for this one has passed, so there is nothing left to pull.',
} as const;

/** Where an invite link lands. */
export default function Join() {
  const { d } = useLocalSearchParams<{ d?: string }>();
  const { me, plans } = useBook();
  const decoded = useMemo(() => decodeInvite(d ?? ''), [d]);
  const [who, setWho] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [now] = useState(() => Date.now());

  const problem = !decoded.ok ? PROBLEMS[decoded.why] : decoded.invite.deadline <= now ? PROBLEMS.closed : null;
  if (!decoded.ok || problem) {
    return (
      <Screen title={decoded.ok ? 'Too late for this one' : 'This invite won’t open'}>
        <T>{problem}</T>
        <RibbonButton label="Go to the table" onPress={() => router.replace('/')} />
      </Screen>
    );
  }
  const { invite } = decoded;
  if (plans.some((p) => p.id === invite.id)) {
    return (
      <Screen title={invite.title}>
        <T>This parcel is already on your table.</T>
        <RibbonButton label="Open it" onPress={() => router.replace({ pathname: '/plan/[id]', params: { id: invite.id } })} />
      </Screen>
    );
  }
  const from = invite.people.find((p) => p.id === invite.wrapperId)?.name ?? 'A friend';
  const accept = () => {
    if (!who) return;
    if (!me) store.onboard(name || (invite.people.find((p) => p.id === who)?.name ?? ''), false);
    const r = store.accept(invite, who);
    if (r.ok) router.replace({ pathname: '/plan/[id]', params: { id: r.planId } });
  };
  const uri = parcelImage(paperOf(invite), 'knot', 210, 180);
  return (
    <Screen title={invite.title}>
      <Image source={{ uri }} style={styles.parcel} accessible={false} />
      <View>
        <T as="strong">{whenLine(invite, now, deviceZone())}</T>
        {invite.place ? <T>{invite.place}</T> : null}
        <T tone="soft">
          {from} wrapped this. It has to tie by {formatWhenInline(invite.deadline, deviceZone(), now)}{invite.tz === deviceZone() ? '.' : ' on your clock.'}
        </T>
      </View>
      <T as="head">Which one are you?</T>
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {invite.people
          .filter((p) => p.id !== invite.wrapperId)
          .map((p) => (
            <Choice key={p.id} label={p.name} picked={who === p.id} onPress={() => setWho(p.id)} />
          ))}
      </View>
      {!me && who ? <Field label="Not quite your name? Change it" value={name} placeholder={invite.people.find((p) => p.id === who)?.name} onChangeText={setName} maxLength={24} /> : null}
      <RibbonButton label="Take my end" disabled={!who} onPress={accept} />
      <T as="small" tone="soft">
        This version has no server. Your copy lives on this phone, and pulling here does not reach the others. Meet up and pass one phone round to settle it.
      </T>
    </Screen>
  );
}

const styles = StyleSheet.create({ parcel: { width: 210 + PAD * 2, height: 180 + PAD * 2, marginLeft: -PAD, marginVertical: -8 } });
