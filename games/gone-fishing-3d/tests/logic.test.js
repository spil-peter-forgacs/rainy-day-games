'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const until = (level, s, phase, most = 60) => { const events = []; for (let i = 0; i < most * 60 && s.phase !== phase; i++) L.step(level, s, events); return events; };

test('a cast lands where it was aimed, and plants catch the line', () => {
  const level = L.createLevel(3);
  const s = L.newGame(level);
  level.lilies = [[0, -14, 2]];
  level.reeds = [];
  s.fish = [];
  L.cast(s, 0, 0.1);
  until(level, s, 'wait');
  const [x, z] = L.landing(0, 0.1);
  assert.ok(Math.hypot(s.float.x - x, s.float.z - z) < 1e-6);
  L.strike(s, []);
  L.cast(s, 0, (14 - L.NEAR) / (L.FAR - L.NEAR));
  assert.ok(until(level, s, 'ready').some((e) => e.type === 'tangled'));
});

test('fish like their own bait, and a missed bite scares them away', () => {
  const level = L.createLevel(1);
  const seen = (bait) => {
    const s = L.newGame(level);
    s.fish = [{ ...s.fish[0], id: 'perch', hx: 0, hz: -10, ring: 0.1, x: 0, z: -10 }];
    s.bait = bait;
    L.cast(s, Math.atan2(2.6, 10), (Math.hypot(2.6, 10) - L.NEAR) / (L.FAR - L.NEAR));
    const events = until(level, s, 'bite', 12);
    return [s, events];
  };
  const [s] = seen('worm');
  assert.equal(s.phase, 'bite');
  assert.ok(!seen('corn')[1].some((e) => e.type === 'seen'));
  const events = until(level, s, 'wait', 3);
  assert.equal(events[0].type, 'missed');
  assert.ok(s.fish[0].scared > 0);
});

test('who only reels in loses strong fish', () => {
  const level = L.createLevel(10);
  const s = L.newGame(level);
  const i = s.fish.findIndex((f) => L.kindOf(f.id).pull > 0.4);
  Object.assign(s, { phase: 'bite', hook: i, bite: 1, hold: true });
  Object.assign(s.float, { x: 0, y: 0, z: -20 });
  L.strike(s, []);
  assert.ok(until(level, s, 'ready').some((e) => e.type === 'snap'));
});

test('every trip can be finished', () => {
  for (let n = 1; n <= 80; n++) {
    const level = L.createLevel(n);
    assert.ok(level.wanted.every(({ id, n: many }) => level.fish.filter((f) => f.id === id).length > many), `level ${n}`);
    const s = L.trip(level);
    if (process.env.SHOW && n < 25) console.log(n, level.weather, level.wanted.map((e) => `${e.n} ${e.id}`).join(', '), '|', s.casts, 'casts', Math.round(s.t), 's');
    assert.ok(s.over, `level ${n}: ${JSON.stringify(s.got)} after ${s.casts} casts`);
  }
});
