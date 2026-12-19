export interface Patch {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Which kept plan it is, or null for plain cloth waiting for one. */
  index: number | null;
}

/**
 * A quilt fills its rows edge to edge. Columns share the width unevenly, the
 * split moves from row to row, and plain squares finish the last row. A short
 * quilt stretches towards the bottom of the room it is given.
 */
export function layoutQuilt(count: number, width: number, wide: boolean, room = 0): { patches: Patch[]; height: number } {
  if (count === 0) return { patches: [], height: 0 };
  const rows: number[] = [];
  if (wide) {
    const across = width >= 1700 ? 5 : width >= 1200 ? 4 : 3;
    // Three make one generous row. More than that settle into a pattern.
    for (let left = Math.max(count, 3); left > 0; ) {
      const take = left <= across ? left : rows.length % 2 === 0 ? across - 1 : across;
      rows.push(take);
      left -= take;
    }
  } else for (let left = count; left > 0; ) {
    const take = rows.length % 2 === 0 && (left === 1 || rows.length > 0 || count % 2 === 1) ? 1 : 2;
    rows.push(take);
    left -= take;
  }
  const tall = (n: number) => (wide ? Math.max(300, Math.min(430, (width / n) * 0.86)) : n === 1 ? width * 0.72 : (width / 2) * 1.16);
  const stretch = Math.max(1, Math.min(wide ? 1.6 : 1.3, room / rows.reduce((a, n) => a + tall(n), 0)));
  const patches: Patch[] = [];
  let y = 0;
  let i = 0;
  rows.forEach((n, r) => {
    const height = Math.round(tall(n) * stretch);
    const weights = Array.from({ length: n }, (_, c) => (n === 1 ? 1 : (c + r) % 2 === 0 ? 1.12 : 0.92));
    const total = weights.reduce((a, b) => a + b, 0);
    let x = 0;
    weights.forEach((w, c) => {
      const right = c === n - 1 ? width : Math.round(x + (w / total) * width);
      patches.push({ x, y, width: right - x, height, index: i < count ? i : null });
      x = right;
      i++;
    });
    y += height;
  });
  return { patches, height: y };
}
