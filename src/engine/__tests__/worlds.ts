/**
 * The privacy proof by brute force, used on the engine, on the server's logic
 * and on a running server.
 *
 * A world is one way the pulls could have gone. For every set of friends who put
 * their screens side by side, worlds they cannot tell apart go in one bucket. If
 * some friend outside the set has pulled in every world of a bucket, or in none,
 * the set has learned something.
 */
export interface World<T> {
  /** Bit i is set when person i has pulled. */
  bits: number;
  value: T;
}

export interface Leak {
  who: number[];
  learns: number;
}

/** Every combination of pulls for n people except the one where it ties. */
export function worlds<T>(n: number, make: (pulls: number[]) => T): World<T>[] {
  return Array.from({ length: (1 << n) - 1 }, (_, bits) => ({ bits, value: make(range(n).filter((i) => bits & (1 << i))) }));
}

export const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Every set of at least one person that leaves at least one out. */
export function coalitions(n: number): number[][] {
  return range(1 << n)
    .slice(1, -1)
    .map((bits) => range(n).filter((i) => bits & (1 << i)));
}

/**
 * Finds every friend that some set of friends can work out.
 *
 * One bucket is let off: when the whole set has pulled and only one person is
 * left, the plan not having tied already says it, with or without an app.
 */
export function leaks<T>(n: number, all: World<T>[], show: (value: T, viewer: number) => unknown): Leak[] {
  const screens = all.map((w) => range(n).map((v) => JSON.stringify(show(w.value, v))));
  const found: Leak[] = [];
  for (const who of coalitions(n)) {
    const buckets = new Map<string, number[]>();
    all.forEach((w, i) => {
      const seen = who.map((v) => screens[i][v]).join('\n');
      buckets.set(seen, [...(buckets.get(seen) ?? []), w.bits]);
    });
    const outside = range(n).filter((i) => !who.includes(i));
    for (const bits of buckets.values()) {
      const allIn = who.every((v) => bits.every((b) => b & (1 << v)));
      if (allIn && outside.length === 1) continue;
      for (const o of outside) {
        const yes = bits.filter((b) => b & (1 << o)).length;
        if (yes === 0 || yes === bits.length) found.push({ who, learns: o });
      }
    }
  }
  return found;
}
