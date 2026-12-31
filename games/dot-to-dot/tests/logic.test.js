'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const OUTLINES = require('../js/outlines.js');
const { THINGS } = require('../../../shared/scenery.js');

test('every drawing has an outline inside its box', () => {
  assert.deepEqual(Object.keys(OUTLINES).sort(), Object.keys(THINGS).sort());
  for (const name of Object.keys(OUTLINES)) for (const [x, y] of L.outlineOf(name)) assert.ok(x >= 0 && y >= 0 && x <= 160 && y <= 136, name);
});

test('the points of every level follow the outline and are not too close', () => {
  const seen = new Set();
  for (let n = 1; n <= 200; n++) {
    const level = L.createLevel(n);
    let k = 0;
    const labels = [];
    for (const [i, { name, line, points }] of level.things.entries()) {
      seen.add(name);
      assert.ok(points.length >= 7, `level ${n}, ${name}: ${points.length}`);
      assert.equal(points[0], 0);
      points.forEach((p, j) => {
        assert.ok(!j || p > points[j - 1]);
        for (const q of points.slice(0, j)) assert.ok(Math.hypot(line[p][0] - line[q][0], line[p][1] - line[q][1]) >= 9.4, `level ${n}, ${name}`);
        assert.deepEqual(L.where(level, k++), { thing: i, point: j });
      });
      labels.push(...level.things[i].labels);
    }
    assert.equal(k, level.total);
    labels.slice(1).forEach((l, i) => assert.equal(l - labels[i], level.down ? -level.step : level.step));
    assert.ok(labels.every((l) => l > 0));
  }
  assert.equal(seen.size, Object.keys(THINGS).length);
});
