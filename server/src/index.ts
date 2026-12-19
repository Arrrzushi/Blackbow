import { DurableObject } from 'cloudflare:workers';
import { makeCode, readCode, type Push, type Trouble } from '../../src/engine/wire';
import { Parcel, type Reply } from './parcel';

/**
 * The Cloudflare side. A Worker hands each request to the one object that holds
 * that plan, and every phone with the plan open keeps a socket to that object.
 * All the decisions are in parcel.ts. This file never reads a plan's record and
 * logs nothing.
 */
export interface Env {
  PLANS: DurableObjectNamespace<PlanObject>;
  ASSETS: Fetcher;
}

const STATUS: Record<Trouble, number> = { 'not-found': 404, 'not-yours': 401, 'bad-request': 400, 'slow-down': 429 };
const BIGGEST = 4096;

/** Tokens travel in a header and there are no cookies, so any page may ask. */
const OPEN = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store',
};

const send = (body: unknown, status = 200) => Response.json(body, { status, headers: OPEN });
const fail = (why: Trouble) => send({ error: why }, STATUS[why]);

async function readBody(request: Request): Promise<unknown> {
  const raw = await request.text();
  if (raw.length > BIGGEST) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

export class PlanObject extends DurableObject<Env> {
  private readonly parcel: Parcel;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    const { storage } = ctx;
    this.parcel = new Parcel({
      get: () => storage.get<string>('plan'),
      put: (record) => storage.put('plan', record),
      wakeAt: (time) => storage.setAlarm(time),
      clear: async () => {
        await storage.deleteAlarm();
        await storage.deleteAll();
      },
    });
    // Answered without waking the object, so an open screen costs nothing.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  wrap(code: string, body: unknown) {
    return this.parcel.wrap(code, body);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const what = url.pathname.split('/')[4] ?? '';

    if (what === 'live') {
      if (request.headers.get('Upgrade') !== 'websocket') return fail('bad-request');
      if (this.ctx.getWebSockets().length > 60) return fail('slow-down');
      const { 0: client, 1: server } = new WebSocketPair();
      this.ctx.acceptWebSocket(server);
      return new Response(null, { status: 101, webSocket: client });
    }

    const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    const body = request.method === 'POST' ? await readBody(request) : undefined;
    const { parcel } = this;
    const reply: Reply<unknown> =
      request.method === 'GET' ? await (what === 'me' ? parcel.mine(token) : parcel.look()) : await (what === 'join' ? parcel.join(body) : parcel.act(token, body));
    if (!reply.ok) return fail(reply.why);
    if (reply.tell) await this.tell();
    return send(reply.value);
  }

  /** Phones introduce themselves in the first message, so a token is never in an address. */
  async webSocketMessage(socket: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const say = (push: Push) => socket.send(JSON.stringify(push));
    let hello: { token?: unknown; at?: unknown } = {};
    try {
      if (typeof message === 'string' && message.length < 400) hello = JSON.parse(message) as typeof hello;
    } catch {
      // Falls through to the refusal below.
    }
    const token = typeof hello.token === 'string' ? hello.token : '';
    const mine = await this.parcel.mine(token);
    if (!mine.ok) {
      say({ type: 'error', error: mine.why });
      socket.close(1008, mine.why);
      return;
    }
    socket.serializeAttachment({ token });
    say({ type: 'hello', now: Date.now(), echo: typeof hello.at === 'number' ? hello.at : 0 });
    say({ type: 'answer', answer: mine.value });
  }

  async webSocketClose(socket: WebSocket, code: number): Promise<void> {
    socket.close(code === 1005 || code === 1006 ? 1000 : code);
  }

  /** Only called when something everybody may know has changed. */
  private async tell(): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      const known = socket.deserializeAttachment() as { token: string } | null;
      if (!known) continue;
      const mine = await this.parcel.mine(known.token);
      if (mine.ok) socket.send(JSON.stringify({ type: 'answer', answer: mine.value } satisfies Push));
    }
  }

  async alarm(): Promise<void> {
    const { tell } = await this.parcel.wake();
    if (tell) await this.tell();
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN });
    if (request.method !== 'GET' && request.method !== 'POST') return fail('bad-request');

    const [, , plans, rawCode, what = '', extra] = pathname.split('/');
    if (plans !== 'plans' || extra !== undefined) return fail('not-found');

    if (rawCode === undefined) {
      if (request.method !== 'POST') return fail('bad-request');
      const body = await readBody(request);
      for (let i = 0; i < 4; i++) {
        const code = makeCode((bytes) => crypto.getRandomValues(bytes));
        const reply = await env.PLANS.getByName(code).wrap(code, body);
        if (reply) return reply.ok ? send(reply.value, 201) : fail(reply.why);
      }
      return fail('slow-down');
    }

    const code = readCode(rawCode);
    const route = `${request.method} ${what}`;
    if (!code) return fail('not-found');
    if (!['GET ', 'GET me', 'GET live', 'POST join', 'POST act'].includes(route)) return fail('bad-request');
    return env.PLANS.getByName(code).fetch(new Request(new URL(`/api/plans/${code}${what && `/${what}`}`, request.url), request));
  },
} satisfies ExportedHandler<Env>;
