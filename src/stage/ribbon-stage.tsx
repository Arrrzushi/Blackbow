import { Canvas, Group, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { Easing, useDerivedValue, useFrameCallback, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import type { Paper } from '../engine/paper';
import { kitFor, paintSim, type Weave } from '../ribbon/paint';
import { paintBands, paintParcel, paintPrint, type Box } from '../ribbon/parcel';
import { createSim, grab, setMode, startAuto, step, TICKS, wake, type Sim, type SimEvent, type Stage } from '../ribbon/sim';
import { feel } from '../ui/feel';
import { warmUp } from '../ui/sound';
import { makeBits, paintBits, type Bit } from './bits';
import { paintPeel } from './peel';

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
  look: Look;
  /** With bare paper, how many of the two bands are on already. */
  wound?: number;
  canPull: boolean;
  canUntie: boolean;
  /** Where the tag's string starts. */
  string?: { x: number; y: number } | null;
  calm: boolean;
  /** Someone has taken hold, by finger or by button. */
  onGrab?: () => void;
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
  paintPrint(Skia, canvas, p, box.width, box.height, box.print ?? box.width / 300);
  return recorder.finishRecordingAsPicture();
}

const ease = (t: number) => {
  'worklet';
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};

export const RibbonStage = forwardRef<RibbonStageRef, Props>(function RibbonStage(props, ref) {
  const { paper, box, stage, drawHeight, look, wound = 0, canPull, canUntie, string, calm, inside, onGrab, onCommit, onSnap, onUntied, onOpened, onRefuse } = props;

  const sim = useSharedValue<Sim | null>(null);
  const frame = useSharedValue(0);
  const opening = useSharedValue(0);
  /** The camera jumps in a little when it ties. */
  const kick = useSharedValue(0);
  /** 0 while ends hang free, 1 with the bands drawn tight round the parcel. */
  const windV = useSharedValue(0);
  const windH = useSharedValue(0);
  const bits = useSharedValue<Bit[]>([]);
  const weave = useMemo<Weave>(() => ({ trim: paper.trim, ink: paper.trimInk }), [paper.trim, paper.trimInk]);
  const lastLook = useRef<Look | null>(null);

  const handlers = useRef({ onGrab, onCommit, onSnap, onUntied, onOpened, onRefuse });
  useEffect(() => {
    handlers.current = { onGrab, onCommit, onSnap, onUntied, onOpened, onRefuse };
  });

  const opened = useCallback(() => handlers.current.onOpened?.(), []);
  const unwrap = useCallback(() => {
    if (!calm) setTimeout(() => feel('paper'), 160);
    opening.set(
      withTiming(1, { duration: calm ? 1 : 1150, easing: Easing.linear }, (done) => {
        'worklet';
        if (done) scheduleOnRN(opened);
      }),
    );
  }, [calm, opened, opening]);

  const clockRef = useRef<{ setActive: (on: boolean) => void } | null>(null);
  const onEvent = useCallback(
    (event: SimEvent, tight = 0) => {
      if (event === 'tick') feel('tick', tight);
      else if (event === 'commit') {
        feel('catch');
        handlers.current.onCommit?.();
      } else if (event === 'snap') {
        feel('snap');
        kick.set(withSequence(withTiming(1, { duration: 50 }), withSpring(0, { duration: 520, dampingRatio: 0.6 })));
        bits.set(makeBits(paper, stage));
        handlers.current.onSnap?.();
      } else if (event === 'untied') {
        feel('untie');
        handlers.current.onUntied?.();
        unwrap();
      } else if (event === 'refuse') {
        feel('refuse');
        handlers.current.onRefuse?.();
      } else if (event === 'asleep') clockRef.current?.setActive(false);
    },
    [bits, kick, paper, stage, unwrap],
  );

  const clock = useFrameCallback((info) => {
    'worklet';
    const s = sim.value;
    if (!s) return;
    const events = step(s, (info.timeSincePreviousFrame ?? 16) / 1000);
    for (const e of events) scheduleOnRN(onEvent, e, s.ticks / TICKS.length);
    frame.value += 1;
  }, false);
  useEffect(() => {
    clockRef.current = clock;
  }, [clock]);

  // Build the ribbon for this stage, then move it from look to look.
  const stageKey = `${stage.width},${stage.height},${stage.knotY},${stage.reach},${stage.exits.length}`;
  /** Whose loops have slipped. Another one can go while the look stays the same. */
  const slipKey = stage.bow.slip.join('');
  const builtFor = useRef('');
  useEffect(() => {
    const before = lastLook.current;
    lastLook.current = look;
    const fresh = builtFor.current !== stageKey || before === null;
    builtFor.current = stageKey;
    const base = BASE[look];
    const on = look === 'bare' ? wound : base === 'bow' || look === 'wrapped' ? 2 : 0;
    const bands = [Math.min(1, on), Math.max(0, on - 1)];
    [windV, windH].forEach((w, i) => {
      if (fresh || calm) w.set(bands[i]);
      // Drawn in with the last pull, let out with the ends.
      else w.set(withTiming(bands[i], { duration: look === 'bare' ? 460 : bands[i] ? 210 : 320, easing: Easing.bezier(0.5, 0, 0.2, 1) }));
    });
    if (fresh || before === 'bare' || calm) {
      scheduleOnUI(() => {
        'worklet';
        const was = sim.value;
        sim.value = createSim(stage, base, { waiting: look === 'wrapped', canUntie });
        // Turning the phone does not drop a pull that is under way.
        if (was?.auto && was.mode === base) startAuto(sim.value);
        frame.value += 1;
      });
    } else {
      scheduleOnUI(() => {
        'worklet';
        const s = sim.value;
        if (!s) return;
        s.stage = stage;
        s.canUntie = canUntie;
        if (before === look) {
          if (base === 'bow') wake(s);
          return;
        }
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
  }, [look, wound, stageKey, slipKey, calm, canUntie]);

  useImperativeHandle(
    ref,
    () => ({
      pull() {
        handlers.current.onGrab?.();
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
  const startClock = useCallback(() => {
    handlers.current.onGrab?.();
    clockRef.current?.setActive(true);
  }, []);
  useEffect(() => warmUp(), []);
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
          const held = grab(s, e.x, e.y);
          grip.value = held;
          if (held) scheduleOnRN(startClock);
        })
        .onUpdate((e) => {
          'worklet';
          const s = sim.value;
          const held = grip.value;
          if (!s || !held || s.grabbed === 0) return;
          s.fingerX = e.x + held.dx;
          s.fingerY = e.y + held.dy;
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
    [grip, live, refuse, sim, startClock],
  );

  const parcel = useMemo(() => record(stage, (c) => paintParcel(Skia, c, paper, box)), [stage, paper, box]);
  const front = useMemo(() => recordPrint(paper, box, false), [paper, box]);
  const reverse = useMemo(() => recordPrint(paper, box, true), [paper, box]);

  // Changing the plan rolls the old sheet off the new one.
  const [first] = useState(parcel);
  const sheets = useSharedValue<{ top: SkPicture; old: SkPicture | null }>({ top: first, old: null });
  const peel = useSharedValue(1);
  const shown = useRef({ parcel, paper });
  useEffect(() => {
    const was = shown.current;
    if (was.parcel === parcel) return;
    shown.current = { parcel, paper };
    const swap = was.paper !== paper && !calm;
    if (swap) feel('paper');
    scheduleOnUI(() => {
      'worklet';
      sheets.value = { top: parcel, old: swap ? was.parcel : null };
      peel.value = swap ? 0 : 1;
      if (swap) peel.value = withTiming(1, { duration: 760, easing: Easing.bezier(0.6, 0, 0.25, 1) });
    });
  }, [parcel, paper, calm, peel, sheets]);

  const shift = useDerivedValue(() => {
    'worklet';
    void frame.value;
    return [{ translateY: sim.value ? sim.value.tug : 0 }];
  });

  const camera = useDerivedValue(() => {
    'worklet';
    const k = 1 + 0.03 * kick.value;
    return [{ translateX: stage.knotX * (1 - k) }, { translateY: stage.knotY * (1 - k) }, { scale: k }];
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
      const { top, old } = sheets.value;
      canvas.drawPicture(top);
      if (old && peel.value < 1) paintPeel(Skia, canvas, old, box, W, peel.value);
      const gone = !bare && s && (s.mode === 'fall' || s.mode === 'dropped') ? Math.min(1, s.t * 7) : 0;
      if (gone < 1 && windV.value > 0.01) {
        const fade = Skia.Paint();
        fade.setAlphaf(1 - gone);
        canvas.saveLayer(fade);
        paintBands(Skia, canvas, kitFor(Skia), box, stage.half * 0.74, windV.value, windH.value, weave);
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
      paintSim(Skia, canvas, kitFor(Skia), s, weave);
      if (s.mode === 'bow' && bits.value.length > 0) paintBits(Skia, canvas, bits.value, s.t, H);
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
      const kx = s.stage.knotX;
      const ky = s.stage.knotY + s.tug;
      const b = Skia.PathBuilder.Make();
      b.moveTo(string.x, string.y);
      // From a tag above it drops, from a tag beside it sags.
      if (string.x < kx) b.cubicTo(string.x - 14, string.y + (ky - string.y) * 0.46, kx - 85, ky - (ky - string.y) * 0.5, kx, ky);
      else b.cubicTo(string.x - (string.x - kx) * 0.35, string.y + 60, kx + (string.x - kx) * 0.45, ky + 110, kx, ky);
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
      const x = box.x + (inside.x - box.x) * grow;
      const y = box.y + (inside.y - box.y) * grow;
      const w = box.width + (inside.width - box.width) * grow;
      const h = box.height + (inside.height - box.height) * grow;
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
