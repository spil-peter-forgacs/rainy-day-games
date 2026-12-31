/*
 * Rules of Go on 9 by 9, and a computer that plays it by trying out many games. No drawing in here.
 *
 * Points are numbered row by row. A position is { b, turn, ko, passes, taken: [by black, by white] }: 1 is black, who
 * begins, -1 white; `ko` is the point that may not be taken back at once, or -1. A move is a point, or PASS. At the end
 * the own stones and the land round them count, and white gets KOMI points for being second.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SIZE = 9;
  const N = SIZE * SIZE;
  const PASS = N;
  const KOMI = 6.5;
  const RIVALS = [
    { name: 'Snail', games: 25, slip: 0.35 },
    { name: 'Duck', games: 150, slip: 0.12 },
    { name: 'Frog', games: 700 },
    { name: 'Cat', games: 3000, ms: 1300 },
    { name: 'Owl', games: 60000, ms: 3200 },
  ];
  const NEXT = Array.from({ length: N }, (_, s) => { const [x, y] = [s % SIZE, Math.floor(s / SIZE)]; return [y > 0 && s - SIZE, x < SIZE - 1 && s + 1, y < SIZE - 1 && s + SIZE, x > 0 && s - 1].filter((v) => v !== false); });
  const SLANT = Array.from({ length: N }, (_, s) => { const [x, y] = [s % SIZE, Math.floor(s / SIZE)]; return [[-1, -1], [1, -1], [-1, 1], [1, 1]].filter(([u, v]) => x + u >= 0 && x + u < SIZE && y + v >= 0 && y + v < SIZE).map(([u, v]) => (y + v) * SIZE + x + u); });

  const start = () => ({ b: new Array(N).fill(0), turn: 1, ko: -1, passes: 0, taken: [0, 0] });

  const seen = new Int32Array(N);
  let round = 0;
  const heap = new Int32Array(N);
  /** Whether the group at s has a free point, other than `not`. Leaves the group in heap, its size in heapSize. */
  let heapSize = 0;
  function breathes(b, s, not = -1) {
    round++;
    const who = b[s];
    heapSize = 1;
    heap[0] = s;
    seen[s] = round;
    for (let i = 0; i < heapSize; i++) for (const n of NEXT[heap[i]]) {
      if (!b[n]) { if (n !== not) return true; } else if (b[n] === who && seen[n] !== round) { seen[n] = round; heap[heapSize++] = n; }
    }
    return false;
  }
  /** Puts a stone down on the board b. Gives how many are taken, or -1 when it is not allowed; `ko` of the result is in lastKo. */
  let lastKo = -1;
  function put(b, s, who, ko) {
    if (b[s] || s === ko) return -1;
    b[s] = who;
    let taken = 0;
    let one = -1;
    for (const n of NEXT[s]) if (b[n] === -who && !breathes(b, n)) { for (let i = 0; i < heapSize; i++) b[heap[i]] = 0; taken += heapSize; one = heap[0]; }
    lastKo = -1;
    if (!taken) { if (!breathes(b, s)) { b[s] = 0; return -1; } } else if (taken === 1 && NEXT[s].every((n) => b[n] !== who) && NEXT[s].filter((n) => !b[n]).length === 1) lastKo = one;
    return taken;
  }
  function play(p, m) {
    if (m === PASS) return { ...p, turn: -p.turn, ko: -1, passes: p.passes + 1 };
    const b = p.b.slice();
    const n = put(b, m, p.turn, p.ko);
    const taken = p.taken.slice();
    taken[p.turn > 0 ? 0 : 1] += Math.max(0, n);
    return { b, turn: -p.turn, ko: lastKo, passes: 0, taken };
  }
  const moves = (p) => { const list = []; for (let s = 0; s < N; s++) if (!p.b[s] && put(p.b.slice(), s, p.turn, p.ko) >= 0) list.push(s); list.push(PASS); return list; };

  /** A point that one would only fill to one's own harm. */
  function eye(b, s, who) {
    for (const n of NEXT[s]) if (b[n] !== who) return false;
    let bad = 0;
    for (const n of SLANT[s]) if (b[n] === -who) bad++;
    return SLANT[s].length === 4 ? bad < 2 : bad < 1;
  }

  const free = new Int32Array(N);
  /** Plays on by chance until nobody can move. Works on b itself. */
  function wander(b, who, ko, luck) {
    let passes = 0;
    for (let n = 0; n < 130 && passes < 2; n++) {
      let count = 0;
      for (let s = 0; s < N; s++) if (!b[s]) free[count++] = s;
      let done = false;
      while (count) {
        const i = Math.floor(luck() * count);
        const s = free[i];
        free[i] = free[--count];
        if (eye(b, s, who) || put(b, s, who, ko) < 0) continue;
        ko = lastKo;
        done = true;
        break;
      }
      if (done) passes = 0; else { passes++; ko = -1; }
      who = -who;
    }
  }
  /** Whose every point is, at the very end of a game: 1, -1 or 0. */
  function owner(b) {
    return b.map((d, s) => { if (d) return d; let sum = 0; for (const n of NEXT[s]) sum += b[n] ? 1 : 0; if (!sum) return 0; const list = NEXT[s].map((n) => b[n]).filter(Boolean); return list.every((v) => v === list[0]) ? list[0] : 0; });
  }

  /** Which stones are lost and whose the land is, by the ends of many games. Gives { land: [1, -1, 0], dead, black, white }. */
  function count(p, games = 240, luck = Math.random) {
    const sum = new Array(N).fill(0);
    for (let i = 0; i < games; i++) { const b = p.b.slice(); wander(b, i % 2 ? 1 : -1, -1, luck); owner(b).forEach((v, s) => { sum[s] += v; }); }
    const b = p.b.slice();
    const dead = [];
    const checked = new Set();
    for (let s = 0; s < N; s++) {
      if (!p.b[s] || checked.has(s)) continue;
      breathes(p.b, s, -2);
      const list = groupOf(p.b, s);
      list.forEach((q) => checked.add(q));
      if (list.reduce((t, q) => t + sum[q] * p.b[s], 0) / list.length < -games * 0.25) list.forEach((q) => { dead.push(q); b[q] = 0; });
    }
    // Land: free points that touch only one colour.
    const land = b.slice();
    const been = new Set();
    for (let s = 0; s < N; s++) {
      if (b[s] || been.has(s)) continue;
      const area = [s];
      been.add(s);
      const touch = new Set();
      for (const q of area) for (const n of NEXT[q]) if (b[n]) touch.add(b[n]); else if (!been.has(n)) { been.add(n); area.push(n); }
      const who = touch.size === 1 ? [...touch][0] : 0;
      for (const q of area) land[q] = who;
    }
    const black = land.filter((v) => v > 0).length;
    const white = land.filter((v) => v < 0).length + KOMI;
    return { land, dead, black, white };
  }
  function groupOf(b, s) { const list = [s]; const been = new Set(list); for (const q of list) for (const n of NEXT[q]) if (b[n] === b[s] && !been.has(n)) { been.add(n); list.push(n); } return list; }

  /** Always the same chance for the same position, so a finished game keeps its result. */
  function steady(p) { let s = p.b.reduce((h, v, i) => (h * 31 + (v + 2) * (i + 7)) % 2147483646, 17) + 1; return () => { s = (s * 48271) % 2147483647; return s / 2147483647; }; }
  const result = (p) => count(p, 300, steady(p));
  function end(states) {
    const p = states[states.length - 1];
    if (p.passes < 2) return null;
    const r = result(p);
    const by = Math.abs(r.black - r.white);
    return { winner: r.black > r.white ? 1 : -1, why: `by ${by} points`, ...r };
  }

  /* ---------- The computer: a tree of tried games ---------- */

  /** Moves worth a try, the likely ones first with a small start in the count. */
  function ideas(p, last) {
    const list = [];
    const stones = p.b.filter(Boolean).length;
    for (let s = 0; s < N; s++) {
      if (p.b[s] || eye(p.b, s, p.turn)) continue;
      const b = p.b.slice();
      const n = put(b, s, p.turn, p.ko);
      if (n < 0) continue;
      const [x, y] = [s % SIZE, Math.floor(s / SIZE)];
      const edge = Math.min(x, y, SIZE - 1 - x, SIZE - 1 - y);
      let good = 0.5 + n * 0.12;
      if (edge === 0 && !n) good -= stones < 20 ? 0.3 : 0.08;
      if (edge === 1 && stones < 8) good -= 0.12;
      if (edge > 1 && stones < 10) good += 0.08;
      // Saving stones that are about to be taken, and not walking into that oneself.
      for (const q of NEXT[s]) if (p.b[q] === p.turn && !breathes(p.b, q, s)) good += 0.12;
      for (const q of NEXT[s]) if (p.b[q] === -p.turn && b[q]) { const list_ = groupOf(b, q); const air = new Set(list_.flatMap((g) => NEXT[g].filter((k) => !b[k]))); if (air.size === 1) good += 0.07; }
      const mine = groupOf(b, s);
      const air = new Set(mine.flatMap((g) => NEXT[g].filter((k) => !b[k])));
      if (air.size === 1) good -= n ? 0.05 : 0.3;
      if (last >= 0 && last < N) { const far = Math.abs(x - (last % SIZE)) + Math.abs(y - Math.floor(last / SIZE)); if (far < 4) good += 0.06; }
      list.push({ m: s, wins: good * 8, tries: 8, kids: null });
    }
    list.push({ m: PASS, wins: 3, tries: 8, kids: null });
    return list;
  }

  function think(p, { games = 500, ms = 2500, slip = 0, luck = Math.random } = {}) {
    const until = Date.now() + ms;
    // When the other one passes and one is ahead, one passes too.
    if (p.passes) { const r = result(p); if ((r.black - r.white) * p.turn > 0) return { move: PASS, score: 1 }; }
    const top = { kids: ideas(p, -1), tries: 0 };
    const real = top.kids.filter((k) => k.m !== PASS);
    if (!real.length) return { move: PASS, score: 0 };
    if (luck() < slip) return { move: real[Math.floor(luck() * real.length)].m, score: 0 };
    let n = 0;
    for (; n < games && (n % 32 || Date.now() < until); n++) {
      let node = top;
      let now = p;
      const path = [top];
      while (node.kids) {
        let best = null;
        let high = -1;
        const all = Math.log(node.tries + 9 * node.kids.length);
        for (const k of node.kids) { const v = k.wins / k.tries + 0.45 * Math.sqrt(all / k.tries); if (v > high) { high = v; best = k; } }
        node = best;
        path.push(node);
        now = play(now, node.m);
        if (now.passes > 1 || path.length > 40) break;
        if (!node.kids && node.tries > 11) node.kids = ideas(now, node.m);
      }
      const b = now.b.slice();
      if (now.passes < 2) wander(b, now.turn, now.ko, luck);
      let sum = -KOMI;
      for (const v of owner(b)) sum += v;
      const won = sum > 0 ? 1 : -1;
      let who = p.turn;
      for (let i = 1; i < path.length; i++) { path[i].tries++; if (won === who) path[i].wins++; who = -who; }
      top.tries++;
    }
    const best = top.kids.reduce((a, k) => (k.tries > a.tries ? k : a));
    const share = best.wins / best.tries;
    // Hopeless, and hardly any room left: passing is polite.
    if (share < 0.06 && p.b.filter(Boolean).length > 45) return { move: PASS, score: share, games: n };
    return { move: best.m, score: share, games: n };
  }

  const nameOf = (s) => `${'ABCDEFGHJ'[s % SIZE]}${SIZE - Math.floor(s / SIZE)}`;
  const tell = (p, m) => { if (m === PASS) return 'passes'; const n = put(p.b.slice(), m, p.turn, p.ko); return `${nameOf(m)}${n ? `, takes ${n}` : ''}`; };

  return { SIZE, N, PASS, KOMI, RIVALS, start, moves, play, end, count, tell, think, from: () => -1, to: (m) => m, name: () => 'stone', danger: () => -1 };
});
