/*
 * Rules of Mill, and what the computer needs to look ahead. Points 0 to 23 lie on three squares, each from its upper left
 * corner round with the clock: 0 to 7 outside, 8 to 15, 16 to 23 inside. A position is { b: 1, -1 or 0 for each point, turn,
 * hand: [men of 1, men of -1], calm }. A move is a number: from * 625 + to * 25 + take, where from is 24 for a new man and
 * take is 24 when nothing is taken.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/thinker.js'));
  else { root.Logic = factory(root.Thinker); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function (Thinker) {
  'use strict';

  const NONE = 24;
  const RIVALS = [
    { name: 'Snail', depth: 1, slip: 0.45, ms: 200 }, { name: 'Duck', depth: 2, slip: 0.18, ms: 300 }, { name: 'Frog', depth: 3, slip: 0.05, ms: 500 },
    { name: 'Cat', depth: 5, slip: 0, ms: 900 }, { name: 'Owl', depth: 12, slip: 0, ms: 1500 },
  ];
  const SPOT = [[0, 0], [3, 0], [6, 0], [6, 3], [6, 6], [3, 6], [0, 6], [0, 3]];
  /** Where a point is, from 0 to 6. */
  const where = (p) => { const r = Math.floor(p / 8); const [x, y] = SPOT[p % 8]; return [r + (x * (6 - 2 * r)) / 6, r + (y * (6 - 2 * r)) / 6]; };
  const NEXT = Array.from({ length: 24 }, (_, p) => { const [r, k] = [Math.floor(p / 8), p % 8]; const list = [r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8)]; if (k % 2) { if (r > 0) list.push(p - 8); if (r < 2) list.push(p + 8); } return list; });
  const MILLS = [];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k += 2) MILLS.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
  for (let k = 1; k < 8; k += 2) MILLS.push([k, k + 8, k + 16]);
  const IN = Array.from({ length: 24 }, (_, p) => MILLS.filter((m) => m.includes(p)));

  const from = (m) => Math.floor(m / 625);
  const to = (m) => Math.floor(m / 25) % 25;
  const take = (m) => m % 25;
  const start = () => ({ b: new Array(24).fill(0), turn: 1, hand: [9, 9], calm: 0 });
  const copy = (p) => ({ b: p.b.slice(), turn: p.turn, hand: p.hand.slice(), calm: p.calm });
  const side = (who) => (who > 0 ? 0 : 1);
  const men = (p, who) => p.b.reduce((n, d) => n + (d === who ? 1 : 0), 0) + p.hand[side(who)];
  const closes = (b, at, who, gone = -1) => IN[at].some((m) => m.every((q) => q === at || (q !== gone && b[q] === who)));
  const inMill = (b, q) => IN[q].some((m) => m.every((o) => b[o] === b[q]));

  function moves(p, onlyTaking = false) {
    const { b, turn } = p;
    const out = [];
    const put = (f, t) => {
      if (!closes(b, t, turn, f)) { if (!onlyTaking) out.push(f * 625 + t * 25 + NONE); return; }
      // A man in a mill is safe as long as there are others.
      const others = [];
      for (let q = 0; q < 24; q++) if (b[q] === -turn) others.push(q);
      const loose = others.filter((q) => !inMill(b, q));
      for (const q of loose.length ? loose : others) out.push(f * 625 + t * 25 + q);
    };
    if (p.hand[side(turn)]) { for (let t = 0; t < 24; t++) if (!b[t]) put(NONE, t); return out; }
    const mine = [];
    for (let q = 0; q < 24; q++) if (b[q] === turn) mine.push(q);
    if (mine.length < 3) return out;
    for (const f of mine) { if (mine.length === 3) { for (let t = 0; t < 24; t++) if (!b[t]) put(f, t); } else for (const t of NEXT[f]) if (!b[t]) put(f, t); }
    return out;
  }
  function make(p, m) {
    const [f, t, k] = [from(m), to(m), take(m)];
    const back = p.calm;
    if (f === NONE) p.hand[side(p.turn)]--; else p.b[f] = 0;
    p.b[t] = p.turn;
    if (k !== NONE) p.b[k] = 0;
    p.calm = f === NONE || k !== NONE ? 0 : p.calm + 1;
    p.turn = -p.turn;
    return back;
  }
  function unmake(p, m, back) {
    const [f, t, k] = [from(m), to(m), take(m)];
    p.turn = -p.turn;
    p.calm = back;
    if (k !== NONE) p.b[k] = -p.turn;
    p.b[t] = 0;
    if (f === NONE) p.hand[side(p.turn)]++; else p.b[f] = p.turn;
  }
  const play = (p, m) => { const q = copy(p); make(q, m); return q; };
  /** null while the game goes on, else { winner: 1, -1 or 0, why }. */
  function end(p) {
    if (men(p, p.turn) < 3) return { winner: -p.turn, why: 'only two men are left' };
    if (!moves(p).length) return { winner: -p.turn, why: 'no man can move' };
    if (p.calm >= 50) return { winner: 0, why: 'fifty moves without a mill' };
    return null;
  }
  function score(p) {
    let v = (men(p, p.turn) - men(p, -p.turn)) * 100;
    for (let q = 0; q < 24; q++) { const d = p.b[q]; if (!d) continue; let free = 0; for (const n of NEXT[q]) if (!p.b[n]) free++; v += d * p.turn * (free * 5 + NEXT[q].length * 2); }
    for (const m of MILLS) { const s = p.b[m[0]] + p.b[m[1]] + p.b[m[2]]; const n = (p.b[m[0]] ? 1 : 0) + (p.b[m[1]] ? 1 : 0) + (p.b[m[2]] ? 1 : 0); if (s === 3 * p.turn) v += 22; else if (s === -3 * p.turn) v -= 22; else if (n === 2 && Math.abs(s) === 2) v += (s > 0 ? 1 : -1) * p.turn * 14; }
    return v;
  }
  const hash = (p) => { let h = p.turn > 0 ? 1 : 2; for (let q = 0; q < 24; q++) h = (h * 3 + p.b[q] + 1) % 4503599627370449; return h * 2 + (p.hand[0] + p.hand[1] ? 1 : 0); };
  const rules = { copy, list: moves, make, unmake, score, gain: (p, m) => (take(m) === NONE ? 0 : 100), hash, check: () => false, illegal: () => false, stuck: -100000 };
  function think(p, options = {}) { return Thinker(rules, p, options); }

  return { NONE, RIVALS, NEXT, MILLS, where, from, to, take, start, copy, moves, play, end, men, inMill, think };
});
