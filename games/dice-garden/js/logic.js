/*
 * Rules of Dice Garden, without any drawing: five dice, three throws, thirteen beds that are filled once each.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const count = (d) => { const n = [0, 0, 0, 0, 0, 0, 0]; for (const v of d) n[v]++; return n; };
  const sum = (d) => d.reduce((a, b) => a + b, 0);
  const run = (n) => { let [best, now] = [0, 0]; for (let v = 1; v < 7; v++) { now = n[v] ? now + 1 : 0; best = Math.max(best, now); } return best; };
  const BEDS = [
    ...['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'].map((name, i) => ({ name, tell: `the sum of all ${name.toLowerCase()}`, score: (d) => count(d)[i + 1] * (i + 1) })),
    { name: 'Three alike', tell: 'the sum of all dice', score: (d) => (Math.max(...count(d)) > 2 ? sum(d) : 0) },
    { name: 'Four alike', tell: 'the sum of all dice', score: (d) => (Math.max(...count(d)) > 3 ? sum(d) : 0) },
    { name: 'Three and two', tell: '25', score: (d) => { const n = count(d); return (n.includes(3) && n.includes(2)) || n.includes(5) ? 25 : 0; } },
    { name: 'Four in a row', tell: '30', score: (d) => (run(count(d)) > 3 ? 30 : 0) },
    { name: 'Five in a row', tell: '40', score: (d) => (run(count(d)) > 4 ? 40 : 0) },
    { name: 'Five alike', tell: '50', score: (d) => (count(d).includes(5) ? 50 : 0) },
    { name: 'Anything', tell: 'the sum of all dice', score: sum },
  ];
  const TABLES = [{ name: 'Alone', players: 1 }, { name: 'Against the snail', players: 2, skill: 0 }, { name: 'Against the mouse', players: 2, skill: 1 }, { name: 'Against the owl', players: 2, skill: 2 }, { name: 'Two players', players: 2 }, { name: 'Three players', players: 3 }];
  const BONUS = 35;
  const upper = (card) => card.slice(0, 6).reduce((a, b) => a + (b === null ? 0 : b), 0);
  const total = (card) => card.reduce((a, b) => a + (b === null ? 0 : b), 0) + (upper(card) >= 63 ? BONUS : 0);

  const newGame = (players) => ({ cards: Array.from({ length: players }, () => new Array(13).fill(null)), turn: 0, dice: [1, 2, 3, 4, 5], keep: [false, false, false, false, false], thrown: 0 });
  const done = (s) => s.cards.every((c) => c.every((v) => v !== null));
  function roll(s, random = Math.random) {
    if (s.thrown > 2) return false;
    s.dice = s.dice.map((v, i) => (s.thrown && s.keep[i] ? v : 1 + Math.floor(random() * 6)));
    if (!s.thrown) s.keep = s.keep.map(() => false);
    s.thrown++;
    return true;
  }
  function write(s, bed) {
    const card = s.cards[s.turn];
    if (!s.thrown || card[bed] !== null) return false;
    card[bed] = BEDS[bed].score(s.dice);
    s.turn = (s.turn + 1) % s.cards.length;
    s.thrown = 0;
    s.keep = s.keep.map(() => false);
    return true;
  }

  /* ---------- What is a good idea ---------- */

  // What a bed brings on average; a bed used for less than that is a loss.
  const USUAL = [2.1, 5.3, 8.6, 12.2, 15.7, 19.2, 21.7, 13.1, 22.6, 29.5, 32.7, 16.9, 22];
  function worth(card, d, bed) { const v = BEDS[bed].score(d); return v - USUAL[bed] * (bed > 5 && bed < 12 ? 0.62 : 0.85) + (bed < 6 ? (v - 3 * (bed + 1)) * 0.35 : 0); }
  function bestBed(card, d) { let [best, at] = [-1e9, -1]; for (let b = 0; b < 13; b++) if (card[b] === null) { const v = worth(card, d, b); if (v > best) { best = v; at = b; } } return [at, best]; }
  // All throws of n dice as sorted lists with how often they come.
  const THROWS = [];
  for (let n = 0; n < 6; n++) { const map = new Map(); const go = (d) => { if (d.length === n) { const k = d.slice().sort().join(''); map.set(k, (map.get(k) || 0) + 1); return; } for (let v = 1; v < 7; v++) go(d.concat(v)); }; go([]); THROWS.push([...map].map(([k, c]) => [[...k].map(Number), c / 6 ** n])); }
  /** Which dice to keep, by trying all ways: { keep, value }. Looks two throws ahead when there are two. */
  function plan(card, dice, left) {
    const memo = new Map();
    const value = (d, more) => {
      const k = d.slice().sort().join('') + more;
      if (memo.has(k)) return memo.get(k);
      let best = bestBed(card, d)[1];
      if (more) for (const h of holds(d)) best = Math.max(best, after(h, more));
      memo.set(k, best);
      return best;
    };
    const holds = (d) => { const s = d.slice().sort(); const seen = new Map(); for (let m = 0; m < 31; m++) { const h = s.filter((_, i) => m & (1 << i)); seen.set(h.join(''), h); } return [...seen.values()]; };
    const cached = new Map();
    const after = (h, more) => { const k = h.join('') + more; if (!cached.has(k)) cached.set(k, THROWS[5 - h.length].reduce((n, [t, c]) => n + c * value(h.concat(t), more - 1), 0)); return cached.get(k); };
    let best = { hold: null, value: bestBed(card, dice)[1] };
    if (left) for (const h of holds(dice)) { const v = after(h, left); if (v > best.value + 1e-9) best = { hold: h, value: v }; }
    if (!best.hold) return { keep: null, value: best.value };
    const rest = best.hold.slice();
    return { keep: dice.map((v) => { const i = rest.indexOf(v); if (i < 0) return false; rest.splice(i, 1); return true; }), value: best.value };
  }
  /** What a player of such a skill does: { keep } or { bed }. */
  function think(s, skill, random = Math.random) {
    const card = s.cards[s.turn];
    const left = 3 - s.thrown;
    if (skill === 0) {
      if (left && random() < 0.8) { const n = count(s.dice); const v = n.indexOf(Math.max(...n)); return { keep: s.dice.map((d) => d === v) }; }
      const open = card.map((v, b) => (v === null ? b : -1)).filter((b) => b >= 0);
      return { bed: open.reduce((a, b) => (BEDS[b].score(s.dice) > BEDS[a].score(s.dice) ? b : a)) };
    }
    if (skill === 1 && left && random() < 0.4) { const n = count(s.dice); const v = n.lastIndexOf(Math.max(...n)); if (n[v] < 5) return { keep: s.dice.map((d) => d === v) }; }
    const { keep } = plan(card, s.dice, skill === 1 ? Math.min(1, left) : left);
    return keep ? { keep } : { bed: bestBed(card, s.dice)[0] };
  }
  return { BEDS, TABLES, BONUS, upper, total, newGame, done, roll, write, bestBed, plan, think };
});
