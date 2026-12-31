'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('the program’s way brings enough moles home in every level, and without jobs nobody gets there', () => {
  for (let n = 1; n <= L.PLANS.length; n++) {
    const level = L.createLevel(n);
    const s = L.play(level, level.way);
    assert.equal(s.home, level.target, `level ${n}`);
    assert.ok(level.need <= level.target);
    assert.equal(s.used.length, level.way.length, `level ${n}: every job was allowed`);
    assert.equal(L.play(level, []).home, 0, `level ${n} is no puzzle`);
  }
});

const flat = (work) => {
  const level = { cells: new Uint8Array(L.W * L.H), from: { x: 10, y: 40, dir: 1 }, exit: { x: 80, y: 2 }, rows: L.H, moles: 1, need: 1, every: 60, jobs: { dig: 3, tunnel: 3, build: 3, stop: 3, umbrella: 3 }, floors: [50] };
  const box = (x0, y0, x1, y1, kind) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) level.cells[y * L.W + x] = kind; };
  box(0, 50, L.W - 1, 57, L.EARTH);
  work(box, level);
  const s = L.newGame(level);
  const run = (ticks) => { for (let i = 0; i < ticks && !s.over; i++) L.step(level, s); return s.moles[0]; };
  return { level, s, run };
};

test('moles walk, climb small steps and turn at walls', () => {
  const { run } = flat((box) => { box(30, 47, 34, 49, L.EARTH); box(50, 30, 52, 49, L.STONE); });
  const m = run(90);
  assert.ok(m.x > 20 && m.y <= 49);
  run(60);
  assert.equal(m.dir, -1);
});

test('tunnellers go through earth but not through stone, diggers go down', () => {
  const a = flat((box) => box(30, 30, 40, 49, L.EARTH));
  a.run(58);
  assert.equal(L.can(a.level, a.s, a.s.moles[0], 'tunnel'), true);
  assert.ok(L.give(a.level, a.s, 0, 'tunnel'));
  assert.ok(a.run(120).x > 40);
  const b = flat((box) => box(30, 30, 40, 49, L.STONE));
  b.run(58);
  L.give(b.level, b.s, 0, 'tunnel');
  assert.equal(b.run(26).dir, -1);
  const c = flat((box) => box(0, 80, L.W - 1, 84, L.EARTH));
  c.run(40);
  L.give(c.level, c.s, 0, 'dig');
  assert.ok(c.run(120).y > 70);
});

test('builders cross water, everybody else gets wet', () => {
  const pool = (box) => { box(34, 50, 50, 57, L.AIR); box(34, 52, 50, 57, L.WATER); };
  const a = flat(pool);
  assert.equal(a.run(120).state, 'lost');
  const b = flat(pool);
  b.run(66);
  L.give(b.level, b.s, 0, 'build');
  assert.ok(b.run(150).x > 50);
});

test('stoppers turn the others round and may walk on, umbrellas save from deep falls', () => {
  const { level, s, run } = flat((box, l) => { l.moles = 2; });
  run(70);
  assert.ok(L.give(level, s, 0, 'stop'));
  run(80);
  assert.equal(s.moles[1].dir, -1);
  assert.equal(s.jobs.stop, 2);
  L.give(level, s, 0, 'stop');
  assert.deepEqual([s.moles[0].state, s.jobs.stop], ['walk', 3]);
  const deep = (box) => { box(20, 50, 50, 57, L.AIR); box(0, 100, L.W - 1, 104, L.EARTH); };
  assert.equal(flat(deep).run(120).why, 'bump');
  const u = flat(deep);
  u.run(22);
  L.give(u.level, u.s, 0, 'umbrella');
  assert.notEqual(u.run(300).state, 'lost');
});
