/*
 * Rules of Darts, without any drawing. The middle of the board is 0,0 and its double ring ends at
 * distance 1; y points down. Everybody starts with the same number of points and has to get to
 * exactly zero. Throwing too much makes the whole turn of three darts count for nothing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]; // clockwise from the top
  // Where the rings end; a little wider than on a real board, as fingers are wider than darts.
  const RINGS = { bull: 0.05, ring: 0.115, in: 0.56, triple: 0.655, out: 0.905, double: 1 };
  const SLICE = (Math.PI * 2) / 20;

  // `off` is how far from the aim their darts land on average.
  const RIVALS = [
    { name: 'Snail', off: 0.42, start: 101 },
    { name: 'Duck', off: 0.29, start: 201 },
    { name: 'Frog', off: 0.2, start: 301 },
    { name: 'Fox', off: 0.15, start: 301 },
    { name: 'Owl', off: 0.1, start: 501 },
  ];
  const TWO = RIVALS.length; // two players
  const START = [...RIVALS.map((r) => r.start), 301];

  /** What a dart at x, y hits: { points, number, times, name }. */
  function scoreAt(x, y) {
    const far = Math.hypot(x, y);
    if (far <= RINGS.bull) return { points: 50, number: 25, times: 2, name: 'Bullseye' };
    if (far <= RINGS.ring) return { points: 25, number: 25, times: 1, name: '25' };
    if (far > RINGS.double) return { points: 0, number: 0, times: 0, name: 'Off the board' };
    const a = Math.atan2(x, -y); // clockwise from the top
    const number = ORDER[Math.floor(((a + SLICE / 2 + Math.PI * 2) % (Math.PI * 2)) / SLICE) % 20];
    const times = far > RINGS.in && far <= RINGS.triple ? 3 : far > RINGS.out ? 2 : 1;
    return { points: number * times, number, times, name: `${['', '', 'Double ', 'Triple '][times]}${number}` };
  }

  /** The middle of a field: number 1 to 20 or 25, once, twice or three times. */
  function middleOf(number, times) {
    if (number === 25) return times === 2 ? [0, 0] : [0, (RINGS.bull + RINGS.ring) / 2];
    const a = ORDER.indexOf(number) * SLICE;
    const far = times === 3 ? (RINGS.in + RINGS.triple) / 2 : times === 2 ? (RINGS.out + RINGS.double) / 2 : (RINGS.triple + RINGS.out) / 2;
    return [Math.sin(a) * far, -Math.cos(a) * far];
  }

  const newGame = (level) => ({ level, left: [START[level], START[level]], turn: 0, darts: [], begin: START[level], thrown: [0, 0], over: false });

  /**
   * One dart lands. Returns the new state and what happened: { hit, bust, won, next } where `next`
   * says that the turn is over. The darts stay in the board until clear() is called.
   */
  function throwDart(before, x, y) {
    const state = { ...before, left: before.left.slice(), thrown: before.thrown.slice(), darts: before.darts.concat([[x, y]]) };
    const hit = scoreAt(x, y);
    const me = state.turn;
    state.thrown[me]++;
    const left = state.left[me] - hit.points;
    const bust = left < 0;
    state.left[me] = bust ? state.begin : left;
    const won = left === 0;
    if (won) state.over = true;
    return { state, hit, bust, won, next: !won && (bust || state.darts.length === 3) };
  }

  /** Takes the darts out of the board; the other one is next. */
  function clear(before) {
    const turn = 1 - before.turn;
    return { ...before, turn, darts: [], begin: before.left[turn] };
  }

  /** Where to aim with so many points left: { number, times }. */
  function aimFor(left, careful = false) {
    if (left <= 20) return { number: left, times: 1 };
    if (left === 50) return { number: 25, times: 2 };
    if (left === 25) return { number: 25, times: 1 };
    if (left <= 40 && left % 2 === 0 && !careful) return { number: left / 2, times: 2 };
    if (left <= 60 && left % 3 === 0 && !careful) return { number: left / 3, times: 3 };
    if (left <= 40) return { number: left - 20, times: 1 }; // then one more single does it
    if (careful || left < 61) return { number: 20, times: 1 };
    return { number: 20, times: 3 };
  }

  /** A dart that lands somewhere around its aim. `luck` gives numbers from 0 to 1. */
  function scatter([x, y], off, luck = Math.random) {
    const far = off * Math.sqrt(-2 * Math.log(1 - luck() * 0.999)) * 0.8;
    const a = luck() * Math.PI * 2;
    return [x + Math.cos(a) * far, y + Math.sin(a) * far];
  }

  /** The throw of one of the RIVALS. */
  function rivalThrow(state, luck) {
    const { off } = RIVALS[state.level];
    const { number, times } = aimFor(state.left[state.turn], off > 0.15);
    // Somebody who throws wildly had better aim at the middle.
    const target = off > 0.35 && state.left[state.turn] > 40 ? [0, 0] : middleOf(number, times);
    return scatter(target, off, luck);
  }

  return { ORDER, RINGS, SLICE, RIVALS, TWO, START, scoreAt, middleOf, newGame, throwDart, clear, aimFor, scatter, rivalThrow };
});
