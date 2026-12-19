import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { store } from '../data/use-store';
import { FILES, NAMES, type Sound } from './sounds';

const players = new Map<Sound, AudioPlayer>();
let ready = false;

/** Plays a short sound over whatever else is on. Silent switches are respected. */
export function play(name: Sound): void {
  if (!store.get().settings.sound) return;
  try {
    if (!ready) {
      ready = true;
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => undefined);
    }
    let player = players.get(name);
    if (!player) {
      player = createAudioPlayer(FILES[name]);
      players.set(name, player);
    }
    if (player.currentTime > 0) void player.seekTo(0).catch(() => undefined);
    player.play();
  } catch {
    // A phone that will not play a sound still ties a bow.
  }
}

/** Loads the sounds, so the first one is not late. */
export function warmUp(): void {
  if (!store.get().settings.sound) return;
  for (const name of NAMES) {
    if (!players.has(name)) players.set(name, createAudioPlayer(FILES[name]));
  }
}
