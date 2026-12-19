/**
 * Cut paper shapes for printed wrapping paper. Say "momos" and the sheet fills
 * with momos. Everything is drawn in a box from -50 to 50, in flat pieces.
 */
export type Piece = {
  /** Which of the sheet's inks it is cut from. Ground pieces read as holes. */
  ink: 'figure' | 'accent' | 'ground';
  d: string;
};

const n = (v: number) => String(Math.round(v * 100) / 100);
const disc = (x: number, y: number, r: number) => `M${n(x - r)} ${n(y)}A${n(r)} ${n(r)} 0 1 0 ${n(x + r)} ${n(y)}A${n(r)} ${n(r)} 0 1 0 ${n(x - r)} ${n(y)}Z`;
const poly = (...p: number[]) => {
  let d = '';
  for (let i = 0; i < p.length; i += 2) d += `${i ? 'L' : 'M'}${n(p[i])} ${n(p[i + 1])}`;
  return `${d}Z`;
};
const rect = (x: number, y: number, w: number, h: number) => poly(x, y, x + w, y, x + w, y + h, x, y + h);
const bar = (x1: number, y1: number, x2: number, y2: number, w: number) => {
  const l = Math.hypot(x2 - x1, y2 - y1);
  const a = (-(y2 - y1) / l) * (w / 2);
  const b = ((x2 - x1) / l) * (w / 2);
  return poly(x1 + a, y1 + b, x2 + a, y2 + b, x2 - a, y2 - b, x1 - a, y1 - b);
};
const oval = (x: number, y: number, rx: number, ry: number) => {
  const k = 0.5523;
  return `M${n(x - rx)} ${n(y)}C${n(x - rx)} ${n(y - ry * k)} ${n(x - rx * k)} ${n(y - ry)} ${n(x)} ${n(y - ry)}C${n(x + rx * k)} ${n(y - ry)} ${n(x + rx)} ${n(y - ry * k)} ${n(x + rx)} ${n(y)}C${n(x + rx)} ${n(y + ry * k)} ${n(x + rx * k)} ${n(y + ry)} ${n(x)} ${n(y + ry)}C${n(x - rx * k)} ${n(y + ry)} ${n(x - rx)} ${n(y + ry * k)} ${n(x - rx)} ${n(y)}Z`;
};
const star = (x: number, y: number, r: number, points = 5, inner = 0.46, turn = -Math.PI / 2) => {
  const p: number[] = [];
  for (let k = 0; k < points * 2; k++) {
    const a = turn + (k * Math.PI) / points;
    const q = k % 2 ? r * inner : r;
    p.push(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  return poly(...p);
};
/** A slice of a ring. */
const arc = (R: number, r: number, a: number, b: number) => {
  const at = (q: number, t: number) => `${n(Math.cos(t) * q)} ${n(Math.sin(t) * q)}`;
  return `M${at(R, a)}A${R} ${R} 0 0 1 ${at(R, b)}L${at(r, b)}A${r} ${r} 0 0 0 ${at(r, a)}Z`;
};
const steam = (x: number, y: number) => `M${n(x)} ${n(y)}C${n(x - 9)} ${n(y - 7)} ${n(x + 8)} ${n(y - 11)} ${n(x - 1)} ${n(y - 20)}L${n(x + 5)} ${n(y - 20)}C${n(x + 15)} ${n(y - 11)} ${n(x - 2)} ${n(y - 7)} ${n(x + 6)} ${n(y)}Z`;

const F = (...d: string[]): Piece => ({ ink: 'figure', d: d.join('') });
const A = (...d: string[]): Piece => ({ ink: 'accent', d: d.join('') });
const G = (...d: string[]): Piece => ({ ink: 'ground', d: d.join('') });

const pentagon = (x: number, y: number, r: number, turn: number) => {
  const p: number[] = [];
  for (let k = 0; k < 5; k++) p.push(x + Math.cos(turn + (k * Math.PI * 2) / 5) * r, y + Math.sin(turn + (k * Math.PI * 2) / 5) * r);
  return poly(...p);
};

/** Each theme has a large piece and a small one that sits between. */
export const MOTIFS = {
  chai: {
    main: [
      F('M-27 -18L27 -18L20 40Q19 47 12 47L-12 47Q-19 47 -20 40Z'),
      A('M-23.5 -8L23.5 -8L17.4 38Q16.8 42 12 42L-12 42Q-16.8 42 -17.4 38Z'),
      F(poly(-13, -8, -9, -8, -7, 42, -10.5, 42), poly(-2, -8, 2, -8, 2, 42, -2, 42), poly(9, -8, 13, -8, 10.5, 42, 7, 42)),
      F(steam(-14, -26), steam(5, -26)),
    ],
    mini: [A(oval(0, 0, 42, 34)), G(disc(-18, -10, 5), disc(0, -10, 5), disc(18, -10, 5), disc(-9, 8, 5), disc(9, 8, 5))],
  },
  momo: {
    main: [
      F('M-46 22C-46 -4 -22 -14 -10 -27C-6 -33 6 -33 10 -27C22 -14 46 -4 46 22C46 35 24 39 0 39C-24 39 -46 35 -46 22Z'),
      G('M-5 -20C-15 -8 -28 -2 -32 18C-30 20 -28 20 -27 18C-22 2 -10 -6 -2 -20Z', 'M5 -20C15 -8 28 -2 32 18C30 20 28 20 27 18C22 2 10 -6 2 -20Z', 'M-1.8 -18L1.8 -18L2.6 20Q0 24 -2.6 20Z', 'M-3 -19C-10 -4 -14 4 -15 21C-13 23 -11 23 -10 21C-8 6 -4 -3 0 -19Z', 'M3 -19C10 -4 14 4 15 21C13 23 11 23 10 21C8 6 4 -3 0 -19Z'),
      F('M-11 -25C-14 -40 -4 -38 0 -44C4 -38 14 -40 11 -25Z'),
    ],
    mini: [A('M0 -44C26 -20 34 -2 34 12C34 32 18 42 0 42C-18 42 -34 32 -34 12C-34 -2 -26 -20 0 -44Z'), G('M-14 8C-16 22 -8 30 2 31C-6 24 -9 18 -8 8Z')],
  },
  pizza: {
    main: [
      A('M-45 -27C-22 -47 22 -47 45 -27L38 -15C18 -31 -18 -31 -38 -15Z'),
      F('M-35 -12C-17 -26 17 -26 35 -12L3 45Q0 50 -3 45Z'),
      A(disc(-13, -7, 7), disc(12, -5, 7.5), disc(-1, 15, 7)),
      G(poly(-1, -14, 4, -13, 3, -9, -2, -10), poly(16, 8, 20, 6, 21, 10, 17, 12), poly(-17, 8, -13, 10, -14, 14, -18, 12)),
    ],
    mini: [F('M0 36C-6 4 -30 6 -34 -16C-16 -18 -6 -8 0 6C6 -8 16 -18 34 -16C30 6 6 4 0 36Z')],
  },
  bowl: {
    main: [
      F(bar(12, 0, 34, -47, 5), bar(24, 0, 46, -42, 5)),
      A('M-38 4C-40 -12 -24 -18 -18 -8C-16 -24 6 -24 8 -10C14 -20 38 -16 38 4Z'),
      G('M-28 4C-28 -4 -22 -6 -19 -2L-19 4Z', 'M-6 4C-8 -10 4 -10 4 4Z', 'M18 4C18 -4 27 -4 28 4Z'),
      F('M-45 3L45 3C45 26 28 38 15 41L15 47L-15 47L-15 41C-28 38 -45 26 -45 3Z'),
      A('M-42 13L42 13C41 17 40 19 39 21L-39 21C-40 19 -41 17 -42 13Z'),
    ],
    mini: [F(star(0, 0, 36, 8, 0.62))],
  },
  film: {
    main: [
      F(disc(-23, -14, 11), disc(-9, -23, 12.5), disc(9, -20, 12), disc(23, -14, 11), disc(-2, -36, 10), disc(14, -33, 8.5)),
      G('M-12 -24Q-8 -20 -4 -25L-5 -27Q-8 -24 -10.5 -26.5Z', 'M8 -20Q12 -16 16 -21L15 -23Q12 -20 9.5 -22.5Z', 'M-24 -15Q-20 -12 -17 -16L-18 -18Q-20 -15.5 -22.5 -17.5Z'),
      F(poly(-31, -9, 31, -9, 22, 47, -22, 47)),
      A(poly(-18.5, -9, -6.5, -9, -5, 47, -13, 47), poly(6.5, -9, 18.5, -9, 13, 47, 5, 47)),
    ],
    mini: [A('M-40 -22L40 -22L40 -8A8 8 0 0 0 40 8L40 22L-40 22L-40 8A8 8 0 0 0 -40 -8Z'), G(poly(14, -16, 18, -16, 18, -8, 14, -8), poly(14, -4, 18, -4, 18, 4, 14, 4), poly(14, 8, 18, 8, 18, 16, 14, 16), star(-12, 0, 12))],
  },
  football: {
    main: [
      F(disc(0, 0, 43)),
      G(pentagon(0, 0, 15.5, -Math.PI / 2), ...[0, 1, 2, 3, 4].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        return bar(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * 28, Math.sin(a) * 28, 2.6);
      }), ...[0, 1, 2, 3, 4].map((k) => {
        const a = -Math.PI / 2 + (k * Math.PI * 2) / 5;
        const b = a + Math.PI / 5;
        const p = (t: number, r: number) => [Math.cos(a + t) * r, Math.sin(a + t) * r];
        const q = (t: number, r: number) => [Math.cos(b + t) * r, Math.sin(b + t) * r];
        return poly(...p(0, 26.5), ...p(0.3, 32), ...p(0.34, 41.5), ...p(0.17, 43), ...p(0, 43.4), ...p(-0.17, 43), ...p(-0.34, 41.5), ...p(-0.3, 32)) + poly(...p(0.28, 31), ...q(0, 27.5), ...q(0, 30), ...p(0.31, 33.4)) + poly(...q(0, 27.5), ...p(Math.PI * 0.4 - 0.28, 31), ...p(Math.PI * 0.4 - 0.31, 33.4), ...q(0, 30));
      })),
    ],
    mini: [A(star(0, 0, 40))],
  },
  shuttle: {
    main: [
      F('M-10 18L10 18L33 -34Q27 -46 19 -37Q13 -48 6.5 -39Q0 -50 -6.5 -39Q-13 -48 -19 -37Q-27 -46 -33 -34Z'),
      G(poly(-1.5, 12, 1.5, 12, 1.8, -32, -1.8, -32), poly(-6.5, 12, -4, 12, -13.5, -31, -16.5, -30), poly(6.5, 12, 4, 12, 13.5, -31, 16.5, -30), poly(-15, -3, 15, -3, 17.2, -9, -17.2, -9)),
      A('M-13 22L13 22C15 48 -15 48 -13 22Z'),
      F(rect(-13, 17, 26, 6)),
    ],
    mini: [A(star(0, 0, 38, 4, 0.36))],
  },
  cricket: {
    main: [
      A(bar(17, -17, 40, -40, 9)),
      F('M-40 26L4 -18Q12 -24 18 -18Q24 -12 18 -4L-26 40Q-34 46 -40 40Q-46 34 -40 26Z'),
      G(bar(-30, 30, 6, -6, 3)),
      A(disc(27, 24, 14)),
      G('M19 12C27 18 27 30 19 36L22.5 37.5C31 30 31 18 22.5 10.5Z'),
    ],
    mini: [A(rect(-24, -30, 9, 66), rect(-4.5, -30, 9, 66), rect(15, -30, 9, 66)), F(rect(-26, -40, 25, 7), rect(1, -40, 25, 7))],
  },
  racket: {
    main: [
      F(bar(-12, 12, -38, 38, 10)),
      F('M-18 8C-30 -10 -12 -44 14 -46C40 -48 50 -24 38 -4C26 14 0 24 -18 8Z'),
      G('M-11 4C-20 -10 -6 -36 14 -38C33 -39 40 -22 31 -8C22 6 2 14 -11 4Z'),
      F(bar(-8, -14, 24, 6, 2.6), bar(-2, -26, 34, -4, 2.6), bar(8, -36, 37, -18, 2.6), bar(-12, -2, 20, -38, 2.6), bar(2, 8, 34, -28, 2.6)),
      A(disc(26, 32, 12)),
    ],
    mini: [A(disc(0, 0, 30)), G('M-20 -22C-6 -10 -6 10 -20 22L-15 26C2 12 2 -12 -15 -26Z')],
  },
  book: {
    main: [
      F('M0 -18C-12 -32 -32 -33 -46 -27L-46 30C-32 24 -12 25 0 37C12 25 32 24 46 30L46 -27C32 -33 12 -32 0 -18Z'),
      G(poly(-1.6, -14, 1.6, -14, 1.6, 31, -1.6, 31)),
      A(...[-15, -2, 11].flatMap((y) => [`M-38 ${y}C-27 ${y - 4} -16 ${y - 3} -8 ${y + 3}L-8 ${y + 8}C-16 ${y + 2} -27 ${y + 1} -38 ${y + 5}Z`, `M38 ${y}C27 ${y - 4} 16 ${y - 3} 8 ${y + 3}L8 ${y + 8}C16 ${y + 2} 27 ${y + 1} 38 ${y + 5}Z`])),
    ],
    mini: [A('M-20 -40L20 -40L20 40L0 22L-20 40Z')],
  },
  kite: {
    main: [
      F(poly(6, -48, 38, -14, 0, 26, -30, -12)),
      A(poly(6, -48, 38, -14, 3, -13), poly(0, 26, -30, -12, 3, -13)),
      F('M-1.5 25C-18 30 8 38 -8 48L-3 50C16 40 -10 32 2 26Z', poly(-12, 28, -2, 33, -12, 38), poly(8, 34, -2, 38, 8, 44)),
    ],
    mini: [F('M-40 8C-40 -8 -22 -12 -16 -4C-10 -22 16 -20 16 -2C30 -10 42 2 38 14L-34 14Q-40 14 -40 8Z')],
  },
  swim: {
    main: [F(arc(44, 19, 0, Math.PI), arc(44, 19, Math.PI, Math.PI * 2)), A(...[0, 1, 2, 3].map((k) => arc(44, 19, k * (Math.PI / 2) + 0.42, k * (Math.PI / 2) + 1.15)))],
    mini: [F('M-46 4C-34 -14 -22 -14 -12 0C-4 12 4 12 12 0C22 -14 34 -14 46 4L40 12C32 0 24 0 18 10C8 24 -8 24 -18 10C-24 0 -32 0 -40 12Z')],
  },
  mountain: {
    main: [
      A(disc(27, -27, 13)),
      F(poly(-48, 36, -12, -30, 8, 4, 18, -10, 48, 36)),
      G(poly(-12, -30, 0, -9, -7, -2, -13, -9, -19, -2, -24, -8)),
    ],
    mini: [F(poly(0, -42, 20, -10, 12, -10, 26, 16, 6, 16, 6, 34, -6, 34, -6, 16, -26, 16, -12, -10, -20, -10))],
  },
  cake: {
    main: [
      F(rect(-20, -30, 7, 24), rect(-3.5, -34, 7, 28), rect(13, -30, 7, 24)),
      A(...[-16.5, 0, 16.5].map((x, i) => `M${x} ${i === 1 ? -50 : -46}C${x + 7} ${i === 1 ? -42 : -38} ${x + 5} ${i === 1 ? -36 : -32} ${x} ${i === 1 ? -36 : -32}C${x - 5} ${i === 1 ? -36 : -32} ${x - 7} ${i === 1 ? -42 : -38} ${x} ${i === 1 ? -50 : -46}Z`)),
      F('M-40 -2Q-40 -10 -32 -10L32 -10Q40 -10 40 -2L40 44L-40 44Z'),
      A('M-40 -2Q-40 -10 -32 -10L32 -10Q40 -10 40 -2L40 8C38 20 28 20 26 8C24 18 15 18 13 8C11 22 1 22 -1 8C-3 18 -11 18 -13 8C-15 20 -25 20 -27 8C-29 18 -38 18 -40 8Z'),
      G(rect(-40, 28, 80, 4.5)),
    ],
    mini: [A(disc(0, -6, 26)), F('M0 20L7 30L-7 30Z', 'M-1.5 30C-10 36 8 40 0 48L3 48C12 40 -5 36 1.5 30Z')],
  },
  music: {
    main: [F(oval(-24, 30, 15, 11.5), oval(20, 22, 15, 11.5), rect(-15, -30, 6, 60), rect(29, -38, 6, 60)), A(poly(-15, -32, 35, -44, 35, -28, -15, -16))],
    mini: [A(oval(-6, 24, 18, 14), rect(5, -38, 7, 62), 'M5 -38C10 -20 32 -22 26 4C22 -8 12 -10 5 -12Z')],
  },
  dice: {
    main: [
      F('M-22 -40L34 -26Q42 -24 40 -16L26 34Q24 42 16 40L-36 26Q-44 24 -42 16L-30 -34Q-28 -42 -22 -40Z'),
      G(disc(-18, -22, 6.5), disc(20, -12, 6.5), disc(-1, 0, 6.5), disc(-22, 14, 6.5), disc(14, 24, 6.5)),
    ],
    mini: [A('M0 -38C10 -20 34 -14 34 6C34 22 16 26 6 16C6 26 10 34 16 38L-16 38C-10 34 -6 26 -6 16C-16 26 -34 22 -34 6C-34 -14 -10 -20 0 -38Z')],
  },
  shoe: {
    main: [
      F('M-46 8L-40 -28Q-28 -16 -16 -30L4 -10C14 -1 34 -2 42 10Q48 19 45 25L-47 25Z'),
      A('M-48 27L46 27Q47 39 36 39L-40 39Q-48 39 -48 27Z'),
      G(bar(-9, -14, 0, -22, 3.6), bar(-2, -7, 7, -15, 3.6), bar(6, -1, 14, -8, 3.6)),
      A('M-36 16C-22 14 -10 4 -2 4L6 8C-6 10 -16 20 -34 22Z'),
    ],
    mini: [A('M0 -42L8 -12L38 -18L16 4L28 34L0 18L-28 34L-16 4L-38 -18L-8 -12Z')],
  },
  moon: {
    main: [F('M10 -44A45 45 0 1 0 44 18A37 37 0 1 1 10 -44Z'), A(star(22, -16, 15, 5, 0.44, -1.3)), A(star(34, 8, 7, 5, 0.44, 0.2))],
    mini: [F(star(0, 0, 36, 4, 0.34))],
  },
  drink: {
    main: [
      F(poly(-42, -36, 42, -36, 5, 8, 5, 38, 20, 42, 20, 48, -20, 48, -20, 42, -5, 38, -5, 8)),
      A(poly(-26, -24, 26, -24, 0, 7)),
      F(disc(-4, -15, 7), bar(-10, -8, 16, -46, 3)),
    ],
    mini: [A(disc(0, 0, 36)), G(...[0, 1, 2, 3, 4, 5].map((k) => { const a = (k * Math.PI) / 3; const p = (t: number, r: number) => [Math.cos(a + t) * r, Math.sin(a + t) * r]; return poly(...p(0, 7), ...p(0.36, 28), ...p(-0.36, 28)); }))],
  },
  cone: {
    main: [
      F(poly(-21, 2, 21, 2, 0, 50)),
      G(bar(-14, 4, 8, 30, 2.8), bar(0, 4, 12, 20, 2.8), bar(14, 4, -8, 30, 2.8), bar(0, 4, -12, 20, 2.8)),
      A(disc(0, -33, 16)),
      F('M-26 -10C-26 -28 -14 -34 0 -34C14 -34 26 -28 26 -10C26 4 18 6 14 -1C10 8 2 8 0 0C-4 8 -12 8 -14 -1C-18 6 -26 4 -26 -10Z'),
      A('M-16 -36C-16 -50 16 -50 16 -36C16 -30 8 -28 6 -32C2 -26 -6 -26 -8 -32C-12 -28 -16 -30 -16 -36Z'),
    ],
    mini: [A(bar(-20, -20, 20, 20, 13))],
  },
  egg: {
    main: [F('M-4 -40C18 -48 32 -34 38 -18C48 -2 40 22 22 28C10 42 -14 44 -26 32C-46 28 -48 6 -40 -6C-42 -24 -24 -38 -4 -40Z'), A(disc(0, -5, 18)), G('M-10 -8C-10 -15 -5 -18 1 -18C-3 -15 -5 -12 -5 -7Z')],
    mini: [A('M-40 -8C-44 -34 -14 -34 0 -24C14 -34 44 -34 40 -8C40 24 22 36 0 36C-22 36 -40 24 -40 -8Z'), G('M-24 -8C-24 -16 -14 -20 -6 -16L-9 -10C-14 -12 -18 -10 -18 -6Z')],
  },
  bag: {
    main: [F('M-18 -12C-18 -48 18 -48 18 -12L11 -12C11 -39 -11 -39 -11 -12Z', poly(-30, -14, 30, -14, 36, 46, -36, 46)), A('M0 33C-18 22 -22 12 -18 5C-13 -2 -4 0 0 8C4 0 13 -2 18 5C22 12 18 22 0 33Z')],
    mini: [A(disc(0, 0, 34)), G(disc(0, -10, 5), rect(-4, -2, 8, 18))],
  },
  art: {
    main: [
      F('M-2 -40C28 -44 48 -24 46 0C45 16 28 12 18 14C6 17 14 28 8 36C-2 46 -46 34 -46 0C-46 -22 -28 -37 -2 -40Z'),
      G(disc(-9, 20, 8)),
      A(disc(-27, 4, 7.5), disc(-20, -17, 8), disc(3, -25, 8), disc(26, -12, 8.5)),
    ],
    mini: [F(bar(-26, 34, 10, -10, 8)), A('M6 -4C2 -20 16 -22 28 -40C36 -20 30 2 14 4Z')],
  },
  bike: {
    main: [
      F(...[-26, 26].map((x) => disc(x, 16, 21))),
      G(...[-26, 26].map((x) => disc(x, 16, 15))),
      F(disc(-26, 16, 4), disc(26, 16, 4)),
      A(bar(-26, 16, -10, -16, 5.5), bar(-10, -16, 18, -16, 5.5), bar(18, -16, 0, 16, 5.5), bar(0, 16, -26, 16, 5.5), bar(-12, -20, 0, 16, 5.5), bar(26, 16, 15, -30, 5.5)),
      F(rect(-22, -26, 20, 6), bar(13, -30, 28, -34, 5.5), disc(0, 16, 6)),
    ],
    mini: [A(poly(-40, 6, 0, -30, 40, 6, 28, 18, 0, -6, -28, 18))],
  },
  leaf: {
    main: [F(bar(-30, 46, 22, -28, 4.5), 'M20 -24C12 -42 24 -48 42 -48C44 -30 38 -18 20 -24Z', 'M2 0C-16 -2 -22 -18 -18 -34C-2 -30 8 -18 2 0Z', 'M-12 20C-32 20 -40 6 -38 -10C-20 -6 -10 4 -12 20Z'), A('M6 -4C10 -22 26 -22 42 -16C36 0 22 8 6 -4Z', 'M-8 17C-2 0 14 0 30 8C22 24 6 28 -8 17Z')],
    mini: [A(disc(-14, 10, 17), disc(16, 16, 15)), F('M-14 -6C-14 -30 4 -36 22 -38C8 -28 -4 -22 -9 -6Z', 'M14 2C14 -14 18 -28 22 -38L26 -36C22 -22 20 -12 19 2Z')],
  },
} as const satisfies Record<string, { main: Piece[]; mini: Piece[] }>;

