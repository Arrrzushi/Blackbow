import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { store, useBook } from '../data/use-store';
import type { PlanView } from '../engine/privacy';
import { countdown, deviceZone, formatClock, formatDay, formatWhenInline, wallTime } from '../engine/time';
import type { Plan } from '../engine/types';
import { LineButton, RibbonButton } from '../ui/controls';
import { goBack } from '../ui/nav';
import { T } from '../ui/text';
import { GUTTER } from '../ui/theme';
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
}

/** The words under the ribbon. One heading, one sentence, what you can do. */
export function Panel({ plan, view, now, onPull, onHandRound, onLetGo, refused }: Props) {
  const { me } = useBook();
  const others = plan.people.length - 1;
  const deadline = formatWhenInline(plan.deadline, deviceZone(), now);
  const round = plan.sample ? 'Play their ends' : 'Pass the phone';
  const { you } = view;

  let body;
  switch (view.state) {
    case 'wrapped':
      body = (
        <>
          <Words head="Wrapped" text={`Hand out the ends and ${others === 1 ? 'your friend gets one' : others === 2 ? 'both friends get one' : `all ${others} friends get one`}. It has to tie by ${deadline}.`} />
          <RibbonButton label="Hand out the ends" onPress={() => store.act(plan.id, { type: 'hand-out' })} />
        </>
      );
      break;

    case 'pulling': {
      const p = view.progress;
      const count =
        p?.kind === 'at-least'
          ? ` At least ${p.others} others had pulled by ${formatClock(wallTime(p.asOf, deviceZone()))}.`
          : '';
      body = you.pulled ? (
        <>
          <Words head="You’re in" text={`Only you can see that. It ties when everyone has pulled.${count}`} />
          <View style={styles.row}>
            <LineButton label={round} onPress={onHandRound} />
            <LineButton label="Let go quietly" hint="Nobody is told" onPress={onLetGo} />
          </View>
        </>
      ) : (
        <>
          <Words head="Pull your end if you’re in" text={`If it isn’t tied by ${deadline} it comes undone, and nobody finds out who didn’t pull.${count}`} />
          <View style={styles.row}>
            <LineButton label="Pull without dragging" onPress={onPull} />
            <LineButton label={round} onPress={onHandRound} />
          </View>
        </>
      );
      break;
    }

    case 'tied':
    case 'loosened': {
      const left = countdown(plan.startsAt - now);
      const gone = view.state === 'loosened' ? namesOf(plan, view.letGo, me) : '';
      const opens = formatDay(plan.startsAt, plan.tz, now);
      body = you.letGo ? (
        <>
          <Words head="You let go" text={`Everyone can see that. ${namesOf(plan, view.holding, me)} ${view.holding.length === 1 ? 'is' : 'are'} still holding on.`} />
          {you.canPull ? <RibbonButton label="Take your end back" onPress={() => store.act(plan.id, { type: 'pull', by: me?.id ?? '' })} /> : null}
        </>
      ) : you.canUntie ? (
        <>
          <Words head={now >= plan.startsAt ? 'It’s on now' : `On in ${left.big}`} text={`${gone ? `${gone} let go. ` : ''}Pull a loose end of the bow to open the parcel.`} />
          <LineButton label="Open without dragging" onPress={onPull} />
        </>
      ) : (
        <>
          <View>
            <T as="huge" accessibilityLabel={`${left.big} ${left.small} to go`}>
              {left.big}
            </T>
            <T as="strong">{left.small ? `${left.small} to go` : 'to go'}</T>
            <T>
              {gone ? `${gone} let go, the rest of you are still on.` : 'Everyone pulled, so it’s on.'}
              {refused ? ` It opens ${opens === 'Tomorrow' ? 'tomorrow' : `on ${opens}`}.` : ''}
            </T>
          </View>
          {plan.sample ? <LineButton label="Sample: skip to the day" onPress={() => store.moveSample(plan.id, 'day')} /> : null}
        </>
      );
      break;
    }

    case 'expired': {
      const text =
        view.endReason === 'deadline'
          ? 'It came undone at the deadline. The pulls were deleted, so nobody can look up who was in, not even this phone.'
          : view.endReason === 'let-go'
            ? `${namesOf(plan, view.letGo, me)} let go, and one person holding a ribbon isn’t a plan.`
            : 'It tied and then life got in the way.';
      const head = view.endReason === 'deadline' ? 'This one didn’t tie' : view.endReason === 'let-go' ? 'It came apart' : 'It didn’t happen';
      body = (
        <>
          <Words head={head} text={text} />
          <RibbonButton label="Wrap it again" onPress={() => router.replace({ pathname: '/wrap', params: { from: plan.id } })} />
          <LineButton
            label="Clear it off the table"
            onPress={() => {
              goBack();
              store.throwAway(plan.id);
            }}
          />
        </>
      );
      break;
    }
    default:
      body = null;
  }
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      {body}
    </View>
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
  panel: { paddingHorizontal: GUTTER, gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 24 },
});
