import { useMemo } from 'react';
import { Image } from 'react-native';
import { emptyTrail } from '../ribbon/trail';
import { trailImage } from '../stage/pictures';

/** A ribbon lying through some points, as a still picture. */
export function Trail({ points, width, height, half }: { points: [number, number][]; width: number; height: number; half: number }) {
  const uri = useMemo(() => trailImage(points, width, height, half), [points, width, height, half]);
  return <Image source={{ uri }} style={{ width, height }} accessible={false} />;
}

/** The ribbon with nothing to tie. It lies on every screen that came up empty. */
export function LooseEnd({ width, height, wide }: { width: number; height: number; wide: boolean }) {
  const points = useMemo(() => emptyTrail(width, height, wide), [width, height, wide]);
  return <Trail points={points} width={width} height={height} half={wide ? 26 : 18} />;
}
