import type { SkCanvas } from '@shopify/react-native-skia';
import { INKS, printSheet, type Paper } from '../engine/paper';
import { paintMesh, paintShadow, PLAIN, type Kit, type SkiaLike, type Weave } from './paint';
import { makeStrip, skin, type Strip } from './strip';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Height of the side you can see under the face. */
  depth: number;
  /** Corner radius of the face. A hat box is all corner. */
  round?: number;
  /** Where the bands cross. The middle of the face when left out. */
  knot?: { x: number; y: number };
  /** Print size, 1 is right for a 300 point parcel. */
  print?: number;
}

/** A flat length of satin between two points, with a faint ripple. */
export function flatBand(x1: number, y1: number, x2: number, y2: number, half: number, ripple = 0.22): Strip {
  'worklet';
  const n = 12;
  const s = makeStrip(n);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    s.x[i] = x1 + dx * f;
    s.y[i] = y1 + dy * f;
    s.z[i] = Math.sin(f * 9 + x1 * 0.05) * half * ripple;
    s.bx[i] = (dy / d) * half;
    s.by[i] = (-dx / d) * half;
  }
  return s;
}

/** Face and side together. */
function bodyOf(box: Box) {
  'worklet';
  const r = box.round ?? 2.5;
  return { rect: { x: box.x, y: box.y, width: box.width, height: box.height + box.depth }, rx: r, ry: r };
}

/** The two bands round the parcel. v and h run 0 to 1 as each is drawn out from the knot. */
export function paintBands(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, box: Box, half: number, v: number, h: number, weave: Weave = PLAIN): void {
  'worklet';
  const cx = box.knot ? box.knot.x : box.x + box.width / 2;
  const cy = box.knot ? box.knot.y : box.y + box.height / 2;
  const opts = { from: 0, to: 11, cols: 6, smooth: 2, cup: 0.3, notch: 0, pleats: 1, light: 1 };
  canvas.save();
  canvas.clipRRect(bodyOf(box), 1, true);
  if (h > 0.01) {
    const m = skin(flatBand(cx + (box.x - cx) * h, cy, cx + (box.x + box.width - cx) * h, cy, half), opts);
    paintShadow(Skia, canvas, kit, m, 1, 3);
    paintMesh(Skia, canvas, kit, m, weave);
  }
  if (v > 0.01) {
    const m = skin(flatBand(cx, cy + (box.y - cy) * v, cx, cy + (box.y + box.height - cy) * v, half), opts);
    paintShadow(Skia, canvas, kit, m, 2, 2);
    paintMesh(Skia, canvas, kit, m, weave);
    if (v > 0.99) {
      paintMesh(Skia, canvas, kit, skin(flatBand(cx, box.y + box.height, cx, box.y + box.height + box.depth, half, 0), { ...opts, light: 0.55 }));
    }
  }
  canvas.restore();
}

/** Lays the print over a w by h area at the current origin. */
export function paintPrint(Skia: SkiaLike, canvas: SkCanvas, paper: Paper, w: number, h: number, scale: number): void {
  const sheet = printSheet(paper, w, h, scale);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(sheet.ground));
  canvas.drawRect({ x: 0, y: 0, width: w, height: h }, paint);
  for (const layer of sheet.layers) {
    const path = Skia.Path.MakeFromSVGString(layer.d);
    if (!path) continue;
    paint.setColor(Skia.Color(INKS[layer.ink]));
    paint.setAlphaf(layer.opacity);
    canvas.drawPath(path, paint);
  }
}

