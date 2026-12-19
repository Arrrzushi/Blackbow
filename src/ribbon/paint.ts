import type { SkCanvas, SkColor, SkPaint, SkPath, SkPoint, Skia } from '@shopify/react-native-skia';
import { INKS, type Ink, type Trim } from '../engine/paper';
import { HALF_NODES, LOOP_NODES, LOOP_TIP, poseHalf, poseKnot, type BowShape } from './bow';
import { dress, type Sim } from './sim';
import { makeStrip, SHADES, skin, type Mesh, type SkinOptions, type Strip } from './strip';

/** The Skia object, passed in so the same code draws in the app and in a script. */
export type SkiaLike = typeof Skia;

/** Paints and lookup tables made once and reused every frame. */
export interface Kit {
  shades: SkColor[];
  /** The woven edging, dark to lit, one row for each ink. */
  threads: Record<Ink, SkColor[]>;
  thread: SkPaint;
  mesh: SkPaint;
  edge: SkPaint;
  shadow: SkPaint;
}

/** Shades kept for each thread colour. */
const THREADS = 24;
const INK_NAMES = Object.keys(INKS) as Ink[];

/** What is woven into the satin. */
export interface Weave {
  trim: Trim;
  ink: Ink;
}
export const PLAIN: Weave = { trim: 'plain', ink: 'white' };

export function makeKit(Skia: SkiaLike): Kit {
  'worklet';
  const shades: SkColor[] = [];
  for (let i = 0; i < SHADES; i++) {
    const t = i / (SHADES - 1);
    // Black, through a cool grey, to a near white streak.
    const l = Math.pow(t, 0.92);
    const r = Math.round(4 + l * 240);
    const b = Math.round(6 + l * 244);
    shades.push(Skia.Color(`rgb(${r},${r},${b})`));
  }
  const threads = {} as Record<Ink, SkColor[]>;
  for (const name of INK_NAMES) {
    const hex = INKS[name];
    const rgb = [1, 3, 5].map((at) => {
      'worklet';
      return parseInt(hex.slice(at, at + 2), 16);
    });
    threads[name] = [];
    for (let i = 0; i < THREADS; i++) {
      const t = i / (THREADS - 1);
      // Thread keeps its colour in shade and washes out a little in the light.
      const [r, g, b] = rgb.map((v) => {
        'worklet';
        const dark = v * (0.62 + 0.38 * Math.min(1, t * 2.4));
        return Math.round(dark + (255 - dark) * 0.45 * t * t);
      });
      threads[name].push(Skia.Color(`rgb(${r},${g},${b})`));
    }
  }
  const thread = Skia.Paint();
  thread.setAntiAlias(true);
  const mesh = Skia.Paint();
  mesh.setAntiAlias(true);
  const edge = Skia.Paint();
  edge.setAntiAlias(true);
  edge.setStyle(1);
  edge.setStrokeWidth(1.1);
  edge.setStrokeJoin(1);
  edge.setColor(Skia.Color('#08080A'));
  const shadow = Skia.Paint();
  shadow.setAntiAlias(true);
  shadow.setColor(Skia.Color('rgba(20, 8, 30, 0.30)'));
  shadow.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 5, true));
  return { shades, threads, thread, mesh, edge, shadow };
}

/** One kit per runtime. Skia objects are cheapest made on the thread that draws. */
export function kitFor(Skia: SkiaLike): Kit {
  'worklet';
  const g = globalThis as { __blackBowKit?: Kit };
  if (!g.__blackBowKit) g.__blackBowKit = makeKit(Skia);
  return g.__blackBowKit;
}

function outline(Skia: SkiaLike, m: Mesh): SkPath {
  'worklet';
  const p = Skia.PathBuilder.Make();
  const w = m.cols + 1;
  p.moveTo(m.px[0], m.py[0]);
  for (let r = 1; r < m.rows; r++) p.lineTo(m.px[r * w], m.py[r * w]);
  const end = (m.rows - 1) * w;
  for (let c = 1; c <= m.cols; c++) p.lineTo(m.px[end + c], m.py[end + c]);
  for (let r = m.rows - 2; r >= 0; r--) p.lineTo(m.px[r * w + m.cols], m.py[r * w + m.cols]);
  p.close();
  return p.detach();
}

