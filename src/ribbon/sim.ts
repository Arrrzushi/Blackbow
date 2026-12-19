import { BOW, HALF_NODES, LOOP_NODES, poseHalf, TAIL_NODES, type BowShape } from './bow';
import { makeStrip, type Strip } from './strip';

/**
 * The ribbon on the plan screen. Rope 0 is yours, the rest belong to friends.
 * When it ties, every rope folds into a loop of the bow, so a bow for four has
 * four loops and each of them used to be somebody's end.
 *
 * Two kinds of motion share the same nodes:
 *   rope   verlet points with distance constraints, used while ends hang, get
 *          pulled, are held tight or fall
 *   pose   every node is sprung to its place in a bow, used once it ties
 * Because the nodes are the same, the snap into a bow starts from wherever the
 * ribbons happen to be, at whatever speed they were moving.
 */
export type Mode =
  | 'slack' // ends hang, yours can be pulled
  | 'held' // yours is pulled and stays tight
  | 'gather' // last pull: everything goes tight at once
  | 'bow' // sprung into a bow, a tail can be pulled
  | 'fall' // untied, sliding off
  | 'dropped'; // never tied, lying under the parcel

export interface Stage {
  width: number;
  height: number;
  knotX: number;
  knotY: number;
  /** Where the fallen ribbon lies. */
  floorY: number;
  /** Resting length of your end. */
  reach: number;
  /** How far past that you have to pull. */
  pull: number;
  /** Where each friend's ribbon leaves the screen. */
  exits: { x: number; y: number }[];
  half: number;
  bow: BowShape;
}

export interface Rope {
  n: number;
  x: number[];
  y: number[];
  vx: number[];
  vy: number[];
  /** Where it hangs once it is out. The unfurling ribbon runs along this line. */
  restX: number[];
  restY: number[];
  /** Full length. */
  length: number;
  endX: number;
  endY: number;
  pinned: boolean;
  phase: number;
}

export type SimEvent = 'tick' | 'commit' | 'snap' | 'untied' | 'gone' | 'asleep' | 'refuse';

export interface Sim {
  stage: Stage;
  mode: Mode;
  /** Seconds in the current mode. */
  t: number;
  clock: number;
  ropes: Rope[];
  /** 0 slack, 1 tight, for your end. */
  tension: number;
  /** 0 slack, 1 tight, for the friends. */
  others: number;
  /** 0 while ends unfurl, 1 once they are out. */
  unfurl: number;
  ticks: number;
  grabbed: number; // 0 none, 1 right tail or your end, -1 left tail
  /** Where the finger wants the cut end to be. */
  fingerX: number;
  fingerY: number;
  /** Parcel offset and speed. It gives a little when you pull. */
  tug: number;
  tugV: number;
  /** Knot size, springs past 1 on the snap. */
  knot: number;
  knotV: number;
  /** 0 bow intact, 1 pulled apart. */
  undone: number;
  canUntie: boolean;
  /** Wrapped but not handed out: only the knot shows. */
  waiting: boolean;
  /** Pulling by itself, for people who press instead of drag. */
  auto: boolean;
  autoT: number;
  bow: BowShape;
  breeze: number;
  asleep: boolean;
  carry: number;
}

const STEP = 1 / 120;
const GRAVITY = 1500;
/** Tension at each haptic tick. They bunch up towards the end. */
export const TICKS = [0.16, 0.31, 0.44, 0.56, 0.66, 0.75, 0.83, 0.9, 0.96];