export type MotifName = keyof typeof MOTIFS;
export const MOTIF_NAMES = Object.keys(MOTIFS) as MotifName[];

/**
 * Words that bring a motif out. Strong words win over weak ones wherever they
 * stand, and the first strong word in the plan wins over later ones.
 */
const STRONG: [MotifName, string][] = [
  ['chai', 'chai|tea|coffee|kaapi|cafe|café|latte|espresso|matcha|sutta'],
  ['momo', 'momos?|dumplings?|dim ?sum|gyozas?|bao'],
  ['pizza', 'pizzas?|calzones?|pasta|italian'],
  ['bowl', 'noodles?|ramen|pho|maggi|biryani|thali|soup|hot ?pot|curry|sushi|chinese|korean|rajma|chole|chaat|golgappe|panipuri|dosas?|idlis?|tacos?|burgers?|bbq|barbecue|kebabs?|kababs?'],
  ['film', 'films?|movies?|cinema|screening|imax|netflix|series|theatre|theater|play'],
  ['football', 'football|futsal|soccer|fifa|match'],
  ['shuttle', 'badminton|shuttles?'],
  ['cricket', 'cricket|ipl|nets'],
  ['racket', 'tennis|squash|padel|pickleball|ping ?pong|tt'],
  ['book', 'books?|library|reading|study|studying|exams?|revision|class|homework'],
  ['kite', 'kites?|patang'],
  ['swim', 'swim|swimming|pool|beach|sea|goa|surf|lake|river'],
  ['mountain', 'trek|trekking|hike|hiking|hills?|mountains?|climb|climbing|bouldering|camp|camping|manali|himachal|trip|waterfall'],
  ['cake', 'birthday|bday|cake|anniversary|party|farewell|celebrate|celebration|surprise'],
  ['music', 'gig|concert|karaoke|music|band|jam|dance|dancing|garba|festival|singing|dj'],
  ['dice', 'games?|boards?|ludo|cards|uno|catan|chess|poker|monopoly|quiz|trivia|arcade|bowling'],
  ['shoe', 'run|running|jog|marathon|5k|10k|gym|workout|steps'],
  ['moon', 'stargazing|stars|moon|sleepover|overnight|bonfire|midnight'],
  ['drink', 'drinks?|beers?|bar|pub|cocktails?|wine|brewery'],
  ['cone', 'ice ?creams?|gelato|kulfi|dessert|waffles?|donuts?|sweets'],
  ['egg', 'breakfast|brunch|eggs?|pancakes?|parathas?|nashta'],
  ['bag', 'shopping|thrift|flea|mall|market|bazaar|haat'],
  ['art', 'paint|painting|art|museum|gallery|pottery|sketch|drawing|exhibition|craft|crafts'],
  ['bike', 'cycling|cycle|bike|bikes|bicycles?'],
  ['leaf', 'picnic|garden|gardens|park|flowers?|farm|orchard'],
];
const WEAK: [MotifName, string][] = [
  ['bowl', 'lunch|dinner|eat|food|cook|cooking|potluck|supper'],
  ['shoe', 'walk|stroll|wander'],
  ['moon', 'night|late'],
  ['film', 'watch|show'],
  ['mountain', 'drive|road|getaway|weekend'],
  ['drink', 'out|hang|hangout|catch ?up'],
];

