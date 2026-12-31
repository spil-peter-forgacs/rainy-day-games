/*
 * Rules of Race Home, without any drawing. Four colours have four animals each. An animal waits in its nest (-1), walks round
 * the garden from step 0 to 39, and goes home over steps 40 to 43. Every colour starts ten cells further round. A six lets
 * one out of the nest and gives another throw. Who lands on somebody else sends him back to his nest.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROUND = 40;
  const HOME = 44; // steps from 40 on are the way home, one place for each animal
  const TABLES = [
    { name: 'Against one', seats: [0, 2], people: 1 }, { name: 'Against three', seats: [0, 1, 2, 3], people: 1 },
    { name: 'Two players', seats: [0, 2], people: 2 }, { name: 'Three players', seats: [0, 1, 2], people: 3 }, { name: 'Four players', seats: [0, 1, 2, 3], people: 4 },
  ];
  /** The cells of the garden path as [x, y] on a board of 11 x 11, with the clock, from the first cell of colour 0 (left arm). */
  const PATH = [];
  { let [x, y] = [0, 4]; const go = (dx, dy, n) => { for (let i = 0; i < n; i++) { PATH.push([x, y]); x += dx; y += dy; } }; for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { go(a, b, 4); go(b, -a, 4); go(a, b, 2); } }
  const turned = ([x, y], k) => { for (let i = 0; i < k; i++) [x, y] = [10 - y, x]; return [x, y]; };
  const cell = (color, step) => (color * 10 + step) % ROUND;
  /** Where an animal stands on the board. */
  function where(color, i, step) {
    if (step < 0) return turned([[0.7, 0.7], [2.3, 0.7], [0.7, 2.3], [2.3, 2.3]][i], color);
    if (step < ROUND) return PATH[cell(color, step)];
    return turned([step - ROUND + 1, 5], color);
  }
  function newGame(seats) { return { seats: seats.slice(), at: [0, 1, 2, 3].map((c) => (seats.includes(c) ? [-1, -1, -1, -1] : null)), turn: seats[0], die: 0, tries: 0, sixes: 0, winner: -1 }; }
  const waiting = (at) => at.every((s, i) => s < 0 || (s >= ROUND && ![...Array(HOME - 1 - s)].some((_, k) => !at.includes(s + 1 + k) && !at.some((o, j) => j !== i && o === s + 1 + k))));

  /** Animals that may move with this throw. */
  function moves(s, color = s.turn, die = s.die) {
    const at = s.at[color];
    const out = [];
    for (let i = 0; i < 4; i++) {
      const to = at[i] < 0 ? (die === 6 ? 0 : -1) : at[i] + die;
      if (to < 0 || to >= HOME || at.includes(to)) continue;
      if (to >= ROUND && at.some((o) => o >= ROUND && o < to && o > at[i])) continue; // nobody jumps over his own at home
      out.push(i);
    }
    // The first cell has to be cleared as long as others wait in the nest.
    const first = at.indexOf(0);
    if (first >= 0 && at.some((o) => o < 0) && out.includes(first)) return [first];
    // With a six somebody has to come out.
    if (die === 6) { const nest = out.filter((i) => at[i] < 0); if (nest.length) return nest.slice(0, 1); }
    return out;
  }
  /** Throws the die. Who has nobody on the way may try three times. */
  function roll(s, random = Math.random) { s.die = 1 + Math.floor(random() * 6); s.tries++; return s.die; }
  function next(s) { const i = s.seats.indexOf(s.turn); s.turn = s.seats[(i + 1) % s.seats.length]; s.die = 0; s.tries = 0; }
  /** Nothing can move: another try, or the next one. Gives whether the same player goes on. */
  function pass(s) { const again = s.die === 6 || (waiting(s.at[s.turn]) && s.tries < 3); if (again) { s.die = 0; return true; } next(s); return false; }
  /** Moves animal i. Gives { from, to, beaten: [color, i] or null, again }. */
  function go(s, i) {
    const color = s.turn;
    const from = s.at[color][i];
    const to = from < 0 ? 0 : from + s.die;
    s.at[color][i] = to;
    let beaten = null;
    if (to < ROUND) for (const c of s.seats) if (c !== color) { const k = s.at[c].findIndex((o) => o >= 0 && o < ROUND && cell(c, o) === cell(color, to)); if (k >= 0) { s.at[c][k] = -1; beaten = [c, k]; } }
    if (s.at[color].every((o) => o >= ROUND)) { s.winner = color; return { from, to, beaten, again: false }; }
    const again = s.die === 6;
    if (again) { s.die = 0; s.tries = 0; } else next(s);
    return { from, to, beaten, again };
  }
  /** A sensible choice: beat, get home, flee, and don't stand before others. */
  function think(s, random = Math.random) {
    const color = s.turn;
    const danger = (step) => (step < 0 || step >= ROUND ? 0 : s.seats.filter((c) => c !== color).reduce((n, c) => n + s.at[c].filter((o) => { if (o < 0) return step % 10 === 0 && cell(color, step) === c * 10; if (o >= ROUND) return false; const d = (cell(color, step) - cell(c, o) + ROUND) % ROUND; return d > 0 && d < 7 && o + d < ROUND; }).length, 0));
    const score = (i) => {
      const from = s.at[color][i];
      const to = from < 0 ? 0 : from + s.die;
      let v = random() * 0.5 + to * 0.02;
      if (to < ROUND) for (const c of s.seats) if (c !== color) { const hit = s.at[c].find((o) => o >= 0 && o < ROUND && cell(c, o) === cell(color, to)); if (hit !== undefined) v += 5 + hit * 0.2; }
      if (to >= ROUND && from < ROUND) v += 6;
      return v + danger(from) * (1 + from * 0.05) * 1.5 - danger(to) * (1 + to * 0.05) * 1.5;
    };
    const can = moves(s);
    return can.reduce((a, b) => (score(b) > score(a) ? b : a), can[0]);
  }
  return { ROUND, HOME, TABLES, PATH, where, newGame, moves, roll, pass, go, think };
});