const clamp = (v: number, lo: number, hi: number) => {
  'worklet';
  return v < lo ? lo : v > hi ? hi : v;
};
const smooth = (t: number) => {
  'worklet';
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

const UNTIE_PULL = 130;

export const DEFAULT_BOW = BOW;

/** How tight the ribbon feels after the finger has gone `past` points beyond slack. */
export function tensionAt(past: number, pull: number): number {
  'worklet';
  return clamp(past / pull, 0, 1);
}

/** How far the ribbon actually gives. Less and less the harder you pull. */
export function giveAt(past: number, pull: number): number {
  'worklet';
  const p = clamp(past / pull, 0, 1.4);
  return pull * 0.78 * (1 - Math.exp(-1.6 * p));
}

/** The loops of whoever let go have slipped. Still a bow, clearly not a happy one. */
export function loosenedBow(b: BowShape, gone: number[] = [1]): BowShape {
  'worklet';
  return { ...b, slip: b.slip.map((_, i) => (gone.includes(i) ? 1 : 0)), droop: b.droop + 0.1, tail: b.tail * 1.1, spread: b.spread * 0.8 };
}

function tailPast(sim: Sim): number {
  'worklet';
  const s = sim.stage;
  const dx = sim.fingerX - s.knotX;
  const dy = sim.fingerY - s.knotY;
  return Math.sqrt(dx * dx + dy * dy) - sim.bow.size * sim.bow.tail;
}

function tailScale(sim: Sim): number {
  'worklet';
  // Before the day the knot holds, so the tail only stretches a little.
  const past = tailPast(sim);
  const d = past + sim.bow.size * sim.bow.tail || 1;
  if (sim.canUntie || past <= 0) return 1;
  return (d - past + 26 * (1 - Math.exp(-past / 60))) / d;
}

function tailEndX(sim: Sim): number {
  'worklet';
  return sim.stage.knotX + (sim.fingerX - sim.stage.knotX) * tailScale(sim);
}

function tailEndY(sim: Sim): number {
  'worklet';
  return sim.stage.knotY + (sim.fingerY - sim.stage.knotY) * tailScale(sim);
}

/** The fallen ribbon, one loose wave across the floor. */
function poseFallen(out: Strip, s: Stage, side: number): void {
  'worklet';
  const n = out.n;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const a = f * 6.6 + (side > 0 ? 0.4 : 3.4);
    const span = s.width * 0.34;
    out.x[i] = s.knotX + side * (f * span - 14);
    out.y[i] = s.floorY + (side > 0 ? -5 : 7) + Math.cos(a) * 12;
    out.z[i] = Math.sin(a * 1.5) * s.half * 0.55;
    const w = s.half * 0.72;
    const tw = 0.7 * Math.sin(a * 1.1 + 1);
    // Width stays across the direction the ribbon runs in.
    const dx = side * span;
    const dy = -Math.sin(a) * 12 * 6.6;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    out.bx[i] = (-dy / d) * w * Math.cos(tw) * side;
    out.by[i] = (dx / d) * w * Math.cos(tw) * side;
    out.bz[i] = w * Math.sin(tw);
    out.pinch[i] = 0;
  }
}

/** Untied: the bow opens into two long waves and slides off the parcel. */
function poseSlide(out: Strip, sim: Sim, side: number): void {
  'worklet';
  const s = sim.stage;
  const t = Math.max(0, sim.t - 0.12);
  const drop = 0.5 * 1500 * t * t;
  const long = sim.bow.size * 2.9;
  for (let i = 0; i < out.n; i++) {
    const f = i / (out.n - 1);
    const a = f * 7 + (side > 0 ? 0.3 : 2.9) + t * 3;
    out.x[i] = s.knotX + side * (10 + f * 62 + t * 70) + Math.sin(a) * 24;
    out.y[i] = s.knotY - 34 + (side > 0 ? f : f * 0.86) * long + drop;
    out.z[i] = Math.sin(a * 1.4) * s.half * 0.6;
    const w = s.half * 0.76;
    const tw = 0.9 * Math.sin(a * 0.9 + 0.8);
    const lean = Math.cos(a) * 0.5;
    out.bx[i] = w * Math.cos(tw) * 0.9;
    out.by[i] = -lean * w * Math.cos(tw);
    out.bz[i] = w * Math.sin(tw);
    out.pinch[i] = 0;
  }
}

