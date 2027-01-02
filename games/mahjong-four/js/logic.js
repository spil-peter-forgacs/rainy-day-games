/*
 * The real Mahjong for four, by simple classical rules, without flowers.
 *
 * There are 136 tiles, `tile >> 2` is the kind: 0-8 circles, 9-17 bamboo, 18-26 lanterns (the characters), 27-30 the
 * winds east, south, west and north, 31-33 the red, the green and the white dragon.
 * Seats go round 0, 1, 2, 3; seat 0 is the player. Whoever sits at (seat - dealer) = 0 is east.
 */
(function (root) {
  'use strict';

  const kind = (t) => t >> 2;
  const suit = (k) => (k < 27 ? Math.floor(k / 9) : k < 31 ? 3 : 4);
  const rank = (k) => (k < 27 ? k % 9 + 1 : 0);
  const honour = (k) => k >= 27;
  const ends = (k) => honour(k) || k % 9 === 0 || k % 9 === 8;
  const counts = (tiles) => { const c = new Array(34).fill(0); for (const t of tiles) c[kind(t)]++; return c; };
  const WINDS = ['East', 'South', 'West', 'North'];
  const NAMES = Array.from({ length: 34 }, (_, k) => (k < 27 ? `${rank(k)} of ${['circles', 'bamboo', 'lanterns'][suit(k)]}` : k < 31 ? `${WINDS[k - 27].toLowerCase()} wind` : `${['red', 'green', 'white'][k - 31]} dragon`));

  /* ---------- How far a hand is from mahjong ---------- */

  const memo = new Map();
  /** For the tiles of one suit: the most pairs-and-runs begun, for each number of sets, without and with the pair. */
  function parts(c, run) {
    const key = c.join('') + run;
    if (memo.has(key)) return memo.get(key);
    const best = Array.from({ length: 5 }, () => [-1, -1]);
    const list = c.slice();
    (function go(i, sets, begun, pair) {
      while (i < list.length && !list[i]) i++;
      if (i >= list.length) { if (sets < 5 && begun > best[sets][pair]) best[sets][pair] = begun; return; }
      if (list[i] > 2) { list[i] -= 3; go(i, sets + 1, begun, pair); list[i] += 3; }
      if (run && list[i + 1] && list[i + 2]) { list[i]--; list[i + 1]--; list[i + 2]--; go(i, sets + 1, begun, pair); list[i]++; list[i + 1]++; list[i + 2]++; }
      if (list[i] > 1) { list[i] -= 2; if (!pair) go(i, sets, begun, 1); go(i, sets, begun + 1, pair); list[i] += 2; }
      if (run && list[i + 1]) { list[i]--; list[i + 1]--; go(i, sets, begun + 1, pair); list[i]++; list[i + 1]++; }
      if (run && list[i + 2]) { list[i]--; list[i + 2]--; go(i, sets, begun + 1, pair); list[i]++; list[i + 2]++; }
      list[i]--; go(i, sets, begun, pair); list[i]++;
    }(0, 0, 0, 0));
    if (memo.size > 60000) memo.clear();
    memo.set(key, best);
    return best;
  }
  /** Tiles still to be changed until one waits for the last one: 0 is waiting, -1 is mahjong. */
  function away(c, melds = 0) {
    let now = [[], [], [], [], []].map(() => [-1, -1]);
    now[melds] = [0, -1];
    for (const [from, to, run] of [[0, 9, 1], [9, 18, 1], [18, 27, 1], [27, 34, 0]]) {
      const p = parts(c.slice(from, to), run);
      const next = [[], [], [], [], []].map(() => [-1, -1]);
      for (let a = 0; a < 5; a++) for (let x = 0; x < 2; x++) if (now[a][x] >= 0) for (let b = 0; a + b < 5; b++) for (let y = 0; x + y < 2; y++) if (p[b][y] >= 0) next[a + b][x + y] = Math.max(next[a + b][x + y], now[a][x] + p[b][y]);
      now = next;
    }
    let best = 9;
    for (let a = 0; a < 5; a++) for (let x = 0; x < 2; x++) if (now[a][x] >= 0) best = Math.min(best, 8 - 2 * a - Math.min(now[a][x], 4 - a) - x);
    if (!melds) {
      const pairs = c.filter((n) => n > 1).length;
      best = Math.min(best, 6 - pairs + Math.max(0, 7 - c.filter((n) => n).length));
      let odd = 0;
      let twin = 0;
      for (let k = 0; k < 34; k++) if (ends(k) && c[k]) { odd++; if (c[k] > 1) twin = 1; }
      best = Math.min(best, 13 - odd - twin);
    }
    return best;
  }
  const wins = (c, melds) => away(c, melds) < 0;
  /** The kinds that make this hand mahjong. */
  function waits(c, melds) { const list = []; for (let k = 0; k < 34; k++) if (c[k] < 4) { c[k]++; if (wins(c, melds)) list.push(k); c[k]--; } return list; }

  /* ---------- What a hand is worth ---------- */

  /** All ways to lay a hand out as sets and a pair. */
  function layouts(c) {
    const list = [];
    (function go(i, sets, pair) {
      while (i < 34 && !c[i]) i++;
      if (i >= 34) { if (pair >= 0) list.push({ sets: sets.slice(), pair }); return; }
      if (c[i] > 2) { c[i] -= 3; go(i, sets.concat([['pung', i]]), pair); c[i] += 3; }
      if (c[i] > 1 && pair < 0) { c[i] -= 2; go(i, sets, i); c[i] += 2; }
      if (i < 27 && i % 9 < 7 && c[i + 1] && c[i + 2]) { c[i]--; c[i + 1]--; c[i + 2]--; go(i, sets.concat([['chow', i]]), pair); c[i]++; c[i + 1]++; c[i + 2]++; }
    }(0, [], -1));
    return list;
  }
  const POINTS = [1, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64];
  /** { list: [[what, doubles]], total, points }. `own` says that the last tile was drawn by oneself. */
  function worth(hand, melds, { seat = 0, round = 0, own = false } = {}) {
    const c = counts(hand);
    const all = counts(hand.concat(...melds.map((m) => m.tiles)));
    const shown = melds.filter((m) => !m.hidden);
    const suits = new Set(all.map((n, k) => (n && k < 27 ? suit(k) : -1)).filter((x) => x >= 0));
    const flush = suits.size === 1 ? (all.some((n, k) => n && honour(k)) ? ['One suit and honours', 3] : ['All one suit', 6]) : suits.size === 0 ? ['Only honours', 8] : null;
    let best = null;
    const offer = (list) => { const total = list.reduce((n, [, d]) => n + d, 0); if (!best || total > best.total) best = { list, total }; };
    const base = [];
    if (own) base.push(['Drew the last tile oneself', 1]);
    if (!shown.length) base.push(['Nothing shown before', 1]);
    if (flush) base.push(flush);
    for (const { sets, pair } of layouts(c)) {
      const full = sets.concat(melds.map((m) => [m.type === 'chow' ? 'chow' : 'pung', Math.min(...m.tiles.map(kind))]));
      if (full.length !== 4) continue;
      const list = base.slice();
      if (full.every(([type]) => type === 'pung')) list.push(['Only threes', 3]);
      if (full.every(([type]) => type === 'chow') && !honour(pair)) list.push(['Only runs', 1]);
      for (const [type, k] of full) {
        if (type !== 'pung' || !honour(k)) continue;
        if (k > 30) list.push([`Three ${NAMES[k]}s`, 1]);
        if (k === 27 + seat) list.push(['Three of your own wind', 1]);
        if (k === 27 + round) list.push(['Three of the round’s wind', 1]);
      }
      offer(list);
    }
    if (!melds.length && c.filter((n) => n === 2).length === 7) offer(base.concat([['Seven pairs', 4]]));
    if (!melds.length && c.every((n, k) => !n || ends(k)) && c.filter((n) => n).length === 13) offer([['Thirteen orphans', 10]]);
    if (!best) return null;
    if (!best.list.length) best.list.push(['Mahjong', 0]);
    return { ...best, points: POINTS[Math.min(best.total, 10)] };
  }

  /* ---------- A deal ---------- */

  function deal(dealer = 0, round = 0, random = Math.random) {
    const wall = Array.from({ length: 136 }, (_, i) => i);
    for (let i = wall.length - 1; i > 0; i--) { const k = Math.floor(random() * (i + 1)); [wall[i], wall[k]] = [wall[k], wall[i]]; }
    const hands = [0, 1, 2, 3].map(() => wall.splice(-13).sort((a, b) => a - b));
    return { wall, hands, melds: [[], [], [], []], pond: [], dealer, round, turn: dealer, phase: 'draw', drawn: null, claimed: null, end: null };
  }
  const wind = (s, seat) => (seat - s.dealer + 4) % 4;
  const clone = (s) => JSON.parse(JSON.stringify(s));
  /** Takes a tile from the wall, or ends the deal when there is none. */
  function draw(s) {
    if (!s.wall.length) { s.phase = 'over'; s.end = { winner: -1, gains: [0, 0, 0, 0] }; return null; }
    const t = s.wall.pop();
    s.hands[s.turn].push(t);
    s.drawn = t;
    s.phase = 'act';
    return t;
  }
  const canWin = (s, seat, tile = null) => wins(counts(tile === null ? s.hands[seat] : s.hands[seat].concat(tile)), s.melds[seat].length);
  /** Kinds of which the one whose turn it is may lay down four. */
  function kongs(s, seat = s.turn) {
    if (s.phase !== 'act' || !s.wall.length || s.drawn === null) return [];
    const c = counts(s.hands[seat]);
    return c.map((n, k) => (n === 4 || (n && s.melds[seat].some((m) => m.type === 'pung' && kind(m.tiles[0]) === k)) ? k : -1)).filter((k) => k >= 0);
  }
  function kong(s, k) {
    const seat = s.turn;
    const mine = s.hands[seat].filter((t) => kind(t) === k);
    s.hands[seat] = s.hands[seat].filter((t) => kind(t) !== k);
    const old = s.melds[seat].find((m) => m.type === 'pung' && kind(m.tiles[0]) === k);
    if (old) { old.type = 'kong'; old.tiles.push(...mine); } else s.melds[seat].push({ type: 'kong', tiles: mine, from: seat, hidden: true });
    draw(s);
  }
  function discard(s, tile) {
    const hand = s.hands[s.turn];
    hand.splice(hand.indexOf(tile), 1);
    hand.sort((a, b) => a - b);
    s.pond.push({ tile, by: s.turn });
    s.drawn = null;
    s.phase = 'claim';
  }
  /** What a seat may do with the tile that was just put down: [{ type, tiles }], tiles from its own hand. */
  function claims(s, seat) {
    const { tile, by } = s.pond[s.pond.length - 1];
    if (seat === by) return [];
    const k = kind(tile);
    const hand = s.hands[seat];
    const same = hand.filter((t) => kind(t) === k);
    const list = [];
    if (canWin(s, seat, tile)) list.push({ type: 'mahjong', tiles: [] });
    if (same.length > 2 && s.wall.length) list.push({ type: 'kong', tiles: same.slice(0, 3) });
    if (same.length > 1) list.push({ type: 'pung', tiles: same.slice(0, 2) });
    if (seat === (by + 1) % 4 && k < 27) {
      const get = (n) => hand.find((t) => kind(t) === n);
      for (const [a, b] of [[k - 2, k - 1], [k - 1, k + 1], [k + 1, k + 2]]) {
        if (a < 0 || suit(a) !== suit(k) || suit(b) !== suit(k) || get(a) === undefined || get(b) === undefined) continue;
        list.push({ type: 'chow', tiles: [get(a), get(b)] });
      }
    }
    return list;
  }
  const FIRST = { mahjong: 3, kong: 2, pung: 2, chow: 1 };
  /** Settles who gets the tile. `wishes` is one claim or null for each seat. Returns { seat, claim } or null. */
  function settle(s, wishes) {
    const { tile, by } = s.pond[s.pond.length - 1];
    let best = null;
    for (let n = 1; n < 4; n++) { const seat = (by + n) % 4; const w = wishes[seat]; if (w && (!best || FIRST[w.type] > FIRST[best.claim.type])) best = { seat, claim: w }; }
    if (!best) { s.turn = (by + 1) % 4; s.phase = 'draw'; return null; }
    const { seat, claim } = best;
    s.turn = seat;
    if (claim.type === 'mahjong') { s.hands[seat].push(tile); s.pond.pop(); mahjong(s, seat, by, tile); return best; }
    s.pond.pop();
    s.hands[seat] = s.hands[seat].filter((t) => !claim.tiles.includes(t));
    s.melds[seat].push({ type: claim.type, tiles: claim.tiles.concat(tile).sort((a, b) => a - b), from: by, got: tile });
    s.phase = 'act';
    s.drawn = null;
    if (claim.type === 'kong') draw(s);
    return best;
  }
  /** Ends the deal: who gave the last tile pays double, and everybody does when it was drawn. */
  function mahjong(s, seat, from, tile) {
    const value = worth(s.hands[seat], s.melds[seat], { seat: wind(s, seat), round: s.round, own: from === seat });
    const gains = [0, 0, 0, 0];
    for (let n = 0; n < 4; n++) if (n !== seat) { const pay = value.points * (from === seat || n === from ? 2 : 1); gains[n] -= pay; gains[seat] += pay; }
    s.phase = 'over';
    s.end = { winner: seat, from, tile, value, gains };
  }

  /* ---------- Thinking ---------- */

  /** What one can see: all tiles that are not in the wall or in the hands of others. */
  function seen(s, seat) {
    const c = counts(s.hands[seat]);
    for (const p of s.pond) c[kind(p.tile)]++;
    s.melds.forEach((list, who) => { for (const m of list) if (!m.hidden || who === seat) for (const t of m.tiles) c[kind(t)]++; });
    return c;
  }
  /** Each tile one could put down, the best first: { kind, away, good (tiles that help), value }. */
  function weigh(s, seat) {
    const c = counts(s.hands[seat]);
    const melds = s.melds[seat].length;
    const known = seen(s, seat);
    const mine = wind(s, seat);
    const list = [];
    for (let k = 0; k < 34; k++) {
      if (!c[k]) continue;
      c[k]--;
      const d = away(c, melds);
      list.push({ kind: k, away: d, good: 0, value: 0 });
      c[k]++;
    }
    const least = Math.min(...list.map((x) => x.away));
    for (const x of list) {
      const k = x.kind;
      if (x.away === least) {
        c[k]--;
        for (let n = 0; n < 34; n++) { if (known[n] > 3) continue; c[n]++; if (away(c, melds) < least) x.good += 4 - known[n]; c[n]--; }
        c[k]++;
      }
      // Single winds nobody needs go first; dragons and own winds are worth keeping in pairs.
      const keep = c[k] > 1 && (k > 30 || k === 27 + mine || k === 27 + s.round) ? 3 : 0;
      const middle = k < 27 ? 2 - Math.abs(rank(k) - 5) * 0.4 : k > 30 || k === 27 + mine || k === 27 + s.round ? 0.5 : 0;
      x.value = -x.away * 100 + x.good - keep - middle;
    }
    return list.sort((a, b) => b.value - a.value);
  }
  /** Which tile to put down. `slip` is how often somebody does not look closely. */
  function choose(s, seat, { slip = 0, wary = false } = {}, random = Math.random) {
    const list = weigh(s, seat);
    if (random() < slip) return list[Math.floor(random() * Math.min(4, list.length))];
    // Towards the end, and far from mahjong, careful people put down what others have put down before.
    if (wary && s.wall.length < 26 && list[0].away > 1) {
      const lately = new Set(s.pond.slice(-9).map((p) => kind(p.tile)));
      const safe = list.find((x) => lately.has(x.kind));
      if (safe) return safe;
    }
    return list[0];
  }
  /** Whether to take the tile that was put down: a claim or null. */
  function want(s, seat, { slip = 0 } = {}, random = Math.random) {
    const list = claims(s, seat);
    const win = list.find((c) => c.type === 'mahjong');
    if (win) return win;
    if (!list.length || random() < slip) return null;
    const hand = s.hands[seat];
    const melds = s.melds[seat].length;
    const now = away(counts(hand), melds);
    const k = kind(s.pond[s.pond.length - 1].tile);
    const dear = k > 30 || k === 27 + wind(s, seat) || k === 27 + s.round;
    let best = null;
    for (const c of list) {
      if (c.type === 'kong') { if (dear) return c; continue; }
      const rest = counts(hand.filter((t) => !c.tiles.includes(t)));
      let then = 9;
      for (let n = 0; n < 34; n++) if (rest[n]) { rest[n]--; then = Math.min(then, away(rest, melds + 1)); rest[n]++; }
      const gain = now - then;
      if (gain > 0 && (dear || melds || now < 3 || c.type === 'pung') && (!best || gain > best.gain)) best = { gain, c };
    }
    return best && best.c;
  }

  /** Plays a whole deal alone; `how` is one way of thinking for each seat. */
  function autoplay(s, how, random = Math.random) {
    while (s.phase !== 'over') {
      if (s.phase === 'draw') { draw(s); continue; }
      if (s.phase === 'act') {
        if (s.drawn !== null && canWin(s, s.turn)) { mahjong(s, s.turn, s.turn, s.drawn); continue; }
        const list = kongs(s);
        if (list.length) { kong(s, list[0]); continue; }
        const x = choose(s, s.turn, how[s.turn], random);
        discard(s, s.hands[s.turn].find((t) => kind(t) === x.kind));
      } else settle(s, [0, 1, 2, 3].map((seat) => want(s, seat, how[seat], random)));
    }
    return s;
  }

  const api = { NAMES, WINDS, POINTS, kind, suit, rank, honour, ends, counts, away, wins, waits, worth, deal, wind, clone, draw, canWin, kongs, kong, discard, claims, settle, mahjong, seen, weigh, choose, want, autoplay };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
