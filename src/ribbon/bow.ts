import { makeStrip, type Strip } from './strip';

/** Nodes in one half of a bow: a loop out and back, then a tail. */
export const LOOP_NODES = 19;
export const TAIL_NODES = 10;
export const HALF_NODES = LOOP_NODES + TAIL_NODES;
/** The loop turns from its back layer to its front layer here. */
export const LOOP_TIP = (LOOP_NODES - 1) / 2;

export interface BowShape {
  /** Length of a loop, knot to tip. */
  size: number;
  /** Half width of the ribbon. */
  half: number;
  /** Angle the loops rise above level, radians. */
  lift: number;
  /** How far the loop tips hang, as a share of size. */
  droop: number;
  /** How open the loops are, 0 pressed flat to 1 round. */
  open: number;
  /** Loop length multipliers, right then left. Goes to 0 as the bow is pulled apart. */
  right: number;
  left: number;
  /** Tail lengths, as a share of size. */
  tail: number;
  /** Tail spread from straight down, radians. */
  spread: number;
  /** One loop for each person, 2 to 6. Loop 0 is yours, with the right tail. */
  loops: number;
  /** How far each loop has slipped, 0 tight to 1 let go. */
  slip: number[];
  /** Length multiplier for every loop after the second. */
  back: number;
}

/**
 * Where each person's loop sits, for bows of 2 to 6. The first two carry the
 * tails and lie in front. lift is the angle above level.
 */
const FAN: { side: 1 | -1; lift: number; size: number }[][] = [
  [
    { side: 1, lift: 0.34, size: 1 },
    { side: -1, lift: 0.34, size: 1 },
  ],
  [
    { side: 1, lift: 0.16, size: 1 },
    { side: -1, lift: 0.16, size: 1 },
    { side: 1, lift: 1.5, size: 0.9 },
  ],
  [
    { side: 1, lift: 0.02, size: 0.96 },
    { side: -1, lift: 0.02, size: 0.96 },
    { side: 1, lift: 0.94, size: 1 },
    { side: -1, lift: 0.94, size: 1 },
  ],
  [
    { side: 1, lift: -0.02, size: 0.94 },
    { side: -1, lift: -0.02, size: 0.94 },
    { side: 1, lift: 0.74, size: 1 },
    { side: -1, lift: 0.74, size: 1 },
    { side: 1, lift: 1.54, size: 0.96 },
  ],
  [
    { side: 1, lift: -0.08, size: 0.9 },
    { side: -1, lift: -0.08, size: 0.9 },
    { side: 1, lift: 0.54, size: 1 },
    { side: -1, lift: 0.54, size: 1 },
    { side: 1, lift: 1.2, size: 1 },
    { side: -1, lift: 1.2, size: 1 },
  ],
];

const fanOf = (loops: number) => {
  'worklet';
  return FAN[Math.max(2, Math.min(6, loops)) - 2];
};

export const BOW: BowShape = {
  size: 96,
  half: 26,
  lift: 0.34,
  droop: 0.22,
  open: 0.7,
  right: 1,
  left: 1,
  tail: 1.2,
  spread: 0.6,
  loops: 2,
  slip: [0, 0, 0, 0, 0, 0],
  back: 1,
};

const ease = (t: number) => {
  'worklet';
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c * c * (3 - 2 * c);
};

/**
 * Writes one person's loop into a strip, and the tail that belongs to it for the
 * first two, around the knot at (kx, ky).
 */
