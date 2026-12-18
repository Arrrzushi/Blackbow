/**
 * A ribbon is a row of nodes in space. Each node has a position and a half
 * width vector, so the strip can twist, fold and turn its back to you. Nothing
 * here touches React or Skia, which keeps it testable and safe to run on the UI
 * thread.
 */
export interface Strip {
  n: number;
  x: number[];
  y: number[];
  z: number[];
  /** Half width vector. */
  bx: number[];
  by: number[];
  bz: number[];
  /** How bunched up the satin is at each node, 0 flat to 1 pinched. */
  pinch: number[];
}

export function makeStrip(n: number): Strip {
  'worklet';
  const row = () => {
    'worklet';
    const a: number[] = [];
    for (let i = 0; i < n; i++) a.push(0);
    return a;
  };
  return { n, x: row(), y: row(), z: row(), bx: row(), by: row(), bz: row(), pinch: row() };
}

/** Number of shades the satin is quantised to. */
export const SHADES = 96;

// Light from the upper left and slightly low, so satin lying flat stays black
// and only the parts that turn towards it flare up.
const LX = -0.42;
const LY = -0.72;
const LZ = 0.55;
const HL = Math.sqrt(LX * LX + LY * LY + (LZ + 1) * (LZ + 1));
const HX = LX / HL;
const HY = LY / HL;
const HZ = (LZ + 1) / HL;

/** Brightness 0..1 of satin facing (nx, ny, nz). Either side of the ribbon shines. */
export function satin(nx: number, ny: number, nz: number): number {
  'worklet';
  // Flip so the visible side faces the viewer.
  const s = nz < 0 ? -1 : 1;
  const h = (nx * HX + ny * HY + nz * HZ) * s;
  if (h <= 0) return 0.015;
  const h2 = h * h;
  const h4 = h2 * h2;
  const h8 = h4 * h4;
  const h16 = h8 * h8;
  const h32 = h16 * h16;
  // A broad satin glow plus a tighter streak inside it.
  return 0.015 + 0.17 * h8 * h2 + 0.34 * h32 + 0.42 * h32 * h32 * h16;
}

export interface Mesh {
  /** Vertex grid, row major, (cols + 1) across. */
  px: number[];
  py: number[];
  shade: number[];
  rows: number;
  cols: number;
}

function cr(a: number, b: number, c: number, d: number, t: number): number {
  'worklet';
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

export interface SkinOptions {
  from: number;
  to: number;
  cols: number;
  /** Extra rows between nodes. 1 means none. */
  smooth: number;
  /** Roll of the cross section in radians. Tension raises it and sharpens the streak. */
  cup: number;
  /** Depth of the swallowtail cut at the last node, 0 for none. */
  notch: number;
  /** Number of pleats gathered across a pinched node. */
  pleats: number;
  /** Multiplies brightness. Used for parts in shadow. */
  light: number;
}

/** Turns nodes from..to of a strip into a lit vertex grid. */
export function skin(s: Strip, o: SkinOptions): Mesh {
  'worklet';
  const last = Math.min(o.to, s.n - 1);
  const spans = last - o.from;
  const rows = spans * o.smooth + 1;
  const px: number[] = [];
  const py: number[] = [];
  const shade: number[] = [];
  const cx: number[] = [];
  const cy: number[] = [];
  const cz: number[] = [];
  const wx: number[] = [];
  const wy: number[] = [];
  const wz: number[] = [];
  const pn: number[] = [];
  for (let r = 0; r < rows; r++) {
    const k = Math.min(spans - 1, Math.floor(r / o.smooth));
    const t = r / o.smooth - k;
    const i1 = o.from + k;
    const i2 = i1 + 1;
    const i0 = i1 > 0 ? i1 - 1 : i1;
    const i3 = i2 < s.n - 1 ? i2 + 1 : i2;
    cx.push(cr(s.x[i0], s.x[i1], s.x[i2], s.x[i3], t));
    cy.push(cr(s.y[i0], s.y[i1], s.y[i2], s.y[i3], t));
    cz.push(cr(s.z[i0], s.z[i1], s.z[i2], s.z[i3], t));
    wx.push(s.bx[i1] + (s.bx[i2] - s.bx[i1]) * t);
    wy.push(s.by[i1] + (s.by[i2] - s.by[i1]) * t);
    wz.push(s.bz[i1] + (s.bz[i2] - s.bz[i1]) * t);
    pn.push(s.pinch[i1] + (s.pinch[i2] - s.pinch[i1]) * t);
  }
  // Distance from the cut end, for the swallowtail.
  const toEnd: number[] = [];
  for (let r = 0; r < rows; r++) toEnd.push(0);
  for (let r = rows - 2; r >= 0; r--) {
    const dx = cx[r + 1] - cx[r];
    const dy = cy[r + 1] - cy[r];
    toEnd[r] = toEnd[r + 1] + Math.sqrt(dx * dx + dy * dy);
  }
  for (let r = 0; r < rows; r++) {
    const a = r > 0 ? r - 1 : r;
    const b = r < rows - 1 ? r + 1 : r;
    let tx = cx[b] - cx[a];
    let ty = cy[b] - cy[a];
    let tz = cz[b] - cz[a];
    const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    tx /= tl;
    ty /= tl;
    tz /= tl;
    const wl = Math.sqrt(wx[r] * wx[r] + wy[r] * wy[r] + wz[r] * wz[r]) || 1;
    const ux = wx[r] / wl;
    const uy = wy[r] / wl;
    const uz = wz[r] / wl;
    let nx = ty * uz - tz * uy;
    let ny = tz * ux - tx * uz;
    let nz = tx * uy - ty * ux;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= nl;
    ny /= nl;
    nz /= nl;
    const flat = Math.sqrt(tx * tx + ty * ty) || 1;
    const cutting = o.notch > 0 && toEnd[r] < o.notch * 2 ? 1 - toEnd[r] / (o.notch * 2) : 0;
    for (let c = 0; c <= o.cols; c++) {
      const v = (c / o.cols) * 2 - 1;
      const back = cutting > 0 ? o.notch * (Math.abs(v) - 1) * cutting : 0;
      px.push(cx[r] + wx[r] * v + (tx / flat) * back);
      py.push(cy[r] + wy[r] * v + (ty / flat) * back);
      // Pleats wobble the normal across the width, so each fold catches light.
      const fold = pn[r] * 0.95 * Math.sin(v * Math.PI * o.pleats + 0.7);
      const a2 = v * o.cup + fold;
      const ca = Math.cos(a2);
      const sa = Math.sin(a2);
      let g = satin(nx * ca + ux * sa, ny * ca + uy * sa, nz * ca + uz * sa) * o.light;
      // Deep in a pleat it is simply dark.
      g *= 1 - pn[r] * 0.5 * (0.5 - 0.5 * Math.cos(v * Math.PI * o.pleats * 2));
      // Woven edge, a touch lighter, so black still reads on black.
      if (c === 0 || c === o.cols) g = g * 0.8 + 0.13 * o.light;
      shade.push(g > 1 ? 1 : g);
    }
  }
  return { px, py, shade, rows, cols: o.cols };
}
