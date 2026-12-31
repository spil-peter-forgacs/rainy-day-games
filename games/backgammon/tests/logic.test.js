'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const net = L.unpack(require('../js/brain.js'));

const rng = (a) => () => { a = (a * 48271) % 2147483647; return a / 2147483647; };
const side = (more) => { const s = new Array(26).fill(0); for (const [p, n] of Object.entries(more)) s[p] = n; return s; };
const ways = (steps) => steps.map((s) => `${s.from}/${s.to}`).sort().join(' ');

test('the rules: blocked places, hits, waiting stones, going home', () => {
  assert.equal(L.pips(L.start()), 167);
  assert.equal(L.landing(L.start(), L.start(), 24, 5), -1); // six stones of the other one stand there
  const [a, b] = L.move(side({ 8: 1 }), side({ 20: 1 }), 8, 5);
  assert.deepEqual([a[5], b[20], b[25]], [1, 0, 1]);
  assert.deepEqual(L.steps(side({ 25: 1, 6: 2 }), side({ 3: 2, 1: 1 }), [3, 2]).map((s) => s.from), [25]); // 22 is taken, 23 is free
  assert.equal(L.landing(side({ 6: 1, 3: 2 }), side({ 20: 0 }), 3, 5), -1); // one still stands further away
  assert.equal(L.landing(side({ 3: 2, 0: 13 }), side({}), 3, 5), 0);
  assert.equal(L.landing(side({ 7: 1, 3: 2 }), side({}), 3, 3), -1);
});

test('as many dice as possible have to be played, else the bigger one', () => {
  // 10 can go 6 or 1, but not both.
  const op = side({ 22: 2 }); // blocks place 3
  const list = L.plays(side({ 10: 1 }), op, [6, 1]);
  assert.ok(list.every((l) => l.steps.length === 1 ? l.steps[0].die === 6 : true));
  assert.equal(L.plays(L.start(), L.start(), [1, 1, 1, 1])[0].steps.length, 4);
  assert.equal(L.plays(side({ 25: 1 }), side({ 1: 2, 2: 2, 3: 2, 4: 2, 5: 2, 6: 2 }), [6, 5]).length, 0);
});

test('the computer knows the good openings', () => {
  for (const ahead of [0, 1]) for (const mind of [null, net]) {
    assert.equal(ways(L.think(L.start(), L.start(), [3, 1], { ahead, net: mind }).steps), '6/5 8/5');
    assert.equal(ways(L.think(L.start(), L.start(), [6, 1], { ahead, net: mind }).steps), '13/7 8/7');
    assert.equal(ways(L.think(L.start(), L.start(), [4, 2], { ahead, net: mind }).steps), '6/4 8/4');
  }
});

test('every rival beats the one before it', () => {
  const random = rng(3);
  const die = () => 1 + Math.floor(random() * 6);
  const game = (first, second) => {
    let [a, b] = [L.start(), L.start()];
    for (let turn = 0; turn < 400; turn++) {
      const [x, y] = [die(), die()];
      const play = L.think(a, b, x === y ? [x, x, x, x] : [Math.max(x, y), Math.min(x, y)], { ...(turn % 2 ? second : first), net: (turn % 2 ? second : first).brain ? net : null, random });
      if (play) for (const s of play.steps) [a, b] = L.move(a, b, s.from, s.to);
      if (a[0] === 15) return turn % 2 ? -1 : 1;
      [a, b] = [b, a];
    }
    return 0;
  };
  for (let i = 1; i < L.RIVALS.length; i++) {
    const rounds = i === 4 ? 16 : i === 3 ? 90 : 40; // the last one thinks long
    let points = 0;
    for (let g = 0; g < rounds; g++) points += game(L.RIVALS[i], L.RIVALS[i - 1]) - game(L.RIVALS[i - 1], L.RIVALS[i]);
    if (process.env.SHOW) console.log(L.RIVALS[i].name, points, 'of', rounds * 2);
    assert.ok(points > 0, `${L.RIVALS[i].name}: ${points} of ${rounds * 2}`);
  }
});

test('the game goes on from its list of turns, with the same dice', () => {
  const turns = [[]];
  let state = L.replay(5, turns);
  assert.notEqual(state.dice[0], state.dice[1]);
  for (let i = 0; i < 400 && !state.end; i++) {
    const { who, sides, left } = state;
    if (state.steps.length) { const [s] = L.think(sides[who], sides[-who], left, { net }).steps; assert.ok(L.reach(sides[who], sides[-who], left, s.from).has(s.to)); turns[turns.length - 1].push([s.from, s.die]); } else turns.push([]);
    state = L.replay(5, turns);
    for (const side of [1, -1]) assert.equal(state.sides[side].reduce((a, b) => a + b), 15);
  }
  assert.ok(state.end);
  const seen = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 1; i <= 6000; i++) seen[L.roll(9, i)[0]]++;
  assert.ok(seen.slice(1).every((n) => n > 850 && n < 1150), `${seen}`);
});
