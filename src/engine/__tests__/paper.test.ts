import { describe, expect, it } from 'vitest';
import { FAMILIES, pairsForHour, paperFor, printSheet, type Paper } from '../paper';
import { hash, seeded } from '../random';

const paper = (family: Paper['family']): Paper => ({ family, ground: 'mint', figure: 'cobalt', repeat: 48, tilt: 0.3, seed: 7 });

describe('wrapping paper', () => {
  it('is the same for the same plan, every time', () => {
    const input = { title: 'Badminton at Siri Fort', hour: 7, people: 4 };
    expect(paperFor(input)).toEqual(paperFor({ ...input, title: '  badminton at siri fort ' }));
    expect(printSheet(paperFor(input), 300, 260)).toEqual(printSheet(paperFor(input), 300, 260));
  });
  it('pins the generator, so a phone on an older build draws the same sheet', () => {
    expect(hash('Momos')).toBe(hash('Momos'));
    const r = seeded(1);
    expect([r(), r(), r()].map((n) => n.toFixed(6))).toMatchInlineSnapshot(`
      [
        "0.627074",
        "0.002736",
        "0.527447",
      ]
    `);
    expect(paperFor({ title: 'Momos', hour: 19, people: 3 })).toMatchInlineSnapshot(`
      {
        "family": "gingham",
        "figure": "tomato",
        "ground": "lilac",
        "repeat": 54.67559042025357,
        "seed": 1610906177,
        "tilt": 0,
      }
    `);
  });
  it('what moves the pattern, when moves the colours, who moves the scale', () => {
    const a = paperFor({ title: 'Momos', hour: 8, people: 2 });
    const evening = paperFor({ title: 'Momos', hour: 19, people: 2 });
    const crowd = paperFor({ title: 'Momos', hour: 8, people: 6 });
    expect(evening.family).toBe(a.family);
    expect([evening.ground, evening.figure]).not.toEqual([a.ground, a.figure]);
    expect(crowd).toMatchObject({ family: a.family, ground: a.ground });
    expect(crowd.repeat).toBeLessThan(a.repeat);
  });
  it('asking for other paper walks through every family', () => {
    const seen = new Set(FAMILIES.map((_, turn) => paperFor({ title: 'x', hour: 9, people: 2, turn }).family));
    expect(seen.size).toBe(FAMILIES.length);
  });
  it('a pair is always two different inks', () => {
    for (let h = 0; h < 24; h++) for (const [g, f] of pairsForHour(h)) expect(g).not.toBe(f);
  });
  it.each(FAMILIES)('%s prints clean path data', (family) => {
    const sheet = printSheet(paper(family), 300, 260);
    expect(sheet.layers.length).toBeGreaterThan(0);
    for (const l of sheet.layers) {
      expect(l.d.startsWith('M')).toBe(true);
      expect(l.d).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});
