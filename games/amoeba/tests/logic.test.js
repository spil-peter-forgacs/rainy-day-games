'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const luck = (seed) => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const at = (x, y) => y * L.W + x;
function draw(...rows) { const b = L.start(); rows.forEach((r, y) => [...r].forEach((ch, x) => { b[at(x + 2, y + 4)] = { X: 1, O: -1 }[ch] || 0; })); return b; }

test('five or more in a line win: across, down and slanting', () => {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const b = L.start();
    for (let k = 0; k < 4; k++) b[at(3 + dx * k, 6 + dy * k)] = 1;
    assert.equal(L.line(b, at(3, 6)), null, 'four are not enough');
    b[at(3 + dx * 4, 6 + dy * 4)] = 1;
    assert.equal(L.line(b, at(3 + dx * 2, 6 + dy * 2)).length, 5);
    b[at(3 + dx * 2, 6 + dy * 2)] = -1;
    assert.equal(L.line(b, at(3, 6)), null);
  }
  const edge = L.start();
  for (const c of [at(10, 3), at(11, 3), at(0, 4), at(1, 4), at(2, 4)]) edge[c] = 1;
  assert.equal(L.line(edge, at(11, 3)), null, 'a line ends at the edge');
});

test('good players win when they can and stop a four', () => {
  for (const rival of L.RIVALS.slice(2)) {
    const how = { ...rival, slip: 0, ms: 200, luck: luck(3) };
    assert.ok([at(2, 4), at(7, 4)].includes(L.think(draw('.XXXX.', 'OOO...'), 1, how).move), `${rival.name} wins`);
    assert.equal(L.think(draw('OXXXX.', 'OOO...'), -1, how).move, at(7, 4), `${rival.name} stops it`);
  }
});

test('the owl stops an open three and sees a win by fours', () => {
  const owl = { ...L.RIVALS[4], ms: 400, luck: luck(4) };
  assert.ok([at(2, 4), at(6, 4), at(1, 4), at(7, 4)].includes(L.think(draw('.XXX..', '..O...', '.O....'), -1, owl).move));
  // Two threes, each closed at one side, that cross in one square.
  const b = draw('OXXX...', '....X..', '....X..', '....X..', '....O..');
  const s = L.board(b);
  assert.ok(L.chain(s, 1, 9, { n: 6000 }) >= 0);
  assert.deepEqual(s.b, b, 'thinking leaves the paper as it was');
});

test('each rival is better than the one before', () => {
  const random = luck(7);
  const play = (a, b) => { const s = L.start(); let who = 1; for (let n = 0; n < L.W * L.H; n++) { const { move } = L.think(s, who, { ...(who > 0 ? a : b), luck: random, ms: 1e6 }); assert.equal(s[move], 0); s[move] = who; if (L.line(s, move)) return who; who = -who; } return 0; };
  for (let i = 1; i < 4; i++) {
    let points = 0;
    for (let k = 0; k < 12; k++) points += k % 2 ? play(L.RIVALS[i], L.RIVALS[i - 1]) : -play(L.RIVALS[i - 1], L.RIVALS[i]);
    assert.ok(points > 0, `${L.RIVALS[i].name}: ${points}`);
  }
});
