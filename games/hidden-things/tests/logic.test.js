'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');
const { WIDE } = require('../js/scenes.js');
const { THINGS } = require('../../../shared/scenery.js');

test('the size of every thing is known', () => {
  assert.deepEqual(Object.keys(THINGS).filter((name) => !WIDE[name]), []);
});

test('everything that is asked for can be seen and tapped, upright and lying', () => {
  for (let n = 1; n <= 300; n++) {
    const level = L.createLevel(n);
    assert.equal(level.wanted.length, Math.min(12, 5 + Math.floor(n / 4)), `level ${n}`);
    assert.equal(new Set(level.wanted).size, level.wanted.length);
    for (const view of level.views) {
      for (const name of level.wanted) {
        assert.equal(view.items.filter((i) => i.name === name).length, 1, `level ${n}: more than one ${name}`);
        const item = L.find(view, name);
        assert.ok(item.seen >= L.SEEN, `level ${n}: ${name}`);
        assert.ok(item.cx > 0 && item.cy > 0 && item.cx < view.width && item.cy < view.height);
        assert.equal(L.at(view, [name], item.cx, item.cy).name, name);
      }
    }
  }
});

test('a tap beside everything finds nothing', () => {
  const level = L.createLevel(1);
  assert.equal(L.at(level.views[0], [], 300, 300), null);
  assert.equal(L.at(level.views[0], level.wanted, -500, -500), null);
});
