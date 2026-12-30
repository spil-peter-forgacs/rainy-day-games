'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('links join cells that lie side by side only', () => {
  const land = L.makeLand(3, 3, 0, 1);
  assert.equal(L.linkBetween(land, 0, 1), 0);
  assert.equal(L.linkBetween(land, 4, 1), 3);
  assert.equal(L.linkBetween(land, 2, 3), -1, 'end of one row, start of the next');
  assert.equal(L.linkBetween(land, 0, 4), -1);
});

test('levels 1-120: one line, right numbers, solvable by reasoning', () => {
  for (let level = 1; level <= 120; level++) {
    const { land, counts, given, solution, path } = L.createLevel(level);
    const links = new Set(solution);
    assert.equal(new Set(path).size, path.length);
    for (let i = 1; i < path.length; i++) assert.ok(links.has(L.linkBetween(land, path[i - 1], path[i])));
    assert.equal(links.size, path.length + 1);
    assert.deepEqual(L.lineCounts(land, links, []), counts);
    const known = L.blank(land);
    for (const c of given) for (const k of land.linksOf[c]) known.link[k] = links.has(k) ? 1 : -1;
    assert.ok(L.solve(land, counts, known, L.shapeOf(level).looks) >= 0, `level ${level}`);
    for (const k of land.links) assert.equal(known.link[k] > 0, links.has(k), `level ${level}`);
  }
});

test('small levels have exactly one solution when everything is tried', () => {
  for (const level of [1, 2]) {
    const { land, counts, given, solution } = L.createLevel(level);
    const right = new Set(solution);
    const must = given.flatMap((c) => land.linksOf[c]).filter((k) => right.has(k));
    let found = 0;
    const walk = (cell, seen, links) => {
      if (cell === land.ends.get(land.EXIT)[0] && must.every((k) => links.has(k) || k === land.EXIT)) {
        const all = new Set([...links, land.EXIT]);
        if (L.lineCounts(land, all, []).every((n, i) => n === counts[i])) found++;
      }
      for (const k of land.linksOf[cell]) {
        for (const next of land.ends.get(k)) {
          if (!seen.has(next)) walk(next, new Set([...seen, next]), new Set([...links, k]));
        }
      }
    };
    const first = land.ends.get(land.ENTRANCE)[0];
    walk(first, new Set([first]), new Set([land.ENTRANCE]));
    assert.equal(found, 1);
  }
});

test('hints alone solve a level, and point out mistakes first', () => {
  for (const level of [1, 9, 25, 50]) {
    const data = L.createLevel(level);
    const { land, given, solution } = data;
    const right = new Set(solution);
    const links = new Set(given.flatMap((c) => land.linksOf[c]).filter((k) => right.has(k)));
    const marks = new Array(land.n).fill(0);
    const wrong = land.links.find((k) => !right.has(k));
    assert.equal(L.nextStep(data, new Set([...links, wrong]), marks).link, wrong);
    for (let i = 0; i < 500 && !L.isSolved(data, links); i++) {
      const step = L.nextStep(data, links, marks);
      assert.ok(step && step.why && !step.wrong);
      if (step.link !== undefined) links.add(step.link); else marks[step.cell] = step.value;
    }
    assert.ok(L.isSolved(data, links), `level ${level}`);
  }
});

test('levels are deterministic', () => {
  assert.deepEqual(L.createLevel(42).solution, L.createLevel(42).solution);
});
