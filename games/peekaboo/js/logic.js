/*
 * Rules of Peekaboo, without any drawing. Animals look out of COLS x ROWS holes for a moment.
 * Tapping one in time gives points, more when several are caught in a row. The hedgehog is not to
 * be tapped, and every animal that gets away unseen costs a leaf, like every wrong tap.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [COLS, ROWS] = [3, 4];
  const STEP = 1 / 60;
  const LEAVES = 5;
  const RISE = 0.14; // seconds to come up, and to go down again
  const MODES = [
    { name: 'Easy', stay: 1.7, least: 0.8, gap: 1.05, quick: 0.42 },
    { name: 'Quick', stay: 1.25, least: 0.58, gap: 0.78, quick: 0.3 },
    { name: 'Wild', stay: 1.05, least: 0.5, gap: 0.55, quick: 0.21 },
  ];
  const KINDS = ['frog', 'mole', 'mouse', 'duck', 'owl', 'hedgehog', 'star'];

  function random(state) {
    state.seed = (state.seed + 0x6D2B79F5) | 0;
    let t = Math.imul(state.seed ^ (state.seed >>> 15), 1 | state.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  const newGame = (mode, seed) => ({ mode, seed, time: 0, score: 0, caught: 0, streak: 0, leaves: LEAVES, next: 0.8, holes: new Array(COLS * ROWS).fill(null), over: false });

  /** From 0 to 1 while the game gets faster. */
  const pace = (state) => 1 - Math.exp(-state.time / 55);
  /** How far an animal has come out, 0 to 1. */
  const heightOf = (a) => Math.max(0, Math.min(1, a.t / RISE, (a.stay - a.t) / RISE));
  const worthOf = (state) => 1 + Math.min(4, Math.floor(state.streak / 5));

  function lose(state, events, hole, why) {
    state.leaves--;
    state.streak = 0;
    events.push({ type: 'lost', hole, why });
    if (state.leaves <= 0) { state.over = true; events.push({ type: 'over' }); }
  }

  function step(state, events) {
    if (state.over) return;
    state.time += STEP;
    const mode = MODES[state.mode];
    const k = pace(state);
    state.holes.forEach((a, hole) => {
      if (!a || state.over) return;
      a.t += STEP;
      if (a.t < a.stay) return;
      state.holes[hole] = null;
      if (!a.hit && a.kind !== 'hedgehog' && a.kind !== 'star') lose(state, events, hole, 'away');
    });
    state.next -= STEP;
    if (state.next > 0 || state.over) return;
    state.next = mode.gap + (mode.quick - mode.gap) * k + random(state) * 0.25;
    const empty = state.holes.map((a, i) => (a || i === state.last ? -1 : i)).filter((i) => i >= 0);
    if (empty.length < COLS * ROWS - 5) return;
    const hole = empty[Math.floor(random(state) * empty.length)];
    const luck = random(state);
    const kind = state.time > 8 && luck < 0.1 + 0.12 * k ? 'hedgehog' : luck > 0.955 ? 'star' : KINDS[Math.floor(random(state) * 5)];
    const stay = (mode.stay + (mode.least - mode.stay) * k) * (kind === 'star' ? 0.75 : 1) * (0.9 + random(state) * 0.25);
    state.holes[hole] = { kind, t: 0, stay, hit: false };
    state.last = hole;
    events.push({ type: 'up', hole, kind });
  }

  /** A tap on a hole. */
  function tap(state, hole, events) {
    const a = state.holes[hole];
    if (state.over || !a || a.hit || heightOf(a) < 0.15) return false;
    a.hit = true;
    if (a.kind === 'hedgehog') { a.stay = Math.max(a.stay, a.t + 0.5); lose(state, events, hole, 'spines'); return true; }
    state.streak++;
    state.caught++;
    const points = worthOf(state) * (a.kind === 'star' ? 5 : 1);
    state.score += points;
    if (a.kind === 'star' && state.leaves < LEAVES) state.leaves++;
    a.t = Math.max(a.t, RISE);
    a.stay = a.t + RISE + 0.12; // laughs, then goes down
    events.push({ type: 'caught', hole, kind: a.kind, points });
    return true;
  }

  return { COLS, ROWS, STEP, LEAVES, RISE, MODES, KINDS, newGame, pace, heightOf, worthOf, step, tap };
});
