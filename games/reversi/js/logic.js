/*
 * Reversi on 8 by 8 places, and a computer that plays it. No drawing in here.
 * A position is a list of 64: 0 free, 1 the one who begins, -1 the other.
 * The factory has no needs of its own, so the page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const WIN = 100000;
  const RIVALS = [
    { name: 'Snail', depth: 1, slip: 0.3, greedy: true }, // takes as many as it can: not a good idea
    { name: 'Duck', depth: 1, slip: 0.45 },
    { name: 'Frog', depth: 2, slip: 0.1 },
    { name: 'Cat', depth: 4, slip: 0 },
    { name: 'Owl', depth: 40, slip: 0, ms: 1100 },
  ];
  // Corners can never be turned; the places beside them give them away.
  const WORTH = [
    120, -25, 18, 6, 6, 18, -25, 120,
    -25, -45, -4, -4, -4, -4, -45, -25,
    18, -4, 9, 3, 3, 9, -4, 18,
    6, -4, 3, 2, 2, 3, -4, 6,
    6, -4, 3, 2, 2, 3, -4, 6,
    18, -4, 9, 3, 3, 9, -4, 18,
    -25, -45, -4, -4, -4, -4, -45, -25,
    120, -25, 18, 6, 6, 18, -25, 120,
  ];
  // From every place the eight lines to the edge.
  const RAYS = Array.from({ length: 64 }, (_, p) => {
    const lines = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const line = [];
      for (let x = (p % 8) + dx, y = Math.floor(p / 8) + dy; x >= 0 && y >= 0 && x < 8 && y < 8; x += dx, y += dy) line.push(y * 8 + x);
      if (line.length > 1) lines.push(line);
    }
    return lines;
  });
  const ORDER = Array.from({ length: 64 }, (_, i) => i).sort((a, b) => WORTH[b] - WORTH[a]);

  function start() {
    const b = new Array(64).fill(0);
    b[28] = b[35] = 1;
    b[27] = b[36] = -1;
    return b;
  }

  /** The stones that turn when `who` plays on p. */
  function turned(b, p, who) {
    if (b[p]) return [];
    const list = [];
    for (const line of RAYS[p]) {
      let i = 0;
      while (i < line.length && b[line[i]] === -who) i++;
      if (i && i < line.length && b[line[i]] === who) for (let k = 0; k < i; k++) list.push(line[k]);
    }
    return list;
  }
  function can(b, p, who) {
    if (b[p]) return false;
    for (const line of RAYS[p]) {
      let i = 0;
      while (i < line.length && b[line[i]] === -who) i++;
      if (i && i < line.length && b[line[i]] === who) return true;
    }
    return false;
  }
  const moves = (b, who) => ORDER.filter((p) => can(b, p, who));
  function play(b, p, who) {
    const next = b.slice();
    for (const q of turned(b, p, who)) next[q] = who;
    next[p] = who;
    return next;
  }
  const count = (b, who) => b.reduce((sum, d) => sum + (d === who ? 1 : 0), 0);
  /** Who plays after `who`: the other one, the same again when that one can't, or 0 at the end. */
  const after = (b, who) => (moves(b, -who).length ? -who : moves(b, who).length ? who : 0);

  /** Plays a list of places from the start: { board, turn, before } with `turn` 0 at the end. */
  function replay(list) {
    let board = start();
    let turn = 1;
    for (const p of list) { board = play(board, p, turn); turn = after(board, turn); }
    return { board, turn };
  }

  /** How good it looks for `who`. */
  function evaluate(b, who) {
    let place = 0;
    let mine = 0;
    let other = 0;
    for (let p = 0; p < 64; p++) {
      if (b[p]) { place += b[p] * who * WORTH[p]; continue; }
      if (can(b, p, who)) mine++;
      if (can(b, p, -who)) other++;
    }
    // Beside a corner that is taken already nothing can be given away.
    for (const [c, near] of [[0, [1, 8, 9]], [7, [6, 15, 14]], [56, [57, 48, 49]], [63, [62, 55, 54]]]) if (b[c]) for (const p of near) if (b[p]) place += b[p] * who * (5 - WORTH[p]);
    return place + 9 * (mine - other);
  }

  /** The best place for `turn`: { move, value, depth }. */
  function think(b, turn, { depth = 4, ms = 700, slip = 0, greedy = false, random = Math.random } = {}) {
    const free = moves(b, turn);
    if (slip && random() < slip) return { move: free[Math.floor(random() * free.length)], value: 0, depth: 0 };
    if (greedy) {
      const most = Math.max(...free.map((p) => turned(b, p, turn).length));
      const good = free.filter((p) => turned(b, p, turn).length === most);
      return { move: good[Math.floor(random() * good.length)], value: most, depth: 0 };
    }
    const until = Date.now() + ms;
    const STOP = {};
    let nodes = 0;
    function search(board, who, left, low, high) {
      if (!(++nodes & 255) && Date.now() > until) throw STOP;
      if (!left) return evaluate(board, who);
      let any = false;
      let best = -Infinity;
      for (const p of ORDER) {
        const list = turned(board, p, who);
        if (!list.length) continue;
        any = true;
        for (const q of list) board[q] = who;
        board[p] = who;
        let value;
        try { value = -search(board, -who, left - 1, -high, -low); } finally { board[p] = 0; for (const q of list) board[q] = -who; }
        if (value > best) best = value;
        if (best > low) low = best;
        if (low >= high) return best;
      }
      if (any) return best;
      if (moves(board, -who).length) return -search(board, -who, left - 1, -high, -low);
      const lead = count(board, who) - count(board, -who); // the end: now the stones count
      return lead > 0 ? WIN + lead : lead < 0 ? -WIN + lead : 0;
    }
    const empty = b.filter((d) => !d).length;
    let result = { move: free[0], value: 0, depth: 0 };
    let order = free;
    for (let d = 1; d <= Math.min(depth, empty + 2); d++) {
      try {
        const list = [];
        let top = -Infinity;
        for (const p of order) {
          const value = -search(play(b, p, turn), -turn, d - 1, -Infinity, -top + 1);
          list.push([value, p]);
          if (value > top) top = value;
        }
        const good = list.filter((e) => e[0] === top);
        result = { move: good[Math.floor(random() * good.length)][1], value: top, depth: d };
        order = list.sort((x, y) => y[0] - x[0]).map((e) => e[1]);
      } catch (e) {
        if (e !== STOP) throw e;
        break;
      }
    }
    return result;
  }

  return { RIVALS, WIN, start, turned, moves, play, count, after, replay, evaluate, think };
});
