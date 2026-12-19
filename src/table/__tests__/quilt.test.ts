import { describe, expect, it } from 'vitest';
import { layoutQuilt } from '../quilt';

describe('the quilt', () => {
  it('covers its width with no gaps, no overlaps and every plan once', () => {
    for (const width of [320, 390, 768, 900, 1280, 1440, 1920, 2560]) {
      for (let n = 1; n <= 40; n++) {
        const { patches, height } = layoutQuilt(n, width, width >= 900, n % 3 === 0 ? 0 : 700);
        expect(patches.flatMap((p) => (p.index === null ? [] : [p.index]))).toEqual(Array.from({ length: n }, (_, i) => i));
        expect(patches.reduce((a, p) => a + p.width * p.height, 0)).toBe(width * height);
        expect(patches.filter((p) => p.width <= 140)).toEqual([]);
        const overlaps = patches.flatMap((a, i) => patches.slice(i + 1).filter((b) => !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y)));
        expect(overlaps).toEqual([]);
      }
    }
  });
});
