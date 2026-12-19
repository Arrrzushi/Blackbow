import { Asset } from 'expo-asset';
import { store } from '../data/use-store';
import { FILES, NAMES, type Sound } from './sounds';

const held = new Map<Sound, Promise<AudioBuffer | null>>();
let out: AudioContext | null = null;

/** A sound that did not arrive is forgotten, so the next time asks for it again. */
function load(name: Sound): Promise<AudioBuffer | null> {
  const had = held.get(name);
  if (had) return had;
  const got = fetch(Asset.fromModule(FILES[name]).uri)
    .then((r) => r.arrayBuffer())
    .then((bytes) => new OfflineAudioContext(1, 1, 44_100).decodeAudioData(bytes))
    .catch(() => {
      held.delete(name);
      return null;
    });
  held.set(name, got);
  return got;
}

/** Browsers keep a page quiet until someone has touched it. */
function unlock() {
  if (navigator.userActivation?.hasBeenActive === false) return;
  out ??= new AudioContext();
  if (out.state === 'suspended') out.resume().catch(() => undefined);
}

export function play(name: Sound): void {
  if (!store.get().settings.sound) return;
  unlock();
  const asked = performance.now();
  void load(name).then((sound) => {
    // Late is worse than silent. So is everything at once when the page wakes.
    if (!sound || out?.state !== 'running' || performance.now() - asked > 120) return;
    const source = out.createBufferSource();
    source.buffer = sound;
    source.connect(out.destination);
    source.start();
  });
}

let waiting = false;

/** Loads the sounds, so the first one is not late. */
export function warmUp(): void {
  if (!store.get().settings.sound) return;
  NAMES.forEach((name) => void load(name));
  if (waiting) return;
  waiting = true;
  for (const kind of ['pointerup', 'keydown']) window.addEventListener(kind, unlock, { passive: true });
}
