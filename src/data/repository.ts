import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Person, Plan } from '../engine/types';

export interface Settings {
  sound: boolean;
  haptics: boolean;
  calm: boolean;
}

/** Everything the app remembers. */
export interface Book {
  me: Person | null;
  people: Person[];
  plans: Plan[];
  settings: Settings;
}

export const EMPTY_BOOK: Book = { me: null, people: [], plans: [], settings: { sound: true, haptics: true, calm: false } };

/**
 * Where the book lives. The app only ever talks to this, so a synced version
 * can replace the local one without touching a screen.
 */
export interface Repository {
  load(): Promise<Book | null>;
  save(book: Book): Promise<void>;
  clear(): Promise<void>;
}

export class UnreadableBook extends Error {}

const KEY = 'blackbow.book.v1';

export function parseBook(text: string): Book {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new UnreadableBook('not json');
  }
  const b = raw as Partial<Book> | null;
  if (!b || typeof b !== 'object' || !Array.isArray(b.plans) || !Array.isArray(b.people)) {
    throw new UnreadableBook('wrong shape');
  }
  return { ...EMPTY_BOOK, ...b, settings: { ...EMPTY_BOOK.settings, ...b.settings } } as Book;
}

export const deviceRepository: Repository = {
  async load() {
    const text = await AsyncStorage.getItem(KEY);
    return text === null ? null : parseBook(text);
  },
  save: (book) => AsyncStorage.setItem(KEY, JSON.stringify(book)),
  clear: () => AsyncStorage.removeItem(KEY),
};