const tables = [STRONG, WEAK].map((list) => list.map(([name, words]) => [name, new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:${words})(?=$|[^\\p{L}\\p{N}])`, 'u')] as const));

/** The motif a plan's words ask for, if any. */
export function motifFor(title: string): MotifName | null {
  const text = title.toLowerCase();
  for (const table of tables) {
    let best: { name: MotifName; at: number } | null = null;
    for (const [name, words] of table) {
      const at = text.search(words);
      if (at >= 0 && (!best || at < best.at)) best = { name, at };
    }
    if (best) return best.name;
  }
  return null;
}

type Step = { c: string; v: number[] };
const parsed = new Map<string, Step[]>();

function steps(d: string): Step[] {
  let out = parsed.get(d);
  if (!out) {
    out = (d.match(/[MLCQAZ][^MLCQAZ]*/g) ?? []).map((s) => ({ c: s[0], v: (s.slice(1).match(/-?\d*\.?\d+/g) ?? []).map(Number) }));
    parsed.set(d, out);
  }
  return out;
}

/** Moves, turns and scales a path. Only the commands used above are known. */
export function place(d: string, x: number, y: number, scale: number, turn: number): string {
  const c = Math.cos(turn) * scale;
  const s = Math.sin(turn) * scale;
  const pt = (a: number, b: number) => `${n(x + a * c - b * s)} ${n(y + a * s + b * c)}`;
  let out = '';
  for (const { c: cmd, v } of steps(d)) {
    out += cmd;
    if (cmd === 'A') out += `${n(v[0] * scale)} ${n(v[1] * scale)} 0 ${v[3]} ${v[4]} ${pt(v[5], v[6])}`;
    else for (let i = 0; i < v.length; i += 2) out += `${i ? ' ' : ''}${pt(v[i], v[i + 1])}`;
  }
  return out;
}
