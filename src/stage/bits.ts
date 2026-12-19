import type { SkCanvas } from '@shopify/react-native-skia';
import { INKS, type Ink, type Paper } from '../engine/paper';
import { seeded } from '../engine/random';
import type { SkiaLike } from '../ribbon/paint';
import type { Stage } from '../ribbon/sim';

/** A scrap punched out of the wrapping paper. */
export interface Bit {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Air drag, per second. */
  drag: number;
  fall: number;
  w: number;
  h: number;
  round: boolean;
  spin: number;
  turn: number;
  color: string;
}

/** Scraps of this plan's own paper, thrown from the knot when it ties. */
export function makeBits(paper: Paper, stage: Stage): Bit[] {
  const rnd = seeded(paper.seed ^ 0x5bd1);
  const inks: Ink[] = [paper.figure, paper.accent, paper.ground, paper.figure];
  const many = stage.width > 900 ? 110 : 64;
  const power = Math.min(1.9, Math.max(1, stage.bow.size / 120));
  return Array.from({ length: many }, (_, i) => {
    const a = -Math.PI / 2 + (rnd() - 0.5) * Math.PI * 1.55;
    const speed = (520 + rnd() * 1150) * power;
    const kind = rnd();
    const s = (5 + rnd() * 6) * power;
    return {
      x: stage.knotX + Math.cos(a) * stage.bow.half,
      y: stage.knotY + Math.sin(a) * stage.bow.half,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      drag: 2.6 + rnd() * 1.6,
      fall: (120 + rnd() * 130) * power,
      w: kind < 0.3 ? s * 0.55 : s,
      h: kind < 0.3 ? s * 2.4 : s * 1.1,
      round: kind > 0.72,
      spin: (rnd() - 0.5) * 16,
      turn: rnd() * 6,
      color: INKS[inks[i % inks.length]],
    };
  });
}

export function paintBits(Skia: SkiaLike, canvas: SkCanvas, bits: Bit[], t: number, height: number): void {
  'worklet';
  if (t > 7) return;
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  for (let i = 0; i < bits.length; i++) {
    const b = bits[i];
    const slow = (1 - Math.exp(-b.drag * t)) / b.drag;
    const x = b.x + b.vx * slow + Math.sin(t * 2.2 + b.turn) * 14 * Math.min(1, t);
    const y = b.y + b.vy * slow + b.fall * (t - slow);
    if (y > height + 20) continue;
    canvas.save();
    canvas.translate(x, y);
    canvas.rotate((b.turn + b.spin * slow * 2 + t * 0.6) * 57.3, 0, 0);
    // Scraps tumble, so they thin out and show their white back.
    const face = Math.cos(b.turn + t * (3 + Math.abs(b.spin) * 0.5));
    canvas.scale(1, Math.max(0.12, Math.abs(face)));
    paint.setColor(Skia.Color(face < 0 ? '#FFFFFF' : b.color));
    if (b.round) canvas.drawCircle(0, 0, b.w * 0.62, paint);
    else canvas.drawRect({ x: -b.w / 2, y: -b.h / 2, width: b.w, height: b.h }, paint);
    canvas.restore();
  }
}
