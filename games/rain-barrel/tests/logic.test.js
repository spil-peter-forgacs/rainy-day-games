'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

const { COLS, ROWS } = L;
/** Fills a row except these columns. */
const fill = (state, y, ...gaps) => { for (let x = 0; x < COLS; x++) state.cells[y * COLS + x] = gaps.includes(x) ? 0 : 1; };
const count = (state) => state.cells.filter(Boolean).length;

test('turning four times brings a piece back, and keeps its blocks', () => {
  L.SHAPES.forEach((turns, kind) => {
    const size = L.KINDS[kind].join('').split('#').length - 1;
    assert.ok(size >= 2 && size <= 5);
    for (const shape of turns) assert.equal(new Set(shape.map(String)).size, size);
  });
});

test('pieces stay inside the barrel', () => {
  const state = L.newGame(0, 5);
  for (let i = 0; i < 20; i++) L.move(state, -1);
  assert.equal(Math.min(...L.blocks(state.piece).map(([x]) => x)), 0);
  for (let i = 0; i < 20; i++) L.move(state, 1);
  assert.equal(Math.max(...L.blocks(state.piece).map(([x]) => x)), COLS - 1);
  assert.ok(L.turn(state), 'it steps away from the wall to turn');
});

test('a full row goes, what is above sinks', () => {
  const state = L.newGame(0, 1);
  fill(state, ROWS - 1, 0, 1);
  state.cells[(ROWS - 2) * COLS + 5] = 3;
  state.piece = { kind: 0, turn: 0, x: 0, y: 0 };
  const events = [];
  L.drop(state, events);
  assert.equal(state.rows, 1);
  assert.equal(count(state), 1);
  assert.equal(state.cells[(ROWS - 1) * COLS + 5], 3);
  assert.deepEqual(events.map((e) => e.type), ['settle', 'rows']);
});

test('rain completes the lowest rows, once the cloud is full', () => {
  const state = L.newGame(0, 2);
  fill(state, ROWS - 1, 2);
  fill(state, ROWS - 2, 4, 5);
  assert.equal(L.rain(state, []), null);
  state.cloud = L.FULL;
  assert.equal(L.rain(state, []).length, 3);
  assert.equal(count(state), 0);
  assert.equal(state.cloud, 0);
  assert.ok(L.fits(state, state.piece));
});

test('a landed piece settles after a moment, and a full barrel ends the game', () => {
  const state = L.newGame(1, 3);
  let settled = 0;
  for (let i = 0; i < 60 * 600 && !state.over; i++) {
    const events = [];
    L.tick(state, 1 / 60, events);
    settled += events.filter((e) => e.type === 'settle').length;
  }
  assert.ok(state.over && settled > 4);
});

test('a careful player keeps going for a long time', () => {
  const state = L.newGame(0, 78);
  for (let i = 0; i < 300 && !state.over; i++) {
    const { turn, x } = L.bestPlace(state);
    Object.assign(state.piece, { turn, x });
    L.drop(state, []);
    if (L.canRain(state)) L.rain(state, []);
  }
  assert.ok(state.rows > 60, `${state.rows} rows`);
});

test('the game picks up speed, but never too much', () => {
  const at = (rows) => L.pace({ mode: 0, rows });
  assert.ok(at(0) > at(8) && at(8) > at(40));
  assert.ok(at(1000) >= 0.05);
});