export function poseHalf(out: Strip, b: BowShape, index: number, kx: number, ky: number): void {
  'worklet';
  const { side, lift, size } = fanOf(b.loops)[index];
  const gone = b.slip[index] ?? 0;
  const grow = (index === 0 ? b.right : index === 1 ? b.left : b.back) * (1 - 0.32 * gone);
  const L = b.size * grow * size;
  // A loop that is let go sinks towards level and hangs.
  const up = lift + (b.lift - 0.34) - gone * (0.24 + Math.max(0, lift) * 0.16);
  // Loops are shaped lying nearly level, then turned to where they belong.
  const lean0 = Math.min(0.34, Math.max(-0.1, up));
  const turn = -side * (up - lean0);
  const ct = Math.cos(turn);
  const st = Math.sin(turn);
  const ca = Math.cos(lean0);
  const sa = Math.sin(lean0);
  // Loops standing up sag less, or they would fold onto the knot.
  const droop = b.droop * Math.max(0.1, Math.cos(up)) + gone * 0.3;
  const depth = b.size * 0.36 * (b.open + gone * 0.2) * Math.sqrt(grow);
  const camera = 0.5;
  for (let i = 0; i < LOOP_NODES; i++) {
    const f = i / (LOOP_NODES - 1);
    // Out along the back layer, round the tip, home along the front.
    const phi = (f - 0.5) * 2 * Math.PI;
    const c = Math.cos(phi / 2);
    const reach = Math.pow(c, 1.35);
    const along = L * reach;
    const z = depth * Math.sin(phi) * Math.pow(c, 0.5) * 1.2;
    const sag = droop * L * reach * reach;
    const px = side * along * ca;
    const py = -along * sa + sag + z * camera;
    out.x[i] = kx + px * ct - py * st;
    out.y[i] = ky + px * st + py * ct;
    out.z[i] = z;
    const full = ease(reach * 1.25);
    const w = b.half * (0.3 + 0.78 * full) * (0.55 + 0.45 * grow);
    // The width leans with the loop, more on the front layer.
    const lean = 0.18 + 0.14 * Math.sin(phi);
    const wx = side * w * lean;
    const wy = w * Math.sqrt(1 - lean * lean) * 0.97;
    out.bx[i] = wx * ct - wy * st;
    out.by[i] = wx * st + wy * ct;
    out.bz[i] = w * 0.24;
    out.pinch[i] = 1 - ease(reach * 1.5);
  }
  if (out.n <= LOOP_NODES) return;
  const T = b.size * b.tail;
  for (let j = 0; j < TAIL_NODES; j++) {
    const i = LOOP_NODES + j;
    const f = (j + 1) / TAIL_NODES;
    const a = b.spread * (1 - 0.3 * f) + 0.15 * Math.sin(f * 4 + (side > 0 ? 0 : 0.9));
    const len = T * f * (side > 0 ? 1 : 0.9);
    out.x[i] = kx + side * Math.sin(a) * len;
    out.y[i] = ky + Math.cos(a) * len;
    // Tails ripple towards and away from the viewer, which is what makes satin glint.
    out.z[i] = -4 + Math.sin(f * 6.2 + (side > 0 ? 0.2 : 2.4)) * b.half * 0.62;
    const twist = 0.5 * Math.sin(f * 4.4 + (side > 0 ? 3.4 : 5.4));
    const w = b.half * (0.3 + 0.6 * ease(f * 2.6));
    out.bx[i] = w * Math.cos(a) * Math.cos(twist);
    out.by[i] = -side * w * Math.sin(a) * Math.cos(twist);
    out.bz[i] = w * Math.sin(twist);
    out.pinch[i] = 1 - ease(f * 3);
  }
}

/** The band that wraps the middle. tight goes from 0, barely there, to 1. */
export function poseKnot(b: BowShape, kx: number, ky: number, tight: number): Strip {
  'worklet';
  const n = 9;
  const s = makeStrip(n);
  const h = b.half * (1.02 - 0.16 * tight);
  const w = b.half * (0.86 - 0.2 * tight);
  for (let i = 0; i < n; i++) {
    const a = (i / (n - 1) - 0.5) * Math.PI * 0.98;
    s.x[i] = kx + Math.sin(a) * h * 0.06;
    s.y[i] = ky + Math.sin(a) * h;
    s.z[i] = Math.cos(a) * h * 0.8;
    const round = w * (0.8 + 0.2 * Math.cos(a));
    s.bx[i] = round;
    s.by[i] = -round * 0.1;
    s.bz[i] = 0;
    s.pinch[i] = 0.35;
  }
  return s;
}
