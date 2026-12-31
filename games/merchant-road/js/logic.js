/*
 * Rules of Merchant Road, without any drawing. The land is COLS x ROWS tiles with three or four towns. The merchant buys
 * where things are cheap and sells where they are dear. On the way everybody moves at the same time, in steps of STEP
 * seconds: foxes lurk in the woods, and as soon as they see the cart they run after it, half as fast as the horses.
 * Mountains and lakes are in everybody's way. Soldiers walk the roads; they drive foxes away, but they also look for
 * forbidden goods. Who moves is { c, n, t }: from tile c to tile n, t of the way done. All luck comes out of `luck`.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 10;
  const ROWS = 13;
  const STEP = 1 / 30;
  const [MEADOW, FOREST, ROCK, LAKE] = [0, 1, 2, 3];
  const DAY = 12; // seconds on the road
  const FOX = 0.9; // tiles in a second
  const [ROAD, GRASS, WOOD] = [2, 1.8, 1.4]; // how many times faster the cart is, on each ground
  const SIGHT = 3.3;
  const TOUCH = 0.6;
  const NAMES = ['Oakham', 'Millbrook', 'Foxley', 'Stonebridge', 'Rookhill', 'Appleby', 'Thornwick', 'Greenport'];

  // `from` tells the level where one meets them first. The Queen has forbidden the secret ones.
  const GOODS = {
    bread: { name: 'Bread', price: 6, from: 1 }, honey: { name: 'Honey', price: 13, from: 1 }, wool: { name: 'Wool', price: 24, from: 1 }, lantern: { name: 'Lanterns', price: 42, from: 3 },
    cheese: { name: 'Stinky cheese', price: 26, from: 1, secret: true }, fireworks: { name: 'Fireworks', price: 48, from: 2, secret: true }, potion: { name: 'Wishing potion', price: 78, from: 4, secret: true }, egg: { name: 'Dragon eggs', price: 125, from: 7, secret: true },
  };
  const KINDS = Object.keys(GOODS);
  const SHOP = {
    cart: { name: 'Bigger cart', about: 'Room for', steps: [6, 10, 15, 22, 32], price: [70, 180, 420, 900] },
    horse: { name: 'Faster horses', about: 'Speed', steps: [1, 1.12, 1.25, 1.4, 1.55], price: [60, 160, 380, 800] },
    arms: { name: 'Better weapons', about: 'Throws', steps: [10, 7.5, 5.5, 4, 2.8], reach: [2.2, 2.5, 2.9, 3.3, 3.8], price: [50, 140, 340, 720], names: ['Sticks', 'Pine cones', 'A slingshot', 'A bow', 'A catapult'] },
    floor: { name: 'Double floor', about: 'Hides secrets', steps: [0, 0.4, 0.65, 0.85], price: [60, 180, 440] },
  };
  const THINGS = Object.keys(SHOP);

  const roll = (s) => { s.luck = (s.luck + 0x6D2B79F5) | 0; let t = Math.imul(s.luck ^ (s.luck >>> 15), 1 | s.luck); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const xy = (c) => [c % COLS, Math.floor(c / COLS)];
  const far = (a, b) => { const [[ax, ay], [bx, by]] = [xy(a), xy(b)]; return Math.abs(ax - bx) + Math.abs(ay - by); };
  function sides(c) { const [x, y] = xy(c); const out = []; if (y > 0) out.push(c - COLS); if (x < COLS - 1) out.push(c + 1); if (y < ROWS - 1) out.push(c + COLS); if (x > 0) out.push(c - 1); return out; }

  /** The cheapest way from a to b, without a itself. `cost(c)` is what a tile takes, Infinity where one can't go. */
  function way(a, b, cost) {
    const dist = new Array(COLS * ROWS).fill(Infinity);
    const from = new Array(COLS * ROWS).fill(-1);
    const open = new Set([a]);
    dist[a] = 0;
    while (open.size) {
      let c = -1;
      for (const o of open) if (c < 0 || dist[o] < dist[c]) c = o;
      open.delete(c);
      if (c === b) break;
      for (const n of sides(c)) { const d = dist[c] + cost(n); if (d < dist[n]) { dist[n] = d; from[n] = c; open.add(n); } }
    }
    if (dist[b] === Infinity) return null;
    const out = [];
    for (let c = b; c !== a; c = from[c]) out.unshift(c);
    return out;
  }

  /* ---------- Levels ---------- */

  const open = (land, c) => land[c] !== ROCK && land[c] !== LAKE;
  function makeLand(level, seed) {
    const s = { luck: level * 7919 + seed * 104729 };
    const random = () => roll(s);
    const any = (n) => Math.floor(random() * n);
    const count = level < 4 ? 3 : 4;
    const towns = [];
    for (let tries = 0; towns.length < count; tries++) {
      if (tries > 300) { towns.length = 0; tries = 0; }
      const c = (1 + any(ROWS - 2)) * COLS + 1 + any(COLS - 2);
      if (towns.every((t) => far(t, c) >= (count === 3 ? 8 : 7))) towns.push(c);
    }
    let land = new Array(COLS * ROWS).fill(MEADOW);
    /** A ridge or a lake, but only where everybody still gets everywhere, and where there is another way beside each way. */
    const wall = (kind, size) => {
      const next = land.slice();
      let c = any(COLS * ROWS);
      const way0 = any(4);
      for (let i = 0; i < size; i++) { if (next[c] === MEADOW && towns.every((t) => far(t, c) > 1)) next[c] = kind; const n = sides(c); const on = [c - COLS, c + 1, c + COLS, c - 1][way0]; c = n.includes(on) && random() < 0.6 ? on : n[any(n.length)]; }
      const cost = (q) => (open(next, q) ? 1 : Infinity);
      const all = next.map((_, q) => q).filter((q) => open(next, q));
      const seen = new Set([towns[0]]);
      for (const q of seen) for (const n of sides(q)) if (open(next, n)) seen.add(n);
      if (seen.size !== all.length) return;
      for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) { const one = way(towns[a], towns[b], cost); const shut = new Set(one.filter((q) => far(q, towns[a]) > 1 && far(q, towns[b]) > 1)); if (!way(towns[a], towns[b], (q) => (shut.has(q) ? Infinity : cost(q)))) return; }
      land = next;
    };
    for (let i = 0; i < 6; i++) wall(ROCK, 5 + any(3));
    for (let i = 0; i < 4; i++) wall(LAKE, 6 + any(3));
    for (let i = 0; i < 6; i++) { let c = any(COLS * ROWS); for (let k = 0; k < 12; k++) { if (land[c] === MEADOW && towns.every((t) => far(t, c) > 1)) land[c] = FOREST; const n = sides(c); c = n[any(n.length)]; } }
    const road = new Array(COLS * ROWS).fill(false);
    // Roads join each town to the nearest one that is joined already.
    const joined = [towns[0]];
    const lay = (a, b) => { road[a] = true; for (const c of way(a, b, (q) => (road[q] ? 0.5 : [1, 1.4, Infinity, Infinity][land[q]]))) road[c] = true; };
    while (joined.length < towns.length) { const rest = towns.filter((t) => !joined.includes(t)); let best = null; for (const a of joined) for (const b of rest) if (!best || far(a, b) < far(...best)) best = [a, b]; lay(...best); joined.push(best[1]); }
    // Who makes what and who wants it.
    const kinds = KINDS.filter((k) => GOODS[k].from <= level);
    const market = towns.map(() => ({}));
    kinds.forEach((k, i) => {
      const { secret } = GOODS[k];
      const maker = (i + any(2)) % count;
      const buyer = (maker + 1 + any(count - 1)) % count;
      towns.forEach((_, t) => { market[t][k] = t === maker ? (secret ? 0.5 : 0.6) + random() * 0.1 : t === buyer ? (secret ? 1.65 : 1.35) + random() * 0.25 : 0.92 + random() * 0.2; });
    });
    const names = NAMES.slice();
    const called = towns.map(() => names.splice(any(names.length), 1)[0]);
    const wood = land.map((k, c) => c).filter((c) => land[c] === FOREST && !road[c] && towns.every((t) => far(t, c) > 2));
    const dens = wood.filter((c) => sides(c).some((n) => road[n] || sides(n).some((m) => road[m])));
    // One starts where something can be bought that is worth it.
    const luck = towns.map((_, t) => Math.max(...kinds.filter((k) => GOODS[k].price < 45).map((k) => Math.max(...towns.map((__, b) => market[b][k])) / market[t][k])));
    const start = luck.indexOf(Math.max(...luck));
    return { level, land, road, towns, names: called, kinds, market, dens: dens.length > 6 ? dens : wood, start, foxes: Math.min(9, 2 + Math.floor((level + 1) / 2)), patrols: level < 3 ? 1 : level < 14 ? 2 : 3 };
  }
  const goalOf = (level) => Math.round((level < 4 ? [0, 110, 160, 230][level] : Math.min(2000, 180 + level * 42 + level * level * 0.9)) / 10) * 10;

  /* ---------- The market ---------- */

  const stand = (c) => ({ c, n: c, t: 0 });
  function newGame(g, luck = 0) {
    const s = { v: 2, luck: g.level * 31337 + 77 + luck * 7001, me: { ...stand(g.towns[g.start]), path: [] }, clock: 0, time: 0, money: 50 + Math.min(100, g.level * 5), cart: {}, own: { cart: 0, horse: 0, arms: 0, floor: 0 }, push: g.towns.map(() => ({})), book: [], foxes: [], soldiers: [], news: null, nextNews: 30, safe: 0, checked: 0, ready: 0, shots: [], chest: null, nextChest: 5, lost: 0, goal: -1 };
    for (let i = 0; i < g.foxes; i++) { const f = { state: 'lurk', wait: roll(s) * 3 }; s.foxes.push(f); settle(g, s, f); }
    for (let i = 0; i < g.patrols; i++) { const t = (g.start + 1 + i) % g.towns.length; s.soldiers.push({ ...stand(g.towns[t]), to: g.towns[(t + 1) % g.towns.length], calm: 0 }); }
    s.book = g.towns.map((_, t) => Object.fromEntries(g.kinds.map((k) => [k, priceAt(g, s, t, k)])));
    return s;
  }
  const townAt = (g, c) => g.towns.indexOf(c);
  /** The town in which the merchant stands, or -1. */
  const inTown = (g, s) => (s.me.n === s.me.c ? townAt(g, s.me.c) : -1);
  function priceAt(g, s, t, kind) {
    const wave = Math.sin(s.clock / 37 + t * 2.1 + KINDS.indexOf(kind) * 1.3) * 0.07;
    const fair = s.news && s.news.town === t && s.news.kind === kind ? 1.6 : 1;
    return Math.max(1, Math.round(GOODS[kind].price * g.market[t][kind] * (1 + wave + (s.push[t][kind] || 0)) * fair));
  }
  const load = (s) => Object.values(s.cart).reduce((a, n) => a + n, 0);
  const room = (s) => SHOP.cart.steps[s.own.cart] - load(s);
  const speed = (s) => SHOP.horse.steps[s.own.horse];
  const secrets = (s) => KINDS.filter((k) => GOODS[k].secret && s.cart[k]);
  function note(g, s) { const t = inTown(g, s); if (t >= 0) for (const k of g.kinds) s.book[t][k] = priceAt(g, s, t, k); }
  function buy(g, s, kind) {
    const t = inTown(g, s);
    if (t < 0 || !g.kinds.includes(kind) || room(s) < 1) return 0;
    const price = priceAt(g, s, t, kind);
    if (price > s.money) return 0;
    s.money -= price;
    s.cart[kind] = (s.cart[kind] || 0) + 1;
    s.push[t][kind] = (s.push[t][kind] || 0) + 0.025;
    note(g, s);
    return price;
  }
  function sell(g, s, kind) {
    const t = inTown(g, s);
    if (t < 0 || !s.cart[kind]) return 0;
    s.push[t][kind] = (s.push[t][kind] || 0) - 0.03;
    const price = priceAt(g, s, t, kind);
    s.money += price;
    s.cart[kind]--;
    note(g, s);
    return price;
  }
  const costOf = (s, thing) => SHOP[thing].price[s.own[thing]] || 0;
  function improve(g, s, thing) { const cost = costOf(s, thing); if (inTown(g, s) < 0 || !cost || cost > s.money) return 0; s.money -= cost; s.own[thing]++; return cost; }

  /* ---------- Moving ---------- */

  const spot = (m) => { const [[ax, ay], [bx, by]] = [xy(m.c), xy(m.n)]; return [ax + (bx - ax) * m.t, ay + (by - ay) * m.t]; };
  const apart = (a, b) => { const [[ax, ay], [bx, by]] = [spot(a), spot(b)]; return Math.hypot(ax - bx, ay - by); };
  const nearest = (m) => (m.t > 0.5 ? m.n : m.c);
  const fast = (g, s, c) => FOX * speed(s) * (g.road[c] || g.towns.includes(c) ? ROAD : g.land[c] === FOREST ? WOOD : GRASS);
  const takes = (g, s, c) => (open(g.land, c) ? 1 / fast(g, s, c) : Infinity);
  /** Steps from every tile to `goal`, 99 where one can't go. */
  function field(g, goal, shut = () => false) {
    const d = new Array(COLS * ROWS).fill(99);
    d[goal] = 0;
    const list = [goal];
    for (let i = 0; i < list.length; i++) for (const n of sides(list[i])) if (d[n] === 99 && open(g.land, n) && !shut(n)) { d[n] = d[list[i]] + 1; list.push(n); }
    return d;
  }
  /** Sends the merchant to a tile; in the middle between two tiles he may turn round. */
  function drive(g, s, goal, cost = (c) => takes(g, s, c)) {
    const { me } = s;
    if (!open(g.land, goal)) return false;
    const on = way(me.n, goal, cost) || (me.n === goal ? [] : null);
    if (me.n === me.c) { if (!on) return false; me.path = on; return true; }
    const back = me.c === goal ? [] : way(me.c, goal, cost);
    const sum = (list) => (list ? list.reduce((n, c) => n + cost(c), 0) : Infinity);
    const [a, b] = [(1 - me.t) * cost(me.n) + sum(on), me.t * cost(me.c) + sum(back)];
    if (a === Infinity && b === Infinity) return false;
    if (b < a) { [me.c, me.n] = [me.n, me.c]; me.t = 1 - me.t; me.path = back; } else me.path = on;
    return true;
  }
  /** Stops at the next tile. */
  const halt = (s) => { s.me.path = []; };
  /** Moves somebody by `way`; `next(m)` gives the tile to go on to, or -1. */
  function walk(m, dist, next) {
    if (m.n === m.c) { const n = next(m); if (n < 0 || n === m.c) return; m.n = n; m.t = 0; }
    m.t += dist;
    while (m.t >= 1) { m.t -= 1; m.c = m.n; const n = next(m); if (n < 0 || n === m.c) { m.t = 0; return; } m.n = n; }
  }
  const down = (d, c) => sides(c).reduce((a, n) => (d[n] < d[a] ? n : a), c);
  /** Whether nothing but air and trees is between two figures. */
  function clear(g, a, b) {
    const [[ax, ay], [bx, by]] = [spot(a), spot(b)];
    const n = Math.ceil(Math.hypot(ax - bx, ay - by) * 3);
    for (let i = 1; i < n; i++) if (g.land[Math.round(ay + ((by - ay) * i) / n) * COLS + Math.round(ax + ((bx - ax) * i) / n)] === ROCK) return false;
    return true;
  }

  /* ---------- Foxes and soldiers ---------- */

  function settle(g, s, f) {
    const list = g.dens.filter((c) => far(c, s.me.c) > 4 && !s.foxes.some((o) => o !== f && o.den >= 0 && far(o.den, c) < 3));
    const from = list.length ? list : g.dens;
    f.den = from[Math.floor(roll(s) * from.length)];
    Object.assign(f, stand(f.den), { state: 'lurk', loot: null, wait: 1 + roll(s) * 3 });
  }
  /** Only the eyes of a fox can be seen while it sits among the trees. */
  const hidden = (g, f) => f.state === 'lurk' && f.n === f.c && g.land[f.c] === FOREST;
  function moveFox(g, s, f, i, me, safe, events) {
    const shut = (c) => g.towns.includes(c);
    f.wait -= STEP;
    if (f.state === 'dizzy') { if (f.wait > 0) return; f.state = 'home'; f.wait = 2; }
    const gap = apart(f, s.me);
    if (f.state === 'loot') {
      walk(f, FOX * 1.35 * STEP, (m) => (m.c === f.den ? -1 : down(f.path, m.c)));
      if (gap < TOUCH && f.wait <= 0) { regain(s, f, events); return; }
      if (f.c === f.den && f.n === f.c) { events.push({ type: 'gone' }); settle(g, s, f); }
      return;
    }
    const sees = !safe && gap < (f.state === 'hunt' ? SIGHT + 1.4 : SIGHT) && clear(g, f, s.me);
    if (sees && (f.state === 'lurk' || (f.state === 'home' && f.wait <= 0))) { f.state = 'hunt'; f.wait = 2.5; events.push({ type: 'spotted', i }); }
    if (f.state === 'hunt') {
      if (sees) f.wait = 2.5;
      if (safe || f.wait <= 0) { f.state = 'home'; f.wait = 2.2; return; } // a moment's peace
      // Every third one doesn't follow, but tries to cut off the way.
      const ahead = i % 3 === 1 && gap > 1.6 && s.me.path.length > 1 ? s.me.path[Math.min(2, s.me.path.length - 1)] : -1;
      const d = ahead >= 0 && !shut(ahead) ? field(g, ahead) : me;
      if (f.n !== f.c && d[f.c] < d[f.n]) { [f.c, f.n] = [f.n, f.c]; f.t = 1 - f.t; }
      walk(f, FOX * STEP, (m) => { const n = down(d, m.c); return shut(n) ? -1 : n; });
      if (gap < TOUCH && !safe) rob(g, s, f, events);
      return;
    }
    if (f.state === 'home') { const d = field(g, f.den, shut); walk(f, FOX * 0.8 * STEP, (m) => (m.c === f.den ? -1 : down(d, m.c))); if (f.c === f.den && f.n === f.c) { f.state = 'lurk'; f.wait = 1 + roll(s) * 2; } return; }
    // Lurking: sits for a while, then strolls to a place near by.
    if (f.n !== f.c || f.wait <= 0) walk(f, FOX * 0.55 * STEP, (m) => { if (f.wait > 0) return -1; const list = sides(m.c).filter((c) => open(g.land, c) && !shut(c) && far(c, f.den) <= 3); if (roll(s) < 0.45 && g.land[m.c] === FOREST) { f.wait = 1.5 + roll(s) * 3; return -1; } return list.length ? list[Math.floor(roll(s) * list.length)] : -1; });
  }
  function rob(g, s, f, events) {
    const goods = load(s) > 0;
    const coins = goods ? 0 : Math.ceil(s.money * 0.15);
    f.loot = goods ? { goods: s.cart } : { coins };
    if (goods) s.cart = {}; else s.money -= coins;
    f.state = 'loot';
    f.wait = 1; // a moment's start
    const d = field(g, nearest(f), (c) => g.towns.includes(c));
    const dens = g.dens.filter((c) => d[c] < 99 && d[c] > 4);
    f.den = dens.length ? dens.reduce((a, b) => (Math.abs(d[b] - 9) < Math.abs(d[a] - 9) ? b : a)) : f.den;
    f.path = field(g, f.den, (c) => g.towns.includes(c));
    s.lost++;
    s.safe = 2.2;
    events.push({ type: 'robbed', goods, coins });
  }
  function regain(s, f, events) {
    const { loot } = f;
    f.loot = null;
    f.state = 'dizzy';
    f.wait = 4;
    if (loot.goods) { let left = room(s); for (const k of KINDS) { const n = Math.min(left, loot.goods[k] || 0); if (n) { s.cart[k] = (s.cart[k] || 0) + n; left -= n; } } } else s.money += loot.coins;
    events.push({ type: 'regained' });
  }
  const reach = (s) => SHOP.arms.reach[s.own.arms];
  /** The fox a throw would hit: a thief first, then the nearest one that hunts. -1 when there is none. */
  function aimAt(g, s) {
    let best = -1;
    let least = Infinity;
    s.foxes.forEach((f, i) => { if (f.state === 'dizzy' || hidden(g, f)) return; const d = apart(f, s.me); if (d > reach(s)) return; const v = d - (f.loot ? 10 : 0); if (v < least) { least = v; best = i; } });
    return best;
  }
  function hurl(g, s, i = aimAt(g, s)) {
    if (s.ready > 0 || i < 0 || inTown(g, s) >= 0 || apart(s.foxes[i], s.me) > reach(s)) return false;
    s.ready = SHOP.arms.steps[s.own.arms];
    s.shots.push({ i, from: spot(s.me), left: 0.3 });
    return true;
  }
  function moveSoldier(g, s, p, safe, events) {
    p.calm = Math.max(0, p.calm - STEP);
    const wants = !safe && secrets(s).length && !s.checked && !p.calm && apart(p, s.me) < 2.8 && clear(g, p, s.me);
    if (wants && !p.after) events.push({ type: 'halt' });
    p.after = !!wants;
    const goal = wants ? nearest(s.me) : p.to;
    if (!wants && p.c === p.to && p.n === p.c) { const list = g.towns.filter((t) => t !== p.to); p.to = list[Math.floor(roll(s) * list.length)]; return; }
    walk(p, FOX * (wants ? 1.1 : 0.7) * STEP, (m) => { if (m.c === goal) return -1; const path = way(m.c, goal, (c) => (!open(g.land, c) ? Infinity : g.road[c] ? 1 : 2.5)); return path ? path[0] : -1; });
    if (wants && apart(p, s.me) < TOUCH) check(s, p, events);
    for (const f of s.foxes) if (f.state !== 'dizzy' && !hidden(g, f) && apart(f, p) < 1.1) { if (f.loot) regain(s, f, events); f.state = 'dizzy'; f.wait = 5; events.push({ type: 'chased' }); }
  }
  const value = (s, kinds = KINDS) => kinds.reduce((n, k) => n + (s.cart[k] || 0) * GOODS[k].price, 0);
  /** What the soldiers want on top when they find something. */
  const fine = (s) => Math.min(Math.floor(s.money * 0.4), Math.round(value(s, secrets(s)) * 0.25));
  function check(s, p, events) {
    p.calm = 9;
    s.checked = 7;
    if (roll(s) < SHOP.floor.steps[s.own.floor]) { events.push({ type: 'fooled' }); return; }
    const coins = fine(s);
    let goods = 0;
    for (const k of secrets(s)) { goods += s.cart[k]; delete s.cart[k]; }
    s.money -= coins;
    s.lost++;
    events.push({ type: 'found', goods, coins });
  }

  /** One step of STEP seconds. Whatever happens goes into `events`. */
  function step(g, s, events) {
    const { me } = s;
    const home = inTown(g, s) >= 0;
    s.time += STEP;
    if (!home) s.clock += STEP;
    s.safe = Math.max(0, s.safe - STEP);
    s.checked = Math.max(0, s.checked - STEP);
    s.ready = Math.max(0, s.ready - STEP);
    if (!home) for (const p of s.push) for (const k of Object.keys(p)) p[k] *= Math.exp(-STEP / 34);
    const moving = me.n !== me.c || me.path.length > 0;
    walk(me, fast(g, s, nearest(me)) * STEP, (m) => { const n = m.path.length ? m.path.shift() : -1; return n; });
    const town = townAt(g, nearest(me));
    if (moving && inTown(g, s) >= 0) { note(g, s); events.push({ type: 'town' }); }
    const safe = town >= 0 || s.safe > 0;
    const d = field(g, nearest(me));
    s.foxes.forEach((f, i) => moveFox(g, s, f, i, d, safe, events));
    for (const p of s.soldiers) moveSoldier(g, s, p, town >= 0, events);
    for (const shot of s.shots) {
      shot.left -= STEP;
      if (shot.left > 0) continue;
      const f = s.foxes[shot.i];
      if (f.loot) regain(s, f, events);
      else { const coins = 3 + Math.floor(roll(s) * (4 + g.level)); s.money += coins; events.push({ type: 'hit', coins, i: shot.i }); }
      f.state = 'dizzy';
      f.wait = 5;
    }
    s.shots = s.shots.filter((x) => x.left > 0);
    if (s.chest && apart({ c: s.chest.c, n: s.chest.c, t: 0 }, me) < 0.6) { s.money += s.chest.coins; events.push({ type: 'chest', coins: s.chest.coins }); s.chest = null; s.nextChest = s.clock + 14; }
    if (!s.chest && s.clock > s.nextChest) { const list = g.land.map((_, c) => c).filter((c) => open(g.land, c) && !g.road[c] && far(c, me.c) > 4 && g.towns.every((t) => far(t, c) > 2)); if (list.length) s.chest = { c: list[Math.floor(roll(s) * list.length)], coins: 8 + Math.round(g.level * 2.5 * (0.7 + roll(s) * 0.6)) }; }
    if (s.news && s.clock > s.news.until) { s.news = null; s.nextNews = s.clock + 20; }
    if (!s.news && s.clock > s.nextNews) { s.news = { town: Math.floor(roll(s) * g.towns.length), kind: g.kinds[Math.floor(roll(s) * g.kinds.length)], until: s.clock + 60 }; events.push({ type: 'news' }); }
    // Nobody is ever left with nothing at all.
    if (inTown(g, s) >= 0 && s.money + value(s) < 25 && !s.foxes.some((f) => f.loot)) { s.money = 25; events.push({ type: 'gift' }); }
  }
  const lasts = (g, s, a, b) => { const path = way(a, b, (c) => takes(g, s, c)); return path ? path.reduce((n, c) => n + takes(g, s, c), 0) : 99; };
  const done = (g, s) => s.money >= g.goal;
  const days = (s) => Math.floor(s.clock / DAY) + 1;

  /* ---------- The robot merchant, who also gives the hints ---------- */

  /** What one could earn from town a to town b: { profit, list: [[kind, n]] }. */
  function deal(g, s, a, b, money, places, secret) {
    const list = [];
    let profit = 0;
    const kinds = g.kinds.filter((k) => secret || !GOODS[k].secret).map((k) => ({ k, buy: priceAt(g, s, a, k), sell: priceAt(g, s, b, k), n: 0 }));
    const gain = (o) => o.sell * (1 - 0.03 * (o.n + 1)) - o.buy * (1 + 0.025 * o.n);
    for (;;) {
      let best = null;
      for (const o of kinds) { const cost = o.buy * (1 + 0.025 * o.n); if (cost > money || gain(o) < Math.max(1, cost * 0.08)) continue; const worth = money < cost * places ? gain(o) / cost : gain(o); if (!best || worth > best.worth) best = { o, worth, cost }; }
      if (!best || places < 1) break;
      profit += gain(best.o);
      money -= best.cost;
      best.o.n++;
      places--;
    }
    for (const o of kinds) if (o.n) list.push([o.k, o.n]);
    return { profit, list };
  }
  /** A way to `goal` on which no fox can be there first, or null. `calm`: seconds one wants to be ahead. */
  function dodge(g, s, goal, calm = 0.45) {
    const { me } = s;
    const danger = s.foxes.filter((f) => f.state !== 'dizzy' && f.state !== 'loot' && apart(f, me) < 8).map((f) => { const d = field(g, nearest(f)); return { d, lag: f.state === 'hunt' ? 0 : 0.6 }; });
    const start = nearest(me);
    const at = new Array(COLS * ROWS).fill(Infinity);
    const from = new Array(COLS * ROWS).fill(-1);
    const list = new Set([start]);
    at[start] = 0;
    while (list.size) {
      let c = -1;
      for (const o of list) if (c < 0 || at[o] < at[c]) c = o;
      list.delete(c);
      if (c === goal) break;
      for (const n of sides(c)) {
        const t = at[c] + takes(g, s, n);
        if (t >= at[n]) continue;
        if (!g.towns.includes(n) && danger.some((f) => (f.d[n] - 0.6) / FOX + f.lag < t + calm)) continue;
        at[n] = t;
        from[n] = c;
        list.add(n);
      }
    }
    if (at[goal] === Infinity) return null;
    const out = [];
    for (let c = goal; c !== start; c = from[c]) out.unshift(c);
    return out;
  }
  /** Drives on for a moment as a careful merchant would. */
  function careful(g, s, goal) {
    for (const calm of [0.8, 0.4, 0.1]) { const path = dodge(g, s, goal, calm); if (path && path.length) { const keep = new Set(path); drive(g, s, goal, (c) => (keep.has(c) || c === nearest(s.me) ? takes(g, s, c) : 50 + takes(g, s, c))); return true; } }
    // Shut in: away from them, to where they are longest in coming.
    const fields = s.foxes.filter((f) => f.state === 'hunt').map((f) => field(g, nearest(f)));
    if (!fields.length) { drive(g, s, goal); return false; }
    const mine = field(g, nearest(s.me));
    let best = -1;
    let most = -Infinity;
    for (let c = 0; c < COLS * ROWS; c++) { if (mine[c] > 6 || !open(g.land, c)) continue; const v = Math.min(...fields.map((d) => d[c])) - mine[c] * 0.5 + (g.towns.includes(c) ? 5 : 0); if (v > most) { most = v; best = c; } }
    if (best >= 0) drive(g, s, best);
    return false;
  }
  function advise(g, s) {
    const t = inTown(g, s);
    if (t < 0) { const near = nearest(s.me); return { act: 'go', to: s.goal >= 0 ? s.goal : g.towns.reduce((a, b) => (far(near, a) <= far(near, b) ? a : b)) }; }
    const { c: here } = s.me;
    const times = g.towns.map((c) => (c === here ? Infinity : lasts(g, s, here, c)));
    // On the way with goods already: fill up for the same town, then go.
    if (s.goal >= 0 && s.goal !== here && load(s)) {
      const risky = secrets(s).length > 0 || s.own.floor > 0;
      const [more] = deal(g, s, t, townAt(g, s.goal), s.money, room(s), risky).list;
      return more ? { act: 'buy', kind: more[0], n: more[1], to: s.goal } : { act: 'go', to: s.goal };
    }
    // First sell what isn't worth more somewhere else.
    for (const k of g.kinds) if (s.cart[k]) { const here = priceAt(g, s, t, k); const best = Math.max(...g.towns.map((_, b) => (b === t ? 0 : priceAt(g, s, b, k)))); if (here >= best * 0.8) return { act: 'sell', kind: k, n: s.cart[k] }; }
    if (done(g, s)) return { act: 'done' };
    const short = g.goal - s.money - value(s);
    const wish = THINGS.filter((x) => costOf(s, x) && costOf(s, x) < s.money * (x === 'cart' ? 0.5 : 0.33) && short > costOf(s, x) * (x === 'cart' || x === 'horse' ? 1.6 : 3)).sort((a, b) => costOf(s, a) - costOf(s, b))[0];
    if (wish && !load(s)) return { act: 'improve', thing: wish };
    let best = null;
    g.towns.forEach((c, b) => {
      if (b === t) return;
      const held = g.kinds.reduce((n, k) => n + (s.cart[k] || 0) * (priceAt(g, s, b, k) - priceAt(g, s, t, k)) * 0.9, 0);
      const risk = 0.75 - SHOP.floor.steps[s.own.floor] * 0.5;
      for (const secret of [true, false]) {
        const d = deal(g, s, t, b, s.money, room(s), secret);
        let next = 0;
        g.towns.forEach((_, e) => { if (e !== b) next = Math.max(next, deal(g, s, b, e, s.money + d.profit, SHOP.cart.steps[s.own.cart], true).profit / (3 + (far(g.towns[b], g.towns[e]) * 0.7) / speed(s))); });
        const rate = (d.profit * (secret && d.list.some(([k]) => GOODS[k].secret) ? 1 - risk * 0.35 : 1) + held) / (times[b] + 1) + next * 0.5;
        if (!best || rate > best.rate) best = { rate, b, list: d.list };
      }
    });
    const want = best.list.find(([k]) => k);
    if (want) return { act: 'buy', kind: want[0], n: want[1], to: g.towns[best.b] };
    return { act: 'go', to: g.towns[best.b] };
  }
  /** Drives to a town; `bold`: always straight ahead, whatever comes. Returns whether he arrived within two minutes. */
  function journey(g, s, goal, bold = false, count = null) {
    s.goal = goal;
    for (let i = 0; i < 3600; i++) {
      const thief = s.foxes.find((f) => f.loot && apart(f, s.me) < 7);
      if (i % 5 === 0) { if (thief && !bold) drive(g, s, nearest(thief)); else if (bold) drive(g, s, goal); else careful(g, s, goal); }
      const k = aimAt(g, s);
      if (!bold && k >= 0 && !s.ready && (s.foxes[k].loot || apart(s.foxes[k], s.me) < 1.7)) hurl(g, s, k);
      const events = [];
      step(g, s, events);
      if (count) for (const e of events) count[e.type] = (count[e.type] || 0) + 1;
      if (inTown(g, s) >= 0 && s.me.c === goal) { s.goal = -1; return true; }
    }
    return false;
  }
  function robot(g, luck = 0, { limit = 1500, bold = false, count = null } = {}) {
    const s = newGame(g, luck);
    let trips = 0;
    let steps = 0;
    while (!done(g, s) && steps++ < limit) {
      const a = advise(g, s);
      if (a.act === 'sell') for (let i = 0; i < a.n; i++) sell(g, s, a.kind);
      else if (a.act === 'improve') improve(g, s, a.thing);
      else if (a.act === 'done') break;
      else {
        s.goal = a.to;
        if (a.act === 'buy') { let n = 0; while (n < a.n && buy(g, s, a.kind)) n++; if (n) continue; }
        trips++;
        if (!journey(g, s, a.to, bold, count)) break;
      }
    }
    return { s, days: days(s), ok: done(g, s), steps, trips };
  }
  /** Days the robot needs, the middle one of five tries with other luck. */
  const robotDays = (g) => [0, 1, 2, 3, 4].map((k) => { const r = robot(g, k); return r.ok ? r.days : 999; }).sort((a, b) => a - b)[2];

  // For every level the land, and the days the robot needs there.
  const PICKS = '15:2 6:2 13:3 19:8 53:5 10:8 8:6 2:9 24:3 13:7 24:9 1:9 16:8 18:13 11:9 21:7 23:17 56:18 23:18 7:7 2:12 17:23 8:13 24:15 4:10 0:10 12:17 21:12 21:11 13:18 34:16 68:11 20:16 15:21 3:11 12:9 13:14 25:12 14:9 23:2'.split(' ').map((s) => s.split(':').map(Number));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % (PICKS.length - 20));
    const [seed, target] = PICKS[n - 1];
    return { ...makeLand(n, seed), level, goal: goalOf(n), target };
  }
  return { COLS, ROWS, STEP, MEADOW, FOREST, ROCK, LAKE, DAY, FOX, GOODS, KINDS, SHOP, THINGS, xy, far, sides, way, open, makeLand, goalOf, createLevel, newGame, townAt, inTown, priceAt, load, room, speed, secrets, buy, sell, costOf, improve, spot, apart, nearest, takes, field, drive, halt, clear, hidden, settle, reach, aimAt, hurl, fine, step, lasts, done, days, deal, dodge, careful, advise, journey, robot, robotDays };
});
