/*
 * Rules of Dominoes for two, without any drawing. A tile is a pair [a, b] with a <= b, known by its number in TILES. The line
 * is a list of { t, a, b }: the way it lies, a to the left. Everybody gets seven tiles, who can't lay one has to draw. The
 * first without tiles, or with the fewest pips when nobody can go on, gets the pips that the other one holds.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GOAL = 50;
  const DRAW = -1; // draw one, or pass when nothing is left to draw
  const TILES = [];
  for (let a = 0; a < 7; a++) for (let b = a; b < 7; b++) TILES.push([a, b]);
  const pips = (t) => TILES[t][0] + TILES[t][1];
  const sum = (hand) => hand.reduce((n, t) => n + pips(t), 0);

  function deal(random = Math.random) {
    const pack = TILES.map((_, i) => i);
    for (let i = 27; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pack[i], pack[j]] = [pack[j], pack[i]]; }
    const hands = [pack.slice(0, 7), pack.slice(7, 14)];
    // The highest double begins, or the heaviest tile.
    const best = (h) => Math.max(...h.map((t) => (TILES[t][0] === TILES[t][1] ? 100 : 0) + pips(t)));
    return { hands, stock: pack.slice(14), line: [], turn: best(hands[0]) >= best(hands[1]) ? 0 : 1, passed: 0, lacks: [[], []], phase: 'play', winners: null, worth: 0, why: '' };
  }
  const copy = (s) => ({ ...s, hands: s.hands.map((h) => h && h.slice()), stock: s.stock.slice(), line: s.line.slice(), lacks: s.lacks.map((l) => l.slice()) });
  const turn = (s) => (s.phase === 'done' ? -1 : s.turn);
  const ends = (s) => (s.line.length ? [s.line[0].a, s.line[s.line.length - 1].b] : []);

  /** Moves are tile * 2 + 0 for the left end or 1 for the right end, or DRAW. */
  function moves(s) {
    const [l, r] = ends(s);
    const out = [];
    for (const t of s.hands[s.turn]) { const [a, b] = TILES[t]; if (!s.line.length) out.push(t * 2 + 1); else { if (a === l || b === l) out.push(t * 2); if ((a === r || b === r) && l !== r) out.push(t * 2 + 1); } }
    return out.length ? out : [DRAW];
  }
  function go(s, m) {
    const me = s.turn;
    if (m === DRAW) {
      for (const e of ends(s)) if (!s.lacks[me].includes(e)) s.lacks[me].push(e);
      if (s.stock.length) { s.hands[me] = s.hands[me].concat(s.stock.pop()); s.drew = true; if (moves(s)[0] === DRAW && s.stock.length) return s; if (moves(s)[0] !== DRAW) return s; }
      s.passed++;
      if (s.passed > 1) { finish(s); return s; }
      s.turn = 1 - me;
      return s;
    }
    const t = m >> 1;
    const [a, b] = TILES[t];
    s.hands[me] = s.hands[me].filter((x) => x !== t);
    const [l, r] = ends(s);
    if (!s.line.length) s.line = [{ t, a, b }]; else if (m % 2) s.line = s.line.concat(a === r ? { t, a, b } : { t, a: b, b: a }); else s.line = [b === l ? { t, a, b } : { t, a: b, b: a }].concat(s.line);
    s.passed = 0;
    if (!s.hands[me].length) { finish(s); return s; }
    s.turn = 1 - me;
    return s;
  }
  function finish(s) {
    const n = s.hands.map(sum);
    s.phase = 'done';
    const out = s.hands.findIndex((h) => !h.length);
    s.winners = out >= 0 ? [out] : n[0] === n[1] ? [] : [n[0] < n[1] ? 0 : 1];
    s.worth = s.winners.length ? (out >= 0 ? n[1 - out] : Math.abs(n[0] - n[1])) : 0;
    s.why = out >= 0 ? 'out' : 'shut';
  }
  const gain = (s, seat) => (s.winners.length ? (s.winners[0] === seat ? 1 : -1) * (6 + s.worth) : 0);

  function view(s, seat) { const v = copy(s); v.count = s.hands.map((h) => h.length); v.hands = s.hands.map((h, p) => (p === seat ? h.slice() : null)); v.stock = s.stock.map(() => -1); return v; }
  function fill(v, seat, random) {
    const s = copy(v);
    const other = 1 - seat;
    const known = new Set(v.hands[seat].concat(v.line.map((x) => x.t)));
    const rest = TILES.map((_, i) => i).filter((t) => !known.has(t));
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    // Who had to draw at some numbers hardly has them.
    const odd = (t) => TILES[t].some((n) => v.lacks[other].includes(n)) && random() < 0.75;
    const sorted = rest.map((t) => [odd(t) ? 1 : 0, t]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    s.hands[other] = sorted.slice(0, v.count[other]);
    s.stock = sorted.slice(v.count[other]);
    for (let i = s.stock.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [s.stock[i], s.stock[j]] = [s.stock[j], s.stock[i]]; }
    return s;
  }
  function quick(s, random) {
    const can = moves(s);
    if (can.length === 1) return can[0];
    const hand = s.hands[s.turn];
    const score = (m) => { const t = m >> 1; const [a, b] = TILES[t]; const same = hand.filter((x) => x !== t && (TILES[x].includes(a) || TILES[x].includes(b))).length; return pips(t) * 0.6 + (a === b ? 3 : 0) + same + random() * 2; };
    return can.reduce((x, y) => (score(y) > score(x) ? y : x));
  }

  /**
   * Places for the line, counted in half tiles: it runs right and down, and left and up, and turns at the edges. Doubles
   * stand across. `turn` 0 has a to the left, 90 a on top and 180 a to the right.
   */
  function lay(line, first, wide) {
    if (!line.length) return [];
    const out = new Array(line.length);
    const at = line.findIndex((x) => x.t === first);
    const mid = at < 0 ? 0 : at;
    const dbl = (x) => x.a === x.b;
    const m = line[mid];
    out[mid] = { ...m, x: 0, y: 0, w: dbl(m) ? 1 : 2, h: dbl(m) ? 2 : 1, dir: 0 };
    // One arm: sign 1 goes to the right and then down, -1 mirrors it.
    const arm = (list, sign, put) => {
      let dir = 0; // 0 along, 1 down, 2 back
      let [x, y] = [out[mid].w / 2, 0]; // the point where the next tile begins
      let rows = 0;
      list.forEach((tile, i) => {
        const d = dbl(tile);
        const long = d ? 1 : 2;
        const goes = rows % 2 ? -1 : 1;
        if (dir === 0 && goes * x + long > wide / 2) { dir = 1; x -= goes * 0.5; y += i ? 0.5 : dbl(m) ? 1 : 0.5; if (i && dbl(list[i - 1])) y += 0.5; }
        if (dir === 0) { put(i, { x: sign * (x + (goes * long) / 2), y: sign * y, w: long, h: d ? 2 : 1, turn: rows % 2 ? 180 : 0 }); x += goes * long; } else {
          // Straight down with one tile, then back along the next row.
          put(i, { x: sign * x, y: sign * (y + long / 2), w: d ? 2 : 1, h: long, turn: 90 });
          y += long;
          if (!d) { rows++; dir = 0; y -= 0.5; x += rows % 2 ? -0.5 : 0.5; }
        }
      });
    };
    arm(line.slice(mid + 1), 1, (i, p) => { out[mid + 1 + i] = { ...line[mid + 1 + i], ...p }; });
    arm(line.slice(0, mid).reverse(), -1, (i, p) => { const k = mid - 1 - i; out[k] = { ...line[k], ...p }; });
    return out;
  }
  return { GOAL, DRAW, TILES, pips, sum, deal, copy, turn, ends, moves, go, gain, view, fill, quick, lay };
});
