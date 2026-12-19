import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { sendInvite, type Shared } from '../data/share';
import { store, useBook, useNet } from '../data/use-store';
import type { PlanView } from '../engine/privacy';
import { offersFor } from '../engine/quick';
import { countdown, deviceZone, formatDay, formatWhenInline } from '../engine/time';
import type { Plan } from '../engine/types';
import { showCode } from '../engine/wire';
import { sendPostcard, useFaces, type Sent } from '../stage/postcard';
import { LineButton, RibbonButton } from '../ui/controls';
import { useFrame } from '../ui/frame';
import { goBack } from '../ui/nav';
import { T } from '../ui/text';
import { namesOf } from './words';

interface Props {
  plan: Plan;
  view: PlanView;
  now: number;
  onPull: () => void;
  onHandRound: () => void;
  onLetGo: () => void;
  /** Set for a moment after someone tugs a bow that cannot open yet. */
  refused: boolean;
  /** The last end is in and the bow is on its way. */
  tying: boolean;
  /** It tied just now, on this screen. */
  fresh: boolean;
}

/** The words that go with the ribbon. One heading, one sentence, what you can do. */
export function Panel({ plan, view, now, onPull, onHandRound, onLetGo, refused, tying, fresh }: Props) {
  const net = useNet(plan.id);
  const tz = deviceZone();
  const others = plan.people.length - 1;
  const deadline = formatWhenInline(plan.deadline, tz, now);
  const left = countdown(plan.deadline - now);
  const { you } = view;
  const round = plan.sample ? 'Play their ends' : 'Pass the phone';

  let body: ReactNode;
  switch (view.state) {
    case 'wrapped':
      body = (
        <>
          <Words head="Wrapped" text={`Hand out the ends and ${others === 1 ? 'your friend gets one' : others === 2 ? 'both friends get one' : `all ${others} friends get one`}. It has to tie by ${deadline}.`} />
          {net.trouble ? <Trouble>{net.trouble === 'offline' ? 'Couldn’t reach the server, so nothing was handed out. Try again when you’re online.' : 'The server didn’t take this one. Check that the deadline is still ahead, then try again.'}</Trouble> : null}
          {store.online && !plan.sample ? (
            <>
              <RibbonButton label={net.busy ? 'Handing out the ends' : 'Hand out the ends'} disabled={!!net.busy} onPress={() => void store.handOut(plan.id)} />
              <LineButton label="Keep it on this phone" hint="No link. You pass the phone round instead" onPress={() => store.act(plan.id, { type: 'hand-out' })} />
            </>
          ) : (
            <RibbonButton label="Hand out the ends" onPress={() => store.act(plan.id, { type: 'hand-out' })} />
          )}
        </>
      );
      break;

    case 'pulling': {
      const late = now >= plan.deadline;
      const time = left.big === 'Under a minute' ? 'Under a minute left' : `${left.big} left`;
      body = late ? (
        <Words head="Time’s up" text={net.trouble === 'offline' ? 'You’re offline. As soon as you’re back, this shows whether it tied.' : 'Checking whether it tied.'} />
      ) : you.pulled ? (
        <>
          <Words head="You’re in" text={`Only you can see that. It ties the moment everyone has pulled. ${time}.`} />
          <View style={styles.row}>
            {plan.shared ? <Invite plan={plan} now={now} /> : <LineButton label={round} onPress={onHandRound} />}
            <LineButton label="Let go quietly" hint="Nobody is told" onPress={onLetGo} disabled={!!net.busy} />
          </View>
        </>
      ) : (
        <>
          <Words head="Pull your end if you’re in" text={`${time}. If it isn’t tied by then it comes undone, and nobody finds out who didn’t pull.`} />
          {net.trouble ? (
            <Trouble>{net.trouble === 'offline' ? 'That didn’t reach the others, so your end is loose again. Pull once more when you’re online.' : 'The server no longer knows this plan. You can wrap it again.'}</Trouble>
          ) : null}
          <View style={styles.row}>
            <LineButton label="Pull without dragging" onPress={onPull} />
            {plan.shared ? <Invite plan={plan} now={now} /> : <LineButton label={round} onPress={onHandRound} />}
          </View>
        </>
      );
      break;
    }

    case 'tied':
    case 'loosened':
      body = tying ? <Words head="That’s everyone" text="Every end is in." /> : <Tied plan={plan} view={view} now={now} refused={refused} fresh={fresh} onPull={onPull} />;
      break;

    case 'expired':
      body = <Ended plan={plan} view={view} now={now} />;
      break;
    default:
      body = null;
  }
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {body}
    </View>
  );
}

