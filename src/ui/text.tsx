import { Text, useWindowDimensions, type TextProps } from 'react-native';
import { color, type, WIDE, wideType, type TypeName } from './theme';

interface Props extends TextProps {
  as?: TypeName;
  tone?: 'ink' | 'soft' | 'wrong' | 'white';
  center?: boolean;
}

const BALANCE = { textWrap: 'balance' } as object;
const BIG: TypeName[] = ['hero', 'huge', 'title', 'head', 'tag'];

/** A line limit clips at the line box and the swashes hang below it. Any more room than this and the hidden line peeks in. */
const hang = (size: number) => {
  const room = Math.round(size * 0.11);
  return { paddingBottom: room, marginBottom: -room };
};

export function T({ as = 'body', tone = 'ink', center, style, ...rest }: Props) {
  const big = BIG.includes(as);
  const wide = useWindowDimensions().width >= WIDE;
  const size = (wide && wideType[as]?.fontSize) || type[as].fontSize;
  return (
    <Text
      accessibilityRole={as === 'hero' || as === 'huge' || as === 'title' || as === 'head' ? 'header' : undefined}
      // Large type already reads at a distance, so it grows less than body text.
      maxFontSizeMultiplier={big ? 1.35 : 2}
      textBreakStrategy={big ? 'balanced' : undefined}
      {...rest}
      style={[type[as], wide && wideType[as], big && BALANCE, big && rest.numberOfLines ? hang(size) : null, { color: tone === 'white' ? '#FFFFFF' : color[tone] }, center && { textAlign: 'center' }, style]}
    />
  );
}
