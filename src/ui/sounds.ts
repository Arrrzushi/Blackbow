/** Made by scripts/make-sounds.mjs. */
export const FILES = {
  'tick-1': require('../../assets/sounds/tick-1.wav') as number,
  'tick-2': require('../../assets/sounds/tick-2.wav') as number,
  'tick-3': require('../../assets/sounds/tick-3.wav') as number,
  catch: require('../../assets/sounds/catch.wav') as number,
  tie: require('../../assets/sounds/tie.wav') as number,
  untie: require('../../assets/sounds/untie.wav') as number,
  paper: require('../../assets/sounds/paper.wav') as number,
  refuse: require('../../assets/sounds/refuse.wav') as number,
};
export type Sound = keyof typeof FILES;
export const NAMES = Object.keys(FILES) as Sound[];
