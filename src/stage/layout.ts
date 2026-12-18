import { BOW } from '../ribbon/bow';
import type { Box } from '../ribbon/parcel';
import { loosenedBow, type Stage } from '../ribbon/sim';

/** Once tied, the parcel comes closer and fills the room the ribbons needed. */
export interface Closer {
  scale: number;
  dy: number;
}

export interface StageLayout {
  closer: Closer;
  box: Box;
  stage: Stage;
  /** Where to print each friend's name, next to where their ribbon leaves. */
  labels: { side: 'left' | 'right'; y: number }[];
}

const SLOTS: [side: -1 | 1, dy: number][] = [
  [-1, -44],
  [1, -34],
  [1, 86],
  [-1, 94],
  [-1, 24],
];

/** Fits parcel, ribbons and the length of the pull into whatever space is left under the tag. */
export function layoutStage(width: number, height: number, top: number, friends: number, loosened: boolean): StageLayout {
  const room = height - top;
  const w = Math.min(width * 0.54, room * 0.46, 232);
  const h = w * 0.84;
  const box: Box = { x: (width - w) / 2, y: top, width: w, height: h, depth: w * 0.11 };
  const knotX = width / 2;
  const knotY = box.y + h / 2;
  const pull = Math.min(112, room * 0.22);
  // The cut end must still be on the stage when the ribbon is fully pulled.
  const reach = Math.max(h * 0.5 + 56, height - knotY - pull * 0.82 - 16);
  const k = w / 208;
  const bow = { ...BOW, size: 102 * k, half: 27 * k };
  const scale = Math.min(1.34, (width - 64) / w, (room - 64) / (h * 1.5));
  // Sits a little above the middle of the free space, so the tails have room.
  const dy = top + (room - h * scale) * 0.36 - box.y * scale;
  return {
    closer: { scale, dy },
    box,
    stage: {
      width,
      height,
      knotX,
      knotY,
      floorY: box.y + h + box.depth + 46 * k,
      reach,
      pull,
      half: 22 * k,
      bow: loosened ? loosenedBow(bow) : bow,
      exits: SLOTS.slice(0, friends).map(([side, dy]) => ({ x: side < 0 ? -24 : width + 24, y: knotY + dy * k })),
    },
    labels: SLOTS.slice(0, friends).map(([side, dy]) => ({ side: side < 0 ? 'left' : 'right', y: knotY + dy * k })),
  };
}
