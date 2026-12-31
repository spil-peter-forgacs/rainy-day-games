/*
 * Rules of Hidden Boats, without any drawing. Each pond is N x N; boats are lists of cells that never touch each other. Both
 * throw pebbles in turns, who hits something throws again. A pond is { boats, thrown: 0 not yet, 1 water, 2 boat }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const N = 9;
  const FLEET = [5, 4, 3, 3, 2, 2];
  const RIVALS = [{ name: 'Snail', skill: 0 }, { name: 'Duck', skill: 1 }, { name: 'Frog', skill: 2 }, { name: 'Owl', skill: 3 }];

  const cellsOf = (at, long, down) => Array.from({ length: long }, (_, k) => at + k * (down ? N : 1));
  function fits(at, long, down) { const [x, y] = [at % N, Math.floor(at / N)]; return at >= 0 && x >= 0 && y >= 0 && (down ? y + long <= N : x + long <= N); }
  const near = (c) => { const [x, y] = [c % N, Math.floor(c / N)]; const out = []; for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) if (x + dx >= 0 && x + dx < N && y + dy >= 0 && y + dy < N) out.push((y + dy) * N + x + dx); return out; };
  /** Whether a boat may lie there beside the others. */
  function free(boats, cells) { const taken = new Set(boats.flatMap((b) => b.cells).flatMap(near)); return cells.every((c) => !taken.has(c)); }
  function scatter(random = Math.random) {
    for (;;) {
      const boats = [];
      for (const long of FLEET) for (let t = 0; t < 200; t++) { const down = random() < 0.5; const at = Math.floor(random() * N * N); if (!fits(at, long, down)) continue; const cells = cellsOf(at, long, down); if (free(boats, cells)) { boats.push({ at, long, down, cells }); break; } }
      if (boats.length === FLEET.length) return boats;
    }
  }
  /** The place nearest to `at` where boat `i` may lie among the others that are in the pond, or -1. */
  function nearest(boats, i, at, down, far = 99) {
    const others = boats.filter((b, k) => k !== i && b.at >= 0);
    const [x, y] = [at % N, Math.floor(at / N)];
    let best = -1;
    let least = far;
    for (let c = 0; c < N * N; c++) { if (!fits(c, boats[i].long, down)) continue; const d = Math.hypot((c % N) - x, Math.floor(c / N) - y); if (d < least && free(others, cellsOf(c, boats[i].long, down))) { best = c; least = d; } }
    return best;
  }
  /** Lays boat `i` there; with -1 it goes back to the shore. */
  function lay(boats, i, at, down) { boats[i] = { ...boats[i], at, down, cells: at < 0 ? [] : cellsOf(at, boats[i].long, down) }; }
  const ashore = () => FLEET.map((long) => ({ at: -1, long, down: false, cells: [] }));
  const ready = (boats) => boats.every((b) => b.at >= 0);
  const pond = (boats) => ({ boats, thrown: new Array(N * N).fill(0) });
  const isFound = (p, boat) => boat.cells.length > 0 && boat.cells.every((c) => p.thrown[c] === 2);
  const done = (p) => p.boats.every((b) => isFound(p, b));

  /** Throws a pebble: '' when that cell is known, 'water', 'hit' or 'found'. Water round a found boat is marked by itself. */
  function toss(p, c) {
    if (p.thrown[c]) return '';
    const boat = p.boats.find((b) => b.cells.includes(c));
    p.thrown[c] = boat ? 2 : 1;
    if (!boat) return 'water';
    if (!isFound(p, boat)) return 'hit';
    for (const k of boat.cells) for (const n of near(k)) if (!p.thrown[n]) p.thrown[n] = 1;
    return 'found';
  }
  /** What a thrower can see: known cells, and how long the boats are that are still missing. */
  const seen = (p) => ({ thrown: p.thrown.slice(), left: p.boats.filter((b) => !isFound(p, b)).map((b) => b.long), found: new Set(p.boats.filter((b) => isFound(p, b)).flatMap((b) => b.cells)) });

  /** For every cell how many ways there are for a missing boat to lie on it. */
  function chances({ thrown, left, found }) {
    const n = new Array(N * N).fill(0);
    const open = thrown.map((t, c) => t === 2 && !found.has(c));
    const any = open.some(Boolean);
    for (const long of left) for (const down of [false, true]) for (let at = 0; at < N * N; at++) {
      if (!fits(at, long, down)) continue;
      const cells = cellsOf(at, long, down);
      if (cells.some((c) => thrown[c] === 1 || found.has(c))) continue;
      const hits = cells.filter((c) => open[c]).length;
      if (any && !hits) continue;
      for (const c of cells) if (!thrown[c]) n[c] += any ? 20 ** hits : 1;
    }
    return n;
  }
  function think(p, skill, random = Math.random) {
    const s = seen(p);
    const list = s.thrown.map((_, c) => c).filter((c) => !s.thrown[c]);
    const any = () => list[Math.floor(random() * list.length)];
    if (skill === 0 && random() < 0.55) return any();
    const n = chances(s);
    const hunting = s.thrown.some((t, c) => t === 2 && !s.found.has(c));
    if (!hunting && skill < 2) return any();
    if (!hunting && skill === 2) { const some = list.filter((c) => n[c] && (c % N + Math.floor(c / N)) % 2 === 0); return some.length ? some[Math.floor(random() * some.length)] : any(); }
    const top = Math.max(...list.map((c) => n[c]));
    const best = list.filter((c) => n[c] >= top * (skill === 3 ? 0.999 : 0.5) && n[c] > 0);
    return best.length ? best[Math.floor(random() * best.length)] : any();
  }
  return { N, FLEET, RIVALS, cellsOf, fits, near, free, scatter, nearest, lay, ashore, ready, pond, isFound, done, toss, seen, chances, think };
});
