import type { SkCanvas } from '@shopify/react-native-skia';
import { INKS, printSheet, type Paper } from '../engine/paper';
import { paintMesh, paintShadow, type Kit, type SkiaLike } from './paint';
import { makeStrip, skin, type Strip } from './strip';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Height of the side you can see under the face. */
  depth: number;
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

/** The two bands round the parcel. v and h run 0 to 1 as each is wound on. */
export function paintBands(Skia: SkiaLike, canvas: SkCanvas, kit: Kit, box: Box, half: number, v: number, h: number): void {
  'worklet';
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const opts = { from: 0, to: 11, cols: 6, smooth: 2, cup: 0.3, notch: 0, pleats: 1, light: 1 };
  canvas.save();
  canvas.clipRect({ x: box.x, y: box.y, width: box.width, height: box.height + box.depth }, 1, true);
  if (h > 0.01) {
    const m = skin(flatBand(box.x, cy, box.x + box.width * h, cy, half), opts);
    paintShadow(Skia, canvas, kit, m, 1, 3);
    paintMesh(Skia, canvas, kit, m);
  }
  if (v > 0.01) {
    const m = skin(flatBand(cx, box.y, cx, box.y + box.height * v, half), opts);
    paintShadow(Skia, canvas, kit, m, 2, 2);
    paintMesh(Skia, canvas, kit, m);
    if (v > 0.99) {
      paintMesh(Skia, canvas, kit, skin(flatBand(cx, box.y + box.height, cx, box.y + box.height + box.depth, half, 0), { ...opts, light: 0.55 }));
    }
  }
  canvas.restore();
}

/** A wrapped box, without ribbon. scale is the print size against a 300 point parcel. */
export function paintParcel(Skia: SkiaLike, canvas: SkCanvas, paper: Paper, box: Box, opts: { shadow?: boolean } = {}): void {
  const { x, y, width: w, height: h, depth: d } = box;
  const scale = w / 300;
  const paint = Skia.Paint();
  paint.setAntiAlias(true);

  if (opts.shadow !== false) {
    const s = Skia.Paint();
    s.setAntiAlias(true);
    s.setColor(Skia.Color('rgba(40, 20, 60, 0.20)'));
    s.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 12 * scale + 3, true));
    canvas.drawRect({ x: x + 5 * scale, y: y + 12 * scale, width: w - 2 * scale, height: h + d }, s);
    s.setColor(Skia.Color('rgba(40, 20, 60, 0.28)'));
    s.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 3, true));
    canvas.drawRect({ x: x + 2, y: y + h + d - 4, width: w - 4, height: 6 }, s);
  }

  // Face and side come off one sheet, so the print runs over the fold.
  const sheet = printSheet(paper, w, h + d, scale);
  canvas.save();
  canvas.clipRRect({ rect: { x, y, width: w, height: h + d }, rx: 2.5, ry: 2.5 }, 1, true);
  canvas.translate(x, y);
  paint.setColor(Skia.Color(sheet.ground));
  canvas.drawRect({ x: 0, y: 0, width: w, height: h + d }, paint);
  for (const layer of sheet.layers) {
    const path = Skia.Path.MakeFromSVGString(layer.d);
    if (!path) continue;
    paint.setColor(Skia.Color(INKS[layer.ink]));
    paint.setAlphaf(layer.opacity);
    canvas.drawPath(path, paint);
  }
  paint.setAlphaf(1);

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

  // The side, in shadow, with the tucked triangles of a wrapped end.
  const side = Skia.Paint();
  side.setAntiAlias(true);
  side.setColor(Skia.Color('rgba(30,0,50,0.26)'));
  canvas.drawRect({ x: 0, y: h, width: w, height: d }, side);
  side.setColor(Skia.Color('rgba(30,0,50,0.14)'));
  const tuck = Skia.PathBuilder.Make();
  tuck.moveTo(0, h).lineTo(d * 1.15, h + d).lineTo(0, h + d).close();
  tuck.moveTo(w, h).lineTo(w - d * 1.15, h + d).lineTo(w, h + d).close();
  canvas.drawPath(tuck.detach(), side);

  // Creased edges catch a line of light.
  const crease = Skia.Paint();
  crease.setAntiAlias(true);
  crease.setStyle(1);
  crease.setStrokeWidth(1.2);
  crease.setColor(Skia.Color('rgba(255,255,255,0.6)'));
  canvas.drawLine(0, h, w, h, crease);
  canvas.drawLine(0, 0.6, w, 0.6, crease);
  canvas.drawLine(0.6, 0, 0.6, h, crease);
  canvas.restore();
}
