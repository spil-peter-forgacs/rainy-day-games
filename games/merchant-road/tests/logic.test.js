'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('every land is the same each time, and roads join all towns', () => {
  for (let n = 1; n <= 60; n++) {
    const g = L.createLevel(n);
    assert.deepEqual(g, L.createLevel(n));
    for (const t of g.towns) assert.ok(L.way(g.towns[0], t, (c) => (g.road[c] ? 1 : Infinity)), `level ${n}`);
    for (const k of g.kinds) { const p = g.market.map((m) => m[k]); assert.ok(Math.max(...p) / Math.min(...p) > 1.8, `${k} is worth a journey`); }
  }
});

test('the robot merchant gets rich in every level, also with other luck', () => {
  for (let n = 1; n <= 40; n++) assert.equal(L.robotDays(L.createLevel(n)), L.createLevel(n).target, `level ${n}`);
});

test('buying makes dear, selling makes cheap, and going round in circles earns nothing', () => {
  const g = L.createLevel(1);
  const s = L.newGame(g);
  const { money } = s;
  const first = L.priceAt(g, s, g.start, 'bread');
  assert.equal(L.buy(g, s, 'bread'), first);
  assert.equal(s.money, money - first);
  for (let i = 0; i < 3; i++) L.buy(g, s, 'bread');
  while (s.cart.bread) L.sell(g, s, 'bread');
  assert.ok(s.money <= money);
  assert.equal(L.sell(g, s, 'bread'), 0);
  s.money = 1000;
  for (let i = 0; i < 9; i++) L.buy(g, s, 'bread');
  assert.equal(L.load(s), L.SHOP.cart.steps[0], 'the cart is full');
  assert.equal(L.improve(g, s, 'cart'), 70);
  assert.ok(L.buy(g, s, 'bread'));
});

/** Somewhere on the road, with somebody in the way. */
function meet(who, own = {}, cart = { wool: 4, cheese: 2 }) {
  const g = L.createLevel(12);
  const s = L.newGame(g);
  Object.assign(s.own, own);
  s.cart = { ...cart };
  s.money = 100;
  s.at = g.road.findIndex((r, c) => r && !g.towns.includes(c));
  s.meet = { who, i: 0, strong: 3 };
  return { g, s };
}
test('robbers take the goods, soldiers only what is forbidden, and a fine', () => {
  let { g, s } = meet('robbers');
  while (L.decide(g, s, 'fight').ok) ({ g, s } = Object.assign(meet('robbers'), { s: { ...meet('robbers').s, luck: s.luck } }));
  assert.equal(L.load(s), 0);
  assert.equal(s.money, 100);
  ({ g, s } = meet('robbers'));
  assert.equal(L.decide(g, s, 'give').goods, 3);
  assert.equal(L.load(s), 3);
  ({ g, s } = meet('soldiers'));
  const r = L.decide(g, s, 'show');
  assert.equal(r.ok, false, 'without a double floor they find everything');
  assert.deepEqual(s.cart, { wool: 4 });
  assert.ok(s.money < 100 && s.money >= 60);
});

test('better horses, weapons and floors help', () => {
  const plain = L.odds(meet('robbers').s);
  const good = L.odds(meet('robbers', { horse: 3, arms: 3 }).s);
  assert.ok(good.run > plain.run + 0.2 && good.fight > plain.fight + 0.3);
  assert.equal(L.odds(meet('soldiers').s).show, 0);
  assert.equal(L.odds(meet('soldiers', { floor: 3 }).s).show, 0.85);
  const { g, s } = meet('robbers', { horse: 4 });
  assert.ok(L.takes(g, s, s.at) < 0.5);
});

test('soldiers chase robbers, and nobody is left with nothing', () => {
  const g = L.createLevel(5);
  const s = L.newGame(g);
  s.soldiers[0].c = s.bands[0].c = g.dens[0];
  s.soldiers[0].wait = s.bands[0].wait = 1;
  const events = [];
  L.pass(g, s, 0.5, events);
  assert.ok(events.some((e) => e.type === 'chased'));
  const poor = meet('robbers', {}, {});
  poor.s.money = 10;
  L.decide(poor.g, poor.s, 'give');
  assert.ok(poor.s.money >= 25);
});

test('in towns one is safe, and the way there goes round the robbers one sees', () => {
  const g = L.createLevel(6);
  const s = L.newGame(g);
  s.bands[0].c = s.at;
  const events = [];
  L.pass(g, s, 6, events);
  assert.equal(s.meet, null);
  const path = L.plan(g, s, g.towns[(g.start + 1) % g.towns.length]);
  assert.equal(path[path.length - 1], g.towns[(g.start + 1) % g.towns.length]);
});
