import { useMemo, useState, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INKS, type Paper } from '../engine/paper';
import { useCalm } from '../ui/feel';
import { BottomSheet, HangingTag, useFrame } from '../ui/frame';
import { snugWidth } from '../ui/snug';
import { Tag } from '../ui/tag';
import { T } from '../ui/text';
import { type } from '../ui/theme';
import { layoutStage } from './layout';
import { RibbonStage, type Look, type RibbonStageRef } from './ribbon-stage';

interface Props {
  paper: Paper;
  look: Look;
  wound?: number;
  /** Who holds the other ends. Names show where their ribbons leave the screen. */
  friends: { id: string; name: string }[];
  showNames?: boolean;
  /** Loops that have slipped, 0 is yours. */
  gone?: number[];
  canPull?: boolean;
  canUntie?: boolean;
  /** What the gift tag says. */
  about: ReactNode;
  /** What is on the table in front of the parcel. Null while something is happening. */
  panel: ReactNode;
  /** Buttons along the top. */
  bar: ReactNode;
  /** Height the words usually need on a phone, so the ribbon never jumps when they change. */
  words?: number;
  /** A form: the paper gets less of a phone, and the tag stays on the parcel on a laptop. */
  form?: boolean;
  opening?: boolean;
  inside?: { x: number; y: number; width: number; height: number };
  tagWidth?: number;
  ref?: Ref<RibbonStageRef>;
  onGrab?: () => void;
  onCommit?: () => void;
  onSnap?: () => void;
  onUntied?: () => void;
  onOpened?: () => void;
  onRefuse?: () => void;
  /** Sheets. */
  children?: ReactNode;
}

const NOBODY: number[] = [];

/** The parcel fills the screen and the words go with it: below on a phone, on a hanging tag on a laptop. */
export function ParcelScreen(props: Props) {
  const { paper, look, wound, friends, showNames, gone = NOBODY, canPull = false, canUntie = false, about, panel, bar, words = 186, form = false, opening = false, tagWidth = 470, ref, children } = props;
  const frame = useFrame(tagWidth);
  const { width, height, fontScale, wide } = frame;
  const inset = useSafeAreaInsets();
  const calm = useCalm();
  const [tag, setTag] = useState<{ bottom: number; x: number; y: number } | null>(null);
  const [hole, setHole] = useState<{ x: number; y: number } | null>(null);

  const stageHeight = wide
    ? height
    : form
      ? Math.round(Math.max(230, Math.min(400, height * 0.42)))
      : Math.round(Math.max(400, height - (width < 380 ? words + 28 : words) * Math.min(1.5, fontScale) - inset.bottom));
  // A form grows its tag as you type. The paper should not move for that.
  const top = form ? inset.top + 70 : (tag?.bottom ?? 0) + 10;
  const { box, stage, labels } = useMemo(
    () => layoutStage({ width, height: stageHeight, top, friends: friends.length, gone, tagLeft: wide ? frame.tag.left : undefined }),
    [width, stageHeight, top, friends.length, gone, wide, frame.tag.left],
  );
  const everywhere = useMemo(() => ({ x: 0, y: 0, width, height }), [width, height]);
  const onTag = wide && !form;
  const ready = onTag ? hole !== null : tag !== null;

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {/* The colour of the paper, until the canvas has drawn its first frame. */}
      {opening ? null : <View style={[styles.under, { height: box.y + box.height + box.depth, backgroundColor: INKS[paper.ground] }]} />}
      <View style={{ height: stageHeight }} pointerEvents="box-none">
        {ready ? (
          <RibbonStage
            ref={ref}
            paper={paper}
            box={box}
            stage={stage}
            drawHeight={height}
            look={look}
            wound={wound}
            canPull={canPull}
            canUntie={canUntie}
            // While the paper is still bare there is no knot to tie it to.
            string={opening || (look === 'bare' && (wound ?? 0) < 2) ? null : onTag ? hole : tag}
            calm={calm}
            inside={props.inside ?? everywhere}
            onGrab={props.onGrab}
            onCommit={props.onCommit}
            onSnap={props.onSnap}
            onUntied={props.onUntied}
            onOpened={props.onOpened}
            onRefuse={props.onRefuse}
          />
        ) : null}
        {showNames && ready
          ? labels.map((l, i) => (
              <View key={friends[i].id} style={[styles.name, { top: l.y }, l.anchor === 'left' ? { left: l.x } : { right: width - l.x }]} pointerEvents="none">
                <T as="label" numberOfLines={1} maxFontSizeMultiplier={1.2}>
                  {friends[i].name}
                </T>
              </View>
            ))
          : null}
      </View>
      {opening || wide ? null : (
        <BottomSheet min={height - stageHeight} max={form ? height - stageHeight : height * 0.62}>
          {panel}
        </BottomSheet>
      )}
      {opening ? null : (
        <View style={[styles.bar, { top: inset.top + (wide ? 22 : 8) }, wide && { left: 22, right: 22 }]} pointerEvents="box-none">
          {bar}
        </View>
      )}
      {wide ? (
        opening ? null : (
          <HangingTag frame={frame} onHole={setHole}>
            {form ? null : <View style={{ gap: 6 }}>{about}</View>}
            {panel}
          </HangingTag>
        )
      ) : null}
      {onTag ? null : (
        <View
          style={[styles.tag, wide ? { left: 48, top: 104, maxWidth: frame.tag.left - 140 } : { top: inset.top + 62 }, { opacity: opening ? 0 : 1 }]}
          pointerEvents="none"
          onLayout={(e) => {
            const { y, height: h, x } = e.nativeEvent.layout;
            setTag((was) => (was && Math.abs(was.bottom - (y + h)) < 1 ? was : { bottom: y + h, x: x + (wide ? 22 : 13), y: y + h / 2 }));
          }}
        >
          <Tag tilt={-1.2} cut={wide ? 26 : 16} style={wide ? styles.bigTag : undefined}>
            {about}
          </Tag>
        </View>
      )}
      {children}
    </KeyboardAvoidingView>
  );
}

/** The plan's name on its tag. On a phone the tag is only as wide as the words. */
export function TagTitle({ children, faint = false }: { children: string; faint?: boolean }) {
  const { width, fontScale, wide } = useFrame();
  const snug = wide ? undefined : snugWidth(children, type.head.fontSize * Math.min(1.35, fontScale), width * 0.76 - 45);
  return (
    <T as={wide ? 'title' : 'head'} numberOfLines={wide ? 4 : 3} style={[{ maxWidth: snug }, faint && { color: '#8B8293' }]}>
      {children}
    </T>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#FFFFFF' },
  under: { position: 'absolute', left: 0, right: 0, top: 0 },
  bar: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 8, zIndex: 4 },
  tag: { position: 'absolute', left: 16, maxWidth: '76%', zIndex: 2 },
  bigTag: { paddingLeft: 46, paddingRight: 28, paddingVertical: 20 },
  name: { position: 'absolute', maxWidth: 110, paddingHorizontal: 8, paddingTop: 2, paddingBottom: 3, backgroundColor: '#FFFFFF', borderRadius: 3, zIndex: 2 },
});
