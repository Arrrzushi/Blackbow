import { Canvas, Group, Picture, Skia, type SkPicture } from '@shopify/react-native-skia';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import type { Paper } from '../engine/paper';
import { BOW, poseKnot } from '../ribbon/bow';
import { kitFor, paintMesh } from '../ribbon/paint';
import { paintBands, paintParcel, type Box } from '../ribbon/parcel';
import { skin } from '../ribbon/strip';

interface Props {
  paper: Paper;
  width: number;
  height: number;
  /** Bands wound on so far: 0, 1 or 2. The third step ties the knot. */
  wound: number;
  calm: boolean;
}

/**
 * The parcel while it is being wrapped. New paper is drawn across the old from
 * one corner, and the ribbon goes round once for each finished step, so the
 * parcel itself shows how far along you are.
 */
export function WrapParcel({ paper, width, height, wound, calm }: Props) {
  const box = useMemo<Box>(() => {
    const h = Math.min(height - 44, width * 0.5);
    const w = h / 0.84;
    const depth = w * 0.11;
    return { x: (width - w) / 2, y: 10, width: w, height: h - depth, depth };
  }, [width, height]);
  const picture = useMemo(() => {
    const r = Skia.PictureRecorder();
    paintParcel(Skia, r.beginRecording(Skia.XYWHRect(0, 0, width, height)), paper, box);
    return r.finishRecordingAsPicture();
  }, [paper, box, width, height]);

  const [under, setUnder] = useState<SkPicture>(picture);
  const shown = useRef(picture);
  const wipe = useSharedValue(1);
  const v = useSharedValue(wound > 0 ? 1 : 0);
  const h = useSharedValue(wound > 1 ? 1 : 0);
  const knot = useSharedValue(wound > 2 ? 1 : 0);

  useEffect(() => {
    if (shown.current === picture) return;
    setUnder(shown.current);
    shown.current = picture;
    wipe.set(calm ? 1 : 0);
    if (!calm) wipe.set(withTiming(1, { duration: 420, easing: Easing.bezier(0.77, 0, 0.175, 1) }));
  }, [picture, calm, wipe]);

  useEffect(() => {
    const go = (on: boolean) => withTiming(on ? 1 : 0, { duration: calm ? 1 : 460, easing: Easing.bezier(0.77, 0, 0.175, 1) });
    v.set(go(wound > 0));
    h.set(go(wound > 1));
    knot.set(go(wound > 2));
  }, [wound, calm, v, h, knot]);

  const clip = useDerivedValue(() => {
    'worklet';
    const reach = (box.width + box.height + 120) * wipe.value;
    const b = Skia.PathBuilder.Make();
    const x = box.x - 40;
    const y = box.y - 20;
    b.moveTo(x, y).lineTo(x + reach * 1.2, y).lineTo(x, y + reach * 1.2).close();
    return b.detach();
  });
  // The fold line of the paper being pulled across.
  const fold = useDerivedValue(() => {
    'worklet';
    return wipe.value > 0.02 && wipe.value < 0.98 ? 0.55 : 0;
  });
  const ribbon = useDerivedValue(() => {
    'worklet';
    const r = Skia.PictureRecorder();
    const c = r.beginRecording({ x: 0, y: 0, width, height });
    const kit = kitFor(Skia);
    const half = box.width * 0.058;
    paintBands(Skia, c, kit, box, half, v.value, h.value);
    if (knot.value > 0.02) {
      const shape = { ...BOW, half: half * 1.15 * knot.value };
      paintMesh(Skia, c, kit, skin(poseKnot(shape, box.x + box.width / 2, box.y + box.height / 2, 1), { from: 0, to: 8, cols: 6, smooth: 2, cup: 0.3, notch: 0, pleats: 1, light: 1 }));
    }
    return r.finishRecordingAsPicture();
  });
  const foldPicture = useDerivedValue(() => {
    'worklet';
    const r = Skia.PictureRecorder();
    const c = r.beginRecording({ x: 0, y: 0, width, height });
    if (fold.value > 0) {
      const reach = (box.width + box.height + 120) * wipe.value * 1.2;
      const p = Skia.Paint();
      p.setAntiAlias(true);
      p.setStyle(1);
      p.setStrokeWidth(9);
      p.setColor(Skia.Color('#FFFFFF'));
      c.clipRect({ x: box.x, y: box.y, width: box.width, height: box.height + box.depth }, 1, true);
      c.drawLine(box.x - 40 + reach, box.y - 20, box.x - 40, box.y - 20 + reach, p);
    }
    return r.finishRecordingAsPicture();
  });

  return (
    <Canvas colorSpace="srgb" style={{ width, height }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Picture picture={under} />
      <Group clip={clip}>
        <Picture picture={picture} />
      </Group>
      <Picture picture={foldPicture} />
      <Picture picture={ribbon} />
    </Canvas>
  );
}
