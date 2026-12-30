'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const { LAMP, CROSS, EMPTY } = L;
/** Reads a house drawn as text: # wall, digits walls with a number, . floor. */
const draw = (rows) => L.survey(rows.length, rows.join('').split('').map((c) => (c === '.' ? null : c === '#' ? -1 : Number(c))));

test('light stops at walls', () => {
  const house = draw(['.#.', '...', '...']);
  const marks = new Array(9).fill(EMPTY);
  marks[0] = LAMP;
  assert.deepEqual(house.floors.filter((c) => L.isLit(house, marks, c)), [0, 3, 6]);
  assert.deepEqual(L.faults(house, marks).lamps, []);
  marks[6] = LAMP;
  assert.deepEqual(L.faults(house, marks).lamps, [0, 6]);
});

/** Counts solutions by trying, to check the reasoning independently. Stops at two. */
function count(house, marks, c = 0) {
  while (c < marks.length && house.walls[c] !== null) c++;
  if (c === marks.length) return L.isSolved(house, marks) ? 1 : 0;
  const beside = (w) => house.beside[w].filter((d) => marks[d] === LAMP).length;
  let found = 0;
  if (!L.isLit(house, marks, c)) {
    const next = marks.slice();
    next[c] = LAMP;
    if (!L.faults(house, next).walls.length) found += count(house, next, c + 1);
  }
  if (found < 2) {
    const next = marks.slice();
    next[c] = CROSS;
    const done = house.walls.every((n, w) => n === null || n < 0 || beside(w) + house.beside[w].filter((d) => d > c).length >= n);
    if (done) found += count(house, next, c + 1);
  }
  return found;
}

test('small levels have exactly one solution', () => {
  for (const level of [1, 2, 3, 4, 5, 6, 8, 12]) {
    const { house } = L.createLevel(level);
    assert.equal(count(house, house.walls.map(() => EMPTY)), 1, `level ${level}`);
  }
});

test('levels 1-150: hints alone lead to the solution, always with a reason', () => {
  for (let level = 1; level <= 150; level++) {
    const { house, solution } = L.createLevel(level);
    const marks = house.walls.map(() => EMPTY);
    while (!L.isSolved(house, marks)) {
      const step = L.deduce(house, marks);
      assert.ok(step && step.why.length > 10, `level ${level}`);
      for (const c of step.lamps) { assert.equal(solution[c], LAMP); marks[c] = LAMP; }
      for (const c of step.crosses) { assert.notEqual(solution[c], LAMP); marks[c] = CROSS; }
    }
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(30).house.walls, L.createLevel(30).house.walls);
});
