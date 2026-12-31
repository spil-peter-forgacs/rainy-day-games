/*
 * All rules of Shogi, without any drawing. Looking ahead is done by shared/thinker.js.
 *
 * The board has 9 by 9 squares, row by row from the top. Pieces are 1 to 8 (pawn, lance, knight, silver, gold, bishop,
 * rook, king), 8 more when promoted, below zero for the side at the top. A position is { b, hands, turn }: hands[0] is
 * what the side at the bottom has in hand, as counts for kind 1 to 7. A move is from + 128 * to + 16384 * promote; a
 * piece from the hand comes from 80 + kind, and from 100 + kind for the side at the top.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/thinker.js'));
  else { root.Logic = factory(root.Thinker); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function (Thinker) {
  'use strict';

  const [PAWN, LANCE, KNIGHT, SILVER, GOLD, BISHOP, ROOK, KING] = [1, 2, 3, 4, 5, 6, 7, 8];
  const NAMES = ['', 'pawn', 'lance', 'knight', 'silver', 'gold', 'bishop', 'rook', 'king', 'gold pawn', 'gold lance', 'gold knight', 'gold silver', '', 'horse', 'dragon'];
  const RIVALS = [
    { name: 'Snail', depth: 1, noise: 130, slip: 0.3, calmly: false },
    { name: 'Duck', depth: 2, noise: 80, slip: 0.08 },
    { name: 'Frog', depth: 3, noise: 25, ms: 1500 },
    { name: 'Cat', depth: 4, noise: 0, ms: 1300 },
    { name: 'Owl', depth: 30, noise: 0, ms: 3000 },
  ];
  const WORTH = [0, 100, 300, 330, 480, 540, 780, 960, 10000, 520, 510, 520, 530, 0, 1050, 1250];
  const HELD = [0, 115, 320, 350, 510, 570, 830, 1020]; // in hand a piece is worth a little more
  const HAND = 80;
  const from = (m) => m & 127;
  const to = (m) => (m >> 7) & 127;
  const promo = (m) => m >> 14;
  const pack = (a, b, c = 0) => a | (b << 7) | (c << 14);
  const kindOf = (f) => (f - HAND) % 20;
  const xOf = (s) => s % 9;
  const yOf = (s) => Math.floor(s / 9);
  const inside = (x, y) => x >= 0 && y >= 0 && x < 9 && y < 9;

  // Steps and lines for the side at the bottom, up is -1.
  const [N, NE, E, SE, S, SW, W, NW] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  const G = [N, NE, NW, E, W, S];
  const STEPS = [[], [N], [], [[-1, -2], [1, -2]], [N, NE, NW, SE, SW], G, [], [], [N, NE, E, SE, S, SW, W, NW], G, G, G, G, [], [N, E, S, W], [NE, SE, SW, NW]];
  const LINES = [[], [], [N], [], [], [], [NE, SE, SW, NW], [N, E, S, W], [], [], [], [], [], [], [NE, SE, SW, NW], [N, E, S, W]];
  const table = (who, use) => use.map((list) => Array.from({ length: 81 }, (_, s) => list.map(([u, v]) => { const line = []; for (let x = xOf(s) + u, y = yOf(s) + v * who; inside(x, y); x += u, y += v * who) line.push(y * 9 + x); return line; }).filter((l) => l.length)));
  const step = [1, -1].map((who) => table(who, STEPS).map((k) => k.map((lines) => lines.map((l, i) => l[0]))));
  // The knight jumps, so its table is made by hand.
  [1, -1].forEach((who, i) => { step[i][KNIGHT] = Array.from({ length: 81 }, (_, s) => [[-1, -2], [1, -2]].map(([u, v]) => [xOf(s) + u, yOf(s) + v * who]).filter(([x, y]) => inside(x, y)).map(([x, y]) => y * 9 + x)); });
  const ray = [1, -1].map((who) => table(who, LINES));
  const side = (who) => (who > 0 ? 0 : 1);
  const zone = (s, who) => (who > 0 ? s < 27 : s > 53);
  const depthOf = (s, who) => (who > 0 ? yOf(s) : 8 - yOf(s)); // 0 is the far edge
  const dead = (kind, s, who) => (kind === PAWN || kind === LANCE ? depthOf(s, who) < 1 : kind === KNIGHT && depthOf(s, who) < 2);

  function start() {
    const b = new Array(81).fill(0);
    [2, 3, 4, 5, 8, 5, 4, 3, 2].forEach((d, x) => { b[x] = -d; b[72 + x] = d; b[18 + x] = -1; b[54 + x] = 1; });
    b[10] = -ROOK; b[16] = -BISHOP; b[64] = BISHOP; b[70] = ROOK;
    return { b, hands: [new Array(8).fill(0), new Array(8).fill(0)], turn: 1 };
  }

  function list(p, only) {
    const { b, turn } = p;
    const i = side(turn);
    const out = [];
    const put = (s, g, d) => {
      const there = b[g] * turn;
      if (there > 0 || (only && !there)) return;
      const can = d < 8 && d !== GOLD && (zone(s, turn) || zone(g, turn));
      if (can) out.push(pack(s, g, 1));
      if (!dead(d, g, turn) && !(can && only && (d === PAWN || d >= BISHOP))) out.push(pack(s, g));
    };
    for (let s = 0; s < 81; s++) {
      const d = b[s] * turn;
      if (d <= 0) continue;
      for (const g of step[i][d][s]) put(s, g, d);
      for (const line of ray[i][d][s]) for (const g of line) { put(s, g, d); if (b[g]) break; }
    }
    if (only) return out;
    const hand = p.hands[i];
    for (let kind = 1; kind < 8; kind++) {
      if (!hand[kind]) continue;
      for (let g = 0; g < 81; g++) {
        if (b[g] || dead(kind, g, turn)) continue;
        if (kind === PAWN) { let two = false; for (let y = xOf(g); y < 81; y += 9) if (b[y] === PAWN * turn) two = true; if (two) continue; }
        out.push(pack(HAND + i * 20 + kind, g));
      }
    }
    return out;
  }
  const kingOf = (b, who) => b.indexOf(KING * who);
  /** Whether the king of `who` can be taken. Looks from the king outwards, with the eyes of the other side. */
  function danger(b, who) {
    const k = kingOf(b, who);
    if (k < 0) return true;
    const mine = side(who);
    // A piece reaches the king when the same piece of the king's side, standing on the king, reaches it.
    for (const d of [1, 3, 4, 5, 8, 14, 15]) for (const g of step[mine][d][k]) { const e = -b[g] * who; if (e === d || (d === 5 && e > 8 && e < 13)) return true; }
    for (const d of [2, 6, 7]) for (const line of ray[mine][d][k]) for (const g of line) { const e = -b[g] * who; if (!b[g]) continue; if (e === d || (d > 5 && e === d + 8)) return true; break; }
    return false;
  }

  function score(p) {
    let sum = 0;
    const kings = [kingOf(p.b, 1), kingOf(p.b, -1)];
    for (let s = 0; s < 81; s++) {
      const d = p.b[s];
      if (!d) continue;
      const who = d > 0 ? 1 : -1;
      const kind = d * who;
      let v = WORTH[kind];
      if (kind === KING) { v += depthOf(s, who) > 6 ? 40 + Math.abs(xOf(s) - 4) * 14 : -40; } else {
        const other = kings[who > 0 ? 1 : 0];
        const own = kings[who > 0 ? 0 : 1];
        const far = (k) => Math.max(Math.abs(xOf(s) - xOf(k)), Math.abs(yOf(s) - yOf(k)));
        if (kind > 2 && kind !== 6 && kind !== 7) { v += Math.max(0, 5 - far(other)) * 9; if (kind === GOLD || kind === SILVER) v += Math.max(0, 3 - far(own)) * 16; }
        if (kind === PAWN) v += (8 - depthOf(s, who)) * 3;
      }
      sum += v * who;
    }
    for (let kind = 1; kind < 8; kind++) sum += (p.hands[0][kind] - p.hands[1][kind]) * HELD[kind];
    return sum * p.turn;
  }

  let seed = 91;
  const random = () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ (seed >>> 13)) >>> 0) % 67108864; };
  const Z = Array.from({ length: 81 * 31 }, () => [random(), random()]);
  const H = Array.from({ length: 2 * 8 * 19 }, () => [random(), random()]);
  function hash(p) {
    let [h, l] = [p.turn > 0 ? 1 : 2, 3];
    for (let s = 0; s < 81; s++) if (p.b[s]) { const z = Z[s * 31 + p.b[s] + 15]; h ^= z[0]; l ^= z[1]; }
    for (let i = 0; i < 2; i++) for (let k = 1; k < 8; k++) if (p.hands[i][k]) { const z = H[(i * 8 + k) * 19 + p.hands[i][k]]; h ^= z[0]; l ^= z[1]; }
    return h * 67108864 + l;
  }

  const rules = {
    stuck: true, score, hash, list,
    copy: (p) => ({ b: p.b.slice(), hands: p.hands.map((h) => h.slice()), turn: p.turn }),
    make(p, m) {
      const [f, g] = [from(m), to(m)];
      const i = side(p.turn);
      const back = [p.b[g], 0];
      if (f > HAND) { const kind = kindOf(f); p.hands[i][kind]--; p.b[g] = kind * p.turn; } else {
        back[1] = p.b[f];
        if (p.b[g]) p.hands[i][Math.abs(p.b[g]) % 8 || 8]++;
        p.b[g] = p.b[f] + (promo(m) ? 8 * p.turn : 0);
        p.b[f] = 0;
      }
      p.turn = -p.turn;
      return back;
    },
    unmake(p, m, [taken, piece]) {
      const [f, g] = [from(m), to(m)];
      p.turn = -p.turn;
      const i = side(p.turn);
      if (f > HAND) { p.hands[i][kindOf(f)]++; p.b[g] = 0; return; }
      if (taken) p.hands[i][Math.abs(taken) % 8 || 8]--;
      p.b[f] = piece;
      p.b[g] = taken;
    },
    gain(p, m) { const d = Math.abs(p.b[to(m)]); const f = from(m); return (d ? WORTH[d] * 2 - (f > HAND ? 0 : WORTH[Math.abs(p.b[f])] / 10) : 0) + (promo(m) ? 200 : 0); },
    check: (p) => danger(p.b, p.turn),
    illegal: (p) => danger(p.b, -p.turn),
  };
  const legal = (q, m) => { const back = rules.make(q, m); const ok = !rules.illegal(q); rules.unmake(q, m, back); return ok; };
  /** All moves; a pawn from the hand may give check, but not mate. */
  const moves = (p) => {
    const q = rules.copy(p);
    return list(q, false).filter((m) => {
      if (!legal(q, m)) return false;
      if (from(m) % 20 !== PAWN || from(m) < HAND) return true;
      const back = rules.make(q, m);
      const mate = rules.check(q) && !list(q, false).some((r) => legal(q, r));
      rules.unmake(q, m, back);
      return !mate;
    });
  };
  const play = (p, m) => { const q = rules.copy(p); rules.make(q, m); return q; };

  function end(states) {
    const p = states[states.length - 1];
    if (!moves(p).length) return { winner: -p.turn, why: danger(p.b, p.turn) ? 'checkmate' : 'no moves left' };
    const key = hash(p);
    const same = states.map((s, i) => (hash(s) === key ? i : -1)).filter((i) => i >= 0);
    if (same.length < 4) return null;
    const since = states.slice(same[same.length - 4] + 1);
    const chases = (who) => since.filter((s) => s.turn === -who).every((s) => danger(s.b, s.turn));
    for (const who of [1, -1]) if (chases(who)) return { winner: -who, why: 'endless check is not allowed' };
    return { winner: 0, why: 'four times the same' };
  }
  const nameOf = (s) => `${'abcdefghi'[xOf(s)]}${9 - yOf(s)}`;
  const name = (d) => NAMES[Math.abs(d)];
  function tell(p, m) {
    if (from(m) > HAND) return `${NAMES[kindOf(from(m))]} from the hand to ${nameOf(to(m))}`;
    return `${name(p.b[from(m)])} to ${nameOf(to(m))}${p.b[to(m)] ? `, takes ${name(p.b[to(m)])}` : ''}${promo(m) ? ', promoted' : ''}`;
  }
  const think = (p, { past = [], ...options } = {}) => {
    const result = Thinker(rules, p, { ...options, past: past.map(hash) });
    const ok = moves(p); // the one rule the search leaves out: no mate with a pawn from the hand
    return ok.includes(result.move) ? result : { ...result, move: ok[0] };
  };

  return { RIVALS, NAMES, STEPS, LINES, HAND, start, moves, play, from, to, promo, pack, end, tell, think, name, danger: (p) => (danger(p.b, p.turn) ? kingOf(p.b, p.turn) : -1) };
});
