import { describe, expect, it } from 'vitest';
import { BOW } from '../bow';
import { createSim, dress, loosenedBow, setMode, startAuto, step, TICKS, wake, type Sim, type SimEvent, type Stage } from '../sim';
import { skin } from '../strip';

const stage: Stage = {
  width: 390,
  height: 640,
  knotX: 195,
  knotY: 235,
  floorY: 400,
  reach: 240,
  pull: 110,
  half: 22,
  bow: BOW,
  exits: [
    { x: -20, y: 90 },
    { x: 410, y: 130 },
    { x: -20, y: 300 },
  ],
};

function run(sim: Sim, seconds: number, fps = 60): SimEvent[] {
  const out: SimEvent[] = [];
  for (let i = 0; i < Math.round(seconds * fps); i++) out.push(...step(sim, 1 / fps));
  return out;
}
function drag(sim: Sim, past: number, seconds = 0.5): SimEvent[] {
  const out: SimEvent[] = [];
  sim.grabbed = 1;
  const frames = Math.round(seconds * 60);
  for (let i = 1; i <= frames; i++) {
    sim.fingerX = stage.knotX;
    sim.fingerY = stage.knotY + stage.reach + (past * i) / frames;
    out.push(...step(sim, 1 / 60));
    if (sim.mode !== 'slack') break;
  }
  return out;
}
const finite = (sim: Sim) => sim.ropes.every((r) => [...r.x, ...r.y, ...r.vx, ...r.vy].every(Number.isFinite));
const end = (sim: Sim) => {
  const r = sim.ropes[0];
  return Math.hypot(r.x[r.n - 1] - stage.knotX, r.y[r.n - 1] - stage.knotY);
};

describe('ribbon', () => {
  it('hangs to its length and goes to sleep', () => {
    const sim = createSim(stage, 'slack');
    const events = run(sim, 25);
    expect(events).toContain('asleep');
    expect(end(sim)).toBeGreaterThan(stage.reach * 0.85);
    expect(end(sim)).toBeLessThan(stage.reach * 1.05);
  });

  it('a half pull ticks, springs back and commits nothing', () => {
    const sim = createSim(stage, 'slack');
    const events = drag(sim, 60);
    expect(events.filter((e) => e === 'tick').length).toBeGreaterThan(1);
    expect(events).not.toContain('commit');
    sim.grabbed = 0;
    run(sim, 2);
    expect(sim).toMatchObject({ mode: 'slack', ticks: 0 });
    expect(sim.tension).toBeLessThan(0.01);
  });

  it('a full pull commits once, after every tick, and holds', () => {
    const sim = createSim(stage, 'slack');
    const events = drag(sim, 160);
    expect(events.filter((e) => e === 'tick')).toHaveLength(TICKS.length);
    expect(events.filter((e) => e === 'commit')).toHaveLength(1);
    expect(sim.mode).toBe('held');
    expect(run(sim, 3)).not.toContain('commit');
    // Tight means straight.
    for (const x of sim.ropes[0].x) expect(Math.abs(x - stage.knotX)).toBeLessThan(3);
  });

  it('ticks get closer together as it tightens', () => {
    const gaps = TICKS.slice(1).map((t, i) => t - TICKS[i]);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeLessThan(gaps[i - 1]);
  });

  it('snaps into the same bow at 30, 60 and 120 frames a second', () => {
    const shapes = [30, 60, 120].map((fps) => {
      const sim = createSim(stage, 'held');
      setMode(sim, 'gather');
      const events = run(sim, 3, fps);
      expect(events.filter((e) => e === 'snap')).toHaveLength(1);
      expect(sim.mode).toBe('bow');
      return sim.ropes[0];
    });
    for (const r of shapes.slice(1)) {
      r.x.forEach((x, i) => expect(Math.abs(x - shapes[0].x[i])).toBeLessThan(1));
      r.y.forEach((y, i) => expect(Math.abs(y - shapes[0].y[i])).toBeLessThan(1));
    }
  });

  it('a bow only comes apart when it is allowed to', () => {
    for (const canUntie of [false, true]) {
      const sim = createSim(stage, 'bow', { canUntie });
      sim.grabbed = 1;
      sim.fingerX = 215;
      const events: SimEvent[] = [];
      for (let i = 0; i < 60; i++) {
        sim.fingerY = stage.knotY + 80 + i * 5;
        events.push(...step(sim, 1 / 60));
      }
      expect(events.includes('untied')).toBe(canUntie);
      events.push(...run(sim, 2));
      expect(events.filter((e) => e === 'gone')).toHaveLength(canUntie ? 1 : 0);
      if (!canUntie) expect(sim.undone).toBe(0);
    }
  });

  it('survives a frantic finger and a stalled frame', () => {
    const sim = createSim(stage, 'slack');
    for (let i = 0; i < 600; i++) {
      sim.grabbed = i % 7 === 0 ? 0 : 1;
      sim.fingerX = 195 + Math.sin(i * 2.1) * 900;
      sim.fingerY = 235 + Math.cos(i * 1.7) * 60;
      step(sim, i % 50 === 0 ? 4 : 1 / 60);
      if (sim.mode !== 'slack') setMode(sim, 'slack');
    }
    expect(finite(sim)).toBe(true);
    for (const r of sim.ropes) {
      const mesh = skin(dress(sim, sim.ropes.indexOf(r)), { from: 0, to: r.n - 1, cols: 6, smooth: 2, cup: 0.2, notch: 13, pleats: 1, light: 1 });
      expect([...mesh.px, ...mesh.py].every(Number.isFinite)).toBe(true);
      expect(mesh.shade.every((s) => s >= 0 && s <= 1)).toBe(true);
    }
  });

  it('works with one friend and with five', () => {
    for (const n of [1, 5]) {
      const exits = [0, 1, 2, 3, 4].slice(0, n).map((i) => ({ x: i % 2 ? 410 : -20, y: 80 + i * 60 }));
      const sim = createSim({ ...stage, exits }, 'slack');
      drag(sim, 160);
      setMode(sim, 'gather');
      run(sim, 2);
      expect(finite(sim)).toBe(true);
    }
  });

  it('lets each loop slip on its own, even when two people let go at different times', () => {
    const bow = { ...BOW, loops: 4 };
    const sim = createSim({ ...stage, bow }, 'bow');
    run(sim, 12);
    expect(sim.asleep).toBe(true);
    const slipped = () => sim.bow.slip.slice(0, 4).map((v) => Math.round(v));
    for (const [gone, expected] of [[[0], [1, 0, 0, 0]], [[0, 2], [1, 0, 1, 0]]]) {
      sim.stage = { ...stage, bow: loosenedBow(bow, gone) };
      wake(sim);
      run(sim, 1.5);
      expect(slipped()).toEqual(expected);
    }
  });

  it('commits when the pull is asked for while the ends are still flying out', () => {
    const sim = createSim(stage, 'slack', { waiting: true });
    run(sim, 0.2);
    sim.waiting = false;
    sim.unfurl = 0;
    setMode(sim, 'slack');
    startAuto(sim);
    expect(run(sim, 3)).toContain('commit');
  });
});