/** Where every node of one rope wants to be right now. */
function target(sim: Sim, half: number): Strip {
  'worklet';
  const s = sim.stage;
  const side = half === 0 ? 1 : -1;
  const out = makeStrip(sim.ropes[half].n);
  if (sim.mode === 'dropped') {
    poseFallen(out, s, side);
    return out;
  }
  if (sim.mode === 'fall') {
    poseSlide(out, sim, side);
    return out;
  }
  const ky = s.knotY + sim.tug;
  const b = sim.bow;
  const u = sim.undone;
  const near = 1 - clamp(u * 1.25, 0, 1);
  const far = 1 - clamp((u - 0.45) / 0.55, 0, 1);
  const mine = half < 2 && sim.grabbed === side;
  const other = half < 2 && sim.grabbed === -side;
  const shape: BowShape = {
    size: b.size,
    half: b.half,
    lift: b.lift,
    droop: b.droop,
    open: b.open,
    tail: b.tail,
    spread: b.spread,
    right: side > 0 ? b.right * (mine ? near : other ? far : 1) : b.right,
    left: side < 0 ? b.left * (mine ? near : other ? far : 1) : b.left,
    loops: sim.ropes.length,
    slip: b.slip,
    back: b.back * (1 - clamp((u - 0.2) / 0.7, 0, 1)),
  };
  poseHalf(out, shape, half, s.knotX, ky);
  if (half > 1) return out;
  // Tails drift a little in the breeze.
  const sway = sim.breeze * 0.05;
  for (let j = 0; j < TAIL_NODES; j++) {
    const i = LOOP_NODES + j;
    const f = (j + 1) / TAIL_NODES;
    out.x[i] += Math.sin(sim.clock * 1.5 + side + f * 1.6) * sway * f * f * b.size * 1.6;
  }
  if (mine) {
    const ex = tailEndX(sim);
    const ey = tailEndY(sim);
    const dx = ex - s.knotX;
    const dy = ey - ky;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    for (let j = 0; j < TAIL_NODES; j++) {
      const i = LOOP_NODES + j;
      const f = (j + 1) / TAIL_NODES;
      const bend = Math.sin(f * Math.PI) * 7 * (1 - u);
      out.x[i] = s.knotX + dx * f - (dy / d) * bend;
      out.y[i] = ky + dy * f + (dx / d) * bend;
      const w = b.half * (0.3 + 0.55 * smooth(f * 2.6));
      out.bx[i] = (dy / d) * w;
      out.by[i] = (-dx / d) * w;
      out.bz[i] = 0;
      out.z[i] = 0;
      out.pinch[i] = 1 - smooth(f * 3);
    }
  }
  return out;
}

function settlePose(sim: Sim): void {
  'worklet';
  const many = sim.mode === 'bow' ? sim.ropes.length : 2;
  for (let h = 0; h < many; h++) {
    const r = sim.ropes[h];
    const p = target(sim, h);
    for (let i = 0; i < r.n; i++) {
      r.x[i] = p.x[i];
      r.y[i] = p.y[i];
      r.vx[i] = 0;
      r.vy[i] = 0;
    }
  }
}

export function setMode(sim: Sim, mode: Mode): void {
  'worklet';
  sim.mode = mode;
  sim.t = 0;
  sim.asleep = false;
  sim.breeze = 1;
  sim.grabbed = 0;
  sim.auto = false;
}

function stopAuto(sim: Sim): void {
  'worklet';
  sim.auto = false;
  sim.grabbed = 0;
}

export function wake(sim: Sim): void {
  'worklet';
  sim.asleep = false;
  sim.breeze = 1;
}

/**
 * Takes hold of the ribbon at a point. The grip remembers how far it is from the
 * cut end, so the ribbon never jumps to the finger. Returns that offset, or null
 * when there is nothing to hold there.
 */
export function grab(sim: Sim, x: number, y: number): { dx: number; dy: number } | null {
  'worklet';
  sim.auto = false;
  let index = 0;
  let first = 4;
  if (sim.mode === 'bow') {
    if (y < sim.stage.knotY - 6) return null;
    index = x >= sim.stage.knotX || sim.ropes.length < 2 ? 0 : 1;
    first = LOOP_NODES;
  } else if (sim.mode !== 'slack') return null;
  const r = sim.ropes[index];
  let near = 1e9;
  for (let i = first; i < r.n; i++) near = Math.min(near, Math.hypot(r.x[i] - x, r.y[i] - y));
  if (near > 64) return null;
  const end = r.n - 1;
  sim.grabbed = index === 0 ? 1 : -1;
  sim.fingerX = r.x[end];
  sim.fingerY = r.y[end];
  wake(sim);
  return { dx: r.x[end] - x, dy: r.y[end] - y };
}

