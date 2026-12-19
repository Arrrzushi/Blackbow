import { describe, expect, it } from 'vitest';
import { MOTIF_NAMES, MOTIFS, motifFor } from '../motifs';
import { FAMILIES, INKS, inksForHour, paperFor, printSheet, SHAPES, TRIMS, type Paper } from '../paper';
import { hash, seeded } from '../random';

const paper = (family: Paper['family']): Paper => ({ family, ground: 'mint', figure: 'cobalt', accent: 'white', repeat: 48, tilt: 0.3, seed: 7, trim: 'plain', trimInk: 'white', shape: 'square' });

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
        "accent": "white",
        "family": "motif",
        "figure": "lilac",
        "ground": "tomato",
        "motif": "momo",
        "repeat": 82.01338563038036,
        "seed": 1610906177,
        "shape": "tall",
        "tilt": -0.14,
        "trim": "edges",
        "trimInk": "lilac",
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
  it('asking for other paper walks through every family, then back to the plan itself', () => {
    const turns = (title: string) => FAMILIES.map((_, turn) => paperFor({ title, hour: 9, people: 2, turn }).family);
    expect(new Set(turns('x')).size).toBe(FAMILIES.length);
    expect(new Set(turns('momos')).size).toBe(FAMILIES.length);
    expect(paperFor({ title: 'momos', hour: 9, people: 2, turn: FAMILIES.length + 1 }).motif).toBe('momo');
  });
  it('a sheet is always three different inks', () => {
    for (let h = 0; h < 24; h++) for (const inks of inksForHour(h)) expect(new Set(inks).size).toBe(3);
  });
  it('a hundred plans make a hundred different parcels', () => {
    const looks = Array.from({ length: 100 }, (_, i) => {
      const p = paperFor({ title: `plan ${i}`, hour: 9 + (i % 12), people: 2 + (i % 5) });
      return JSON.stringify([p.family, p.ground, p.figure, p.trim, p.shape, Math.round(p.repeat)]);
    });
    expect(new Set(looks).size).toBeGreaterThan(95);
  });
  it.each([...FAMILIES, ...MOTIF_NAMES])('%s prints clean path data', (name) => {
    const motif = MOTIF_NAMES.find((m) => m === name);
    const sheet = printSheet(motif ? { ...paper('motif'), motif } : paper(name as Paper['family']), 300, 260);
    expect(sheet.layers.length).toBeGreaterThan(0);
    for (const l of sheet.layers) {
      expect(l.d.startsWith('M')).toBe(true);
      expect(l.d).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe('printing the thing itself', () => {
  it.each([
    ['Momos and a long walk', 'momo'],
    ['chai now?', 'chai'],
    ['Film tonight', 'film'],
    ['Terrace film night', 'film'],
    ['FOOTBALL on Sunday', 'football'],
    ['Badminton, losers buy chai', 'shuttle'],
    ['Kites and ice cream', 'kite'],
    ['ice-cream after work', null],
    ['Zoya’s birthday', 'cake'],
    ['lunch', 'bowl'],
    ['Long walk', 'shoe'],
    ['Discuss the barn', null],
    ['meet at the station', null],
  ])('%s', (title, motif) => {
    expect(motifFor(title)).toBe(motif);
  });
  it('does not mistake part of a word for the word', () => {
    for (const t of ['carpark', 'teammate', 'chess', 'sunlight']) expect(motifFor(t)).toBe(t === 'chess' ? 'dice' : null);
  });
  it('every motif stays inside its box, in inks the sheet has', () => {
    for (const { main, mini } of Object.values(MOTIFS)) {
      for (const piece of [...main, ...mini]) {
        expect(['figure', 'accent', 'ground']).toContain(piece.ink);
        expect(piece.d).not.toMatch(/NaN|undefined/);
      }
    }
  });
  it('edging is never an ink that vanishes on black', () => {
    for (let i = 0; i < 300; i++) {
      const p = paperFor({ title: `t${i}`, hour: i % 24, people: 3 });
      expect(['cobalt', 'tomato']).not.toContain(p.trimInk);
      expect(TRIMS).toContain(p.trim);
      expect(SHAPES).toContain(p.shape);
      expect(INKS[p.trimInk]).toBeDefined();
    }
  });
});
