/*
 * All rules of Chinese chess, without any drawing. Looking ahead is done by shared/thinker.js.
 *
 * The board has 9 by 10 points, numbered row by row from the top; the river lies between rows 4 and 5. Pieces are 1 to 7
 * (soldier, guard, elephant, horse, cannon, chariot, general), below zero for the side at the top. A position is
 * { b, turn, quiet }: `quiet` counts moves since something was taken. A move is from + 128 * to.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/thinker.js'));
  else { root.Logic = factory(root.Thinker); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function (Thinker) {
  'use strict';

  const [SOLDIER, GUARD, ELEPHANT, HORSE, CANNON, CHARIOT, GENERAL] = [1, 2, 3, 4, 5, 6, 7];
  const NAMES = ['', 'soldier', 'guard', 'elephant', 'horse', 'cannon', 'chariot', 'general'];
  const RIVALS = [
    { name: 'Snail', depth: 1, noise: 120, slip: 0.3, calmly: false },
    { name: 'Duck', depth: 2, noise: 70, slip: 0.08 },
    { name: 'Frog', depth: 3, noise: 25 },
    { name: 'Cat', depth: 5, noise: 0, ms: 900 },
    { name: 'Owl', depth: 30, noise: 0, ms: 2200 },
  ];
  const WORTH = [0, 90, 190, 190, 420, 450, 920, 10000];
  const from = (m) => m & 127;
  const to = (m) => m >> 7;
  const pack = (a, b) => a | (b << 7);
  const inside = (x, y) => x >= 0 && y >= 0 && x < 9 && y < 10;
  const all = Array.from({ length: 90 }, (_, s) => s);
  const xOf = (s) => s % 9;
  const yOf = (s) => Math.floor(s / 9);
  const STRAIGHT = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const RAYS = all.map((s) => STRAIGHT.map(([u, v]) => { const line = []; for (let x = xOf(s) + u, y = yOf(s) + v; inside(x, y); x += u, y += v) line.push(y * 9 + x); return line; }));
  /** Steps with a point that must be free, for the horse and the elephant: [goal, leg]. */
  const legged = (list) => all.map((s) => list.map(([u, v, p, q]) => [xOf(s) + u, yOf(s) + v, xOf(s) + p, yOf(s) + q]).filter(([x, y]) => inside(x, y)).map(([x, y, p, q]) => [y * 9 + x, q * 9 + p]));
  const HORSES = legged([[1, -2, 0, -1], [-1, -2, 0, -1], [1, 2, 0, 1], [-1, 2, 0, 1], [2, -1, 1, 0], [2, 1, 1, 0], [-2, -1, -1, 0], [-2, 1, -1, 0]]);
  // From where a horse would jump here: the leg is beside the horse, not beside the goal.
  const JUMPED = all.map((s) => all.flatMap((o) => HORSES[o].filter(([g]) => g === s).map(([, leg]) => [o, leg])));
  const ELEPHANTS = legged([[2, 2, 1, 1], [-2, 2, -1, 1], [2, -2, 1, -1], [-2, -2, -1, -1]]).map((list, s) => list.filter(([g]) => (yOf(s) > 4) === (yOf(g) > 4)));
  const palace = (x, y) => x > 2 && x < 6 && (y < 3 || y > 6);
  const near = (ways) => all.map((s) => ways.map(([u, v]) => [xOf(s) + u, yOf(s) + v]).filter(([x, y]) => inside(x, y) && palace(x, y)).map(([x, y]) => y * 9 + x));
  const GUARDS = near([[1, 1], [-1, 1], [1, -1], [-1, -1]]);
  const GENERALS = near(STRAIGHT);

  function start() {
    const b = new Array(90).fill(0);
    [6, 4, 3, 2, 7, 2, 3, 4, 6].forEach((d, x) => { b[x] = -d; b[81 + x] = d; });
    for (const x of [1, 7]) { b[18 + x] = -CANNON; b[63 + x] = CANNON; }
    for (const x of [0, 2, 4, 6, 8]) { b[27 + x] = -SOLDIER; b[54 + x] = SOLDIER; }
    return { b, turn: 1, quiet: 0 };
  }

  /** Moves without a look at the own general. */
  function list(p, only) {
    const { b, turn } = p;
    const out = [];
    const put = (s, g) => { const d = b[g] * turn; if (d < 0 || (!d && !only)) out.push(pack(s, g)); };
    for (let s = 0; s < 90; s++) {
      const d = b[s] * turn;
      if (d <= 0) continue;
      if (d === CHARIOT) { for (const ray of RAYS[s]) for (const g of ray) { put(s, g); if (b[g]) break; } } else if (d === CANNON) {
        for (const ray of RAYS[s]) { let over = false; for (const g of ray) { if (!over) { if (b[g]) over = true; else if (!only) out.push(pack(s, g)); } else if (b[g]) { if (b[g] * turn < 0) out.push(pack(s, g)); break; } } }
      } else if (d === HORSE) { for (const [g, leg] of HORSES[s]) if (!b[leg]) put(s, g); } else if (d === ELEPHANT) { for (const [g, eye] of ELEPHANTS[s]) if (!b[eye]) put(s, g); } else if (d === GUARD) for (const g of GUARDS[s]) put(s, g);
      else if (d === GENERAL) for (const g of GENERALS[s]) put(s, g);
      else {
        const y = yOf(s);
        const g = s - 9 * turn;
        if (g >= 0 && g < 90) put(s, g);
        if (turn > 0 ? y < 5 : y > 4) { if (xOf(s) > 0) put(s, s - 1); if (xOf(s) < 8) put(s, s + 1); }
      }
    }
    return out;
  }
  const kingOf = (b, who) => b.indexOf(GENERAL * who);
  /** Whether the general of `who` stands in danger, also from the other general across an open file. */
  function danger(b, who) {
    const k = kingOf(b, who);
    if (k < 0) return true;
    for (let r = 0; r < 4; r++) {
      let n = 0;
      for (const g of RAYS[k][r]) {
        const d = -b[g] * who;
        if (!b[g]) continue;
        if (!n) { if (d === CHARIOT || (d === GENERAL && r % 2 === 0)) return true; } else { if (d === CANNON) return true; break; }
        n++;
      }
    }
    for (const [o, leg] of JUMPED[k]) if (b[o] === -HORSE * who && !b[leg]) return true;
    const x = xOf(k);
    if (b[k - 9 * who] === -SOLDIER * who) return true;
    return (x > 0 && b[k - 1] === -SOLDIER * who) || (x < 8 && b[k + 1] === -SOLDIER * who);
  }

  // Small extras for good places, seen from the side at the bottom.
  const PLACES = all.map((s) => {
    const [x, y] = [xOf(s), yOf(s)];
    const mid = 4 - Math.abs(x - 4);
    return [0, y > 4 ? (y === 5 ? 8 : 0) : 70 + mid * 9 + (y === 0 ? -50 : y < 3 ? 14 : 0), y === 8 ? 12 : 0, y === 7 && x === 4 ? 16 : 4, mid * 6 + (y < 5 ? 26 : 0) - (y === 9 ? 16 : 0), (x === 4 ? 26 : 0) + (y === 7 ? 6 : 0) + mid * 2, mid * 3 + (y < 9 ? 12 : 0) + (y < 5 ? 8 : 0), y === 9 && x === 4 ? 20 : y === 9 ? 0 : -30];
  });
  function score(p) {
    let sum = 0;
    for (let s = 0; s < 90; s++) { const d = p.b[s]; if (d > 0) sum += WORTH[d] + PLACES[s][d]; else if (d < 0) sum -= WORTH[-d] + PLACES[89 - s][-d]; }
    return sum * p.turn;
  }

  // Numbers for hashing, always the same.
  let seed = 77;
  const random = () => { seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ (seed >>> 13)) >>> 0) % 67108864; };
  const Z = Array.from({ length: 90 * 15 }, () => [random(), random()]);
  function hash(p) { let [h, l] = [p.turn > 0 ? 1 : 2, 3]; for (let s = 0; s < 90; s++) if (p.b[s]) { const z = Z[s * 15 + p.b[s] + 7]; h ^= z[0]; l ^= z[1]; } return h * 67108864 + l; }

  const rules = {
    stuck: true, score, hash, list,
    copy: (p) => ({ b: p.b.slice(), turn: p.turn, quiet: p.quiet }),
    make(p, m) { const back = p.b[to(m)]; p.b[to(m)] = p.b[from(m)]; p.b[from(m)] = 0; p.turn = -p.turn; return back; },
    unmake(p, m, back) { p.b[from(m)] = p.b[to(m)]; p.b[to(m)] = back; p.turn = -p.turn; },
    gain(p, m) { const d = Math.abs(p.b[to(m)]); return d ? WORTH[d] * 4 - WORTH[Math.abs(p.b[from(m)])] / 10 : 0; },
    check: (p) => danger(p.b, p.turn),
    illegal: (p) => danger(p.b, -p.turn),
  };
  // `gain` orders captures; for the quiet search the worth itself counts.
  const moves = (p) => { const q = rules.copy(p); return list(q, false).filter((m) => { const back = rules.make(q, m); const ok = !rules.illegal(q); rules.unmake(q, m, back); return ok; }); };
  function play(p, m) { const q = rules.copy(p); const taken = rules.make(q, m); q.quiet = taken ? 0 : p.quiet + 1; return q; }

  /** null, or { winner, why }. The same position three times is a draw, but not for one who only gives check. */
  function end(states) {
    const p = states[states.length - 1];
    if (!moves(p).length) return { winner: -p.turn, why: danger(p.b, p.turn) ? 'checkmate' : 'no moves left' };
    if (p.quiet >= 120) return { winner: 0, why: 'sixty quiet moves' };
    const key = hash(p);
    const same = states.map((s, i) => (hash(s) === key ? i : -1)).filter((i) => i >= 0);
    if (same.length < 3) return null;
    const since = states.slice(same[same.length - 3] + 1);
    const chases = (who) => since.filter((s) => s.turn === -who).every((s) => danger(s.b, s.turn));
    for (const who of [1, -1]) if (chases(who) && !chases(-who)) return { winner: -who, why: 'endless check is not allowed' };
    return { winner: 0, why: 'three times the same' };
  }
  const nameOf = (s) => `${'abcdefghi'[xOf(s)]}${10 - yOf(s)}`;
  const tell = (p, m) => `${NAMES[Math.abs(p.b[from(m)])]} to ${nameOf(to(m))}${p.b[to(m)] ? `, takes ${NAMES[Math.abs(p.b[to(m)])]}` : ''}`;
  const think = (p, { past = [], ...options } = {}) => Thinker(rules, p, { ...options, past: past.map(hash) });

  return { RIVALS, NAMES, start, moves, play, from, to, pack, end, tell, think, name: (d) => NAMES[Math.abs(d)], danger: (p) => (danger(p.b, p.turn) ? kingOf(p.b, p.turn) : -1) };
});
