'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const SIGNS = ' :#o*X';
/** Ground from a drawing; @ is the mole. */
function ground(...rows) {
  const text = rows.join('');
  const cells = Array.from(text, (c) => Math.max(0, SIGNS.indexOf(c)));
  return { level: { w: rows[0].length, h: rows.length }, state: { cells, mole: text.indexOf('@'), left: cells.filter((d) => d === L.GEM).length, squashed: false } };
}
const draw = ({ w }, s) => s.cells.map((d, c) => (c === s.mole ? '@' : SIGNS[d]) + ((c + 1) % w ? '' : '|')).join('');
const go = ({ level, state }, ...ways) => { let r; let s = state; for (const way of ways) { r = L.step(level, s, way); if (!r) return null; s = r.state; } return { ...r, text: draw(level, s) }; };

test('digging, rocks and the edge', () => {
  assert.equal(go(ground('@::', ':#:'), 0).text, ' @:|:#:|');
  assert.equal(go(ground('@::', ':#:'), 0, 2), null);
  assert.equal(go(ground('@::', ':#:'), 1), null);
});

test('stones fall when nothing is below them, on the head they rest', () => {
  assert.equal(go(ground('o:', '@:', '::'), 0).text, ' :|o@|::|');
  const stay = ground('o:', '::', '@:');
  assert.equal(go(stay, 3).state.squashed, false); // dug up to just below the stone
  assert.ok(go(stay, 3, 2).state.squashed); // it follows and hits
});

test('stones can be pushed to the side only, and fall behind an edge', () => {
  assert.equal(go(ground('@o :', ':: :'), 0).text, ' @ :|::o:|');
  assert.equal(go(ground('@oo ', '::::'), 0), null);
  assert.equal(go(ground('@:', 'o:', ' :'), 2), null);
});

test('gems are found, also when they fall down to the mole, and open the burrow', () => {
  const g = ground('@*X');
  assert.equal(go(ground('@X*'), 0), null);
  const end = go(g, 0, 0);
  assert.ok(L.isDone(end.state));
  const falls = go(ground('*:', '::', '@:'), 3, 2);
  assert.equal(falls.state.left, 0);
  assert.ok(!falls.state.squashed);
});

test('every ground can be finished, and never starts with something in the air', () => {
  for (let n = 1; n <= L.LAST * 2; n += n < 20 ? 1 : 13) {
    const level = L.createLevel(n);
    assert.ok(level.start.left >= 3);
    const route = L.findRoute(level, level.start);
    assert.ok(route, `level ${n}`);
    let state = level.start;
    for (const way of route) state = L.step(level, state, way).state;
    assert.ok(L.isDone(state));
    level.start.cells.forEach((d, c) => { if ((d === L.STONE || d === L.GEM) && c + level.w < level.w * level.h && c + level.w !== level.start.mole) assert.notEqual(level.start.cells[c + level.w], L.EMPTY); });
  }
});