/** Pulls your end, or a tail of the bow, without a finger. */
export function startAuto(sim: Sim): void {
  'worklet';
  sim.auto = true;
  sim.autoT = 0;
  wake(sim);
}

function makeRope(n: number, kx: number, ky: number, ex: number, ey: number, length: number, phase: number, pinned: boolean): Rope {
  'worklet';
  const r: Rope = { n, x: [], y: [], vx: [], vy: [], restX: [], restY: [], length, endX: ex, endY: ey, pinned, phase };
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    r.x.push(kx + (ex - kx) * f);
    r.y.push(ky + (ey - ky) * f + Math.sin(f * Math.PI) * length * 0.1);
    r.vx.push(0);
    r.vy.push(0);
  }
  return r;
}

function solveRope(sim: Sim, r: Rope, index: number, dt: number): void {
  'worklet';
  const s = sim.stage;
  const mine = index === 0;
  const tight = mine ? sim.tension : sim.others;
  const ky = s.knotY + sim.tug;
  const n = r.n;
  if (sim.unfurl < 1) {
    // Handed out: each end shoots from the knot along the line it will hang on,
    // then the rope takes over from exactly there.
    const late = sim.unfurl * 1.25 - index * 0.05;
    const c = 1 - clamp(late, 0, 1);
    const out = 1 - c * c * c;
    for (let i = 0; i < n; i++) {
      const at = (i / (n - 1)) * out * (n - 1);
      const a = Math.min(n - 2, Math.floor(at));
      r.x[i] = r.restX[a] + (r.restX[a + 1] - r.restX[a]) * (at - a);
      r.y[i] = r.restY[a] + (r.restY[a + 1] - r.restY[a]) * (at - a) + sim.tug;
      r.vx[i] = 0;
      r.vy[i] = 0;
    }
    return;
  }
  const last = n - 1;

  let length = r.length;
  let endX = r.endX;
  let endY = r.endY;
  let pinEnd = r.pinned;
  if (mine) {
      if (sim.mode === 'held' || sim.mode === 'gather') {
        endX = s.knotX;
        endY = s.knotY + s.reach + giveAt(s.pull, s.pull);
        pinEnd = true;
        length = endY - ky;
      } else if (sim.grabbed !== 0) {
        const dx = sim.fingerX - s.knotX;
        const dy = sim.fingerY - ky;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const past = d - s.reach;
        const to = past > 0 ? s.reach + giveAt(past, s.pull) : d;
        endX = s.knotX + (dx / d) * to;
        endY = ky + (dy / d) * to;
        pinEnd = true;
        // Held higher than it hangs, the spare length slips back through the knot
        // instead of crumpling under the finger.
        length = past > 0 ? to : Math.max(60, d * 1.03);
      }
    } else {
      const dx = endX - s.knotX;
      const dy = endY - ky;
      const d = Math.sqrt(dx * dx + dy * dy);
      length = d + (r.length - d) * (1 - tight);
    }
  const seg = length / last;
  // In the hand it is steadied, hanging free it swings.
  const drag = Math.exp(-(mine && pinEnd ? 16 : 2.6) * dt);
  const wind = (1 - tight) * (mine ? 620 : 160);
  const ox: number[] = [];
  const oy: number[] = [];
  for (let i = 0; i < n; i++) {
    ox.push(r.x[i]);
    oy.push(r.y[i]);
    const f = i / last;
    // A standing curl, since satin off a roll never hangs dead straight.
    const push = Math.sin(f * 6.4 + r.phase + Math.sin(sim.clock * 0.9 + r.phase) * 0.9 * sim.breeze);
    r.vx[i] = (r.vx[i] + push * wind * (0.35 + f) * dt) * drag;
    r.vy[i] = (r.vy[i] + GRAVITY * dt) * drag;
    r.x[i] += r.vx[i] * dt;
    r.y[i] += r.vy[i] * dt;
  }
  const rounds = 10;
  for (let k = 0; k < rounds; k++) {
    r.x[0] = s.knotX;
    r.y[0] = ky;
    if (pinEnd) {
      r.x[last] = endX;
      r.y[last] = endY;
    }
    for (let j = 0; j < last; j++) {
      // Sweep both ways, or the slack all collects at one end.
      const i = k % 2 === 0 ? j : last - 1 - j;
      const dx = r.x[i + 1] - r.x[i];
      const dy = r.y[i + 1] - r.y[i];
      const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const pull = ((d - seg) / d) * 0.5;
      const wa = i === 0 ? 0 : 1;
      const wb = i + 1 === last && pinEnd ? 0 : 1;
      const share = 2 / (wa + wb || 1);
      r.x[i] += dx * pull * wa * share;
      r.y[i] += dy * pull * wa * share;
      r.x[i + 1] -= dx * pull * wb * share;
      r.y[i + 1] -= dy * pull * wb * share;
    }
    // Ribbon resists folding flat on itself.
    for (let i = 0; i < n - 2; i++) {
      const dx = r.x[i + 2] - r.x[i];
      const dy = r.y[i + 2] - r.y[i];
      const d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
      const min = seg * 1.82;
      if (d < min) {
        const push = ((d - min) / d) * 0.34;
        r.x[i] += dx * push;
        r.y[i] += dy * push;
        r.x[i + 2] -= dx * push;
        r.y[i + 2] -= dy * push;
      }
    }
  }
  // Tight satin is a straight line. Blend towards it as the pull builds.
  const spanX = endX - s.knotX;
  const spanY = endY - ky;
  const taut = pinEnd ? Math.max(tight, smooth((Math.sqrt(spanX * spanX + spanY * spanY) / length - 0.93) / 0.07)) : 0;
  if (taut > 0.02) {
    const k = 1 - Math.exp(-(8 + 70 * taut) * taut * dt);
    for (let i = 0; i < n; i++) {
      const f = i / last;
      r.x[i] += (s.knotX + (endX - s.knotX) * f - r.x[i]) * k;
      r.y[i] += (ky + (endY - ky) * f - r.y[i]) * k;
    }
  }
  r.x[0] = s.knotX;
  r.y[0] = ky;
  for (let i = 0; i < n; i++) {
    r.vx[i] = (r.x[i] - ox[i]) / dt;
    r.vy[i] = (r.y[i] - oy[i]) / dt;
  }
}

