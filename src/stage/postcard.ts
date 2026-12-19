import { Skia, useTypeface, type SkCanvas, type SkFont, type SkTypeface } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { formatDay } from '../engine/time';
import type { Plan } from '../engine/types';
import { BOW } from '../ribbon/bow';
import { kitFor, paintStillBow } from '../ribbon/paint';
import { paintBands, paintParcel } from '../ribbon/parcel';
import { hash } from '../engine/random';
import { paintTo, paperOf, tiedBy, weaveOf } from './pictures';

const W = 1080;
const H = 1350;

export interface Faces {
  display: SkTypeface;
  text: SkTypeface;
}

/** The two faces the postcard is set in. Null until they have loaded. */
export function useFaces(): Faces | null {
  const display = useTypeface(require('../../assets/fonts/SansitaSwashed_700Bold.ttf'));
  const text = useTypeface(require('../../assets/fonts/AtkinsonHyperlegibleNext_600SemiBold.ttf'));
  return display && text ? { display, text } : null;
}

const widthOf = (font: SkFont, words: string) => font.getGlyphWidths(font.getGlyphIDs(words)).reduce((a, b) => a + b, 0);
/** Names in a script the typeface does not have would come out as boxes, so they are left off. */
const canSet = (font: SkFont, words: string) => words.length > 0 && font.getGlyphIDs(words).every((g) => g !== 0);

function wrapLines(font: SkFont, words: string, room: number): string[] {
  const lines: string[] = [];
  for (const word of words.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last !== undefined && widthOf(font, `${last} ${word}`) <= room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

function cut(font: SkFont, words: string, room: number): string {
  if (widthOf(font, words) <= room) return words;
  let out = words;
  while (out.length > 1 && widthOf(font, `${out}…`) > room) out = out.slice(0, -1).trimEnd();
  return `${out}…`;
}

function draw(canvas: SkCanvas, plan: Plan, faces: Faces, names: string, day: string) {
  const paper = paperOf(plan);
  const weave = weaveOf(paper);
  const kit = kitFor(Skia);
  const knot = { x: W / 2, y: 520 };
  const box = { x: -20, y: -20, width: W + 40, height: H + 40, depth: 0, knot, print: 3.1 };
  paintParcel(Skia, canvas, paper, box, { shadow: false });
  paintBands(Skia, canvas, kit, box, 62, 1, 1, weave);
  paintStillBow(Skia, canvas, kit, tiedBy(hash(plan.id), { ...BOW, size: 372, half: 98, loops: plan.people.length }), knot.x, knot.y, weave);

  const ink = Skia.Paint();
  ink.setAntiAlias(true);
  const black = Skia.Color('#000000');
  const soft = Skia.Color('#5C5662');
  const room = W - 96 * 2 - 130;
  let size = 92;
  let title = Skia.Font(faces.display, size);
  let lines = canSet(title, plan.title) ? wrapLines(title, plan.title, room) : ['It’s on'];
  while ((lines.length > 2 || lines.some((l) => widthOf(title, l) > room)) && size > 44) {
    size -= 6;
    title = Skia.Font(faces.display, size);
    lines = wrapLines(title, lines.join(' '), room);
  }
  lines = lines.slice(0, 3).map((l) => cut(title, l, room));
  const small = Skia.Font(faces.text, 38);
  const who = canSet(small, names) ? wrapLines(small, names, room).slice(0, 2).map((l) => cut(small, l, room)) : [];
  const tall = 56 + lines.length * size * 1.06 + 64 + who.length * 50 + 44;
  const x = 72;
  const y = H - 72 - tall;
  const w = W - x * 2;
  const c = 54;

  canvas.save();
  canvas.rotate(-1.1, W / 2, y + tall / 2);
  const b = Skia.PathBuilder.Make();
  b.moveTo(x + c, y).lineTo(x + w, y).lineTo(x + w, y + tall).lineTo(x + c, y + tall).lineTo(x, y + tall - c).lineTo(x, y + c).close();
  const tag = b.detach();
  const shade = Skia.Paint();
  shade.setColor(Skia.Color('rgba(30, 5, 45, 0.34)'));
  shade.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 12, true));
  canvas.save();
  canvas.translate(4, 12);
  canvas.drawPath(tag, shade);
  canvas.restore();
  ink.setColor(Skia.Color('#FFFFFF'));
  canvas.drawPath(tag, ink);
  ink.setColor(black);
  canvas.drawCircle(x + 50, y + tall / 2, 13, ink);

  const left = x + 104;
  let base = y + 48 + size * 0.82;
  for (const line of lines) {
    canvas.drawText(line, left, base, ink, title);
    base += size * 1.06;
  }
  base += 64 - size * 0.82 + 6;
  canvas.drawText(cut(small, `It’s on, ${day}`, room), left, base, ink, small);
  ink.setColor(soft);
  for (const line of who) {
    base += 50;
    canvas.drawText(line, left, base, ink, small);
  }
  canvas.restore();
}

export type Sent = 'sent' | 'saved' | 'cancelled' | 'failed';

/**
 * Draws the tied parcel with its tag and hands it to the share sheet. The
 * picture says what, which day and who. It leaves out where and what time,
 * because pictures travel further than plans should.
 */
export async function sendPostcard(plan: Plan, faces: Faces, names: string): Promise<Sent> {
  try {
    // A date, since "tomorrow" is wrong by the time someone scrolls back to it.
    const day = formatDay(plan.startsAt, plan.tz, plan.startsAt - 9e8);
    const png = paintTo(W, H, 1, (c) => draw(c, plan, faces, names, day));
    if (!png) return 'failed';
    const name = 'black-bow.png';
    if (Platform.OS === 'web') {
      const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
      const file = new globalThis.File([bytes], name, { type: 'image/png' });
      const nav = globalThis.navigator;
      if (nav.canShare?.({ files: [file] }) && 'ontouchstart' in globalThis) {
        await nav.share({ files: [file] });
        return 'sent';
      }
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return 'saved';
    }
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    file.write(Uint8Array.from(atob(png), (c) => c.charCodeAt(0)));
    if (!(await Sharing.isAvailableAsync())) return 'failed';
    await Sharing.shareAsync(file.uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: plan.title });
    return 'sent';
  } catch (e) {
    return e instanceof Error && e.name === 'AbortError' ? 'cancelled' : 'failed';
  }
}
