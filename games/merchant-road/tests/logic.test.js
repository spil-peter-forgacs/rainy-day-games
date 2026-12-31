'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const plain = (seed = 1) => { // an open lawn with two towns, to try things out
  const g = L.createLevel(seed);
  const land = new Array(L.COLS * L.ROWS).fill(L.MEADOW);
  return { ...g, land, road: land.map(() => false), towns: [0, L.COLS * L.ROWS - 1], start: 0, foxes: 1, patrols: 0, dens: [65], names: ['A', 'B'], market: g.market.slice(0, 2) };
};
const put = (m, c) => Object.assign(m, { c, n: c, t: 0 });
const run = (g, s, seconds, each = () => {}) => { const events = []; for (let i = 0; i < seconds / L.STEP; i++) { each(i); L.step(g, s, events); } return events.map((e) => e.type); };

test('every land is the same each time, all towns are joined, and there is a way round', () => {
  for (let n = 1; n <= 60; n++) {
    const g = L.createLevel(n);
    assert.deepEqual(g, L.createLevel(n));
    for (const t of g.towns) assert.ok(L.way(g.towns[0], t, (c) => (g.road[c] ? 1 : Infinity)), `level ${n}`);
    const d = L.field(g, g.towns[0]);
    g.land.forEach((_, c) => { assert.equal(d[c] < 99, L.open(g.land, c), 'nobody is shut in'); if (g.road[c]) assert.ok(L.open(g.land, c)); });
    for (const k of g.kinds) { const p = g.market.map((m) => m[k]); assert.ok(Math.max(...p) / Math.min(...p) > 1.8, `${k} is worth a journey`); }
  }
});

test('a careful merchant gets rich in every level', () => {
  for (let n = 1; n <= 40; n++) assert.equal(L.robotDays(L.createLevel(n)), L.createLevel(n).target, `level ${n}`);
});

test('who just drives straight ahead is robbed far more often than who looks out', () => {
  const [bold, careful] = [true, false].map((b) => { let trips = 0; const count = { robbed: 0 }; for (let n = 2; n <= 20; n++) trips += L.robot(L.createLevel(n), 0, { bold: b, count, limit: 150 }).trips; return count.robbed / trips; });
  assert.ok(bold > 0.25, `${bold}`);
  assert.ok(careful < bold * 0.6, `${careful} and ${bold}`);
});

test('the horses are about twice as fast as a fox, and mountains and lakes stop both', () => {
  const g = plain();
  const s = L.newGame(g);
  put(s.me, 50);
  s.safe = 99;
  L.drive(g, s, 59);
  const [x] = L.spot(s.me);
  run(g, s, 2);
  const mine = L.spot(s.me)[0] - x;
  assert.ok(mine / (2 * L.FOX) > 1.7 && mine / (2 * L.FOX) < 2.1);
  g.land[55] = L.ROCK;
  g.land[56] = L.LAKE;
  put(s.me, 50);
  assert.equal(L.drive(g, s, 55), false);
  L.drive(g, s, 59);
  run(g, s, 9, () => { assert.ok(![55, 56].includes(s.me.c)); });
  assert.equal(s.me.c, 59);
});

test('a fox that sees the cart keeps coming, steals the goods, and one can get them back', () => {
  const g = plain();
  const s = L.newGame(g);
  const [f] = s.foxes;
  put(s.me, 52);
  put(f, 55);
  f.wait = 99;
  s.cart = { wool: 3 };
  assert.ok(run(g, s, 0.2).includes('spotted'));
  let gap = L.apart(f, s.me);
  run(g, s, 2, (i) => { if (i % 10) return; const now = L.apart(f, s.me); assert.ok(now <= gap + 1e-9); gap = now; });
  assert.ok(run(g, s, 2).includes('robbed'));
  assert.equal(L.load(s), 0);
  assert.equal(f.state, 'loot');
  assert.ok(run(g, s, 6, (i) => { if (i % 5 === 0 && f.loot) L.drive(g, s, L.nearest(f)); }).includes('regained'));
  assert.equal(s.cart.wool, 3);
});

test('rocks hide the cart, and towns are safe', () => {
  const g = plain();
  const s = L.newGame(g);
  const [f] = s.foxes;
  put(s.me, 52);
  put(f, 54);
  f.wait = 99;
  g.land[53] = L.ROCK;
  assert.ok(!run(g, s, 0.2).includes('spotted'));
  put(s.me, 0);
  put(f, 2);
  assert.ok(!run(g, s, 3).includes('robbed'));
});

test('a throw knocks a fox out, and better weapons are ready sooner', () => {
  const g = plain();
  const s = L.newGame(g);
  const [f] = s.foxes;
  put(s.me, 52);
  put(f, 54);
  f.state = 'hunt';
  f.wait = 2;
  assert.equal(L.aimAt(g, s), 0);
  assert.ok(L.hurl(g, s));
  assert.equal(L.hurl(g, s), false, 'not again at once');
  assert.ok(run(g, s, 0.5).includes('hit'));
  assert.equal(f.state, 'dizzy');
  assert.ok(L.SHOP.arms.steps.every((v, i, a) => !i || v < a[i - 1]));
});

test('soldiers take what is forbidden and a fine, but not from a double floor', () => {
  let found = 0;
  let fooled = 0;
  for (let k = 0; k < 40; k++) {
    const g = { ...plain(), patrols: 1, foxes: 0 };
    const s = L.newGame(g, k);
    put(s.me, 52);
    put(s.soldiers[0], 53);
    s.cart = { cheese: 2, wool: 1 };
    s.money = 100;
    if (k >= 10) s.own.floor = 3;
    const events = run(g, s, 2);
    if (k < 10) { assert.ok(events.includes('found')); assert.deepEqual(s.cart, { wool: 1 }); assert.ok(s.money < 100); } else { found += events.includes('found'); fooled += events.includes('fooled'); }
  }
  assert.ok(fooled > found * 2, `${fooled} and ${found}`);
});

test('buying makes dear, selling makes cheap, and going round in circles earns nothing', () => {
  const g = L.createLevel(1);
  const s = L.newGame(g);
  const { money } = s;
  const first = L.priceAt(g, s, g.start, 'bread');
  assert.equal(L.buy(g, s, 'bread'), first);
  for (let i = 0; i < 3; i++) L.buy(g, s, 'bread');
  while (s.cart.bread) L.sell(g, s, 'bread');
  assert.ok(s.money <= money);
  s.money = 1000;
  for (let i = 0; i < 9; i++) L.buy(g, s, 'bread');
  assert.equal(L.load(s), L.SHOP.cart.steps[0], 'the cart is full');
  assert.equal(L.improve(g, s, 'cart'), 70);
  assert.ok(L.buy(g, s, 'bread'));
});
