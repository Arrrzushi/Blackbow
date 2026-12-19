import { ImageFormat, Skia, type SkCanvas } from '@shopify/react-native-skia';
import { PixelRatio } from 'react-native';
import { paperFor, type Paper } from '../engine/paper';
import { hash } from '../engine/random';
import { wallTime } from '../engine/time';
import { BOW, type BowShape } from '../ribbon/bow';
import { makeStrip, skin } from '../ribbon/strip';
import { kitFor, paintMesh, paintShadow, paintStillBow, type Weave } from '../ribbon/paint';
import { paintBands, paintParcel, paintPrint, type Box } from '../ribbon/parcel';
import { loosenedBow } from '../ribbon/sim';
import { trailStrip } from '../ribbon/trail';
import { RATIO } from '../table/layout';

export function paperOf(plan: { title: string; startsAt: number; tz: string; people: unknown[]; paperTurn: number; paperHour?: number }): Paper {
  return paperFor({
    title: plan.title,
    hour: plan.paperHour ?? wallTime(plan.startsAt, plan.tz).hour,
    people: plan.people.length,
    turn: plan.paperTurn,
  });
}

export const weaveOf = (paper: Paper): Weave => ({ trim: paper.trim, ink: paper.trimInk });

export type StillLook = 'bow' | 'loosened' | 'knot' | 'bare';

/** Room around the parcel for its shadow and the ends of the bow. */
export const PAD = 56;

const cache = new Map<string, string>();

function keep(key: string, make: () => string): string {
  const hit = cache.get(key);
  if (hit) return hit;
  const uri = make();
  if (cache.size > 80) cache.delete(cache.keys().next().value as string);
  cache.set(key, uri);
  return uri;
}

export function paintTo(width: number, height: number, scale: number, draw: (c: SkCanvas) => void): string {
  const surface = Skia.Surface.Make(Math.ceil(width * scale), Math.ceil(height * scale));
  if (!surface) return '';
  const canvas = surface.getCanvas();
  canvas.scale(scale, scale);
  draw(canvas);
  surface.flush();
  return surface.makeImageSnapshot().encodeToBase64(ImageFormat.PNG, 100);
}
const still = (width: number, height: number, draw: (c: SkCanvas) => void) => `data:image/png;base64,${paintTo(width, height, Math.min(3, PixelRatio.get()), draw)}`;

/** No two bows tie quite the same, but the same one always ties the same way. */
export function tiedBy(hand: number, bow: BowShape): BowShape {
  const wobble = (n: number) => (((hand >>> n) & 15) / 15 - 0.5) * 2;
  return {
    ...bow,
    lift: bow.lift + wobble(2) * 0.07,
    droop: bow.droop + wobble(6) * 0.07,
    left: 1 + wobble(10) * 0.07,
    right: 1 - wobble(10) * 0.07,
    spread: bow.spread + wobble(14) * 0.1,
    tail: bow.tail + wobble(18) * 0.1,
  };
}

export interface Wrapped {
  id: string;
  paper: Paper;
  look: StillLook;
  people: number;
  /** Loops that have slipped, 0 is yours. */
  gone?: number[];
}

/** Outline of the box for a given width. Height includes the side you can see. */
export function boxSize(paper: Paper, width: number): { width: number; height: number; depth: number } {
  const depth = width * (paper.shape === 'wide' ? 0.065 : 0.1);
  return { width, height: Math.round(width * RATIO[paper.shape]), depth };
}

/**
 * A still parcel as an image. The table and the quilt hold many at once, and a
 * picture each is far cheaper than a live canvas each.
 */
