'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const dry = (from, minutes = 60) => { let d = from; const wet = (a) => { for (let t = 0; t <= minutes; t += 6) if (L.rains(a + t)) return true; return false; }; while (wet(d)) d += 6; return d; };

test('water makes a plant grow, bigger ones are thirsty again half way', () => {
  const t = dry(6000, 30);
  const s = L.newGarden(t);
  s.step = 4;
  s.seeds = 20;
  assert.ok(L.sow(s, 0, 'sunflower'));
  assert.equal(s.seeds, 16);
  assert.equal(L.sow(s, 0, 'daisy'), false);
  L.pass(s, t + 2);
  assert.equal(L.stage(s.beds[0]), 0, 'it waits for water');
  assert.ok(L.water(s, 0));
  assert.equal(L.water(s, 0), false);
  L.pass(s, t + 20);
  assert.equal(L.stage(s.beds[0]), 0.5);
  assert.ok(L.isThirsty(s.beds[0]));
  L.water(s, 0);
  assert.deepEqual(L.pass(s, t + 25), ['sunflower']);
  assert.equal(L.pick(s, 0), 10);
  assert.equal(s.beds[0].kind, undefined);
});

test('rain gives water, also while one is away', () => {
  let t = 600;
  while (!L.rains(t) || L.rains(t - 6)) t += 6;
  const s = L.newGarden(t - 6);
  L.sow(s, 0, 'daisy');
  L.pass(s, t);
  assert.equal(L.isReady(s.beds[0]), false);
  L.pass(s, t + 3);
  assert.ok(L.isReady(s.beds[0]));
});

test('the clock can’t be turned back, and finished games bring seeds and growth', () => {
  const t = dry(4000);
  const s = L.newGarden(t);
  L.pass(s, t - 50);
  assert.equal(s.now, t);
  L.sow(s, 0, 'daisy');
  L.water(s, 0);
  const { seeds } = s;
  assert.deepEqual(L.gift(s, 2), ['daisy']);
  assert.equal(s.seeds, seeds + 2 * L.GIFT.seeds);
});

test('an animal moves in when its wish is in bloom, and brings a new plant', () => {
  const s = L.newGarden(100);
  assert.equal(L.moveIn(s), null);
  for (let i = 0; i < 3; i++) s.beds[i] = { dug: true, kind: 'daisy', grown: 9, water: 1 };
  assert.deepEqual(L.spare(s), []);
  assert.equal(L.has(s, 'tulip'), false);
  assert.equal(L.moveIn(s).animal, 'butterfly');
  assert.ok(L.has(s, 'tulip'));
});

test('who has nothing left gets seeds from the wind', () => {
  const s = L.newGarden(100);
  s.seeds = 0;
  L.pass(s, 101);
  assert.equal(s.seeds, 2);
});

test('who follows the advice gets all twelve animals, the first ones within minutes', () => {
  const s = L.newGarden(50000);
  const at = [];
  let taps = 0;
  for (let k = 0; k < 40000 && L.wish(s); k++) {
    const a = L.advise(s);
    taps++;
    const free = s.beds.findIndex((b) => b.dug && !b.kind);
    if (a.act === 'invite') { L.moveIn(s); at.push(s.now - s.since); } else if (a.act === 'water') s.beds.forEach((_, i) => L.water(s, i)); else if (a.act === 'sow') assert.ok(L.sow(s, free, a.kind)); else if (a.act === 'pick') L.spare(s).forEach((i) => L.pick(s, i)); else if (a.act === 'dig') assert.ok(L.dig(s, s.beds.findIndex((b) => !b.dug))); else L.pass(s, s.now + Math.max(0.1, a.minutes / 2));
  }
  if (process.env.SHOW) console.log(at.map((x) => x.toFixed(1)).join(' '), taps);
  assert.equal(L.wish(s), null);
  assert.ok(at[0] < 3 && at[2] < 15, `${at}`);
  assert.ok(at[11] > 120 && at[11] < 900, `${at}`);
});

test('gardens from before keep their beds and seeds', () => {
  const s = L.fromDays({ seeds: 9, beds: Array.from({ length: L.BEDS }, (_, i) => (i ? { dug: i < 8 } : { dug: true, kind: 'tulip', grown: 1, wet: 5 })) }, 700);
  assert.equal(s.seeds, 9);
  assert.equal(L.stage(s.beds[0]), 0.5);
  assert.equal(s.beds.filter((b) => b.dug).length, 8);
});
