import type { SkCanvas, SkColor, SkPaint, SkPath, SkPoint, Skia } from '@shopify/react-native-skia';
import { HALF_NODES, LOOP_NODES, LOOP_TIP, poseHalf, poseKnot, type BowShape } from './bow';
import { dress, type Sim } from './sim';
import { makeStrip, SHADES, skin, type Mesh, type SkinOptions, type Strip } from './strip';

/** The Skia object, passed in so the same code draws in the app and in a script. */
export type SkiaLike = typeof Skia;

/** Paints and lookup tables made once and reused every frame. */
export interface Kit {
  shades: SkColor[];
  mesh: SkPaint;
  edge: SkPaint;
  shadow: SkPaint;
}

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
  return { shades, mesh, edge, shadow };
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

export function paintMesh(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, m: Mesh): void {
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

/** Two halves and a knot, back to front. */
export function paintBow(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, right: Strip, left: Strip, knot: Strip): void {
  'worklet';
  const halves = [left, right];
  const tails = halves.map((h) => {
    'worklet';
    return skin(h, TAIL);
  });
  const backs = halves.map((h) => {
    'worklet';
    return skin(h, LOOP_BACK);
  });
  const fronts = halves.map((h) => {
    'worklet';
    return skin(h, LOOP_FRONT);
  });
  for (let i = 0; i < 2; i++) {
    paintShadow(Skia, canvas, kit, tails[i], 3, 6);
    paintShadow(Skia, canvas, kit, fronts[i], 4, 9);
  }
  for (let i = 0; i < 2; i++) paintMesh(Skia, canvas, kit, tails[i]);
  for (let i = 0; i < 2; i++) paintMesh(Skia, canvas, kit, backs[i]);
  for (let i = 0; i < 2; i++) paintMesh(Skia, canvas, kit, fronts[i]);
  paintMesh(Skia, canvas, kit, skin(knot, KNOT));
}

/** A bow at rest. For the pile, the shelf and the icon. */
export function paintStillBow(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, shape: BowShape, x: number, y: number): void {
  const right = makeStrip(HALF_NODES);
  const left = makeStrip(HALF_NODES);
  poseHalf(right, shape, 1, x, y);
  poseHalf(left, shape, -1, x, y);
  paintBow(Skia, canvas, kit, right, left, poseKnot(shape, x, y, 1));
}

const MINE: SkinOptions = { from: 0, to: HALF_NODES - 1, cols: 6, smooth: 2, cup: 0.2, notch: 13, pleats: 1, light: 1 };

/** Everything that moves on the plan screen, back to front. */
export function paintSim(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, sim: Sim): void {
  'worklet';
  const s = sim.stage;
  const ky = s.knotY + sim.tug;
  if (sim.waiting) {
    paintMesh(Skia, canvas, kit, skin(poseKnot({ ...s.bow, half: s.bow.half * sim.knot }, s.knotX, ky, 1), KNOT));
    return;
  }
  const posed = sim.mode === 'bow';
  // Spare ends vanish into the knot once it has tied.
  if (!posed || sim.t < 0.5) {
    for (let i = sim.ropes.length - 1; i >= (posed || sim.mode === 'dropped' || sim.mode === 'fall' ? 2 : 1); i--) {
      if (sim.mode === 'fall' || (sim.mode === 'dropped' && sim.t > 1.4)) continue;
      const strip = dress(sim, i);
      const tight = sim.others;
      const m = skin(strip, { ...MINE, to: strip.n - 1, notch: 0, cup: 0.16 + 0.3 * tight, light: 0.92 });
      paintShadow(Skia, canvas, kit, m, 3, 7);
      paintMesh(Skia, canvas, kit, m);
    }
  }
  if (posed && sim.t > 0.1) {
    const size = { ...sim.bow, half: sim.bow.half * sim.knot };
    paintBow(Skia, canvas, kit, dress(sim, 0), dress(sim, 1), poseKnot(size, s.knotX, ky, 1));
    return;
  }
  for (let i = Math.min(1, sim.ropes.length - 1); i >= 0; i--) {
    if (i === 1 && !posed && sim.mode !== 'dropped' && sim.mode !== 'fall') continue;
    const notch = i === 0 || sim.mode === 'dropped' || sim.mode === 'fall' ? MINE.notch : 0;
    const m = skin(dress(sim, i), { ...MINE, notch, cup: 0.18 + 0.34 * (i === 0 ? sim.tension : 1) });
    paintShadow(Skia, canvas, kit, m, 3, 7);
    paintMesh(Skia, canvas, kit, m);
  }
  if (sim.knot > 0.05 && sim.mode !== 'dropped' && sim.mode !== 'fall') {
    paintMesh(Skia, canvas, kit, skin(poseKnot({ ...s.bow, half: s.bow.half * sim.knot }, s.knotX, ky, 1), KNOT));
  }
}