export function parcelImage(w: Wrapped, width: number): string {
  const { paper, look, people, gone = [] } = w;
  const size = boxSize(paper, width);
  return keep(`p${JSON.stringify(w)}${width}`, () =>
    still(width + PAD * 2, size.height + PAD * 2, (canvas) => {
      const box: Box = { x: PAD, y: PAD, width, height: size.height - size.depth, depth: size.depth, round: paper.shape === 'round' ? width / 2 : undefined };
      paintParcel(Skia, canvas, paper, box);
      if (look === 'bare') return;
      const kit = kitFor(Skia);
      const weave = weaveOf(paper);
      const reach = Math.min(width * 0.4, box.height * 0.42);
      paintBands(Skia, canvas, kit, box, reach * 0.16, 1, 1, weave);
      const bow = tiedBy(hash(w.id), { ...BOW, size: reach, half: reach * 0.265, loops: people });
      const x = box.x + width / 2;
      const y = box.y + box.height / 2;
      if (look === 'bow') paintStillBow(Skia, canvas, kit, bow, x, y, weave);
      else if (look === 'loosened') paintStillBow(Skia, canvas, kit, loosenedBow(bow, gone), x, y, weave);
      else paintStillBow(Skia, canvas, kit, { ...bow, loops: 2, left: 0, right: 0, half: reach * 0.19, tail: 0.92, spread: 0.74 }, x, y, weave);
    }),
  );
}

/** One square of the quilt: the paper it came in, edge to edge, and its bow. */
export function patchImage(id: string, paper: Paper, people: number, width: number, height: number): string {
  return keep(`q${id}${JSON.stringify(paper)}${people}${width}x${height}`, () =>
    still(width, height, (canvas) => {
      paintParcel(Skia, canvas, paper, { x: -4, y: -4, width: width + 8, height: height + 8, depth: 0, print: Math.max(0.9, width / 290) }, { shadow: false });
      const size = Math.min(width, height) * 0.33;
      paintStillBow(Skia, canvas, kitFor(Skia), tiedBy(hash(id), { ...BOW, size, half: size * 0.265, loops: people }), width / 2, height * 0.43, weaveOf(paper));
    }),
  );
}

/** An offcut with pinked edges, for a plan nobody has made yet. */
export function scrapImage(paper: Paper, width: number, height: number): string {
  return keep(`s${JSON.stringify(paper)}${width}x${height}`, () =>
    still(width + 12, height + 14, (canvas) => {
      const tooth = 7;
      const b = Skia.PathBuilder.Make();
      const run = (length: number, at: (along: number, deep: number) => [number, number]) => {
        const n = Math.round(length / tooth);
        for (let i = 0; i < n; i++) {
          const [ax, ay] = at(((i + 0.5) / n) * length, 4);
          const [bx, by] = at(((i + 1) / n) * length, 0);
          b.lineTo(ax, ay).lineTo(bx, by);
        }
      };
      b.moveTo(0, 0);
      run(width, (a, d) => [a, d]);
      run(height, (a, d) => [width - d, a]);
      run(width, (a, d) => [width - a, height - d]);
      run(height, (a, d) => [d, height - a]);
      b.close();
      const edge = b.detach();
      canvas.translate(6, 5);
      const shade = Skia.Paint();
      shade.setColor(Skia.Color('rgba(42, 10, 60, 0.26)'));
      shade.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 2.5, true));
      canvas.save();
      canvas.translate(0, 3);
      canvas.drawPath(edge, shade);
      canvas.restore();
      canvas.clipPath(edge, 1, true);
      paintPrint(Skia, canvas, paper, width, height, 0.62);
    }),
  );
}

/** One long ribbon lying across the table, through the given points. */
export function trailImage(points: [number, number][], width: number, height: number, half: number): string {
  return keep(`t${points.map((p) => p.map(Math.round).join(',')).join(' ')}${width}x${height}`, () =>
    still(width, height, (canvas) => {
      const s = trailStrip(points, half);
      const kit = kitFor(Skia);
      const m = skin(s, { from: 0, to: s.n - 1, cols: 6, smooth: 1, cup: 0.24, notch: half * 0.7, pleats: 1, light: 1 });
      paintShadow(Skia, canvas, kit, m, 3, 6);
      paintMesh(Skia, canvas, kit, m);
    }),
  );
}

/** The ribbon after it came off, lying across the bottom of the open parcel. */
export function looseRibbonImage(width: number, height: number, weave?: Weave): string {
  return keep(`r${width}x${height}${JSON.stringify(weave)}`, () =>
    still(width, height, (canvas) => {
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
      paintMesh(Skia, canvas, kit, m, weave);
    }),
  );
}
