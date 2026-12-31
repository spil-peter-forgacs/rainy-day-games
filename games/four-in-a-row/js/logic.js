/*
 * Four in a row on 7 columns and 6 rows, and a computer that plays it. No drawing in here.
 * A position is a list of 42 places from the bottom left, row by row: 0 free, 1 the one who began, -1 the other.
 * The factory has no needs of its own, so the page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [W, H, ALL] = [7, 6, 42];
  const WIN = 10000;
  const ORDER = [3, 2, 4, 1, 5, 0, 6]; // the middle is worth most, so it is tried first
  const RIVALS = [
    { name: 'Snail', depth: 1, slip: 0.5 }, // `slip`: how often it doesn't look
    { name: 'Duck', depth: 2, slip: 0.2 },
    { name: 'Frog', depth: 4, slip: 0.06 },
    { name: 'Cat', depth: 6, slip: 0 },
    { name: 'Owl', depth: 42, slip: 0, ms: 900 },
  ];

  // All 69 fours, and for every place the ones it is part of.
  const FOURS = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
    const [u, v] = [x + 3 * a, y + 3 * b];
    if (u >= 0 && u < W && v < H) FOURS.push([0, 1, 2, 3].map((i) => (y + i * b) * W + x + i * a));
  }
  const PART = Array.from({ length: ALL }, (_, p) => FOURS.filter((four) => four.includes(p)));

  const place = (b, column) => { for (let p = column; p < ALL; p += W) if (!b[p]) return p; return -1; };
  const columns = (b) => ORDER.filter((c) => !b[ALL - W + c]);
  const wins = (b, p) => PART[p].some((four) => four.every((q) => b[q] === b[p]));
  /** All places of finished fours. */
  const winning = (b) => [...new Set(FOURS.filter(([p, ...rest]) => b[p] && rest.every((q) => b[q] === b[p])).flat())];
  /** Plays a list of columns from the start. */
  function replay(moves) {
    const b = new Array(ALL).fill(0);
    moves.forEach((c, i) => { b[place(b, c)] = i % 2 ? -1 : 1; });
    return b;
  }
  const status = (b) => (winning(b).length ? 'won' : b.every(Boolean) ? 'draw' : '');

  /**
   * How good it looks for the one who has 1, without looking ahead. When the board fills up, the one who began
   * gets the places in the 1st, 3rd and 5th row and the other the rest, so a three is worth most there.
   */
  function evaluate(b) {
    let sum = 0;
    for (const four of FOURS) {
      let mine = 0;
      let other = 0;
      let gap = 0;
      for (let i = 0; i < 4; i++) { const d = b[four[i]]; if (d > 0) mine++; else if (d < 0) other++; else gap = four[i]; }
      if (mine && other) continue;
      const n = mine + other;
      const odd = Math.floor(gap / W) % 2 === 0;
      const worth = n === 3 ? (odd === mine > 0 ? 60 : 18) : n === 2 ? 5 : n;
      sum += mine ? worth : -worth;
    }
    return sum;
  }

  /** The best column for `turn` with its value: { move, value, depth }. */
  function think(b, turn, { depth = 8, ms = 700, slip = 0, random = Math.random } = {}) {
    const free = columns(b);
    if (slip && random() < slip) return { move: free[Math.floor(random() * free.length)], value: 0, depth: 0 };
    const until = Date.now() + ms;
    const board = b.slice();
    let nodes = 0;
    let known = new Map(); // positions seen at this depth
    const STOP = {};
    function search(side, left, low, high, ply) {
      if (!(++nodes & 2047) && Date.now() > until) throw STOP;
      if (!left) return side * evaluate(board);
      let key = 0;
      let key2 = 0;
      if (left > 2) { // two numbers say exactly which position this is
        for (let p = 0; p < 21; p++) key = key * 3 + board[p] + 1;
        for (let p = 21; p < ALL; p++) key2 = key2 * 3 + board[p] + 1;
        key = `${key},${key2}`;
        const old = known.get(key);
        if (old && (old.kind === 0 || (old.kind > 0 && old.value >= high) || (old.kind < 0 && old.value <= low))) return old.value;
      }
      const start = low;
      let best = -Infinity;
      for (const c of ORDER) {
        const p = place(board, c);
        if (p < 0) continue;
        board[p] = side;
        const value = wins(board, p) ? WIN - ply : -search(-side, left - 1, -high, -low, ply + 1);
        board[p] = 0;
        if (value > best) best = value;
        if (best > low) low = best;
        if (low >= high) break;
      }
      if (best === -Infinity) best = 0; // full: a draw
      if (left > 2) known.set(key, { value: best, kind: best >= high ? 1 : best <= start ? -1 : 0 });
      return best;
    }
    // Of equally good columns any one can be played, so that games differ.
    let result = { move: free[0], value: 0, depth: 0 };
    const most = Math.min(depth, b.filter((d) => !d).length);
    let order = free;
    for (let d = 1; d <= most; d++) {
      try {
        known = new Map();
        const list = [];
        let top = -Infinity;
        for (const c of order) {
          const p = place(board, c);
          board[p] = turn;
          const value = wins(board, p) ? WIN - 1 : -search(-turn, d - 1, -Infinity, -(top - 1), 2);
          board[p] = 0;
          list.push([value, c]);
          if (value > top) top = value;
        }
        const good = list.filter((e) => e[0] === top);
        result = { move: good[Math.floor(random() * Math.min(good.length, 2))][1], value: top, depth: d };
        order = list.sort((x, y) => y[0] - x[0]).map((e) => e[1]);
        if (Math.abs(top) > WIN - 100) break;
      } catch (e) {
        if (e !== STOP) throw e;
        for (let p = 0; p < ALL; p++) board[p] = b[p];
        break;
      }
    }
    return result;
  }

  return { W, H, WIN, RIVALS, FOURS, place, columns, wins, winning, replay, status, evaluate, think };
});
