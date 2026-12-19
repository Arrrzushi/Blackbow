import { motifFor, MOTIFS, place, type MotifName, type Piece } from './motifs';
import { hash, seeded } from './random';

/**
 * Wrapping paper is never chosen, it follows from the plan:
 *   what  picks the print, and prints the thing itself when it knows the word
 *   when  picks the inks
 *   who   picks the scale, more people means a busier sheet
 * The words also pick the shape of the box and the edging of the ribbon.
 * "Other paper" adds a turn, which moves all of it along.
 */
export const FAMILIES = [
  'stripe',
  'gingham',
  'dots',
  'scallop',
  'confetti',
  'checker',
  'waves',
  'stars',
  'zigzag',
  'blossom',
] as const;
export type Family = (typeof FAMILIES)[number];

export const INKS = {
  white: '#FFFFFF',
  lipstick: '#F0307C',
  cobalt: '#1E3FE0',
  marigold: '#FFB31A',
  mint: '#86E0BD',
  tomato: '#F0401F',
  lilac: '#C4A5FF',
} as const;
export type Ink = keyof typeof INKS;

/** [ground, figure, accent] */
export type Trio = readonly [Ink, Ink, Ink];

const MORNING: Trio[] = [
  ['marigold', 'white', 'tomato'],
  ['mint', 'white', 'lipstick'],
  ['lilac', 'white', 'marigold'],
  ['white', 'lipstick', 'marigold'],
];
const DAYTIME: Trio[] = [
  ['tomato', 'white', 'marigold'],
  ['mint', 'cobalt', 'white'],
  ['lipstick', 'marigold', 'white'],
  ['marigold', 'cobalt', 'white'],
];
const EVENING: Trio[] = [
  ['lipstick', 'lilac', 'white'],
  ['cobalt', 'marigold', 'lipstick'],
  ['lilac', 'cobalt', 'tomato'],
  ['tomato', 'lilac', 'white'],
];
const LATE: Trio[] = [
  ['cobalt', 'lilac', 'white'],
  ['lipstick', 'white', 'cobalt'],
  ['cobalt', 'mint', 'marigold'],
  ['tomato', 'marigold', 'white'],
];

export function inksForHour(hour: number): Trio[] {
  if (hour >= 5 && hour < 12) return MORNING;
  if (hour >= 12 && hour < 17) return DAYTIME;
  if (hour >= 17 && hour < 21) return EVENING;
  return LATE;
}

/** Edging woven into the black ribbon. */
export const TRIMS = ['plain', 'edges', 'centre', 'stitch', 'pair'] as const;
export type Trim = (typeof TRIMS)[number];

/** The outline of the parcel seen from above. */
export const SHAPES = ['square', 'wide', 'tall', 'round'] as const;
export type Shape = (typeof SHAPES)[number];

export interface Paper {
  family: Family | 'motif';
  /** Set when the family is motif. */
  motif?: MotifName;
  ground: Ink;
  figure: Ink;
  accent: Ink;
  /** Size of one repeat, in points at parcel width 300. */
  repeat: number;
  /** Tilt of the pattern in radians. */
  tilt: number;
  seed: number;
  trim: Trim;
  trimInk: Ink;
  shape: Shape;
}

export interface PaperInput {
  title: string;
  hour: number;
  people: number;
  turn?: number;
}

