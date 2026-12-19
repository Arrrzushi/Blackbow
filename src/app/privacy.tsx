import { StyleSheet, View } from 'react-native';
import { store } from '../data/use-store';
import { Screen } from '../ui/screen';
import { T } from '../ui/text';

const PARTS: [string, string][] = [
  ['Before it ties', 'You see your own end and nothing else. Every other ribbon looks the same on every screen, pulled or not.'],
  [
    'Why there is no count',
    'A number sounds harmless. But two friends who compare screens, or one person who opens the link twice, can work back from it to a name. So there is no “two of four”, not even a rough one. Until it ties, the app behaves exactly the same whoever has pulled.',
  ],
  ['If it never ties', 'The pulls are deleted at the deadline. A plan that missed by one and a plan nobody touched leave the same thing behind.'],
  ['With only two of you', 'If you pulled and it did not tie, you know. No app can hide that, because the result says it. The same goes if everyone but one compares notes. Three or more who don’t ask keeps it private.'],
  ['Once it has tied', 'Everyone said yes, so there is nothing left to hide. Letting go after that shows your name to the group.'],
];

const SERVER_PARTS: [string, string][] = [
  ['What the server knows', 'Names, the plan and who has pulled, until it ties or the deadline passes. It has no accounts, sets no cookies and writes no logs of its own.'],
  ['Who could look', 'Whoever runs the server. They could read the pulls of a plan that is still open, and the host keeps recoverable copies for up to 30 days. If that person is in your group, know that going in.'],
  ['Anyone with the link can sit in your chair', 'There is no account, so a friend with the link could pick your name. They would not see whether you have pulled, and you can always pull or let go yourself.'],
];

export default function Privacy() {
  return (
    <Screen title="Who pulled stays private">
      <T>A yes means something here because a no costs nothing. These are the rules that keep it that way.</T>
      {[...PARTS, ...(store.online ? SERVER_PARTS : [])].map(([head, text]) => (
        <View key={head} style={styles.part}>
          <T as="head">{head}</T>
          <T>{text}</T>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ part: { gap: 4 } });
