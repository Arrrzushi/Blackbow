import { Text, type TextProps } from 'react-native';
import { color, type, type TypeName } from './theme';

interface Props extends TextProps {
  as?: TypeName;
  tone?: 'ink' | 'soft' | 'wrong' | 'white';
  center?: boolean;
}

const BALANCE = { textWrap: 'balance' } as object;
const BIG: TypeName[] = ['huge', 'title', 'head', 'tag'];

export function T({ as = 'body', tone = 'ink', center, style, ...rest }: Props) {
  const big = BIG.includes(as);
  return (
    <Text
      accessibilityRole={as === 'huge' || as === 'title' || as === 'head' ? 'header' : undefined}
      // Large type already reads at a distance, so it grows less than body text.
      maxFontSizeMultiplier={big ? 1.35 : 2}
      textBreakStrategy={big ? 'balanced' : undefined}
      {...rest}
      style={[type[as], big && BALANCE, { color: tone === 'white' ? '#FFFFFF' : color[tone] }, center && { textAlign: 'center' }, style]}
    />
  );
}
