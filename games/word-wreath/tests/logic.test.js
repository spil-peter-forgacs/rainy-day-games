'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

test('words need every letter as often as they use it', () => {
  assert.ok(L.makes('garden', 'range'));
  assert.ok(!L.makes('garden', 'egg'));
  assert.equal(new Set(L.WORDS).size, L.WORDS.length);
  assert.ok(L.WORDS.every((w) => /^[a-z]{3,7}$/.test(w)));
});

test('200 crosswords hang together and only hold real words', () => {
  const seen = new Set();
  for (let n = 1; n <= 200; n++) {
    const level = L.createLevel(n);
    const [size, many] = L.shapeOf(n);
    assert.equal(level.letters.length, size);
    assert.ok(level.words.length >= many - 1 && level.words.length <= many, `level ${n}: ${level.words.length} of ${many}`);
    assert.ok(level.words.some((e) => e.word.length === size));
    assert.ok(level.w <= 10 && level.h <= 9);
    const grid = new Map();
    for (const e of level.words) {
      assert.ok(L.makes(level.letters, e.word));
      for (const [x, y, c] of L.cellsOf(e)) { assert.ok(x >= 0 && y >= 0 && x < level.w && y < level.h); assert.ok(!grid.has(`${x},${y}`) || grid.get(`${x},${y}`) === c); grid.set(`${x},${y}`, c); }
    }
    // Read all rows and columns: every run of two or more letters has to be one of the words.
    const runs = [];
    for (let y = 0; y < level.h; y++) runs.push(...Array.from({ length: level.w }, (_, x) => grid.get(`${x},${y}`) || ' ').join('').split(' '));
    for (let x = 0; x < level.w; x++) runs.push(...Array.from({ length: level.h }, (_, y) => grid.get(`${x},${y}`) || ' ').join('').split(' '));
    assert.deepEqual(runs.filter((r) => r.length > 1).sort(), level.words.map((e) => e.word).sort(), `level ${n}`);
    const todo = [[...grid.keys()][0]];
    const met = new Set(todo);
    while (todo.length) { const [x, y] = todo.pop().split(',').map(Number); for (const k of [`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`]) if (grid.has(k) && !met.has(k)) { met.add(k); todo.push(k); } }
    assert.equal(met.size, grid.size, `level ${n} falls apart`);
    if (n <= 60) { const key = [...level.letters].sort().join(''); assert.ok(!seen.has(key), `level ${n} comes twice`); seen.add(key); }
    if (process.env.SHOW && n < 40) console.log(n, level.letters, level.words.map((e) => e.word).join(' '), '+', level.extra.join(' '));
  }
});

test('hints alone fill the whole crossword', () => {
  const level = L.createLevel(20);
  const state = { found: [], shown: [] };
  for (let i = 0; i < 99; i++) { const h = L.hint(level, state); if (!h) break; state.shown.push(h.cell); }
  assert.equal(L.complete(level, state).length, level.words.length);
});
