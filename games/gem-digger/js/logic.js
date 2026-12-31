/*
 * Rules of Gem Digger and a computer player, without any drawing.
 *
 * The ground is a list of cells, row by row: EARTH can be dug, ROCK never moves, STONE and GEM fall
 * when nothing is below them, BURROW is the way out once all gems are found, and EMPTY is a tunnel.
 * Everything happens in steps, so there is always time to think. A stone that falls on the mole
 * squashes it; one that already lies on its head stays there until the mole goes away.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Logic = factory(root.LEVELS);
})(typeof self !== 'undefined' ? self : this, function (LEVELS) {
  'use strict';

  const [EMPTY, EARTH, ROCK, STONE, GEM, BURROW] = [0, 1, 2, 3, 4, 5];
  const WAYS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // right, left, down, up
  const LAST = LEVELS.length;

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Ground made from a seed: { w, h, start: { cells, mole, left } }. */
  function make(seed, w, h, gems, stones, rocks) {
    const random = rng(seed * 7541 + w * 31 + h);
    const cells = new Array(w * h).fill(EARTH);
    const at = (x, y) => y * w + x;
    const spot = (top = 0) => at(Math.floor(random() * w), top + Math.floor(random() * (h - top)));
    for (let i = 0; i < rocks; i++) { // short walls
      let c = spot(1);
      const way = random() < 0.65 ? 1 : w;
      for (let k = 1 + Math.floor(random() * 3); k > 0 && c < w * h; k--) { cells[c] = ROCK; if (way === 1 && c % w === w - 1) break; c += way; }
    }
    for (let i = 0; i < 2 + w * h / 40; i++) { // caves
      const c = spot(1);
      for (let k = 0; k < 1 + random() * 3; k++) if (c % w + k < w) cells[c + k] = EMPTY;
    }
    for (let i = 0; i < stones; i++) cells[spot(0)] = STONE;
    const mole = Math.floor(random() * w);
    for (let i = 0; i < gems;) { const c = spot(2); if (cells[c] !== GEM && c !== mole) { cells[c] = GEM; i++; } }
    let out;
    do out = spot(h >> 1); while (cells[out] === GEM);
    cells[out] = BURROW;
    cells[mole] = EMPTY;
    const level = { w, h };
    const state = { cells, mole, left: gems, squashed: false };
    settle(level, state, [], true);
    state.left = state.cells.filter((d) => d === GEM).length;
    return { w, h, start: state };
  }

  /** Lets everything fall as far as it can. Changes the state and tells the falls: { d, from, to, hit }. */
  function settle({ w, h }, state, falls, calm = false) {
    const { cells } = state;
    for (let x = 0; x < w; x++) {
      for (let y = h - 2; y >= 0; y--) {
        const c = y * w + x;
        const d = cells[c];
        if (d !== STONE && d !== GEM) continue;
        let to = c;
        while (to + w < w * h && cells[to + w] === EMPTY && to + w !== state.mole) to += w;
        const onMole = to + w === state.mole;
        if (to === c) continue;
        cells[c] = EMPTY;
        if (onMole && d === GEM && !calm) { state.left--; falls.push({ d, from: c, to: state.mole, hit: true }); continue; }
        cells[to] = d;
        const hit = onMole && !calm;
        if (hit) state.squashed = true;
        falls.push({ d, from: c, to, hit });
      }
    }
  }

  /**
   * One step. Returns the new state with what happened: `dug`, `gem`, `push` ({ from, to }) and
   * `falls`; or null when the way is blocked.
   */
  function step(level, before, way) {
    if (before.squashed) return null;
    const { w, h } = level;
    const [x, y] = [before.mole % w, Math.floor(before.mole / w)];
    const [u, v] = [x + WAYS[way][0], y + WAYS[way][1]];
    if (u < 0 || v < 0 || u >= w || v >= h) return null;
    const to = v * w + u;
    const d = before.cells[to];
    if (d === ROCK || (d === BURROW && before.left)) return null;
    const cells = before.cells.slice();
    let push = null;
    if (d === STONE) {
      const beyond = to + (way ? -1 : 1);
      if (way > 1 || u + WAYS[way][0] < 0 || u + WAYS[way][0] >= w || cells[beyond] !== EMPTY) return null;
      cells[beyond] = STONE;
      push = { from: to, to: beyond };
    }
    const state = { cells, mole: to, left: before.left - (d === GEM ? 1 : 0), squashed: false, home: d === BURROW };
    if (d !== BURROW) cells[to] = EMPTY;
    const falls = [];
    if (!state.home) settle(level, state, falls);
    return { state, dug: d === EARTH, gem: d === GEM, push, falls };
  }

  const isDone = (state) => !!state.home;

  function createLevel(number) {
    const [seed, w, h, gems, stones, rocks, target] = LEVELS[(number - 1) % LAST];
    const again = Math.floor((number - 1) / LAST) % 2 === 1; // the second time as in a mirror
    const level = { number, target, ...make(seed, w, h, gems, stones, rocks) };
    if (again) {
      const turn = (c) => Math.floor(c / w) * w + w - 1 - (c % w);
      level.start = { ...level.start, cells: level.start.cells.map((_, c) => level.start.cells[turn(c)]), mole: turn(level.start.mole) };
    }
    return level;
  }

  /* ---------- Computer player ---------- */

  const keyOf = (s) => String.fromCharCode(s.mole + 48) + s.cells.join('');

  /** Ways to the next few gems, or to the burrow: [{ state, ways }], nearest ones first. */
  function nextGoals(level, start, most, limit) {
    const found = [];
    const seen = new Set([keyOf(start)]);
    let queue = [{ state: start, ways: null, way: -1 }];
    let count = 0;
    while (queue.length && count < limit) {
      const next = [];
      for (const node of queue) {
        for (let way = 0; way < 4; way++) {
          const result = step(level, node.state, way);
          if (!result || result.state.squashed) continue;
          const { state } = result;
          const key = keyOf(state);
          if (seen.has(key)) continue;
          seen.add(key);
          count++;
          const child = { state, from: node, way };
          if (state.left < start.left || state.home) {
            const ways = [];
            for (let k = child; k.from; k = k.from) ways.unshift(k.way);
            found.push({ state, ways });
            if (found.length >= most) return found;
          } else next.push(child);
        }
      }
      queue = next;
    }
    return found;
  }

  /** Looks for a short way to collect everything and get home. Returns a list of ways, or null. */
  function look(level, start, width, most, limit) {
    let beam = [{ state: start, route: [] }];
    let best = null;
    for (let round = 0; round < 40 && beam.length; round++) {
      const next = [];
      const known = new Set();
      for (const { state, route } of beam) {
        for (const goal of nextGoals(level, state, most, limit)) {
          const way = route.concat(goal.ways);
          if (goal.state.home) { if (!best || way.length < best.length) best = way; continue; }
          const key = keyOf(goal.state);
          if (known.has(key)) continue;
          known.add(key);
          next.push({ state: goal.state, route: way });
        }
      }
      // Few steps per gem count, and so does being near what is left.
      const value = ({ state, route }) => {
        let near = Infinity;
        let sum = 0;
        state.cells.forEach((d, c) => { if (d === GEM || (d === BURROW && !state.left)) { const far = Math.abs((c % level.w) - (state.mole % level.w)) + Math.abs(Math.floor(c / level.w) - Math.floor(state.mole / level.w)); near = Math.min(near, far); sum += far; } });
        return route.length + state.left * 6 + near + sum * 0.15;
      };
      next.sort((a, b) => value(a) - value(b));
      beam = next.slice(0, width);
      if (best) beam = beam.filter(({ route }) => route.length < best.length);
    }
    return best;
  }
  /** Looks quickly first, and only if that finds nothing more thoroughly. */
  const findRoute = (level, start) => look(level, start, 12, 6, 1400) || look(level, start, 8, 5, 900) || look(level, start, 24, 9, 2600);

  return { EMPTY, EARTH, ROCK, STONE, GEM, BURROW, WAYS, LAST, make, createLevel, step, isDone, look, findRoute };
});
