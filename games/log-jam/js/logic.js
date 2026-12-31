/* Logs on a pond of 6 by 6, and a duck that wants out on the right. No drawing in here.
   A level has pieces { line, long, down, at }: the row or column it lies in, its length, whether it lies up and down,
   and where it begins. The duck is piece 0. A state is the list of all `at`. A move is { piece, to }. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Logic = factory(root.LEVELS);
})(typeof self !== 'undefined' ? self : this, function (LEVELS) {
  'use strict';

  const N = 6;

  /** Reads 36 letters: a dot is water, D the duck, every other letter a log. */
  function read(text) {
    const names = [...new Set(text.replace(/\./g, ''))].sort((a, b) => (a === 'D' ? -1 : b === 'D' ? 1 : a < b ? -1 : 1));
    return names.map((name) => {
      const cells = [...text].flatMap((c, i) => (c === name ? [i] : []));
      const down = cells[1] - cells[0] === N;
      const [x, y] = [cells[0] % N, Math.floor(cells[0] / N)];
      return { long: cells.length, down, line: down ? x : y, at: down ? y : x };
    });
  }
  const cellsOf = (piece, at) => Array.from({ length: piece.long }, (_, i) => (piece.down ? (at + i) * N + piece.line : piece.line * N + at + i));

  function mapOf(pieces, state) {
    const map = new Int8Array(N * N).fill(-1);
    pieces.forEach((piece, k) => { for (let i = 0; i < piece.long; i++) map[piece.down ? (state[k] + i) * N + piece.line : piece.line * N + state[k] + i] = k; });
    return map;
  }
  /** How far a piece can slide: [lowest, highest] place. */
  function room(pieces, state, k, map = mapOf(pieces, state)) {
    const { long, down, line } = pieces[k];
    const free = (i) => i >= 0 && i < N && map[down ? i * N + line : line * N + i] < 0;
    let [low, high] = [state[k], state[k]];
    while (free(low - 1)) low--;
    while (free(high + long)) high++;
    return [low, high];
  }
  const slide = (state, { piece, to }) => { const next = state.slice(); next[piece] = to; return next; };
  const isDone = (pieces, state) => state[0] === N - pieces[0].long;

  function next(pieces, state) {
    const map = mapOf(pieces, state);
    const moves = [];
    for (let k = 0; k < pieces.length; k++) { const [low, high] = room(pieces, state, k, map); for (let to = low; to <= high; to++) if (to !== state[k]) moves.push({ piece: k, to }); }
    return moves;
  }

  /** The shortest way out: a list of moves, or null. */
  function solve(pieces, start) {
    const came = new Map([[start.join(''), null]]);
    let edge = [start];
    while (edge.length) {
      const later = [];
      for (const state of edge) {
        if (isDone(pieces, state)) {
          const way = [];
          for (let key = state.join(''); came.get(key); [key] = came.get(key)) way.unshift(came.get(key)[1]);
          return way;
        }
        const from = state.join('');
        for (const move of next(pieces, state)) { const s = slide(state, move); const key = s.join(''); if (!came.has(key)) { came.set(key, [from, move]); later.push(s); } }
      }
      edge = later;
    }
    return null;
  }

  function createLevel(number) {
    const [target, text] = LEVELS[(number - 1) % LEVELS.length];
    const mirror = Math.floor((number - 1) / LEVELS.length) % 2 === 1; // after the last one they come back upside down
    const pieces = read(mirror ? text.match(/.{6}/g).reverse().join('') : text);
    return { number, pieces, start: pieces.map((p) => p.at), target };
  }

  return { N, createLevel, read, cellsOf, mapOf, room, slide, isDone, next, solve };
});
