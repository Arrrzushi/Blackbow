import { describe, expect, it } from 'vitest';
import { snugWidth } from '../snug';

describe('the width of a tag', () => {
  it('lets go of the space a wrapped title does not need', () => {
    const one = snugWidth('Badminton then chai', 27, 1000);
    expect(snugWidth('Badminton then chai', 27, one)).toBe(one);
    const two = snugWidth('Badminton then chai', 27, one - 10);
    expect(two).toBeLessThan(one * 0.75);
    expect(two).toBeGreaterThan(one * 0.45);
  });

  it('never goes past the room there is', () => {
    for (const title of ['', 'Chai', 'Momos and a long walk', 'Antidisestablishmentarianism reading group', 'फ़िल्म और चाय', '🍿'.repeat(30)]) {
      for (const max of [80, 160, 251, 400]) expect(snugWidth(title, 27, max)).toBeLessThanOrEqual(max);
    }
  });

  it('gives a word that cannot fit all of the room', () => {
    expect(snugWidth('Antidisestablishmentarianism', 27, 200)).toBe(200);
  });
});