/** A wrapped box, without ribbon. */
export function paintParcel(Skia: SkiaLike, canvas: SkCanvas, paper: Paper, box: Box, opts: { shadow?: boolean } = {}): void {
  const { x, y, width: w, height: h, depth: d } = box;
  const scale = box.print ?? Math.sqrt(w * (h + d)) / 290;
  const soft = Math.min(scale, 1.6);
  const radius = box.round ?? 2.5;
  const round = radius > 12;
  const body = { rect: { x, y, width: w, height: h + d }, rx: radius, ry: radius };

  if (opts.shadow !== false) {
    const s = Skia.Paint();
    s.setAntiAlias(true);
    s.setColor(Skia.Color('rgba(40, 20, 60, 0.20)'));
    s.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 12 * soft + 3, true));
    canvas.drawRRect({ rect: { x: x + 5 * soft, y: y + 12 * soft, width: w - 2 * soft, height: h + d }, rx: radius, ry: radius }, s);
    s.setColor(Skia.Color('rgba(40, 20, 60, 0.28)'));
    s.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 3, true));
    if (round) canvas.drawRRect({ rect: { x: x + 2, y: y + 5, width: w - 4, height: h + d - 2 }, rx: radius, ry: radius }, s);
    else canvas.drawRect({ x: x + 2, y: y + h + d - 4, width: w - 4, height: 6 }, s);
  }

  canvas.save();
  canvas.clipRRect(body, 1, true);
  canvas.translate(x, y);
  // Face and side come off one sheet, so the print runs over the fold.
  paintPrint(Skia, canvas, paper, w, h + d, scale);

  // The side, in shadow.
  const side = Skia.Paint();
  side.setAntiAlias(true);
  side.setColor(Skia.Color(round ? 'rgba(30,0,50,0.30)' : 'rgba(30,0,50,0.26)'));
  const face = { rect: { x: 0, y: 0, width: w, height: h }, rx: radius, ry: radius };
  if (d > 0) {
    canvas.save();
    // A lid is darkest right under its rim.
    canvas.clipRRect(face, 0, true);
    canvas.drawRect({ x: 0, y: 0, width: w, height: h + d }, side);
    if (!round) {
      // The tucked triangles of a wrapped end.
      side.setColor(Skia.Color('rgba(30,0,50,0.14)'));
      const tuck = Skia.PathBuilder.Make();
      tuck.moveTo(0, h).lineTo(d * 1.15, h + d).lineTo(0, h + d).close();
      tuck.moveTo(w, h).lineTo(w - d * 1.15, h + d).lineTo(w, h + d).close();
      canvas.drawPath(tuck.detach(), side);
    }
    canvas.restore();
  }

  canvas.save();
  canvas.clipRRect(face, 1, true);
  // Light across the face: a soft sheen, then shade gathering in the far corner.
  const shade = Skia.Paint();
  shade.setShader(
    Skia.Shader.MakeLinearGradient(
      { x: 0, y: 0 },
      { x: w, y: h },
      [Skia.Color('rgba(255,255,255,0.26)'), Skia.Color('rgba(255,255,255,0)'), Skia.Color('rgba(30,0,50,0.10)')],
      [0, 0.45, 1],
      0,
    ),
  );
  canvas.drawRect({ x: 0, y: 0, width: w, height: h }, shade);

  // Paper is never quite flat. Two long, faint dents.
  const dent = Skia.Paint();
  dent.setAntiAlias(true);
  dent.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 5 * scale, true));
  dent.setStyle(1);
  dent.setStrokeWidth(5 * scale);
  dent.setColor(Skia.Color('rgba(255,255,255,0.28)'));
  canvas.drawLine(w * 0.1, h * 0.97, w * 0.34, h * 0.62, dent);
  canvas.drawLine(w * 0.97, h * 0.2, w * 0.72, h * 0.36, dent);
  dent.setColor(Skia.Color('rgba(30,0,50,0.12)'));
  canvas.drawLine(w * 0.12, h * 1.0, w * 0.36, h * 0.65, dent);
  canvas.drawLine(w * 0.97, h * 0.23, w * 0.72, h * 0.39, dent);
  canvas.restore();

  // Creased edges catch a line of light.
  const crease = Skia.Paint();
  crease.setAntiAlias(true);
  crease.setStyle(1);
  crease.setStrokeWidth(1.2);
  crease.setColor(Skia.Color('rgba(255,255,255,0.6)'));
  if (round) {
    canvas.drawRRect({ rect: { x: 0.6, y: 0.6, width: w - 1.2, height: h - 1.2 }, rx: radius, ry: radius }, crease);
  } else {
    if (d > 0) canvas.drawLine(0, h, w, h, crease);
    canvas.drawLine(0, 0.6, w, 0.6, crease);
    canvas.drawLine(0.6, 0, 0.6, h, crease);
  }
  canvas.restore();
}