export function paperFor({ title, hour, people, turn = 0 }: PaperInput): Paper {
  const h = hash(title.trim().toLowerCase());
  // What you are doing comes first. After that, every other pattern in turn.
  const motif = motifFor(title);
  const geometric = FAMILIES[(h + (motif ? turn - 1 : turn) * 3 + FAMILIES.length) % FAMILIES.length];
  const family = motif && turn % (FAMILIES.length + 1) === 0 ? 'motif' : geometric;
  const trios = inksForHour(hour);
  const [ground, figure, accent] = trios[((h >>> 8) + turn) % trios.length];
  const rnd = seeded(h + turn * 7919);
  const base = 60 - (Math.max(2, Math.min(6, people)) - 2) * 6;
  const tilts: Record<Family | 'motif', number[]> = {
    stripe: [0, Math.PI / 4, -Math.PI / 4],
    gingham: [0, Math.PI / 4],
    dots: [Math.PI / 4, Math.PI / 6],
    scallop: [0],
    confetti: [0],
    checker: [0, Math.PI / 4],
    waves: [0, -Math.PI / 9],
    stars: [0.2, -0.2],
    zigzag: [0, Math.PI / 2],
    blossom: [0.1, -0.1],
    motif: [-0.14, 0.12],
  };
  const options = tilts[family];
  const repeat = base * (0.92 + rnd() * 0.2) * (family === 'motif' ? 1.5 : 1);
  const tilt = options[Math.floor(rnd() * options.length)];
  const seed = Math.floor(rnd() * 0xffffffff);
  const trim = TRIMS[((h >>> 13) + turn) % TRIMS.length];
  // White or marigold show up best on black, then whatever the paper has.
  const bright = [accent, figure, ground].filter((i) => i !== 'cobalt' && i !== 'tomato');
  return {
    family,
    ...(family === 'motif' && motif ? { motif } : {}),
    ground,
    figure,
    accent,
    repeat,
    tilt,
    seed,
    trim,
    trimInk: bright[(h >>> 17) % bright.length] ?? 'white',
    shape: SHAPES[((h >>> 20) + turn) % SHAPES.length],
  };
}

export interface Layer {
  ink: Ink;
  opacity: number;
  /** SVG path data. Filled, never stroked. */
  d: string;
}

export interface Sheet {
  ground: string;
  layers: Layer[];
}

type Pt = readonly [number, number];
const f = (n: number) => (Math.round(n * 100) / 100).toString();