/** One lengthwise thread band between v0 and v1 across the ribbon, -1 to 1. */
function paintThread(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, m: Mesh, ink: Ink, v0: number, v1: number, dash: number): void {
  'worklet';
  const shades = kit.threads[ink];
  const w = m.cols + 1;
  const points: SkPoint[] = [];
  const colors: SkColor[] = [];
  const index: number[] = [];
  const at = (r: number, v: number) => {
    'worklet';
    const c = ((v + 1) / 2) * m.cols;
    const k = Math.min(m.cols - 1, Math.floor(c));
    const t = c - k;
    const i = r * w + k;
    points.push({ x: m.px[i] + (m.px[i + 1] - m.px[i]) * t, y: m.py[i] + (m.py[i + 1] - m.py[i]) * t });
    const g = m.shade[i] + (m.shade[i + 1] - m.shade[i]) * t;
    colors.push(shades[Math.min(THREADS - 1, Math.floor(Math.min(1, g * 1.5) * THREADS))]);
  };
  const rim = Skia.PathBuilder.Make();
  for (let r = 0; r < m.rows; r++) {
    at(r, v0);
    at(r, v1);
  }
  let run = 0;
  let on = true;
  for (let r = 0; r < m.rows - 1; r++) {
    const a = r * 2;
    if (dash > 0) {
      const dx = points[a + 2].x - points[a].x;
      const dy = points[a + 2].y - points[a].y;
      run += Math.sqrt(dx * dx + dy * dy);
      if (run > dash) {
        run = 0;
        on = !on;
      }
      if (!on) continue;
    }
    index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    rim.moveTo(points[a].x, points[a].y).lineTo(points[a + 2].x, points[a + 2].y).lineTo(points[a + 3].x, points[a + 3].y).lineTo(points[a + 1].x, points[a + 1].y).close();
  }
  if (index.length === 0) return;
  // The smooth fill underneath softens the rim of the raw triangles on top.
  kit.thread.setColor(shades[Math.floor(THREADS * 0.3)]);
  canvas.drawPath(rim.detach(), kit.thread);
  canvas.drawVertices(Skia.MakeVertices(0, points, null, colors, index), 2, kit.mesh);
}

export function paintMesh(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, m: Mesh, weave: Weave = PLAIN): void {
  'worklet';
  const points: SkPoint[] = [];
  const colors: SkColor[] = [];
  const index: number[] = [];
  const w = m.cols + 1;
  for (let i = 0; i < m.px.length; i++) {
    points.push({ x: m.px[i], y: m.py[i] });
    colors.push(kit.shades[Math.floor(m.shade[i] * (SHADES - 1))]);
  }
  for (let r = 0; r < m.rows - 1; r++) {
    for (let c = 0; c < m.cols; c++) {
      const a = r * w + c;
      index.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    }
  }
  // Vertices are drawn without smoothing, so a fine stroke tidies the rim.
  canvas.drawPath(outline(Skia, m), kit.edge);
  canvas.drawVertices(Skia.MakeVertices(0, points, null, colors, index), 2, kit.mesh);
  const { trim, ink } = weave;
  if (trim === 'plain') return;
  if (trim === 'edges') {
    paintThread(Skia, canvas, kit, m, ink, -0.86, -0.62, 0);
    paintThread(Skia, canvas, kit, m, ink, 0.62, 0.86, 0);
  } else if (trim === 'centre') paintThread(Skia, canvas, kit, m, ink, -0.22, 0.22, 0);
  else if (trim === 'pair') {
    paintThread(Skia, canvas, kit, m, ink, -0.4, -0.2, 0);
    paintThread(Skia, canvas, kit, m, ink, 0.2, 0.4, 0);
  } else {
    paintThread(Skia, canvas, kit, m, ink, -0.82, -0.68, 7);
    paintThread(Skia, canvas, kit, m, ink, 0.68, 0.82, 7);
  }
}

export function paintShadow(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, m: Mesh, dx: number, dy: number): void {
  'worklet';
  canvas.save();
  canvas.translate(dx, dy);
  canvas.drawPath(outline(Skia, m), kit.shadow);
  canvas.restore();
}

const LOOP_BACK: SkinOptions = { from: 0, to: LOOP_TIP, cols: 8, smooth: 2, cup: 0.12, notch: 0, pleats: 2, light: 0.5 };
const LOOP_FRONT: SkinOptions = { from: LOOP_TIP, to: LOOP_NODES - 1, cols: 8, smooth: 2, cup: 0.16, notch: 0, pleats: 2, light: 1 };
const TAIL: SkinOptions = { from: LOOP_NODES - 1, to: HALF_NODES - 1, cols: 6, smooth: 3, cup: 0.26, notch: 11, pleats: 1, light: 0.9 };
const KNOT: SkinOptions = { from: 0, to: 8, cols: 6, smooth: 2, cup: 0.3, notch: 0, pleats: 1, light: 1 };

