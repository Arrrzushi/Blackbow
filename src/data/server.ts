import { Platform } from 'react-native';
import type { Answer, Ask, Card, Push, Trouble, WrapRequest } from '../engine/wire';

export type Got<T> = { ok: true; value: T } | { ok: false; why: Trouble | 'offline' };

/** Everything the app ever asks a server. The store takes one of these, so tests can hand it their own. */
export interface Remote {
  wrap(request: WrapRequest): Promise<Got<{ token: string; answer: Answer }>>;
  look(code: string): Promise<Got<Card>>;
  join(code: string, seat: string): Promise<Got<{ token: string; answer: Answer }>>;
  mine(code: string, token: string): Promise<Got<Answer>>;
  act(code: string, token: string, ask: Ask): Promise<Got<Answer>>;
}

/**
 * Set when the app is built. "here" means the address the web app was opened
 * from, which is how the server in this repo hosts it. Left out, there is no
 * server and every plan stays on this device.
 */
function address(): string {
  const set = process.env.EXPO_PUBLIC_BLACKBOW_SERVER ?? '';
  if (set === 'here') return Platform.OS === 'web' && typeof location !== 'undefined' ? location.origin : '';
  return set.replace(/\/+$/, '');
}
export const SERVER = address();

const WAIT = 12_000;

async function call<T>(path: string, options: { body?: unknown; token?: string } = {}): Promise<Got<T>> {
  const { body, token } = options;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT);
  try {
    const response = await fetch(`${SERVER}/api/plans${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: stop.signal,
    });
    const value: unknown = await response.json();
    if (response.ok) return { ok: true, value: value as T };
    return { ok: false, why: (value as { error?: Trouble }).error ?? 'offline' };
  } catch {
    // No network, no answer in time, or something in between that is not our server.
    return { ok: false, why: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

export const remote: Remote | null = SERVER
  ? {
      wrap: (request) => call('', { body: request }),
      look: (code) => call(`/${code}`),
      join: (code, seat) => call(`/${code}/join`, { body: { seat } }),
      mine: (code, token) => call(`/${code}/me`, { token }),
      act: (code, token, ask) => call(`/${code}/act`, { body: ask, token }),
    }
  : null;

export interface Listener {
  answer(answer: Answer): void;
  /** How far the server's clock is ahead of this one. */
  skew(ms: number): void;
  gone(why: Trouble): void;
  /** The live line is down for now. Ask the ordinary way. */
  down(): void;
}

/** Keeps a line open to one plan and puts it back whenever it drops. */
export function listen(code: string, token: string, on: Listener): () => void {
  let socket: WebSocket | null = null;
  let closed = false;
  let tries = 0;
  let again: ReturnType<typeof setTimeout> | undefined;
  let beat: ReturnType<typeof setInterval> | undefined;

  const open = () => {
    if (closed) return;
    socket = new WebSocket(`${SERVER.replace(/^http/, 'ws')}/api/plans/${code}/live`);
    const mine = socket;
    mine.onopen = () => {
      mine.send(JSON.stringify({ token, at: Date.now() }));
      beat = setInterval(() => mine.send('ping'), 40_000);
    };
    mine.onmessage = (event) => {
      if (closed || event.data === 'pong') return;
      let push: Push;
      try {
        push = JSON.parse(String(event.data)) as Push;
      } catch {
        return;
      }
      tries = 0;
      if (push.type === 'answer') on.answer(push.answer);
      else if (push.type === 'hello') on.skew(push.now - (push.echo + Date.now()) / 2);
      else {
        closed = true;
        on.gone(push.error);
      }
    };
    mine.onclose = () => {
      clearInterval(beat);
      if (closed) return;
      on.down();
      again = setTimeout(open, Math.min(30_000, 800 * 2 ** tries++));
    };
  };
  open();
  return () => {
    closed = true;
    clearTimeout(again);
    clearInterval(beat);
    socket?.close();
  };
}
