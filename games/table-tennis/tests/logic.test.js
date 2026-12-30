'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic.js');

function rng(seed) {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
}

/** Plays a match for the player: runs to the ball at `speed`, off by up to `slip`. */
function play(rival, speed, slip, seed = 5) {
  const random = rng(seed);
  const state = L.newMatch(rival);
  const events = [];
  let [x, goal, last] = [0, 0, null];
  for (let i = 0; i < 2000 / L.STEP && !state.over; i++) {
    const { ball } = state;
    if (!ball && state.pause === 0 && state.server === 0) L.serve(state);
    if (ball && !ball.dead && ball.side === 1 && ball !== last) { last = ball; goal = L.crossing(ball) + (random() * 2 - 1) * slip; }
    x += Math.sign(goal - x) * Math.min(Math.abs(goal - x), speed * L.STEP);
    L.step(state, x, 0, events, random);
  }
  return { state, events };
}

test('matches end at eleven, two ahead', () => {
  for (let rival = 0; rival < 4; rival++) {
    const { state } = play(rival, 5, 0.6, rival + 3);
    assert.ok(state.over);
    const [a, b] = state.points;
    assert.ok(Math.max(a, b) >= 11 && Math.abs(a - b) >= 2);
    assert.equal(state.winner, a > b ? 0 : 1);
  }
});

test('a beginner beats the snail, and the fox beats a beginner', () => {
  const wins = (rival) => [1, 2, 3, 4, 5, 6, 7, 8].filter((seed) => play(rival, 3.6, 0.72, seed * 77).state.winner === 0).length;
  assert.ok(wins(0) >= 6);
  assert.ok(wins(3) <= 2);
});

test('standing still loses points', () => {
  const state = L.newMatch(3);
  const events = [];
  const random = rng(9);
  for (let i = 0; i < 400 / L.STEP && !state.over; i++) {
    if (!state.ball && state.pause === 0 && state.server === 0) L.serve(state);
    L.step(state, 3, 0, events, random);
  }
  assert.equal(state.winner, 1);
});

test('both serve, two times each', () => {
  const state = L.newMatch(1);
  const servers = [];
  const random = rng(4);
  for (let i = 0; i < 400 / L.STEP && servers.length < 8 && !state.over; i++) {
    if (!state.ball && state.pause === 0 && state.server === 0) L.serve(state);
    const events = [];
    const { server } = state;
    L.step(state, 3, 0, events, random);
    if (events.some((e) => e.type === 'point')) servers.push(server);
  }
  assert.deepEqual(servers, [0, 0, 1, 1, 0, 0, 1, 1]);
});

test('a smash is faster than a normal stroke', () => {
  const speed = (lift) => {
    const state = L.newMatch(0);
    state.server = 1;
    L.serve(state);
    const at = L.crossing(state.ball);
    for (let i = 0; i < 3 / L.STEP && state.ball.side === 1; i++) L.step(state, at, lift, []);
    return -state.ball.vy;
  };
  assert.ok(speed(18) > speed(0) * 1.4);
});
