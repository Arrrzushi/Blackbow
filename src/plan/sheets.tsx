import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { sendInvite, type Shared } from '../data/share';
import { store, useBook } from '../data/use-store';
import type { PlanView } from '../engine/privacy';
import type { Plan } from '../engine/types';
import { showCode } from '../engine/wire';
import { Choice, LineButton, RibbonButton } from '../ui/controls';
import { goBack } from '../ui/nav';
import { Sheet } from '../ui/sheet';
import { T } from '../ui/text';

/** Time for a sheet to fade out. */
const LEAVE = 320;

/** For sample plans: one person plays everybody, and is told what that means. */
export function PlayEnds({ plan, open, onClose }: { plan: Plan; open: boolean; onClose: () => void }) {
  const { me } = useBook();
  const friends = plan.people.filter((p) => p.id !== me?.id);
  const left = friends.filter((f) => !plan.pulled.includes(f.id));
  return (
    <Sheet open={open} title="Play your friends’ ends" onClose={onClose}>
      <T>This is a sample, so you get to see what nobody in a real plan can: who has pulled. Tap a name to pull or drop that end.</T>
      <View style={{ gap: 8 }}>
        {friends.map((f) => {
          const pulled = plan.pulled.includes(f.id);
          return (
            <Choice
              key={f.id}
              role="checkbox"
              label={f.name}
              detail={pulled ? 'Pulled' : 'Not pulled'}
              picked={pulled}
              onPress={() => {
                const last = !pulled && plan.pulled.length === plan.people.length - 1;
                if (last) onClose();
                // The last pull waits for the sheet to leave, so you see it tie.
                setTimeout(() => store.act(plan.id, { type: pulled ? 'let-go' : 'pull', by: f.id }), last ? LEAVE : 0);
              }}
            />
          );
        })}
      </View>
      {left.length > 1 ? (
        <RibbonButton
          label="Pull all of theirs"
          onPress={() => {
            onClose();
            setTimeout(() => left.forEach((f) => store.act(plan.id, { type: 'pull', by: f.id })), LEAVE);
          }}
        />
      ) : null}
      <LineButton
        label="Skip to the deadline"
        hint="Shows what happens when a plan does not tie"
        onPress={() => {
          onClose();
          setTimeout(() => store.moveSample(plan.id, 'deadline'), LEAVE);
        }}
      />
    </Sheet>
  );
}

const SHARE_WORDS: Record<Shared, string> = {
  shared: 'Invite sent.',
  copied: 'Invite copied. Paste it wherever you talk.',
  cancelled: '',
  failed: 'The invite could not be shared from here.',
};

export function MoreSheet({ plan, view, now, open, onClose, onLetGo, onHandRound }: { plan: Plan; view: PlanView; now: number; open: boolean; onClose: () => void; onLetGo: () => void; onHandRound: () => void }) {
  const [sent, setSent] = useState<Shared | null>(null);
  const [sure, setSure] = useState(false);
  const pulling = view.state === 'pulling';
  const after = view.state === 'tied' || view.state === 'loosened';
  const close = () => {
    setSent(null);
    setSure(false);
    onClose();
  };
  return (
    <Sheet open={open} title={plan.title} onClose={close}>
      {pulling ? (
        <View style={styles.block}>
          {plan.shared ? (
            <View>
              <T as="label" tone="soft">
                The code, if the link won’t do
              </T>
              <T as="title" selectable accessibilityLabel={plan.shared.code.split('').join(' ')}>
                {showCode(plan.shared.code)}
              </T>
            </View>
          ) : null}
          <RibbonButton label="Send the link" onPress={async () => setSent(await sendInvite(plan, now))} />
          {sent && SHARE_WORDS[sent] ? (
            <T as="small" accessibilityLiveRegion="polite">
              {SHARE_WORDS[sent]}
            </T>
          ) : null}
          <T as="small" tone="soft">
            {plan.shared
              ? 'Whoever opens it picks their name and holds their own end. Nothing shows who has opened it.'
              : 'This plan lives on this phone. The link carries a copy of it, and a pull on another phone stays there. To settle it together, pass this one round.'}
          </T>
        </View>
      ) : null}
      {pulling && !plan.sample && !plan.shared ? (
        <LineButton
          label="Pass the phone round"
          onPress={() => {
            close();
            onHandRound();
          }}
        />
      ) : null}
      {after && view.you.canLetGo ? (
        sure ? (
          <View style={styles.block}>
            <T as="strong">Everyone in the plan will see that you let go.</T>
            <RibbonButton
              label="Let go"
              onPress={() => {
                close();
                onLetGo();
              }}
            />
            <LineButton label="Keep holding" onPress={() => setSure(false)} />
          </View>
        ) : (
          <LineButton label="Let go of your end" onPress={() => setSure(true)} />
        )
      ) : null}
      <LineButton label="How who-pulled stays private" onPress={() => (close(), router.push('/privacy'))} />
      <LineButton
        label="Throw this parcel away"
        hint={plan.shared && pulling ? 'Takes it off this phone. Let go first if you pulled and changed your mind' : 'Removes it from this phone'}
        onPress={() => {
          close();
          goBack();
          store.throwAway(plan.id);
        }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({ block: { gap: 10 } });
