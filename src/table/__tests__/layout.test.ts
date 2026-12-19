import { describe, expect, it } from 'vitest';
import { SHAPES } from '../../engine/paper';
import { hash } from '../../engine/random';
import { layoutTable, type Item } from '../layout';

const items = (n: number, salt: number): Item[] => Array.from({ length: n }, (_, i) => ({ shape: SHAPES[hash(`${salt}-${i}`) % SHAPES.length], hand: hash(`hand ${salt} ${i}`) }));

describe('the table', () => {
  it('keeps every parcel and tag on it, and never hides one behind another', () => {
    for (const width of [320, 360, 390, 430, 768, 900, 1280, 1440, 1920, 2560]) {
      const wide = width >= 900;
      for (const n of [1, 2, 3, 4, 7, 20]) {
        for (let salt = 0; salt < 12; salt++) {
          const { spots, height } = layoutTable(items(n, salt), width, wide);
          expect(spots).toHaveLength(n);
          const wrong = spots.flatMap((s, i) => {
            const found: string[] = [];
            if (s.x < 0 || s.x + s.width > width) found.push(`parcel ${i} is off the table`);
            if (s.tag.x < 0 || s.tag.x + s.tag.width > width) found.push(`tag ${i} is off the table`);
            if (s.tag.width <= 130) found.push(`tag ${i} is too narrow to read`);
            if (s.y + s.height > height) found.push(`parcel ${i} hangs over the bottom`);
            spots.slice(i + 1).forEach((t, j) => {
              const apart = s.x + s.width <= t.x || t.x + t.width <= s.x || s.y + s.height <= t.y || t.y + t.height <= s.y;
              if (!apart) found.push(`${i} overlaps ${i + 1 + j}`);
            });
            return found;
          });
          expect(wrong, `${n} on ${width}, salt ${salt}`).toEqual([]);
        }
      }
    }
  });
});