/** Draws one sheet of paper as plain path data, so any renderer gets the same print. */
export function printSheet(paper: Paper, width: number, height: number, scale = 1): Sheet {
  const u = paper.repeat * scale;
  const rnd = seeded(paper.seed);
  const cos = Math.cos(paper.tilt);
  const sin = Math.sin(paper.tilt);
  const cx = width / 2;
  const cy = height / 2;
  // Print on a square big enough to cover the sheet at any tilt.
  const reach = Math.hypot(width, height) / 2 + u;
  const n = Math.ceil(reach / u);
  const at = (x: number, y: number): Pt => [cx + x * cos - y * sin, cy + x * sin + y * cos];
  const P = (x: number, y: number) => {
    const [a, b] = at(x, y);
    return `${f(a)} ${f(b)}`;
  };
  const seen = (x: number, y: number, r: number) => {
    const [a, b] = at(x, y);
    return a > -r && b > -r && a < width + r && b < height + r;
  };
  const poly = (pts: Pt[]) => `M${pts.map(([x, y]) => P(x, y)).join('L')}Z`;
  const rect = (x: number, y: number, w: number, h: number) =>
    poly([
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ]);
  const disc = (x: number, y: number, r: number) =>
    `M${P(x - r, y)}A${f(r)} ${f(r)} 0 1 0 ${P(x + r, y)}A${f(r)} ${f(r)} 0 1 0 ${P(x - r, y)}Z`;

  const solid: string[] = [];
  const soft: string[] = [];
  /** Third ink. */
  const third: string[] = [];
  const stack: Layer[] = [];

  switch (paper.family) {
    case 'stripe': {
      for (let i = -n; i <= n; i++) {
        solid.push(rect(i * u, -reach, u * 0.42, reach * 2));
        third.push(rect(i * u + u * 0.62, -reach, u * 0.14, reach * 2));
      }
      break;
    }
    case 'gingham': {
      const g = u * 0.9;
      const m = Math.ceil(reach / g);
      for (let i = -m; i <= m; i++) {
        soft.push(rect(i * g, -reach, g / 2, reach * 2));
        for (let j = -m; j <= m; j++) {
          if (seen(i * g, j * g, g)) solid.push(rect(i * g, j * g, g / 2, g / 2));
        }
      }
      for (let j = -m; j <= m; j++) {
        for (let i = -m; i <= m; i++) {
          if (seen(i * g, j * g, g)) soft.push(rect(i * g + g / 2, j * g, g / 2, g / 2));
        }
      }
      break;
    }
    case 'dots': {
      const g = u * 0.86;
      const m = Math.ceil(reach / g);
      for (let i = -m; i <= m; i++) {
        for (let j = -m; j <= m; j++) {
          if (seen(i * g, j * g, g)) solid.push(disc(i * g, j * g, g * 0.27));
          if (seen((i + 0.5) * g, (j + 0.5) * g, g)) third.push(disc((i + 0.5) * g, (j + 0.5) * g, g * 0.12));
        }
      }
      break;
    }
    case 'scallop': {
      const g = u * 0.9;
      const m = Math.ceil(reach / (g / 2));
      for (let j = -m; j <= m; j++) {
        for (let i = -m; i <= m; i++) {
          const x = (i + (j & 1 ? 0.5 : 0)) * g;
          const y = j * g * 0.5;
          if (!seen(x, y, g)) continue;
          const ring = (R: number, r: number) =>
            `M${P(x - R, y)}A${f(R)} ${f(R)} 0 0 1 ${P(x + R, y)}L${P(x + r, y)}A${f(r)} ${f(r)} 0 0 0 ${P(x - r, y)}Z`;
          solid.push(ring(g * 0.49, g * 0.37));
          third.push(`M${P(x - g * 0.2, y)}A${f(g * 0.2)} ${f(g * 0.2)} 0 0 1 ${P(x + g * 0.2, y)}Z`);
        }
      }
      break;
    }
    case 'confetti': {
      const g = u * 0.8;
      const m = Math.ceil(reach / g);
      for (let i = -m; i <= m; i++) {
        for (let j = -m; j <= m; j++) {
          // Draw all the numbers first so clipping never shifts the print.
          const jx = rnd();
          const jy = rnd();
          const turn = rnd() * Math.PI;
          const kind = rnd();
          const x = (i + 0.2 + jx * 0.6) * g;
          const y = (j + 0.2 + jy * 0.6) * g;
          if (!seen(x, y, g)) continue;
          const c = Math.cos(turn);
          const s = Math.sin(turn);
          const local = (a: number, b: number): Pt => [x + (a * c - b * s) * g, y + (a * s + b * c) * g];
          const shape =
            kind < 0.45
              ? poly([local(-0.32, -0.1), local(0.32, -0.1), local(0.32, 0.1), local(-0.32, 0.1)])
              : kind < 0.75
                ? disc(x, y, g * 0.16)
                : poly([local(0, -0.24), local(0.23, 0.16), local(-0.23, 0.16)]);
          ((kind * 10) % 1 < 0.4 ? third : solid).push(shape);
        }
      }
      break;
    }
    case 'checker': {
      const g = u * 0.56;
      const m = Math.ceil(reach / g);
      for (let i = -m; i <= m; i++) {
        for (let j = -m; j <= m; j++) {
          if ((i + j) & 1 || !seen(i * g, j * g, g * 1.5)) continue;
          solid.push(rect(i * g, j * g, g, g));
        }
      }
      break;
    }
    case 'waves': {
      const g = u * 0.72;
      const m = Math.ceil(reach / g);
      const half = u * 0.62;
      const runs = Math.ceil(reach / half);
      const amp = g * 0.42;
      for (let j = -m; j <= m; j++) {
        const top = j * g;
        const edge = (y: number, back: boolean) => {
          let out = '';
          for (let k = 0; k < runs * 2; k++) {
            const i = back ? runs - k : -runs + k;
            const dir = back ? -1 : 1;
            const a = i * half;
            const b = a + dir * half;
            const bump = (back ? i - 1 : i) & 1 ? amp : -amp;
            out += `C${P(a + dir * half * 0.364, y + bump)} ${P(b - dir * half * 0.364, y + bump)} ${P(b, y)}`;
          }
          return out;
        };
        solid.push(
          `M${P(-runs * half, top)}${edge(top, false)}L${P(runs * half, top + g * 0.44)}${edge(top + g * 0.44, true)}Z`,
        );
      }
      break;
    }
    case 'stars': {
      const g = u * 1.02;
      const m = Math.ceil(reach / g);
      const star = (x: number, y: number, R: number, turn: number) => {
        const pts: Pt[] = [];
        for (let k = 0; k < 10; k++) {
          const r = k % 2 === 0 ? R : R * 0.46;
          const a = turn + (k * Math.PI) / 5 - Math.PI / 2;
          pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]);
        }
        return poly(pts);
      };
      for (let i = -m; i <= m; i++) {
        for (let j = -m; j <= m; j++) {
          const t1 = rnd() * 0.7;
          const t2 = rnd() * 0.7;
          if (seen(i * g, j * g, g)) solid.push(star(i * g, j * g, g * 0.31, t1));
          if (seen((i + 0.5) * g, (j + 0.5) * g, g)) third.push(star((i + 0.5) * g, (j + 0.5) * g, g * 0.15, t2));
        }
      }
      break;
    }
    case 'zigzag': {
      const g = u * 0.68;
      const m = Math.ceil(reach / g);
      const step = u * 0.42;
      const runs = Math.ceil(reach / step);
      for (let j = -m; j <= m; j++) {
        const pts: Pt[] = [];
        for (let i = -runs; i <= runs; i++) pts.push([i * step, j * g + (i & 1 ? step * 0.5 : -step * 0.5)]);
        for (let i = runs; i >= -runs; i--) pts.push([i * step, j * g + g * 0.46 + (i & 1 ? step * 0.5 : -step * 0.5)]);
        (j % 3 === 0 ? third : solid).push(poly(pts));
      }
      break;
    }
    case 'blossom': {
      const g = u * 1.06;
      const m = Math.ceil(reach / g);
      for (let i = -m; i <= m; i++) {
        for (let j = -m; j <= m; j++) {
          const x = (i + (j & 1 ? 0.5 : 0)) * g;
          const y = j * g * 0.88;
          const turn = rnd() * 1.2;
          if (!seen(x, y, g)) continue;
          for (let k = 0; k < 5; k++) {
            const a = turn + (k * Math.PI * 2) / 5;
            solid.push(disc(x + Math.cos(a) * g * 0.19, y + Math.sin(a) * g * 0.19, g * 0.145));
          }
          third.push(disc(x, y, g * 0.1), disc(x + g * 0.5, y, g * 0.06));
        }
      }
      break;
    }
    case 'motif': {
      const { main, mini }: { main: readonly Piece[]; mini: readonly Piece[] } = MOTIFS[paper.motif ?? 'chai'];
      const g = u;
      const m = Math.ceil(reach / g) + 1;
      const size = (g / 100) * 0.74;
      const inks = { figure: paper.figure, accent: paper.accent, ground: paper.ground };
      // Pieces never overlap another print, so each piece can be one layer.
      const printAll = (pieces: readonly Piece[], spots: { x: number; y: number; turn: number; s: number }[]) => {
        for (const piece of pieces) {
          stack.push({ ink: inks[piece.ink], opacity: 1, d: spots.map((p) => place(piece.d, ...at(p.x, p.y), p.s, p.turn + paper.tilt)).join('') });
        }
      };
      const big: { x: number; y: number; turn: number; s: number }[] = [];
      const small: typeof big = [];
      // An even lattice of threes, with a small piece in every other gap.
      const c = g * 0.866;
      const across = Math.ceil(reach / c) + 1;
      for (let i = -across; i <= across; i++) {
        for (let j = -m; j <= m; j++) {
          const t1 = (rnd() - 0.5) * 0.5;
          const t2 = (rnd() - 0.5) * 1.1;
          const x = i * c;
          const y = (j + (i & 1 ? 0.5 : 0)) * g;
          if (seen(x, y, g * 0.5)) big.push({ x, y, turn: t1 + ((i + j) & 1 ? 0.2 : -0.16), s: size });
          if (seen(x + c / 3, y + g * 0.5, g * 0.3)) small.push({ x: x + c / 3, y: y + g * 0.5, turn: t2, s: size * 0.3 });
        }
      }
      printAll(mini, small);
      printAll(main, big);
      break;
    }
  }

  if (stack.length) return { ground: INKS[paper.ground], layers: stack };
  const layers: Layer[] = [];
  if (soft.length) layers.push({ ink: paper.figure, opacity: 0.5, d: soft.join('') });
  if (solid.length) layers.push({ ink: paper.figure, opacity: 1, d: solid.join('') });
  if (third.length) layers.push({ ink: paper.accent, opacity: 1, d: third.join('') });
  return { ground: INKS[paper.ground], layers };
}