function Tied({ plan, view, now, refused, fresh, onPull }: { plan: Plan; view: PlanView; now: number; refused: boolean; fresh: boolean; onPull: () => void }) {
  const { me } = useBook();
  const { you } = view;
  const left = countdown(plan.startsAt - now);
  const gone = view.state === 'loosened' ? namesOf(plan, view.letGo, me) : '';
  const opens = formatDay(plan.startsAt, plan.tz, now);
  if (you.letGo) {
    return (
      <>
        <Words head="You let go" text={`Everyone can see that. ${namesOf(plan, view.holding, me)} ${view.holding.length === 1 ? 'is' : 'are'} still holding on.`} />
        {you.canPull ? <RibbonButton label="Take your end back" onPress={() => store.act(plan.id, { type: 'pull', by: me?.id ?? '' })} /> : null}
      </>
    );
  }
  if (you.canUntie) {
    return (
      <>
        <Words head={fresh ? 'It’s on' : now >= plan.startsAt ? 'It’s on now' : `On in ${left.big}`} text={`${gone ? `${gone} let go. ` : fresh ? 'Everyone pulled. ' : ''}Pull a loose end of the bow to open the parcel.`} />
        <View style={styles.row}>
          <LineButton label="Open without dragging" onPress={onPull} />
          <Postcard plan={plan} quiet />
        </View>
      </>
    );
  }
  return (
    <>
      <View>
        <T as="huge" style={{ paddingBottom: 8 }} accessibilityLabel={fresh ? 'It’s on' : `${left.big} ${left.small} to go`}>
          {fresh ? 'It’s on' : left.big}
        </T>
        {fresh ? null : <T as="strong">{left.small ? `${left.small} to go` : 'to go'}</T>}
        <T>
          {gone ? `${gone} let go, the rest of you are still on.` : fresh ? `All ${plan.people.length} of you pulled. One loop each.` : 'Everyone pulled, so it’s on.'}
          {refused ? ` It opens ${opens === 'Tomorrow' ? 'tomorrow' : `on ${opens}`}.` : ''}
        </T>
      </View>
      <Postcard plan={plan} quiet={!fresh} />
      {plan.sample ? <LineButton label="Sample: skip to the day" onPress={() => store.moveSample(plan.id, 'day')} /> : null}
    </>
  );
}

/** Not a failure screen. It says what is true, and makes the next try a tap away. */
function Ended({ plan, view, now }: { plan: Plan; view: PlanView; now: number }) {
  const { me } = useBook();
  const late = view.endReason === 'deadline';
  const text = late
    ? 'Some weeks are like that. The pulls are deleted, so nobody can look up who was in, not even the app.'
    : view.endReason === 'let-go'
      ? `${namesOf(plan, view.letGo, me)} let go, and one person holding a ribbon isn’t a plan.`
      : 'It tied, and then life got in the way. That counts for something.';
  const head = late ? 'This one didn’t tie' : view.endReason === 'let-go' ? 'It came apart' : 'It didn’t happen';
  const { wide } = useFrame();
  const offers = offersFor(plan.title, now, plan.tz).slice(0, wide ? 3 : 2);
  const again = (at?: number) => router.replace({ pathname: '/wrap', params: { from: plan.id, ...(at ? { at: String(at) } : {}) } });
  return (
    <>
      <Words head={head} text={text} />
      <View style={{ gap: 2 }}>
        <T as="label" tone="soft">
          Same people, another time?
        </T>
        <View style={styles.row}>
          {offers.map((o) => (
            <LineButton key={o.at} label={o.label} hint="Wraps it again with this time" onPress={() => again(o.at)} />
          ))}
        </View>
      </View>
      <RibbonButton label="Wrap it again" onPress={() => again()} />
      <LineButton
        label="Clear it off the table"
        onPress={() => {
          goBack();
          store.throwAway(plan.id);
        }}
      />
    </>
  );
}

const INVITE_WORDS: Record<Shared, string> = { shared: 'Link sent', copied: 'Link copied', cancelled: '', failed: 'Couldn’t share the link' };

function Invite({ plan, now }: { plan: Plan; now: number }) {
  const [sent, setSent] = useState<Shared | null>(null);
  return <LineButton label={(sent && INVITE_WORDS[sent]) || 'Send the link'} hint={plan.shared ? `Code ${showCode(plan.shared.code)}` : undefined} onPress={async () => setSent(await sendInvite(plan, now))} />;
}

const CARD_WORDS: Record<Sent, string> = { sent: 'Picture sent', saved: 'Picture saved', cancelled: '', failed: 'The picture didn’t work here' };

/** The tied parcel as a picture, for the group chat. */
export function Postcard({ plan, quiet }: { plan: Plan; quiet: boolean }) {
  const { me } = useBook();
  const faces = useFaces();
  const [sent, setSent] = useState<Sent | null>(null);
  const names = plan.people.filter((p) => !plan.letGo.includes(p.id)).map((p) => (p.id === me?.id ? me.name : p.name));
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
  const label = (sent && CARD_WORDS[sent]) || 'Send the picture';
  const go = async () => {
    if (faces) setSent(await sendPostcard(plan, faces, list));
  };
  return quiet ? <LineButton label={label} disabled={!faces} onPress={go} /> : <RibbonButton label={label} disabled={!faces} onPress={go} />;
}

function Trouble({ children }: { children: ReactNode }) {
  return (
    <T as="strong" tone="wrong" accessibilityRole="alert">
      {children}
    </T>
  );
}

function Words({ head, text }: { head: string; text: string }) {
  return (
    <View style={{ gap: 3 }}>
      <T as="head">{head}</T>
      <T>{text}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 },
});
