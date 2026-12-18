import { Canvas, Group, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useFrameCallback, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { printSheet, INKS, type Paper } from '../engine/paper';
import { kitFor, paintSim } from '../ribbon/paint';
import { paintBands, paintParcel, type Box } from '../ribbon/parcel';
import { createSim, grab, setMode, startAuto, step, wake, type Sim, type SimEvent, type Stage } from '../ribbon/sim';
import { feel } from '../ui/feel';
import type { Closer } from './layout';

export type Look = 'wrapped' | 'slack' | 'held' | 'bow' | 'loosened' | 'dropped' | 'bare';

export interface RibbonStageRef {
  /** Pulls without a finger: your end before it ties, a tail of the bow after. */
  pull: () => void;
}

interface Props {
  paper: Paper;
  box: Box;
  stage: Stage;
  /** Height to draw on. Taller than the stage, so ribbons can fall past the words. */
  drawHeight: number;
  closer: Closer;
  look: Look;
  canPull: boolean;
  canUntie: boolean;
  /** Where the tag's string starts. */
  string?: { x: number; y: number } | null;
  calm: boolean;
  onCommit?: () => void;
  onSnap?: () => void;
  onUntied?: () => void;
  /** The parcel has finished opening. */
  onOpened?: () => void;
  onRefuse?: () => void;
  /** Where the white inside of the parcel grows to when it opens. */
  inside: { x: number; y: number; width: number; height: number };
}

const BASE = { wrapped: 'slack', slack: 'slack', held: 'held', bow: 'bow', loosened: 'bow', dropped: 'dropped', bare: 'dropped' } as const;

function record(stage: Stage, draw: (canvas: ReturnType<ReturnType<typeof Skia.PictureRecorder>['beginRecording']>) => void): SkPicture {
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, stage.width, stage.height));
  draw(canvas);
  return recorder.finishRecordingAsPicture();
}

/** One flat print of the paper, at parcel size, for the flaps. */
function recordPrint(paper: Paper, box: Box, reverse: boolean): SkPicture {
  const p = reverse ? { ...paper, ground: paper.figure, figure: paper.ground } : paper;
  const recorder = Skia.PictureRecorder();
  const canvas = recorder.beginRecording(Skia.XYWHRect(0, 0, box.width, box.height));
  const sheet = printSheet(p, box.width, box.height, box.width / 300);
  const paint = Skia.Paint();
  paint.setAntiAlias(true);
  paint.setColor(Skia.Color(sheet.ground));
  canvas.drawRect(Skia.XYWHRect(0, 0, box.width, box.height), paint);
  for (const layer of sheet.layers) {
    const path = Skia.Path.MakeFromSVGString(layer.d);
    if (!path) continue;
    paint.setColor(Skia.Color(INKS[layer.ink]));
    paint.setAlphaf(layer.opacity);
    canvas.drawPath(path, paint);
  }
  return recorder.finishRecordingAsPicture();
}

