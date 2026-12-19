import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { store, useBook } from '../../data/use-store';
import type { Person } from '../../engine/types';
import { Field, IconButton, LineButton, RibbonButton } from '../../ui/controls';
import { useFrame } from '../../ui/frame';
import { Sheet } from '../../ui/sheet';
import { T } from '../../ui/text';
import { color, GUTTER } from '../../ui/theme';

export default function People() {
  const { me, people } = useBook();
  const inset = useSafeAreaInsets();
  const { wide } = useFrame();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<Person | null>(null);
  const add = () => {
    if (store.addPerson(name)) setName('');
  };
  return (
    <ScrollView style={styles.fill} contentContainerStyle={[{ paddingTop: wide ? 18 : inset.top + 18, paddingBottom: 40 }, wide && styles.wide]} keyboardShouldPersistTaps="handled">
      <View style={styles.head}>
        <T as={wide ? 'hero' : 'title'} style={{ flex: 1 }}>
          People
        </T>
        {wide ? null : <IconButton icon="gear" label="Settings" onPress={() => router.push('/settings')} />}
      </View>
      <View style={styles.body}>
        <Field
          label="Add someone you’d call, not a contact list"
          placeholder="First name"
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          maxLength={24}
          autoCapitalize="words"
          returnKeyType="done"
          submitBehavior="submit"
          end={name.trim() ? <IconButton icon="plus" label={`Add ${name.trim()}`} onPress={add} /> : null}
        />
        <View>
          {me ? <Row person={me} note="You" onEdit={() => setEditing(me)} /> : null}
          {people.map((p) => (
            <Row key={p.id} person={p} note={p.sample ? 'Sample' : undefined} onEdit={() => setEditing(p)} />
          ))}
        </View>
        {people.length === 0 ? <T tone="soft">Nobody here yet. A plan needs between one and five friends, and they only need a name.</T> : null}
        <T as="small" tone="soft">
          Names stay on this phone. Black Bow never counts who pulls, who doesn’t or how often, so there is nothing about anyone to show here.
        </T>
      </View>
      {editing ? <Edit key={editing.id} person={editing} isMe={editing.id === me?.id} onClose={() => setEditing(null)} /> : null}
    </ScrollView>
  );
}

function Row({ person, note, onEdit }: { person: Person; note?: string; onEdit: () => void }) {
  return (
    <View style={styles.row}>
      <T as="head" numberOfLines={1} style={{ flexShrink: 1 }}>
        {person.name}
      </T>
      {note ? (
        <T as="small" tone="soft" style={{ flex: 1 }}>
          {note}
        </T>
      ) : (
        <View style={{ flex: 1 }} />
      )}
      <IconButton icon="pencil" label={`Edit ${person.name}`} onPress={onEdit} />
    </View>
  );
}

function Edit({ person, isMe, onClose }: { person: Person; isMe: boolean; onClose: () => void }) {
  const [name, setName] = useState(person.name);
  const save = () => {
    if (store.rename(person.id, name)) onClose();
  };
  return (
    <Sheet open title={isMe ? 'Your name' : person.name} onClose={onClose}>
      <Field label="Name" value={name} onChangeText={setName} onSubmitEditing={save} maxLength={24} big autoCapitalize="words" />
      <RibbonButton label="Save name" onPress={save} disabled={!name.trim()} />
      {isMe ? null : (
        <LineButton
          label="Take off the list"
          hint="Plans they are already in keep their name"
          onPress={() => {
            store.removePerson(person.id);
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  wide: { maxWidth: 720 + GUTTER, paddingLeft: 56 - GUTTER },
  head: { paddingHorizontal: GUTTER, paddingBottom: 14, flexDirection: 'row', alignItems: 'center' },
  body: { paddingHorizontal: GUTTER, gap: 22 },
  row: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 1, borderBottomColor: color.line },
});
