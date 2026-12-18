import { StyleSheet, View } from 'react-native';
import { Screen } from '../ui/screen';
import { T } from '../ui/text';

const PARTS: [string, string][] = [
  ['Before it ties', 'Every end looks the same on every screen. You can see your own pull and nobody else’s.'],
  [
    'Why you often see no count',
    'A count can give someone away. If it said nobody had pulled, you would know about each person. If it hid itself only at zero, hiding would mean zero. So zero and one look the same, and so do “all but one” and “all”. In a group of three nothing safe is left to say, so nothing is shown. From four up you may see “at least two others”.',
  ],
  ['Why the count is a little old', 'If it moved the moment someone pulled, you could look round the room and guess. It is taken once an hour.'],
  ['If it never ties', 'The pulls are deleted at the deadline. A plan that missed by one and a plan nobody touched leave exactly the same thing behind.'],
  ['With only two of you', 'If you pulled and it did not tie, you know. No app can hide that, because the result says it. Three or more keeps it private.'],
  ['Once it has tied', 'Everyone said yes, so there is nothing left to hide. Letting go after that shows your name to the group.'],
];

export default function Privacy() {
  return (
    <Screen title="Who pulled stays private">
      <T>A yes means something here because a no costs nothing. These are the rules that keep it that way.</T>
      {PARTS.map(([head, text]) => (
        <View key={head} style={styles.part}>
          <T as="head">{head}</T>
          <T>{text}</T>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({ part: { gap: 4 } });