function solvePose(sim: Sim, half: number, dt: number): void {
  'worklet';
  const r = sim.ropes[half];
  const p = target(sim, half);
  const held = half < 2 && sim.grabbed === (half === 0 ? 1 : -1);
  for (let i = 0; i < r.n; i++) {
    const f = i / (r.n - 1);
    // Near the knot first, then the tips. That lag is what makes it whip.
    const loop = i < LOOP_NODES;
    let w = loop ? 27 - 9 * Math.sin((i / LOOP_NODES) * Math.PI) : 21 - 9 * f;
    let z = loop ? 0.55 : 0.5;
    if (held && !loop) {
      w = 46;
      z = 0.9;
    }
    if (sim.mode === 'dropped') {
      w = 8;
      z = 0.85;
    } else if (sim.mode === 'fall') {
      w = 15 + 8 * f;
      z = 0.8;
    }
    const ax = w * w * (p.x[i] - r.x[i]) - 2 * z * w * r.vx[i];
    const ay = w * w * (p.y[i] - r.y[i]) - 2 * z * w * r.vy[i];
    r.vx[i] += ax * dt;
    r.vy[i] += ay * dt;
    r.x[i] += r.vx[i] * dt;
    r.y[i] += r.vy[i] * dt;
  }
}

function retract(sim: Sim, r: Rope, dt: number): void {
  'worklet';
  // A ribbon that never became a loop slides away with whoever held it.
  const s = sim.stage;
  const k = 1 - Math.exp(-(sim.mode === 'dropped' ? 4 : 17) * dt);
  for (let i = 0; i < r.n; i++) {
    const tx = sim.mode === 'dropped' ? r.endX + (r.endX < s.knotX ? -60 : 60) : s.knotX;
    const ty = sim.mode === 'dropped' ? r.endY + 40 : s.knotY + sim.tug;
    r.x[i] += (tx - r.x[i]) * k;
    r.y[i] += (ty - r.y[i]) * k;
    r.vx[i] = 0;
    r.vy[i] = 0;
  }
}

