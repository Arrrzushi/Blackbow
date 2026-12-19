import type { SkCanvas, SkPicture } from '@shopify/react-native-skia';
import type { SkiaLike } from '../ribbon/paint';
import type { Box } from '../ribbon/parcel';

const AX = Math.cos(0.5);
const AY = Math.sin(0.5);

/**
 * Draws the old sheet with its corner rolled up, t from 0 to 1. Whatever is
 * already on the canvas is the new sheet.
 */
export function paintPeel(Skia: SkiaLike, canvas: SkCanvas, old: SkPicture, box: Box, width: number, t: number): void {
  'worklet';
  const right = Math.min(width, box.x + box.width);
  const bottom = box.y + box.height + box.depth;
  const roll = 40 + width * 0.035;
  const far = right * AX + bottom * AY + roll * 2;
  // The line the sheet lifts along, as a distance from the top left corner.
  const at = -roll + far * t;
  const long = width + bottom + 400;
  const px = -AY;
  const py = AX;
  const quad = (a: number, b: number) => {
    'worklet';
    const p = Skia.PathBuilder.Make();
    p.moveTo(AX * a - px * long, AY * a - py * long);
    p.lineTo(AX * b - px * long, AY * b - py * long);
    p.lineTo(AX * b + px * long, AY * b + py * long);
    p.lineTo(AX * a + px * long, AY * a + py * long);
    return p.close().detach();
  };
  const body = { rect: { x: box.x, y: box.y, width: box.width, height: box.height + box.depth }, rx: 2.5, ry: 2.5 };
  canvas.save();
  canvas.save();
  canvas.clipPath(quad(at, at + long * 2), 1, true);
  canvas.drawPicture(old);
  canvas.restore();
  canvas.clipRRect(body, 1, true);
  const band = (from: number, to: number, colors: string[], stops: number[]) => {
    'worklet';
    const paint = Skia.Paint();
    paint.setAntiAlias(true);
    paint.setShader(
      Skia.Shader.MakeLinearGradient(
        { x: AX * from, y: AY * from },
        { x: AX * to, y: AY * to },
        colors.map((c) => {
          'worklet';
          return Skia.Color(c);
        }),
        stops,
        0,
      ),
    );
    canvas.drawPath(quad(from, to), paint);
  };
  // Shade the roll throws on the new sheet, the roll itself, and the dip ahead of it.
  band(at - roll * 1.1, at, ['rgba(40,10,60,0)', 'rgba(40,10,60,0.34)'], [0, 1]);
  band(at + roll * 0.9, at + roll * 1.7, ['rgba(40,10,60,0.26)', 'rgba(40,10,60,0)'], [0, 1]);
  band(at, at + roll, ['#D6CEDD', '#FFFFFF', '#FFFFFF', '#E6DFEC', '#BDB2C8'], [0, 0.22, 0.5, 0.78, 1]);
  canvas.restore();
}
