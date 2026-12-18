import { ImageFormat, Skia } from '@shopify/react-native-skia';
import { PixelRatio } from 'react-native';
import { paperFor, type Paper } from '../engine/paper';
import { wallTime } from '../engine/time';
import { BOW } from '../ribbon/bow';
import { makeStrip, skin } from '../ribbon/strip';
import { kitFor, paintMesh, paintShadow, paintStillBow } from '../ribbon/paint';
import { paintBands, paintParcel, type Box } from '../ribbon/parcel';
import { loosenedBow } from '../ribbon/sim';

export function paperOf(plan: { title: string; startsAt: number; tz: string; people: unknown[]; paperTurn: number; paperHour?: number }): Paper {
  return paperFor({
    title: plan.title,
    hour: plan.paperHour ?? wallTime(plan.startsAt, plan.tz).hour,
    people: plan.people.length,
    turn: plan.paperTurn,
  });
}

export type StillLook = 'bow' | 'loosened' | 'knot' | 'bare';

/** Room around the parcel for its shadow and the ends of the bow. */
export const PAD = 26;

const cache = new Map<string, string>();

function keep(key: string, make: () => string): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const uri = make();
  if (cache.size > 60) cache.delete(cache.keys().next().value as string);
  cache.set(key, uri);
  return uri;
}

function paintTo(width: number, height: number, draw: (c: ReturnType<NonNullable<ReturnType<typeof Skia.Surface.Make>>['getCanvas']>) => void): string {
  const scale = Math.min(3, PixelRatio.get());
  const surface = Skia.Surface.Make(Math.ceil(width * scale), Math.ceil(height * scale));
  if (!surface) return '';
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  draw(canvas);
  surface.flush();
  return `data:image/png;base64,${surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100)}`;
}

/**
 * A still parcel as an image. The pile and the shelf hold many at once, and a
 * picture each is far cheaper than a live canvas each.
 */
export function parcelImage(paper: Paper, look: StillLook, width: number, height: number): string {
  const key = `p${JSON.stringify(paper)}${look}${width}x${height}`;
  return keep(key, () =>
    paintTo(width + PAD * 2, height + PAD * 2, (canvas) => {
      const depth = width * 0.1;
      const box: Box = { x: PAD, y: PAD, width, height: height - depth, depth };
      paintParcel(Skia, canvas, paper, box);
      if (look === 'bare') return;
      const kit = kitFor(Skia);
      const k = width / 232;
      paintBands(Skia, canvas, kit, box, 13.5 * k, 1, 1);
      const bow = { ...BOW, size: 100 * k, half: 26 * k };
      const x = box.x + width / 2;
      const y = box.y + box.height / 2;
      if (look === 'bow') paintStillBow(Skia, canvas, kit, bow, x, y);
      else if (look === 'loosened') paintStillBow(Skia, canvas, kit, loosenedBow(bow), x, y);
      else paintStillBow(Skia, canvas, kit, { ...bow, left: 0, right: 0, half: 19 * k, tail: 0.95, spread: 0.72 }, x, y);
    }),
  );
}

/** A scrap of paper with pinked edges and the bow that came off the parcel. */
export function keepsakeImage(paper: Paper, seed: number, width: number, height: number): string {
  const key = `k${JSON.stringify(paper)}${seed}${width}x${height}`;
  return keep(key, () =>
    paintTo(width, height, (canvas) => {
      const m = 9;
      const tooth = 7;
      const b = Skia.PathBuilder.Make();
      const w = width - m * 2;
      const h = height - m * 2 - 6;
      const nx = Math.round(w / tooth);
      const ny = Math.round(h / tooth);
      b.moveTo(m, m);
      for (let i = 1; i <= nx; i++) b.lineTo(m + ((i - 0.5) * w) / nx, m + 3.4).lineTo(m + (i * w) / nx, m);
      for (let i = 1; i <= ny; i++) b.lineTo(m + w - 3.4, m + ((i - 0.5) * h) / ny).lineTo(m + w, m + (i * h) / ny);
      for (let i = nx; i > 0; i--) b.lineTo(m + ((i - 0.5) * w) / nx, m + h - 3.4).lineTo(m + ((i - 1) * w) / nx, m + h);
      for (let i = ny; i > 0; i--) b.lineTo(m + 3.4, m + ((i - 0.5) * h) / ny).lineTo(m, m + ((i - 1) * h) / ny);
      const edge = b.close().detach();
      const shadow = Skia.Paint();
      shadow.setColor(Skia.Color('rgba(40, 20, 60, 0.28)'));
      shadow.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 3, true));
      canvas.save();
      canvas.translate(1.5, 4);
      canvas.drawPath(edge, shadow);
      canvas.restore();
      canvas.save();
      canvas.clipPath(edge, 1, true);
      paintParcel(Skia, canvas, paper, { x: 0, y: 0, width, height, depth: 0 }, { shadow: false });
      canvas.restore();
      const k = w / 168;
      const wobble = (n: number) => (((seed >>> n) & 15) / 15 - 0.5) * 2;
      const bow = {
        ...BOW,
        size: 70 * k,
        half: 19 * k,
        lift: BOW.lift + wobble(2) * 0.12,
        droop: BOW.droop + wobble(6) * 0.1,
        left: 1 + wobble(10) * 0.08,
        right: 1 - wobble(10) * 0.08,
        spread: BOW.spread + wobble(14) * 0.12,
      };
      paintStillBow(Skia, canvas, kitFor(Skia), bow, width / 2, height * 0.42);
    }),
  );
}

/** The ribbon after it came off, lying across the bottom of the open parcel. */
export function looseRibbonImage(width: number, height: number): string {
  return keep(`r${width}x${height}`, () =>
    paintTo(width, height, (canvas) => {
      const kit = kitFor(Skia);
      const n = 44;
      const s = makeStrip(n);
      const half = 17;
      for (let i = 0; i < n; i++) {
        const f = i / (n - 1);
        const a = f * 11 + 0.6;
        s.x[i] = -30 + f * (width * 0.94);
        s.y[i] = height * 0.56 - f * 14 + Math.cos(a) * (20 - f * 6);
        s.z[i] = Math.sin(a * 1.5) * half * 0.7;
        const twist = 0.85 * Math.sin(a * 0.8 + 0.6);
        // Width stays across the direction of travel.
        const tx = (width * 0.94) / 11;
        const ty = -Math.sin(a) * (20 - f * 6);
        const d = Math.hypot(tx, ty) || 1;
        s.bx[i] = (ty / d) * half * Math.cos(twist);
        s.by[i] = (-tx / d) * half * Math.cos(twist);
        s.bz[i] = half * Math.sin(twist);
      }
      const m = skin(s, { from: 0, to: n - 1, cols: 6, smooth: 3, cup: 0.22, notch: 11, pleats: 1, light: 1 });
      paintShadow(Skia, canvas, kit, m, 2, 5);
      paintMesh(Skia, canvas, kit, m);
    }),
  );
}
