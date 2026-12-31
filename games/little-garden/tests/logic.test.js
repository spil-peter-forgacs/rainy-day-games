'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const dry = (from) => { let d = from; while (L.rains(d) || L.rains(d + 1) || L.rains(d + 2)) d++; return d; };

test('sowing costs seeds, water makes it grow until the morning', () => {
  const day = dry(500);
  const s = L.newGarden(day);
  const before = s.seeds;
  assert.ok(L.sow(s, 0, 'tulip'));
  assert.equal(s.seeds, before - 2);
  assert.equal(L.sow(s, 0, 'daisy'), false);
  assert.ok(L.water(s, 0));
  assert.equal(L.water(s, 0), false);
  assert.equal(L.stage(s.beds[0], day), 0.25);
  L.wake(s, day + 1);
  assert.equal(s.beds[0].grown, 1);
  L.wake(s, day + 2);
  assert.equal(s.beds[0].grown, 1, 'without water it waits');
  L.water(s, 0);
  const news = L.wake(s, day + 3);
  assert.deepEqual(news.bloomed, ['tulip']);
  assert.ok(news.fresh.includes('tulip'));
  assert.equal(L.pick(s, 0), 3);
  assert.equal(s.beds[0].kind, undefined);
});

test('rain waters everything, also while one is away', () => {
  let d = 300;
  while (!L.rains(d)) d++;
  const s = L.newGarden(d - 1);
  L.sow(s, 0, 'tulip');
  L.wake(s, d + 1);
  assert.equal(s.beds[0].grown, 1);
});

test('the clock can’t be turned back, and the same day brings nothing twice', () => {
  const s = L.newGarden(400);
  const { seeds } = s;
  L.wake(s, 400);
  L.wake(s, 399);
  assert.equal(s.seeds, seeds);
});

test('visitors come for what they like', () => {
  const s = L.newGarden(700);
  assert.deepEqual(s.visitors, ['butterfly']);
  s.beds[0] = { dug: true, kind: 'apple', grown: 7, wet: -1 };
  L.wake(s, 701);
  assert.ok(s.visitors.includes('owl') && s.album.owl === 1);
});

test('with a few games a day the album is full within a month or two', () => {
  const s = L.newGarden(1000);
  let d = 1000;
  for (; d < 1070 && L.found(s) < L.ALL; d++) {
    L.wake(s, d);
    s.seeds += 2;
    const n = L.count(s);
    s.beds.forEach((b, i) => { if (L.isReady(b) && n[b.kind] > 2) { L.pick(s, i); n[b.kind]--; } });
    s.beds.forEach((b, i) => { if (!b.dug || b.kind) return; const k = L.KINDS.filter((x) => L.has(s, x) && s.seeds >= L.PLANTS[x].cost).sort((a, c) => s.beds.filter((x) => x.kind === a).length - s.beds.filter((x) => x.kind === c).length)[0]; if (k) L.sow(s, i, k); });
    s.beds.forEach((b, i) => { L.water(s, i); if (s.seeds > 8) L.dig(s, i); });
  }
  assert.equal(L.found(s), L.ALL);
  assert.ok(d > 1015);
});
