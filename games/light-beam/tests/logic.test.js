'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

/** A garden from rows: > lamp to the right with `color`, / \ mirrors, h half mirror /, p prism, # hedge, 1-7 flowers. */
function garden(rows, color = 7) {
  const things = [];
  const turns = [];
  const flowers = [];
  rows.forEach((row, y) => [...row].forEach((k, x) => {
    const c = y * row.length + x;
    things[c] = k === '.' ? null : k === '>' ? { kind: 'lamp', dir: 1, color } : k === '#' ? { kind: 'hedge' } : k === 'p' ? { kind: 'prism' } : '/\\h'.includes(k) ? { kind: k === 'h' ? 'half' : 'mirror', i: turns.push(k === '\\' ? 1 : 0) - 1 } : { kind: 'flower', color: +k };
    if (things[c] && things[c].kind === 'flower') flowers.push(c);
  }));
  return { cols: rows[0].length, rows: rows.length, things, flowers, turning: turns.length, turns };
}
const gets = (g) => Object.fromEntries(L.trace(g, g.turns).got);

test('mirrors send light round the corner, hedges stop it', () => {
  assert.deepEqual(gets(garden(['..1', '...', '>./'], 1)), { 2: 1 });
  assert.deepEqual(gets(garden(['>.\\', '...', '..1'], 1)), { 8: 1 });
  assert.deepEqual(gets(garden(['..1', '..#', '>./'], 1)), {});
});

test('a prism parts white light, half mirrors double it, and colours add up', () => {
  assert.deepEqual(gets(garden(['..1..', '>.p.2', '..4..'])), { 2: 1, 9: 2, 12: 4 });
  assert.deepEqual(gets(garden(['..2..', '>.h.2'], 2)), { 2: 2, 9: 2 });
  const two = garden(['>.3', '...', '>./'], 1);
  two.things[6] = { kind: 'lamp', dir: 1, color: 2 };
  assert.deepEqual(gets(two), { 2: 3 });
});

test('light in a ring of mirrors comes to an end', () => {
  const g = garden(['./\\', '>h.', './/'], 1);
  assert.ok(L.trace(g, [0, 1, 0, 1, 0]).lines.length < 36);
});

test('every level can be solved in as many turns as it says, and not in fewer', () => {
  for (let n = 1; n <= 80; n++) {
    const g = L.createLevel(n);
    assert.equal(L.solved(g, g.start), false);
    assert.equal(L.solved(g, g.answer), true);
    assert.equal(g.answer.filter((t, i) => t !== g.start[i]).length, g.target);
    assert.ok(g.flowers.length && g.flowers.every((c) => g.things[c].color > 0));
  }
});