function advance(sim: Sim, dt: number): SimEvent[] {
  'worklet';
  const s = sim.stage;
  const events: SimEvent[] = [];
  sim.t += dt;
  sim.clock += dt;
  if (sim.grabbed === 0) sim.breeze *= Math.exp(-0.28 * dt);
  if (sim.unfurl < 1 && !sim.waiting) sim.unfurl = Math.min(1, sim.unfurl + dt / 0.7);

  if (sim.auto) {
    const tail = sim.bow.size * sim.bow.tail;
    const from = sim.mode === 'bow' ? tail * 0.8 : s.reach;
    sim.grabbed = 1;
    sim.fingerX = s.knotX + (sim.mode === 'bow' ? 34 : 0);
    sim.fingerY = s.knotY + from + 340 * smooth(sim.autoT / 1.1);
    sim.autoT += dt;
    if (sim.mode !== 'slack' && !(sim.mode === 'bow' && sim.canUntie)) stopAuto(sim);
  }

  // The parcel gives and springs back.
  let want = 0;
  if (sim.mode === 'slack') want = sim.tension * 12;
  else if (sim.mode === 'held') want = 5;
  else if (sim.mode === 'gather') want = 9;
  else if (sim.mode === 'bow') want = sim.grabbed !== 0 ? clamp(tailPast(sim) / 130, 0, 1) * 9 : 0;
  sim.tugV += ((want - sim.tug) * 420 - sim.tugV * 24) * dt;
  sim.tug += sim.tugV * dt;

  let knotWant = 0.62;
  if (sim.mode === 'slack') knotWant = 0.62 - sim.tension * 0.12;
  else if (sim.mode === 'held') knotWant = 0.56;
  else if (sim.mode === 'gather') knotWant = 0.42;
  else if (sim.mode === 'bow') knotWant = 1 - sim.undone * 0.35;
  else knotWant = 0;
  const kw = sim.mode === 'bow' ? 24 : 18;
  sim.knotV += (kw * kw * (knotWant - sim.knot) - 2 * 0.42 * kw * sim.knotV) * dt;
  sim.knot = Math.max(0, sim.knot + sim.knotV * dt);

  if (sim.mode === 'slack') {
    let past = 0;
    if (sim.grabbed !== 0) {
      const dx = sim.fingerX - s.knotX;
      const dy = sim.fingerY - s.knotY;
      past = Math.sqrt(dx * dx + dy * dy) - s.reach;
    }
    const now = tensionAt(past, s.pull);
    // Goes tight with the finger, goes slack over a moment.
    sim.tension = now > sim.tension ? now : sim.tension + (now - sim.tension) * (1 - Math.exp(-14 * dt));
    while (sim.ticks < TICKS.length && sim.tension >= TICKS[sim.ticks]) {
      sim.ticks++;
      events.push('tick');
    }
    while (sim.ticks > 0 && sim.tension < TICKS[sim.ticks - 1] - 0.05) sim.ticks--;
    if (sim.grabbed !== 0 && now >= 1) {
      events.push('commit');
      sim.grabbed = 0;
      sim.mode = 'held';
      sim.tension = 1;
      sim.t = 0;
    }
    sim.others += (0 - sim.others) * (1 - Math.exp(-8 * dt));
  } else if (sim.mode === 'held') {
    sim.tension = 1;
    sim.others += (0 - sim.others) * (1 - Math.exp(-8 * dt));
  } else if (sim.mode === 'gather') {
    sim.tension = 1;
    sim.others = smooth(sim.t / 0.15);
    if (sim.t > 0.24) {
      sim.mode = 'bow';
      sim.t = 0;
      sim.tugV = -190;
      events.push('snap');
    }
  } else if (sim.mode === 'bow') {
    const u = sim.grabbed !== 0 && sim.canUntie ? clamp(tailPast(sim) / UNTIE_PULL, 0, 1) : 0;
    sim.undone = u > sim.undone ? u : sim.undone + (u - sim.undone) * (1 - Math.exp(-12 * dt));
    while (sim.ticks < TICKS.length && sim.undone >= TICKS[sim.ticks]) {
      sim.ticks++;
      events.push('tick');
    }
    while (sim.ticks > 0 && sim.undone < TICKS[sim.ticks - 1] - 0.05) sim.ticks--;
    if (u >= 1) {
      sim.mode = 'fall';
      sim.t = 0;
      sim.grabbed = 0;
      events.push('untied');
    }
    // Ease towards the shape asked for, so a bow can loosen in place.
    const g = 1 - Math.exp(-7 * dt);
    const a = sim.bow;
    const b = s.bow;
    a.size += (b.size - a.size) * g;
    a.half += (b.half - a.half) * g;
    a.lift += (b.lift - a.lift) * g;
    a.droop += (b.droop - a.droop) * g;
    a.open += (b.open - a.open) * g;
    a.right += (b.right - a.right) * g;
    a.left += (b.left - a.left) * g;
    a.tail += (b.tail - a.tail) * g;
    a.spread += (b.spread - a.spread) * g;
    for (let i = 0; i < a.slip.length; i++) a.slip[i] += (b.slip[i] - a.slip[i]) * g * 0.6;
  }

  if (sim.mode === 'bow' || sim.mode === 'dropped' || sim.mode === 'fall') {
    solvePose(sim, 0, dt);
    if (sim.ropes.length > 1) solvePose(sim, 1, dt);
    for (let i = 2; i < sim.ropes.length; i++) {
      if (sim.mode === 'bow') solvePose(sim, i, dt);
      else if (sim.t < 1.4) retract(sim, sim.ropes[i], dt);
    }
  } else {
    for (let i = 0; i < sim.ropes.length; i++) solveRope(sim, sim.ropes[i], i, dt);
  }
  if (sim.mode === 'fall' && sim.t > 1.15 && sim.t - dt <= 1.15) events.push('gone');
  return events;
}