/** A loop for each person and a knot, back to front. The first two strips carry tails. */
export function paintBow(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, strips: Strip[], knot: Strip, weave: Weave): void {
  'worklet';
  const tails: Mesh[] = [];
  for (let i = Math.min(2, strips.length) - 1; i >= 0; i--) if (strips[i].n > LOOP_NODES) tails.push(skin(strips[i], TAIL));
  for (const t of tails) paintShadow(Skia, canvas, kit, t, 3, 6);
  for (const t of tails) paintMesh(Skia, canvas, kit, t, weave);
  // Friends from the third on stand behind, the highest loops furthest back.
  for (let i = strips.length - 1; i >= 2; i--) {
    const front = skin(strips[i], LOOP_FRONT);
    paintShadow(Skia, canvas, kit, front, 3, 7);
    paintMesh(Skia, canvas, kit, skin(strips[i], LOOP_BACK), weave);
    paintMesh(Skia, canvas, kit, front, weave);
  }
  const pair: Mesh[] = [];
  for (let i = Math.min(2, strips.length) - 1; i >= 0; i--) pair.push(skin(strips[i], LOOP_FRONT));
  for (const m of pair) paintShadow(Skia, canvas, kit, m, 4, 9);
  for (let i = Math.min(2, strips.length) - 1; i >= 0; i--) paintMesh(Skia, canvas, kit, skin(strips[i], LOOP_BACK), weave);
  for (const m of pair) paintMesh(Skia, canvas, kit, m, weave);
  paintMesh(Skia, canvas, kit, skin(knot, KNOT), weave);
}

/** A bow at rest. For the table, the quilt, the picture and the icon. */
export function paintStillBow(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, shape: BowShape, x: number, y: number, weave: Weave = PLAIN): void {
  const strips: Strip[] = [];
  for (let i = 0; i < shape.loops; i++) {
    const s = makeStrip(i < 2 ? HALF_NODES : LOOP_NODES);
    poseHalf(s, shape, i, x, y);
    strips.push(s);
  }
  paintBow(Skia, canvas, kit, strips, poseKnot(shape, x, y, 1), weave);
}

const MINE: SkinOptions = { from: 0, to: HALF_NODES - 1, cols: 6, smooth: 2, cup: 0.2, notch: 13, pleats: 1, light: 1 };

/** Everything that moves on the plan screen, back to front. */
export function paintSim(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, sim: Sim, weave: Weave): void {
  'worklet';
  const s = sim.stage;
  const ky = s.knotY + sim.tug;
  if (sim.waiting) {
    paintMesh(Skia, canvas, kit, skin(poseKnot({ ...s.bow, half: s.bow.half * sim.knot }, s.knotX, ky, 1), KNOT), weave);
    return;
  }
  const off = sim.mode === 'dropped' || sim.mode === 'fall';
  if (sim.mode === 'bow' && sim.t > 0.1) {
    const strips: Strip[] = [];
    for (let i = 0; i < sim.ropes.length; i++) strips.push(dress(sim, i));
    paintBow(Skia, canvas, kit, strips, poseKnot({ ...sim.bow, half: sim.bow.half * sim.knot }, s.knotX, ky, 1), weave);
    return;
  }
  for (let i = sim.ropes.length - 1; i >= 0; i--) {
    if (off && i > 1 && (sim.mode === 'fall' || sim.t > 1.4)) continue;
    const strip = dress(sim, i);
    const mine = i === 0;
    const m = skin(strip, { ...MINE, to: strip.n - 1, notch: mine || (off && i === 1) ? MINE.notch : 0, cup: mine ? 0.18 + 0.34 * sim.tension : 0.16 + 0.3 * sim.others, light: mine ? 1 : 0.92 });
    paintShadow(Skia, canvas, kit, m, 3, 7);
    paintMesh(Skia, canvas, kit, m, weave);
  }
  if (sim.knot > 0.05 && !off) {
    paintMesh(Skia, canvas, kit, skin(poseKnot({ ...s.bow, half: s.bow.half * sim.knot }, s.knotX, ky, 1), KNOT), weave);
  }
}
