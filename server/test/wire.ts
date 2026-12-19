/**
 * The same proof over a real connection. Starts the server on this computer,
 * plays out every way a plan can go, and compares what comes back byte for byte.
 *
 *   npm run test:server
 *
 * Needs no account. Set SERVER to test one that is already running.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { leaks, range, worlds, type World } from '../../src/engine/__tests__/worlds';
import { DAY } from '../../src/engine/time';
import type { Answer, Push } from '../../src/engine/wire';

const PORT = Number(process.env.PORT ?? 8793);
const given = process.env.SERVER;
const base = given ?? `http://127.0.0.1:${PORT}`;
const root = join(__dirname, '..', '..');
let failures = 0;
const check = (name: string, ok: boolean, note = '') => {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${note ? `  (${note})` : ''}`);
};

/** Status, every header but the date, and the body, with anything random masked. */
async function ask(path: string, token?: string, body?: unknown) {
  const at = performance.now();
  const r = await fetch(`${base}/api/plans${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }), 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  const ms = performance.now() - at;
  // Cloudflare's network stamps these on every reply, whatever the server said.
  const edge = ['date', 'cf-ray', 'nel', 'report-to', 'server-timing', 'connection'];
  const headers = [...r.headers].filter(([k]) => !edge.includes(k));
  return { json: JSON.parse(text) as { token: string; answer: Answer; error?: string } & Answer, ms, raw: JSON.stringify([r.status, headers, text]) };
}

const when = Date.now();
async function plan(n: number, lasts = DAY) {
  const names = ['Asha', 'Bela', 'Chand', 'Dev', 'Esha', 'Farid'].slice(0, n);
  const made = await ask('', undefined, { title: 'Momos', place: 'Gate 2', startsAt: when + 3 * DAY, tz: 'Asia/Kolkata', deadline: (lasts === DAY ? when : Date.now()) + lasts, names, paperTurn: 0 });
  const code = made.json.answer.code;
  const joined = await Promise.all(range(n).slice(1).map((i) => ask(`/${code}/join`, undefined, { seat: `p${i}` })));
  const tokens = [made.json.token, ...joined.map((j) => j.json.token)];
  const mask = (raw: string) => raw.replaceAll(code, 'CODE').replace(/"createdAt\\":\d+/g, 'made').replace(/p\d\.[\w-]{16}\.[\w-]{43}/g, 'TOKEN');
  return { code, tokens, mask, pull: (i: number) => ask(`/${code}/act`, tokens[i], { type: 'pull' }) };
}

async function probe(p: Awaited<ReturnType<typeof plan>>, i: number): Promise<string[]> {
  const out: string[] = [];
  const keep = async (r: ReturnType<typeof ask>) => void out.push(p.mask((await r).raw));
  await keep(ask(`/${p.code}/me`, p.tokens[i]));
  await keep(ask(`/${p.code}`));
  for (const seat of range(p.tokens.length)) {
    const j = await ask(`/${p.code}/join`, undefined, { seat: `p${seat}` });
    out.push(p.mask(j.raw));
    await keep(ask(`/${p.code}/act`, j.json.token, { type: 'let-go', quiet: true }));
  }
  await keep(ask(`/${p.code}/join`, undefined, { seat: 'p9' }));
  await keep(ask(`/${p.code}/act`, p.tokens[i], { type: 'let-go', quiet: false }));
  await keep(ask(`/${p.code}/act`, p.tokens[i], { type: 'who-pulled' }));
  await keep(ask(`/${p.code}/act`, `${p.tokens[i]}x`, { type: 'pull' }));
  await keep(ask(`/${p.code}/me`, ''));
  return out;
}

async function everyWorld(n: number) {
  const list = worlds(n, (pulls) => pulls);
  const done: World<string[][]>[] = [];
  for (const w of list) {
    const p = await plan(n);
    for (const i of w.value) await p.pull(i);
    const value: string[][] = [];
    for (const v of range(n)) value.push(await probe(p, v));
    done.push({ bits: w.bits, value });
  }
  return done;
}

const median = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];

/** Does a pull take longer when others have pulled? Measured in turns, so a slow moment hits all alike. */
async function timing() {
  const n = 5;
  const before = [[], [1], [1, 2], [1, 2, 3]];
  const times = before.map(() => [] as number[]);
  const asks = before.map(() => [] as number[]);
  const plans = await Promise.all(before.map(() => plan(n)));
  for (const [k, pulls] of before.entries()) for (const i of pulls) await plans[k].pull(i);
  for (let round = 0; round < 260; round++) {
    for (const k of range(before.length).map((x) => (x + round) % before.length)) {
      const pulled = await plans[k].pull(0);
      const asked = await ask(`/${plans[k].code}/me`, plans[k].tokens[4]);
      await ask(`/${plans[k].code}/act`, plans[k].tokens[0], { type: 'let-go', quiet: true });
      if (round >= 20) {
        times[k].push(pulled.ms);
        asks[k].push(asked.ms);
      }
    }
  }
  for (const [name, list] of [['pulling', times], ['asking', asks]] as const) {
    const mid = list.map(median);
    const gap = Math.max(...mid) - Math.min(...mid);
    const spread = median(list.map((l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.9)] - median(l)));
    // A gap far inside the ordinary wobble of one request cannot be read by anyone.
    check(`${name} takes the same time with 0, 1, 2 or 3 others in`, gap < Math.max(0.4, spread), `medians ${mid.map((m) => m.toFixed(2)).join(', ')} ms, usual wobble ${spread.toFixed(2)} ms`);
  }
}

async function phones(p: Awaited<ReturnType<typeof plan>>) {
  return Promise.all(
    p.tokens.map(
      (token) =>
        new Promise<{ heard: { at: number; push: Push }[]; close: () => void }>((ready, fail) => {
          const socket = new WebSocket(`${base.replace('http', 'ws')}/api/plans/${p.code}/live`);
          const heard: { at: number; push: Push }[] = [];
          socket.onopen = () => socket.send(JSON.stringify({ token, at: Date.now() }));
          socket.onerror = () => fail(new Error('no live line'));
          socket.onmessage = (e) => {
            heard.push({ at: performance.now(), push: JSON.parse(String(e.data)) as Push });
            if (heard.length === 2) ready({ heard, close: () => socket.close() });
          };
        }),
    ),
  );
}
const until = async (what: () => boolean, ms: number) => {
  for (const end = Date.now() + ms; Date.now() < end && !what(); ) await new Promise((r) => setTimeout(r, 10));
  return what();
};

async function live() {
  const p = await plan(4);
  const all = await phones(p);
  check('every phone gets hello and then the plan', all.every((a) => a.heard[0].push.type === 'hello' && a.heard[1].push.type === 'answer'));
  for (const i of [1, 2, 3]) {
    await p.pull(i);
    await ask(`/${p.code}/act`, p.tokens[i], { type: 'let-go', quiet: true });
    await p.pull(i);
  }
  await new Promise((r) => setTimeout(r, 400));
  check('nine quiet changes, not one push', all.every((a) => a.heard.length === 2));
  await p.pull(0);
  const told = await until(() => all.every((a) => a.heard.length === 3), 3000);
  const last = all.map((a) => a.heard[2]);
  const ties = new Set(last.map((l) => (l?.push.type === 'answer' ? l.push.answer.tiesAt : null)));
  const gap = Math.max(...last.map((l) => l.at)) - Math.min(...last.map((l) => l.at));
  check('the last pull tells all four at once, with one instant to tie at', told && ties.size === 1 && !ties.has(null), `news arrived within ${gap.toFixed(1)} ms`);
  all.forEach((a) => a.close());

  const bad = new WebSocket(`${base.replace('http', 'ws')}/api/plans/${p.code}/live`);
  const said = await new Promise<string>((r) => {
    bad.onopen = () => bad.send('{"token":"p1.x.y"}');
    bad.onmessage = (e) => r(String(e.data));
  });
  check('a made up token hears nothing but a refusal', said === '{"type":"error","error":"not-yours"}');
}

async function deadline() {
  const ends = new Set<string>();
  for (const pulls of [[], [0, 1]]) {
    const p = await plan(3, 1500);
    const all = await phones(p);
    for (const i of pulls) await p.pull(i);
    const told = await until(() => all.every((a) => a.heard.length === 3), 8000);
    for (const a of all) {
      const push = a.heard[2]?.push;
      ends.add(push?.type === 'answer' ? `${push.answer.state} ${push.answer.endReason} ${push.answer.pulled} ${push.answer.letGo.length}` : 'nothing');
    }
    check(`at the deadline everyone is told, with ${pulls.length} of 3 in`, told);
    all.forEach((a) => a.close());
  }
  check('both endings read the same', ends.size === 1 && ends.has('expired deadline null 0'), [...ends].join(' / '));
}

async function main() {
  const state = mkdtempSync(join(tmpdir(), 'black-bow-'));
  mkdirSync(join(root, 'dist/shared'), { recursive: true });
  const server = given
    ? null
    : spawn(join(root, 'node_modules/.bin/wrangler'), ['dev', '--config', 'server/wrangler.jsonc', '--ip', '127.0.0.1', '--port', String(PORT), '--inspector-port', String(PORT + 1000), '--persist-to', state, '--show-interactive-dev-session=false'], {
        cwd: root,
        env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' },
        detached: true,
      });
  let log = '';
  server?.stdout.on('data', (d) => (log += d));
  server?.stderr.on('data', (d) => (log += d));
  try {
    let up = false;
    for (let i = 0; i < 300 && !up; i++) {
      up = await fetch(`${base}/api/plans/nothing`).then((r) => r.status === 404, () => false);
      if (!up) await new Promise((r) => setTimeout(r, 100));
    }
    if (!up) throw new Error(`the server did not start\n${log}`);
    for (const n of [2, 3, 4]) {
      const all = await everyWorld(n);
      const found = leaks(n, all, (value, v) => value[v]);
      check(`group of ${n}: ${all.length} worlds, every set of friends, whole responses`, found.length === 0, found.length ? JSON.stringify(found[0]) : `${all.length * n * (7 + 2 * n)} responses compared`);
    }
    await live();
    await deadline();
    await timing();
  } finally {
    if (server?.pid) process.kill(-server.pid, 'SIGTERM');
    rmSync(state, { recursive: true, force: true });
  }
  if (failures) process.exitCode = 1;
}
void main();
