import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { store, useBook } from '../data/use-store';
import { LineButton, RibbonButton } from '../ui/controls';
import { T } from '../ui/text';
import { COLUMN, GUTTER } from '../ui/theme';

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({
    SansitaSwashed_700Bold: require('../../assets/fonts/SansitaSwashed_700Bold.ttf'),
    SansitaSwashed_600SemiBold: require('../../assets/fonts/SansitaSwashed_600SemiBold.ttf'),
    AtkinsonHyperlegibleNext_400Regular: require('../../assets/fonts/AtkinsonHyperlegibleNext_400Regular.ttf'),
    AtkinsonHyperlegibleNext_600SemiBold: require('../../assets/fonts/AtkinsonHyperlegibleNext_600SemiBold.ttf'),
  });
  const book = useBook();

  useEffect(() => {
    store.start();
  }, []);

  const ready = (fontsReady || fontError) && book.status !== 'loading';
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar barStyle="dark-content" />
        <View style={styles.fill}>
          {!ready ? null : book.status === 'unreadable' ? (
            <Unreadable />
          ) : (
            <>
              <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFFFFF' } }}>
                <Stack.Screen name="wrap" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="pass/[id]" options={{ animation: 'fade', gestureEnabled: false }} />
                <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
              </Stack>
              {book.unsaved ? (
                <View style={styles.unsaved} accessibilityRole="alert">
                  <T as="small" tone="white">
                    The last change did not save. Free up some space, then change anything to try again.
                  </T>
                </View>
              ) : null}
            </>
          )}
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function Unreadable() {
  return (
    <View style={styles.broken}>
      <T as="title">Your plans won’t open</T>
      <T>The file they are kept in is damaged. Try once more. If it keeps failing, starting over clears everything on this phone.</T>
      <RibbonButton label="Try again" onPress={() => void store.start()} />
      <LineButton label="Start over" onPress={() => void store.wipe()} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  broken: { flex: 1, width: '100%', maxWidth: COLUMN, alignSelf: 'center', justifyContent: 'center', padding: GUTTER, gap: 18 },
  unsaved: { backgroundColor: '#B3200A', paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 22 },
});
