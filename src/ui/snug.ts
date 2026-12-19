/** Advance widths of Sansita Swashed Bold, space to tilde, in hundredths of the type size. */
const WIDTHS = [
  17, 32, 43, 57, 58, 98, 74, 21, 38, 38, 41, 57, 24, 35, 26, 32, 58, 54, 56, 56, 56, 56, 57, 54, 56, 57, 27, 28, 57, 57, 57, 48, 79, 76, 80, 58, 85, 72, 69, 61, 86, 51, 51, 78,
  57, 104, 89, 71, 79, 69, 82, 56, 65, 91, 59, 94, 78, 56, 62, 38, 31, 38, 48, 50, 27, 58, 56, 47, 58, 50, 33, 54, 59, 30, 29, 53, 29, 88, 59, 56, 57, 57, 47, 48, 32, 59, 52, 82,
  50, 49, 44, 37, 28, 38, 57,
];

const widthOf = (word: string, size: number) => [...word].reduce((sum, c) => sum + (WIDTHS[c.charCodeAt(0) - 32] ?? 80), 0) * (size / 100);

function linesAt(words: number[], space: number, max: number): number {
  let lines = 1;
  let x = 0;
  for (const w of words) {
    if (x > 0 && x + space + w > max) {
      lines++;
      x = w;
    } else x += (x > 0 ? space : 0) + w;
  }
  return lines;
}

/**
 * The narrowest a title can be without taking one more line than it has to. Text
 * that wraps keeps its full width otherwise, and a gift tag ends up half empty.
 */
export function snugWidth(text: string, size: number, max: number): number {
  const words = text.split(/\s+/).filter(Boolean).map((w) => widthOf(w, size));
  // A little over, since letters kern and phones round.
  const roomy = (w: number) => Math.min(max, Math.ceil(w * 1.04) + 4);
  if (words.length === 0 || Math.max(...words) * 1.04 + 4 > max) return max;
  const space = (WIDTHS[0] * size) / 100;
  const inner = (max - 4) / 1.04;
  const fewest = linesAt(words, space, inner);
  let low = Math.max(...words);
  let high = inner;
  while (high - low > 1) {
    const mid = (low + high) / 2;
    if (linesAt(words, space, mid) <= fewest) high = mid;
    else low = mid;
  }
  return roomy(high);
}