const ease = (t: number) => {
  'worklet';
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

export const RibbonStage = forwardRef<RibbonStageRef, Props>(function RibbonStage(props, ref) {
  const { paper, box, stage, drawHeight, closer, look, canPull, canUntie, string, calm, inside, onCommit, onSnap, onUntied, onOpened, onRefuse } = props;

  const sim = useSharedValue<Sim | null>(null);
  const frame = useSharedValue(0);
  const opening = useSharedValue(0);
  /** 0 at pulling distance, 1 moved in on the tied bow. */
  const near = useSharedValue(0);
  const lastLook = useRef<Look | null>(null);

  const handlers = useRef({ onCommit, onSnap, onUntied, onOpened, onRefuse });
  useEffect(() => {
    handlers.current = { onCommit, onSnap, onUntied, onOpened, onRefuse };
  });

  const opened = useCallback(() => handlers.current.onOpened?.(), []);
  const unwrap = useCallback(() => {
    opening.set(
      withTiming(1, { duration: calm ? 1 : 1150, easing: Easing.linear }, (done) => {
        'worklet';
        if (done) scheduleOnRN(opened);
      }),
    );
  }, [calm, opened, opening]);

  const clockRef = useRef<{ setActive: (on: boolean) => void } | null>(null);
  const onEvent = useCallback(
    (event: SimEvent) => {
      if (event === 'tick') feel('tick');
      else if (event === 'commit') {
        feel('catch');
        handlers.current.onCommit?.();
      } else if (event === 'snap') {
        feel('snap');
        near.set(withSpring(1, { duration: 620, dampingRatio: 0.82 }));
        handlers.current.onSnap?.();
      } else if (event === 'untied') {
        feel('catch');
        handlers.current.onUntied?.();
        unwrap();
      } else if (event === 'refuse') {
        feel('refuse');
        handlers.current.onRefuse?.();
      } else if (event === 'asleep') clockRef.current?.setActive(false);
    },
    [near, unwrap],
  );

  const clock = useFrameCallback((info) => {
    'worklet';
    const s = sim.value;
    if (!s) return;
    const events = step(s, (info.timeSincePreviousFrame ?? 16) / 1000);
    for (const e of events) scheduleOnRN(onEvent, e);
    frame.value += 1;
  }, false);
  useEffect(() => {
    clockRef.current = clock;
  }, [clock]);

  // Build the ribbon for this stage, then move it from look to look.
  const stageKey = `${stage.width},${stage.height},${stage.knotY},${stage.reach},${stage.exits.length}`;
  const builtFor = useRef('');
  useEffect(() => {
    const before = lastLook.current;
    lastLook.current = look;
    const fresh = builtFor.current !== stageKey || before === null;
    builtFor.current = stageKey;
    const base = BASE[look];
    const close = base !== 'slack' && base !== 'held' ? true : look === 'wrapped';
    if (fresh || calm) near.set(close ? 1 : 0);
    else if (!close) near.set(withSpring(0, { duration: 620, dampingRatio: 0.95 }));
    if (fresh || (calm && before !== look)) {
      scheduleOnUI(() => {
        'worklet';
        sim.value = createSim(stage, base, { waiting: look === 'wrapped', canUntie });
        frame.value += 1;
      });
    } else {
      scheduleOnUI(() => {
        'worklet';
        const s = sim.value;
        if (!s) return;
        s.stage = stage;
        s.canUntie = canUntie;
        if (before === look) return;
        if (look === 'wrapped') s.waiting = true;
        else if (before === 'wrapped') {
          s.waiting = false;
          s.unfurl = 0;
          setMode(s, 'slack');
        } else if (base === 'bow') {
          if (s.mode !== 'bow') setMode(s, 'gather');
          else wake(s);
        } else if (s.mode !== base) setMode(s, base);
        else wake(s);
      });
    }
    if (look !== 'bare') clockRef.current?.setActive(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stage is identified by stageKey
  }, [look, stageKey, calm, canUntie]);

  useImperativeHandle(
    ref,
    () => ({
      pull() {
        if (calm) {
          if (look === 'slack') onEvent('commit');
          else onEvent('untied');
          return;
        }
        scheduleOnUI(() => {
          'worklet';
          if (sim.value) startAuto(sim.value);
        });
        clockRef.current?.setActive(true);
      },
    }),
    [calm, look, onEvent, sim],
  );

  const grip = useSharedValue<{ dx: number; dy: number } | null>(null);
  const mid = stage.width / 2;
  const startClock = useCallback(() => clockRef.current?.setActive(true), []);
  const refuse = useCallback(() => onEvent('refuse'), [onEvent]);
  const live = (look === 'slack' && canPull) || look === 'bow' || look === 'loosened';
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(live)
        .minDistance(0)
        .onBegin((e) => {
          'worklet';
          const s = sim.value;
          if (!s) return;
          const k = 1 + (closer.scale - 1) * near.value;
          const x = (e.x - mid) / k + mid;
          const y = (e.y - closer.dy * near.value) / k;
          const held = grab(s, x, y);
          grip.value = held;
          if (held) scheduleOnRN(startClock);
        })
        .onUpdate((e) => {
          'worklet';
          const s = sim.value;
          const held = grip.value;
          if (!s || !held || s.grabbed === 0) return;
          const k = 1 + (closer.scale - 1) * near.value;
          s.fingerX = (e.x - mid) / k + mid + held.dx;
          s.fingerY = (e.y - closer.dy * near.value) / k + held.dy;
        })
        .onFinalize(() => {
          'worklet';
          const s = sim.value;
          if (!s) return;
          if (s.mode === 'bow' && s.grabbed !== 0 && !s.canUntie) {
            const far = Math.hypot(s.fingerX - s.stage.knotX, s.fingerY - s.stage.knotY);
            if (far > s.bow.size * s.bow.tail + 40) scheduleOnRN(refuse);
          }
          s.grabbed = 0;
        }),
    [closer, grip, live, mid, near, refuse, sim, startClock],
  );

  const parcel = useMemo(() => record(stage, (c) => paintParcel(Skia, c, paper, box)), [stage, paper, box]);
  const bands = useMemo(() => record(stage, (c) => paintBands(Skia, c, kitFor(Skia), box, stage.half * 0.62, 1, 1)), [stage, box]);
  const front = useMemo(() => recordPrint(paper, box, false), [paper, box]);
  const reverse = useMemo(() => recordPrint(paper, box, true), [paper, box]);

  const shift = useDerivedValue(() => {
    'worklet';
    void frame.value;
    return [{ translateY: sim.value ? sim.value.tug : 0 }];
  });

  const camera = useDerivedValue(() => {
    'worklet';
    const n = near.value;
    const k = 1 + (closer.scale - 1) * n;
    return [{ translateX: mid - mid * k }, { translateY: closer.dy * n }, { scale: k }];
  });

  const bare = look === 'bare';
  const W = stage.width;
  const H = drawHeight;
  // Group opacity does not reach inside a picture, so the parcel and its bands
  // are composed here.
  const wrapped = useDerivedValue(() => {
    'worklet';
    void frame.value;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording({ x: 0, y: 0, width: W, height: H });
    const s = sim.value;
    if (opening.value <= 0.1) {
      canvas.drawPicture(parcel);
      const gone = s && (s.mode === 'fall' || s.mode === 'dropped') ? Math.min(1, s.t * 7) : 0;
      if (!bare && gone < 1) {
        const fade = Skia.Paint();
        fade.setAlphaf(1 - gone);
        canvas.saveLayer(fade);
        canvas.drawPicture(bands);
        canvas.restore();
      }
    }
    return recorder.finishRecordingAsPicture();
  });
  const ribbon = useDerivedValue(() => {
    'worklet';
    void frame.value;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording({ x: 0, y: 0, width: W, height: H });
    const s = sim.value;
    if (s) {
      paintSim(Skia, canvas, kitFor(Skia), s);
    }
    return recorder.finishRecordingAsPicture();
  });

  // The tag stays put while the parcel moves, so its string is drawn between them.
  const thread = useDerivedValue(() => {
    'worklet';
    void frame.value;
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording({ x: 0, y: 0, width: W, height: H });
    const s = sim.value;
    if (string && s && s.mode !== 'fall') {
      const n = near.value;
      const k = 1 + (closer.scale - 1) * n;
      const ky = (s.stage.knotY + s.tug) * k + closer.dy * n;
      const b = Skia.PathBuilder.Make();
      b.moveTo(string.x, string.y);
      b.cubicTo(string.x - 14, string.y + (ky - string.y) * 0.46, mid - 85, ky - (ky - string.y) * 0.5, mid, ky);
      const p = Skia.Paint();
      p.setAntiAlias(true);
      p.setStyle(1);
      p.setStrokeWidth(2);
      p.setColor(Skia.Color('#000000'));
      canvas.drawPath(b.detach(), p);
    }
    return recorder.finishRecordingAsPicture();
  });

  const flaps = useDerivedValue(() => {
    'worklet';
    const recorder = Skia.PictureRecorder();
    const canvas = recorder.beginRecording({ x: 0, y: 0, width: W, height: H });
    const p = opening.value;
    if (p > 0.1) {
      const t = (p - 0.1) / 0.9;
      const grow = ease((t - 0.3) / 0.7);
      const k = 1 + (closer.scale - 1) * near.value;
      const fromX = (box.x - mid) * k + mid;
      const fromY = box.y * k + closer.dy * near.value;
      const x = fromX + (inside.x - fromX) * grow;
      const y = fromY + (inside.y - fromY) * grow;
      const w = box.width * k + (inside.width - box.width * k) * grow;
      const h = box.height * k + (inside.height - box.height * k) * grow;
      const white = Skia.Paint();
      white.setColor(Skia.Color('#FFFFFF'));
      canvas.drawRect({ x, y, width: w, height: h }, white);
      // A little shade inside the box, gone by the time it is a page.
      const rim = Skia.Paint();
      rim.setStyle(1);
      rim.setStrokeWidth(26);
      rim.setColor(Skia.Color('#2A0A3C'));
      rim.setAlphaf(0.3 * (1 - grow));
      rim.setMaskFilter(Skia.MaskFilter.MakeBlur(0, 12, true));
      canvas.save();
      canvas.clipRect({ x, y, width: w, height: h }, 1, true);
      canvas.drawRect({ x, y, width: w, height: h }, rim);
      canvas.restore();
      const shade = Skia.Paint();
      const sx = w / box.width;
      const sy = h / box.height;
      // Four flaps: top, bottom, left, right. Each hinges on its own edge.
      for (let i = 3; i >= 0; i--) {
        const turn = ease((t - (i < 2 ? 0 : 0.1)) / 0.62) * Math.PI;
        const c = Math.cos(turn);
        const lift = 1 + 0.16 * Math.sin(turn);
        canvas.save();
        if (i < 2) {
          const edge = i === 0 ? y : y + h;
          canvas.translate(x + w / 2, edge);
          canvas.scale(lift, c * lift);
          canvas.translate(-(x + w / 2), -edge);
        } else {
          const edge = i === 2 ? x : x + w;
          canvas.translate(edge, y + h / 2);
          canvas.scale(c * lift, lift);
          canvas.translate(-edge, -(y + h / 2));
        }
        const b = Skia.PathBuilder.Make();
        b.moveTo(x + w / 2, y + h / 2);
        if (i === 0) b.lineTo(x, y).lineTo(x + w, y);
        else if (i === 1) b.lineTo(x, y + h).lineTo(x + w, y + h);
        else if (i === 2) b.lineTo(x, y).lineTo(x, y + h);
        else b.lineTo(x + w, y).lineTo(x + w, y + h);
        b.close();
        const tri = b.detach();
        canvas.clipPath(tri, 1, true);
        canvas.save();
        canvas.translate(x, y);
        canvas.scale(sx, sy);
        canvas.drawPicture(c > 0 ? front : reverse);
        canvas.restore();
        shade.setColor(Skia.Color('#2A0A3C'));
        shade.setAlphaf(0.34 * Math.sin(turn));
        canvas.drawPath(tri, shade);
        canvas.restore();
      }
    }
    return recorder.finishRecordingAsPicture();
  });

  return (
    <View style={styles.over} pointerEvents="box-none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ height: drawHeight }} pointerEvents="none">
        <Canvas style={styles.canvas} colorSpace="srgb">
          <Group transform={camera}>
            <Group transform={shift}>
              <Picture picture={wrapped} />
            </Group>
          </Group>
          <Picture picture={thread} />
          <Picture picture={flaps} />
          {bare ? null : (
            <Group transform={camera}>
              <Picture picture={ribbon} />
            </Group>
          )}
        </Canvas>
      </View>
      <GestureDetector gesture={pan}>
        <View style={[styles.touch, { height: stage.height }]} />
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  over: { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 1 },
  canvas: { flex: 1 },
  // Lets the browser hand every drag to the ribbon instead of scrolling.
  touch: { position: 'absolute', left: 0, right: 0, top: 0, userSelect: 'none', touchAction: 'none' } as object,
});
