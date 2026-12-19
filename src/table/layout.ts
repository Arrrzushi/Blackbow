import type { Shape } from '../engine/paper';

/** Height of a wrapped box for a width of 1, side included. */
export const RATIO: Record<Shape, number> = { square: 0.98, wide: 0.62, tall: 1.28, round: 1.1 };

export interface Spot {
  x: number;
  y: number;
  width: number;
  height: number;
  tilt: number;
  /** Where the tag hangs. */
  tag: { x: number; y: number; width: number; side: 'left' | 'right' | 'below' };
}

export interface Item {
  shape: Shape;
  /** Fixed per plan, so a parcel keeps its place and its tilt. */
  hand: number;
}

export interface TableLayout {
  spots: Spot[];
  height: number;
  /** Points a long ribbon runs through, under everything. */
  trail: [number, number][];
}

const bit = (hand: number, shift: number) => ((hand >>> shift) & 31) / 31;

/** Phones: one parcel after another, left, right, left, with its tag beside it. */
function zigzag(items: Item[], width: number): TableLayout {
  const edge = 18;
  const w = Math.round(Math.min(230, width * 0.5));
  const spots: Spot[] = [];
  const trail: [number, number][] = [[-30, 70]];
  let y = 8;
  items.forEach(({ shape, hand }, i) => {
    const left = i % 2 === 0;
    const own = shape === 'wide' ? w * 1.12 : shape === 'tall' ? w * 0.88 : w;
    const h = Math.round(own * RATIO[shape]);
    const x = left ? edge : width - edge - own;
    const overlap = own * 0.16;
    const tagWidth = width - edge * 2 - own + overlap;
    spots.push({
      x,
      y,
      width: Math.round(own),
      height: h,
      tilt: (left ? -1 : 1) * (1 + bit(hand, 4) * 2.4),
      tag: { x: left ? x + own - overlap : edge, y: y + h * 0.34, width: tagWidth, side: left ? 'right' : 'left' },
    });
    trail.push([left ? x + own * 0.5 : x + own * 0.5, y + h * 0.5], [width * 0.5, y + h + 12]);
    y += Math.max(h, 128) + 22;
  });
  // It leaves by the side the last tag is not on, above the bottom of the table.
  trail.push([items.length % 2 ? -40 : width + 40, y + 6]);
  return { spots, height: y + 26, trail };
}

/** Laptops: as many columns as fit, each parcel with its tag laid over the bottom edge. */
function scatter(items: Item[], width: number): TableLayout {
  const edge = 56;
  const room = width - edge * 2;
  const columns = Math.max(1, Math.min(items.length < 3 ? 3 : 5, Math.round(room / 400)));
  const step = room / columns;
  const ends = Array.from({ length: columns }, (_, c) => [0, 64, 22, 84, 40][c % 5]);
  const spots: Spot[] = [];
  items.forEach(({ shape, hand }, i) => {
    // The first row keeps its order. After that each goes where there is room.
    const c = i < columns ? i : ends.indexOf(Math.min(...ends));
    const full = Math.min(410, step * 0.88);
    const w = Math.round(shape === 'wide' ? full * 1.06 : shape === 'tall' ? full * 0.8 : full * 0.94);
    const h = Math.round(w * RATIO[shape]);
    const x = edge + c * step + (step - w) * (0.15 + 0.7 * bit(hand, 9));
    const y = ends[c];
    spots.push({ x, y, width: w, height: h, tilt: (bit(hand, 4) - 0.5) * 6, tag: { x: x - 14 + bit(hand, 14) * 40, y: y + h - 44, width: Math.min(w + 10, 340), side: 'below' } });
    ends[c] = y + h + 100;
  });
  const height = Math.max(...ends, 120);
  const row = [...spots].slice(0, columns).sort((a, b) => a.x - b.x);
  const trail: [number, number][] = [[-60, height * 0.62]];
  row.forEach((s, i) => {
    trail.push([s.x + s.width / 2, s.y + s.height * 0.55], [s.x + s.width + (step - s.width) / 2, s.y + s.height * (i % 2 ? 0.85 : 0.2)]);
  });
  trail.push([width + 60, height * 0.4]);
  return { spots, height, trail };
}

export const layoutTable = (items: Item[], width: number, wide: boolean): TableLayout => (wide ? scatter(items, width) : zigzag(items, width));
