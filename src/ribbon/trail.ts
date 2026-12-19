import { makeStrip, type Strip } from './strip';

type Point = [number, number];

const GAP = 5;

/**
 * A loose ribbon through some points. Nodes sit a few pixels apart and the
 * twist follows the distance, so it turns at the same easy rate on a tight bend
 * and on a long run.
 */
export function trailStrip(points: Point[], half: number): Strip {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
  const curve = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  const path: Point[] = [at(0)];
  let carry = 0;
  let last = at(0);
  for (let k = 0; k < points.length - 1; k++) {
    for (let j = 1; j <= 60; j++) {
      const t = j / 60;
      const p: Point = [curve(at(k - 1)[0], at(k)[0], at(k + 1)[0], at(k + 2)[0], t), curve(at(k - 1)[1], at(k)[1], at(k + 1)[1], at(k + 2)[1], t)];
      carry += Math.hypot(p[0] - last[0], p[1] - last[1]);
      last = p;
      if (carry >= GAP) {
        path.push(p);
        carry = 0;
      }
    }
  }
  const n = path.length;
  const s = makeStrip(n);
  const turn = half * 13;
  for (let i = 0; i < n; i++) {
    const [x, y] = path[i];
    // A wide window for the direction keeps the edges even.
    const a = path[Math.max(0, i - 3)];
    const b = path[Math.min(n - 1, i + 3)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const along = (i * GAP) / turn;
    const twist = 0.95 * Math.sin(along * Math.PI * 2 + 0.5) + 0.25 * Math.sin(along * 3.1);
    s.x[i] = x;
    s.y[i] = y;
    s.z[i] = Math.sin(along * Math.PI * 2 - 0.6) * half * 0.8;
    s.bx[i] = ((b[1] - a[1]) / d) * half * Math.cos(twist);
    s.by[i] = (-(b[0] - a[0]) / d) * half * Math.cos(twist);
    s.bz[i] = half * Math.sin(twist);
  }
  return s;
}

/** The ribbon on an empty table, with one lazy loop in it. */
export function emptyTrail(width: number, height: number, wide: boolean): Point[] {
  const at = (x: number, y: number): Point => [x * width, y * height];
  return wide
    ? [at(-0.05, 0.3), at(0.12, 0.62), at(0.3, 0.42), at(0.48, 0.62), at(0.6, 0.86), at(0.71, 0.6), at(0.6, 0.2), at(0.5, 0.48), at(0.64, 0.74), at(0.84, 0.5), at(1.05, 0.64)]
    : [at(-0.1, 0.12), at(0.3, 0.26), at(0.72, 0.2), at(0.88, 0.42), at(0.6, 0.62), at(0.26, 0.5), at(0.34, 0.3), at(0.6, 0.46), at(0.5, 0.78), at(0.7, 0.92), at(1.1, 0.8)];
}
