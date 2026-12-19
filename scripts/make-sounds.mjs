/**
 * Makes every sound in the app from scratch: satin is filtered noise, the bow is
 * a soft thump with three struck notes on top. Run with `npm run sounds` after a
 * change. The output is the same every time.
 */
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 22050;
const out = new URL('../assets/sounds/', import.meta.url);
mkdirSync(out, { recursive: true });

function noise(seed) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return (s / 2 ** 31) - 1;
  };
}

/** A band of noise whose centre can slide. */
function band(seed, centre, width) {
  const rnd = noise(seed);
  let low = 0;
  let mid = 0;
  return (t) => {
    const f = 2 * Math.sin((Math.PI * Math.min(centre(t), RATE / 6.5)) / RATE);
    low += f * mid;
    const high = rnd() - low - width * mid;
    mid += f * high;
    return mid;
  };
}

const struck = (hz, start, long, t) => {
  const u = t - start;
  if (u < 0) return 0;
  const hit = Math.min(1, u / 0.004);
  // A small wooden bar: the note, and a quick bright partial that dies first.
  return hit * (Math.sin(2 * Math.PI * hz * u) * Math.exp(-u / long) + 0.28 * Math.sin(2 * Math.PI * hz * 3.93 * u) * Math.exp(-u / (long * 0.22)));
};

function write(name, seconds, level, at) {
  const n = Math.round(RATE * seconds);
  const wave = Float64Array.from({ length: n }, (_, i) => at(i / RATE));
  const top = wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const file = Buffer.alloc(44 + n * 2);
  file.write('RIFF', 0);
  file.writeUInt32LE(36 + n * 2, 4);
  file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(RATE, 24);
  file.writeUInt32LE(RATE * 2, 28);
  file.writeUInt16LE(2, 32);
  file.writeUInt16LE(16, 34);
  file.write('data', 36);
  file.writeUInt32LE(n * 2, 40);
  wave.forEach((v, i) => {
    // The last few milliseconds fade, so nothing ends on a click.
    const end = Math.min(1, (n - i) / (RATE * 0.012));
    file.writeInt16LE(Math.round((v / top) * level * end * 32000), 44 + i * 2);
  });
  writeFileSync(new URL(`${name}.wav`, out), file);
}

// Satin creaking, a little higher each time the ribbon gets tighter.
[900, 1350, 2000].forEach((hz, i) => {
  const cloth = band(7 + i, () => hz, 0.35);
  write(`tick-${i + 1}`, 0.05, 0.22 + i * 0.05, (t) => cloth(t) * Math.min(1, t / 0.003) * Math.exp(-t / 0.012));
});

{
  const cloth = band(21, (t) => 1800 - t * 6000, 0.6);
  write('catch', 0.2, 0.5, (t) => cloth(t) * 0.7 * Math.exp(-t / 0.03) + 1.1 * Math.sin(2 * Math.PI * (150 - t * 160) * t) * Math.exp(-t / 0.05));
}
{
  // The ribbons run together, the knot lands, and it is on.
  const rush = band(33, (t) => 700 + t * 9000, 0.5);
  const cloth = band(34, () => 2600, 0.8);
  const land = 0.0;
  write('tie', 1.7, 0.72, (t) => {
    const u = t - land;
    return (
      rush(t) * 0.5 * Math.exp(-t / 0.05) +
      cloth(t) * 0.7 * Math.exp(-u / 0.022) +
      1.2 * Math.sin(2 * Math.PI * (118 - u * 90) * u) * Math.exp(-u / 0.075) +
      0.42 * struck(587.33, 0.03, 0.42, t) +
      0.4 * struck(739.99, 0.1, 0.46, t) +
      0.44 * struck(1174.66, 0.17, 0.6, t)
    );
  });
}
{
  const cloth = band(45, (t) => 3400 * Math.exp(-t * 4) + 260, 0.5);
  write('untie', 0.6, 0.42, (t) => cloth(t) * Math.min(1, t / 0.05) * Math.exp(-t / 0.16));
}
{
  const rnd = noise(57);
  const sheet = band(58, (t) => 2200 + 900 * Math.sin(t * 17), 0.7);
  let crackle = 0;
  write('paper', 0.7, 0.3, (t) => {
    // Crisp paper is a hiss with sparks in it.
    if (rnd() > 0.9965) crackle = 1;
    crackle *= 0.986;
    return sheet(t) * (0.35 + crackle) * Math.sin(Math.min(1, t / 0.7) * Math.PI);
  });
}
write('refuse', 0.34, 0.4, (t) => [0, 0.13].reduce((s, at) => (t < at ? s : s + Math.sin(2 * Math.PI * (130 - (t - at) * 120) * (t - at)) * Math.exp(-(t - at) / 0.045)), 0));
