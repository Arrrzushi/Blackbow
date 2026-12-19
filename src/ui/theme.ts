/** Words are black on white. All the colour belongs to the wrapping paper. */
export const color = {
  table: '#FFFFFF',
  ink: '#000000',
  soft: '#5C5662',
  line: '#DDD6E3',
  hush: '#F5F2F8',
  focus: '#1E3FE0',
  wrong: '#B3200A',
} as const;

export const font = {
  display: 'SansitaSwashed_700Bold',
  tag: 'SansitaSwashed_600SemiBold',
  text: 'AtkinsonHyperlegibleNext_400Regular',
  strong: 'AtkinsonHyperlegibleNext_600SemiBold',
} as const;

export const type = {
  hero: { fontFamily: font.display, fontSize: 40, lineHeight: 43, letterSpacing: -0.5 },
  huge: { fontFamily: font.display, fontSize: 52, lineHeight: 56, letterSpacing: -0.5 },
  title: { fontFamily: font.display, fontSize: 36, lineHeight: 40, letterSpacing: -0.3 },
  head: { fontFamily: font.display, fontSize: 27, lineHeight: 32 },
  tag: { fontFamily: font.tag, fontSize: 21, lineHeight: 25 },
  body: { fontFamily: font.text, fontSize: 17, lineHeight: 24 },
  strong: { fontFamily: font.strong, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: font.text, fontSize: 15, lineHeight: 21 },
  label: { fontFamily: font.strong, fontSize: 15, lineHeight: 20 },
  tiny: { fontFamily: font.strong, fontSize: 13, lineHeight: 17 },
} as const;

export type TypeName = keyof typeof type;

/** What a laptop changes. Display sizes open up, reading sizes barely move. */
export const wideType: Partial<Record<TypeName, { fontSize: number; lineHeight: number; letterSpacing?: number }>> = {
  hero: { fontSize: 68, lineHeight: 70, letterSpacing: -1.4 },
  huge: { fontSize: 76, lineHeight: 78, letterSpacing: -1.4 },
  title: { fontSize: 46, lineHeight: 50, letterSpacing: -0.6 },
  head: { fontSize: 30, lineHeight: 35 },
  tag: { fontSize: 23, lineHeight: 27 },
  body: { fontSize: 18, lineHeight: 26 },
  strong: { fontSize: 18, lineHeight: 26 },
  small: { fontSize: 16, lineHeight: 23 },
  label: { fontSize: 16, lineHeight: 22 },
};

export const GUTTER = 22;
/** Longest comfortable measure for reading screens and sheets. */
export const COLUMN = 560;
/** From here up the paper fills the window and the words hang on a tag. */
export const WIDE = 900;
