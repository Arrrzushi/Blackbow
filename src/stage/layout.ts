import { BOW } from '../ribbon/bow';
import type { Box } from '../ribbon/parcel';
import { loosenedBow, type Stage } from '../ribbon/sim';

/** A friend's name, printed where their ribbon leaves the screen. */
export interface Label {
  x: number;
  y: number;
  /** Which edge of the label sits on x. */
  anchor: 'left' | 'right' | 'middle';
}

export interface StageLayout {
  box: Box;
  stage: Stage;
  labels: Label[];
}

export interface Space {
  width: number;
  height: number;
  /** Lowest point of whatever sits at the top of the paper. */
  top: number;
  friends: number;
  /** People who let go, as loop numbers: 0 is you, 1 the first friend. */
  gone?: number[];
  /** On a wide screen, where the tag with the words begins. */
  tagLeft?: number;
}

const OFF = 30;

/** On a laptop the paper fills the window and the words hang on a tag at the right. */
function wideStage(width: number, height: number, friends: number, gone: number[], tagLeft: number): StageLayout {
  const knotX = tagLeft * 0.52;
  const knotY = height * 0.42;
  const size = Math.min(tagLeft * 0.27, height * 0.32, 330);
  const half = size * 0.265;
  const pull = Math.min(150, height * 0.15);
  const reach = height - 26 - pull * 0.78 - knotY;
  const bow = { ...BOW, size, half, loops: friends + 1 };
  const exits = [
    { x: -OFF, y: knotY - height * 0.2 },
    { x: knotX + size * 1.15, y: -OFF },
    { x: -OFF, y: knotY + height * 0.24 },
    { x: knotX + size * 1.5, y: height + OFF },
    { x: knotX - size * 1.05, y: -OFF },
  ].slice(0, friends);
  const labels: Label[] = exits.map((e) =>
    e.x < 0 ? { x: 18, y: e.y + half, anchor: 'left' } : { x: e.x - half * 1.1 + (e.y < 0 ? 0 : -half), y: e.y < 0 ? 18 : height - 50, anchor: e.y < 0 ? 'right' : 'right' },
  );
  return {
    box: { x: -40, y: -60, width: width + 80, height: height + 120, depth: 0, knot: { x: knotX, y: knotY }, print: Math.max(1.5, height / 470) },
    stage: { width, height, knotX, knotY, floorY: knotY + height * 0.24, reach, pull, half: half * 0.8, bow: gone.length ? loosenedBow(bow, gone) : bow, exits },
    labels,
  };
}

/** Sides and heights at which friends' ribbons leave a phone, from the knot. */
const PHONE: [side: -1 | 1, dy: number][] = [
  [-1, -0.3],
  [1, -0.22],
  [1, 0.5],
  [-1, 0.56],
  [-1, 0.14],
];

/**
 * The screen is the parcel. Its paper runs off the edges, the knot sits in the
 * free part of it, and every ribbon leads away to somebody.
 */
export function layoutStage({ width, height, top, friends: asked, gone = [], tagLeft }: Space): StageLayout {
  // While you are still choosing people there is room for one. A bow needs two loops.
  const friends = Math.max(1, asked);
  if (tagLeft !== undefined) return wideStage(width, height, friends, gone, tagLeft);
  const depth = 20;
  // The edge of the parcel shows above the words, so the cut end can hang over it.
  const edge = height - 54;
  const room = edge - top;
  const knotX = width / 2;
  const size = Math.min(width * 0.36, room * 0.39, 200);
  const half = size * 0.265;
  const knotY = top + room * (friends > 1 ? 0.47 : 0.42);
  const pull = Math.min(112, height * 0.16);
  const reach = height - 12 - pull * 0.78 - knotY;
  const bow = { ...BOW, size, half, loops: friends + 1 };
  const spots = PHONE.slice(0, friends).map(([side, dy]) => ({ side, y: knotY + dy * room * 0.5 }));
  const left = -24;
  const up = Math.min(160, height * 0.3);
  return {
    box: { x: left, y: -up, width: width - left * 2, height: edge + up, depth, knot: { x: knotX, y: knotY }, print: Math.max(1.15, width / 300) },
    stage: {
      width,
      height,
      knotX,
      knotY,
      floorY: knotY + room * 0.28,
      reach,
      pull,
      half: half * 0.86,
      bow: gone.length ? loosenedBow(bow, gone) : bow,
      exits: spots.map(({ side, y }) => ({ x: side < 0 ? -OFF : width + OFF, y })),
    },
    labels: spots.map(({ side, y }) => ({ x: side < 0 ? 10 : width - 10, y: y + half * 0.8, anchor: side < 0 ? 'left' : 'right' })),
  };
}