export function createSim(stage: Stage, mode: Mode, opts: { waiting?: boolean; canUntie?: boolean } = {}): Sim {
  'worklet';
  const { knotX: kx, knotY: ky } = stage;
  const ropes: Rope[] = [makeRope(HALF_NODES, kx, ky, kx, ky + stage.reach, stage.reach, 0.4, false)];
  for (let i = 0; i < stage.exits.length; i++) {
    const e = stage.exits[i];
    const d = Math.sqrt((e.x - kx) * (e.x - kx) + (e.y - ky) * (e.y - ky));
    ropes.push(makeRope(i === 0 ? HALF_NODES : LOOP_NODES, kx, ky, e.x, e.y, d * 1.14 + 12, 1.7 + i * 2.1, true));
  }
  const tied = mode === 'bow';
  const sim: Sim = {
    stage,
    mode,
    t: 0,
    clock: 0,
    ropes,
    tension: mode === 'held' ? 1 : 0,
    others: 0,
    unfurl: 1,
    ticks: 0,
    grabbed: 0,
    fingerX: 0,
    fingerY: 0,
    tug: 0,
    tugV: 0,
    knot: tied ? 1 : mode === 'dropped' ? 0 : 0.62,
    knotV: 0,
    undone: 0,
    canUntie: opts.canUntie ?? false,
    waiting: opts.waiting ?? false,
    auto: false,
    autoT: 0,
    bow: { ...stage.bow, slip: stage.bow.slip.slice() },
    breeze: 1,
    asleep: false,
    carry: 0,
  };
  if (tied || mode === 'dropped') {
    settlePose(sim);
    sim.t = 10;
  } else {
    // Start hung, not dropping into place.
    sim.waiting = false;
    for (let i = 0; i < 260; i++) advance(sim, STEP);
    for (const r of sim.ropes) {
      r.restX = r.x.slice();
      r.restY = r.y.map((y) => {
        'worklet';
        return y - sim.tug;
      });
    }
    if (opts.waiting) {
      sim.waiting = true;
      sim.unfurl = 0;
    }
    sim.t = 0;
    sim.tug = 0;
    sim.tugV = 0;
  }
  return sim;
}

