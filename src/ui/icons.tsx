import Svg, { Path } from 'react-native-svg';

/** One hand: a 2 point round pen on a 24 point square, corners always a little soft. */
const PATHS = {
  back: ['M14.5 5.2C12 7.6 9.8 9.7 7.6 12c2.2 2.3 4.4 4.4 6.9 6.8'],
  close: ['M6 6.2c4 4 7.8 7.8 12 11.8', 'M18 6.2C14 10.2 10.2 14 6 18'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5.5 12h13'],
  check: ['M5 12.8c1.7 1.6 3 3 4.5 4.9C12.2 13 15.2 9.4 19.2 6.2'],
  more: ['M5.5 12h.01', 'M12 12h.01', 'M18.5 12h.01'],
  gear: ['M4 7.5h8.5', 'M17.5 7.5H20', 'M15 5.2v4.6', 'M4 16.5h2.5', 'M11.5 16.5H20', 'M9 14.2v4.6'],
  pile: ['M4.5 9.5c5-.4 10-.4 15 0 .3 3.5.3 6.7 0 10-5 .4-10 .4-15 0-.3-3.3-.3-6.5 0-10Z', 'M12 9.4v10.3', 'M12 9.2C10.5 6 8.5 4.3 6.6 5.2c-1.5 1.5.5 3.7 5.4 4Zm0 0c1.5-3.2 3.5-4.9 5.4-4 1.5 1.5-.5 3.7-5.4 4Z'],
  bow: ['M10.3 11C8 7.8 5.2 6.3 3.2 7.2c-.8 2.4-.8 5.2 0 7.6 2 .9 4.8-.6 7.1-3.8Z', 'M13.7 11c2.3-3.2 5.1-4.7 7.1-3.8.8 2.4.8 5.2 0 7.6-2 .9-4.8-.6-7.1-3.8Z', 'M11 13.3 8.6 19.5', 'M13 13.3l2.4 6.2'],
  people: ['M9 11.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z', 'M3 19.2c.5-3.2 2.8-5 6-5s5.5 1.8 6 5', 'M15.8 5.2a3.1 3.1 0 0 1 0 5.8', 'M17.3 14.5c2 .6 3.3 2.2 3.7 4.7'],
  pencil: ['M5 19l.8-4L15.6 5.2c1.2-1 4 1.6 3 2.9L8.9 18 5 19Z', 'M13.6 7.3l3 3'],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24, color = '#000000' }: { name: IconName; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {PATHS[name].map((d) => (
        <Path key={d} d={d} fill="none" stroke={color} strokeWidth={name === 'more' ? 3.4 : 2} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </Svg>
  );
}