/** Advances real time in fixed steps, so it feels the same at 60 and 120 Hz. */
export function step(sim: Sim, seconds: number): SimEvent[] {
  'worklet';
  if (sim.asleep) return [];
  sim.carry += Math.min(seconds, 1 / 20);
  let out: SimEvent[] = [];
  while (sim.carry >= STEP) {
    const e = advance(sim, STEP);
    if (e.length > 0) out = out.concat(e);
    sim.carry -= STEP;
  }
  if (sim.grabbed === 0 && sim.t > 2 && sim.breeze < 0.05 && sim.mode !== 'gather' && sim.mode !== 'fall') {
    let fastest = 0;
    const live = sim.mode === 'dropped' ? 2 : sim.ropes.length;
    for (let i = 0; i < live; i++) {
      const r = sim.ropes[i];
      for (let k = 0; k < r.n; k += 3) fastest = Math.max(fastest, Math.abs(r.vx[k]) + Math.abs(r.vy[k]));
    }
    if (fastest < 5) {
      sim.asleep = true;
      out.push('asleep');
    }
  }
  return out;
}

/** Dresses the bare nodes of a rope with width, twist and depth for drawing. */
export function dress(sim: Sim, index: number): Strip {
  'worklet';
  const r = sim.ropes[index];
  const s = sim.stage;
  const out = makeStrip(r.n);
  const mine = index === 0;
  const tight = sim.mode === 'fall' ? 0 : mine ? sim.tension : sim.others;
  const loose = 1 - tight;
  const n = r.n;
  // A tight ribbon leans towards you as you pull, and the bright patch runs
  // down it with the tension.
  const glint = 1.15 - tight * 0.75;
  let lean = 0;
  for (let i = 0; i < n; i++) {
    const a = i > 0 ? i - 1 : i;
    const b = i < n - 1 ? i + 1 : i;
    const dx = r.x[b] - r.x[a];
    const dy = r.y[b] - r.y[a];
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const f = i / (n - 1);
    const along = f * (n / HALF_NODES);
    const drift = sim.clock * 0.5 + r.phase;
    // Twist follows the bend, so the streak slides when the ribbon moves.
    const bend = i > 0 && i < n - 1 ? ((r.x[i] - r.x[a]) * (r.y[b] - r.y[i]) - (r.y[i] - r.y[a]) * (r.x[b] - r.x[i])) / (d * d) : 0;
    const twist = loose * (0.8 * Math.sin(along * 7.5 + r.phase + Math.sin(drift) * 0.5 * sim.breeze) + clamp(bend * 6, -0.5, 0.5));
    if (i > 0) {
      const g = (f - glint) / 0.17;
      const sx = r.x[i] - r.x[i - 1];
      const sy = r.y[i] - r.y[i - 1];
      lean += Math.sqrt(sx * sx + sy * sy) * tight * (0.24 + 0.5 * Math.exp(-g * g));
    }
    const gather = smooth(along * 7);
    const w = s.half * (0.34 + 0.4 * gather) * (1 - 0.14 * tight);
    out.x[i] = r.x[i];
    out.y[i] = r.y[i];
    out.z[i] = Math.sin(along * 12 + r.phase * 1.3 + Math.sin(drift * 0.8) * 0.6 * sim.breeze) * s.half * 0.5 * loose + lean;
    // Width points left of travel for a hanging end, so the light stays consistent.
    const px = dy / d;
    const py = -dx / d;
    out.bx[i] = px * w * Math.cos(twist);
    out.by[i] = py * w * Math.cos(twist);
    out.bz[i] = w * Math.sin(twist);
    out.pinch[i] = (1 - gather) * 0.8;
  }
  if (sim.mode === 'bow' || ((sim.mode === 'dropped' || sim.mode === 'fall') && index < 2)) {
    const p = target(sim, index);
    for (let i = 0; i < n; i++) {
      const m = smooth((sim.t - 0.05 * (i / n)) / 0.3);
      out.z[i] += (p.z[i] - out.z[i]) * m;
      out.bx[i] += (p.bx[i] - out.bx[i]) * m;
      out.by[i] += (p.by[i] - out.by[i]) * m;
      out.bz[i] += (p.bz[i] - out.bz[i]) * m;
      out.pinch[i] += (p.pinch[i] - out.pinch[i]) * m;
    }
  }
  return out;
}
