/*
 * Rules of Merchant Road, without any drawing. The land is COLS x ROWS tiles with three or four towns. The merchant buys
 * where things are cheap and sells where they are dear. Robbers hide in forests and mountains, soldiers walk the roads:
 * they chase robbers, but they also look into the cart for forbidden goods. Whenever the merchant moves, time passes and
 * all the others move as well. All luck comes out of `state.luck`, so a saved game goes on just as it would have.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 8;
  const ROWS = 11;
  const [MEADOW, FOREST, ROCK, LAKE] = [0, 1, 2, 3];
  const DAY = 10; // time in a day; a tile of road takes 1 at first
  const COST = [1.5, 2, 3, 2.6];
  const NAMES = ['Oakham', 'Millbrook', 'Foxley', 'Stonebridge', 'Rookhill', 'Appleby', 'Thornwick', 'Greenport'];

  // `from` tells the level where one meets them first. The Queen has forbidden the secret ones.
  const GOODS = {
    bread: { name: 'Bread', price: 6, from: 1 }, honey: { name: 'Honey', price: 13, from: 1 }, wool: { name: 'Wool', price: 24, from: 1 }, lantern: { name: 'Lanterns', price: 42, from: 3 },
    cheese: { name: 'Stinky cheese', price: 26, from: 1, secret: true }, fireworks: { name: 'Fireworks', price: 48, from: 2, secret: true }, potion: { name: 'Wishing potion', price: 78, from: 4, secret: true }, egg: { name: 'Dragon eggs', price: 125, from: 7, secret: true },
  };
  const KINDS = Object.keys(GOODS);
  const SHOP = {
    cart: { name: 'Bigger cart', about: 'Room for', steps: [6, 10, 15, 22, 32], price: [70, 180, 420, 900] },
    horse: { name: 'Faster horses', about: 'Speed', steps: [1, 1.25, 1.55, 1.9, 2.3], price: [60, 160, 380, 800] },
    arms: { name: 'Better weapons', about: 'Strength', steps: [1, 2.2, 3.8, 6, 9], price: [50, 140, 340, 720], names: ['A stick', 'Clubs', 'Slingshots', 'Bows', 'A catapult'] },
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

  function makeLand(level, seed) {
    const s = { luck: level * 7919 + seed * 104729 };
    const random = () => roll(s);
    const any = (n) => Math.floor(random() * n);
    const count = level < 4 ? 3 : 4;
    const towns = [];
    for (let tries = 0; towns.length < count; tries++) {
      if (tries > 300) { towns.length = 0; tries = 0; }
      const c = (1 + any(ROWS - 2)) * COLS + 1 + any(COLS - 2);
      if (towns.every((t) => far(t, c) >= (count === 3 ? 6 : 5))) towns.push(c);
    }
    const land = new Array(COLS * ROWS).fill(MEADOW);
    const blob = (kind, size) => {
      let c = any(COLS * ROWS);
      for (let i = 0; i < size; i++) { if (land[c] === MEADOW && !towns.some((t) => far(t, c) < 1)) land[c] = kind; const n = sides(c); c = n[any(n.length)]; }
    };
    for (let i = 0; i < 2; i++) blob(LAKE, 9);
    for (let i = 0; i < 3; i++) blob(ROCK, 8);
    for (let i = 0; i < 5; i++) blob(FOREST, 13);
    for (const t of towns) land[t] = MEADOW;
    const road = new Array(COLS * ROWS).fill(false);
    // Roads join each town to the nearest one that is joined already, and the two ends to each other.
    const joined = [towns[0]];
    const lay = (a, b) => { const path = way(a, b, (c) => (road[c] ? 0.5 : [1, 1.5, 3, 12][land[c]])); road[a] = true; for (const c of path) { road[c] = true; if (land[c] === LAKE) land[c] = MEADOW; } };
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
    const dens = land.map((k, c) => c).filter((c) => (land[c] === FOREST || land[c] === ROCK) && !road[c] && towns.every((t) => far(t, c) > 1) && sides(c).some((n) => road[n] || sides(n).some((m) => road[m])));
    return { level, land, road, towns, names: called, kinds, market, dens, start: any(count), bands: Math.min(6, (level < 3 ? 2 : 3) + Math.floor(level / 7)), patrols: level < 3 ? 1 : level < 14 ? 2 : 3, tough: Math.min(6, 1.1 + level * 0.14) };
  }
  const goalOf = (level) => Math.round((level < 4 ? [0, 150, 250, 400][level] : Math.min(3500, 300 + level * 80 + level * level * 1.2)) / 10) * 10;

  /* ---------- The market ---------- */

  function newGame(g, luck = 0) {
    const s = { luck: g.level * 31337 + 77 + luck * 7001, at: g.towns[g.start], from: g.towns[g.start], clock: 0, money: 50 + Math.min(100, g.level * 5), cart: {}, own: { cart: 0, horse: 0, arms: 0, floor: 0 }, push: g.towns.map(() => ({})), book: [], bands: [], soldiers: [], rumours: [], birds: [], calm: { bands: 0, soldiers: 0 }, news: null, nextNews: 25, meet: null, lost: 0, goal: -1 };
    for (let i = 0; i < g.bands; i++) s.bands.push(settle(g, s, { strong: g.tough * (0.75 + 0.15 * i) }));
    for (let i = 0; i < g.patrols; i++) { const t = (g.start + 1 + i) % g.towns.length; s.soldiers.push({ c: g.towns[t], from: g.towns[t], to: g.towns[(t + 1) % g.towns.length], wait: 0 }); }
    s.book = g.towns.map((_, t) => Object.fromEntries(g.kinds.map((k) => [k, priceAt(g, s, t, k)])));
    hear(g, s);
    return s;
  }
  const townAt = (g, c) => g.towns.indexOf(c);
  function priceAt(g, s, t, kind) {
    const wave = Math.sin(s.clock / 37 + t * 2.1 + KINDS.indexOf(kind) * 1.3) * 0.07;
    const fair = s.news && s.news.town === t && s.news.kind === kind ? 1.6 : 1;
    return Math.max(1, Math.round(GOODS[kind].price * g.market[t][kind] * (1 + wave + (s.push[t][kind] || 0)) * fair));
  }
  const load = (s) => Object.values(s.cart).reduce((a, n) => a + n, 0);
  const room = (s) => SHOP.cart.steps[s.own.cart] - load(s);
  const speed = (s) => SHOP.horse.steps[s.own.horse];
  const secrets = (s) => KINDS.filter((k) => GOODS[k].secret && s.cart[k]);
  function note(g, s) { const t = townAt(g, s.at); if (t >= 0) for (const k of g.kinds) s.book[t][k] = priceAt(g, s, t, k); }
  function buy(g, s, kind) {
    const t = townAt(g, s.at);
    if (t < 0 || s.meet || !g.kinds.includes(kind) || room(s) < 1) return 0;
    const price = priceAt(g, s, t, kind);
    if (price > s.money) return 0;
    s.money -= price;
    s.cart[kind] = (s.cart[kind] || 0) + 1;
    s.push[t][kind] = (s.push[t][kind] || 0) + 0.025;
    note(g, s);
    return price;
  }
  function sell(g, s, kind) {
    const t = townAt(g, s.at);
    if (t < 0 || s.meet || !s.cart[kind]) return 0;
    s.push[t][kind] = (s.push[t][kind] || 0) - 0.03;
    const price = priceAt(g, s, t, kind);
    s.money += price;
    s.cart[kind]--;
    note(g, s);
    return price;
  }
  const costOf = (s, thing) => SHOP[thing].price[s.own[thing]] || 0;
  function improve(g, s, thing) { const cost = costOf(s, thing); if (townAt(g, s.at) < 0 || !cost || cost > s.money) return 0; s.money -= cost; s.own[thing]++; return cost; }

  /* ---------- The others ---------- */

  const wild = (g, c) => g.land[c] === FOREST || g.land[c] === ROCK;
  /** Puts a band into a den far from the merchant; `quiet`: how long it stays there. */
  function settle(g, s, band, quiet = 0) {
    const dens = g.dens.filter((c) => far(c, s.at) > 3 && !s.bands.some((b) => b !== band && far(b.c, c) < 3));
    const list = dens.length ? dens : g.dens;
    const c = list[Math.floor(roll(s) * list.length)];
    return Object.assign(band, { c, from: c, den: c, wait: quiet, hunting: false });
  }
  /** Bands are only seen from near by, in the open a little further. Soldiers have shiny hats. */
  const sees = (g, s, c, soldier = false) => far(s.at, c) <= (soldier ? 3 : wild(g, c) ? 1 : 2);
  /** What people in town say about the robbers. */
  function hear(g, s) { s.rumours = s.bands.map((b) => ({ c: b.c, at: s.clock })); }
  function toward(g, c, goal, ok) { const path = way(c, goal, (n) => (ok(n) ? 1 : Infinity)); return path && path.length ? path[0] : c; }

  function moveBand(g, s, b) {
    const ok = (c) => g.land[c] !== LAKE && !g.towns.includes(c);
    const safe = townAt(g, s.at) >= 0 || g.land[s.at] === LAKE || s.calm.bands > 0;
    const near = far(b.c, s.at);
    b.hunting = !safe && near <= (b.hunting ? 4 : 3);
    let next = b.c;
    if (b.hunting) next = toward(g, b.c, s.at, (c) => ok(c) || c === s.at);
    else if (far(b.c, b.den) > 2) next = toward(g, b.c, b.den, ok);
    else { const list = sides(b.c).filter((c) => wild(g, c) && ok(c)); if (list.length && roll(s) < 0.6) next = list[Math.floor(roll(s) * list.length)]; }
    b.from = b.c;
    b.c = next;
    b.wait += b.hunting ? 1.15 : 2.4;
    if (!b.hunting && next !== b.from && far(next, s.at) <= 4 && !sees(g, s, next)) s.birds.push({ c: next, at: s.clock });
  }
  function moveSoldiers(g, s, p) {
    const prey = s.bands.filter((b) => far(b.c, p.c) <= 2 && g.land[b.c] !== LAKE).sort((a, b) => far(a.c, p.c) - far(b.c, p.c))[0];
    p.from = p.c;
    if (prey) p.c = toward(g, p.c, prey.c, (c) => g.land[c] !== LAKE);
    else {
      if (p.c === p.to) { const list = g.towns.filter((t) => t !== p.to); p.to = list[Math.floor(roll(s) * list.length)]; }
      const path = way(p.c, p.to, (c) => (g.road[c] ? 1 : g.land[c] === LAKE ? Infinity : 4));
      if (path && path.length) p.c = path[0];
    }
    p.wait += prey ? 1.2 : 1.7;
  }
  /** Lets the time pass; stops when somebody meets the merchant. Tells what happened in `events`. */
  function pass(g, s, time, events) {
    const end = s.clock + time;
    while (s.clock < end - 1e-9 && !s.meet) {
      const dt = Math.min(0.5, end - s.clock);
      s.clock += dt;
      for (const k of Object.keys(s.calm)) s.calm[k] = Math.max(0, s.calm[k] - dt);
      for (const p of s.push) for (const k of Object.keys(p)) p[k] *= Math.exp(-dt / 28);
      for (const b of s.bands) { b.wait -= dt; if (b.wait <= 0) moveBand(g, s, b); }
      for (const p of s.soldiers) { p.wait -= dt; if (p.wait <= 0) moveSoldiers(g, s, p); }
      for (const p of s.soldiers) for (const b of s.bands) if (p.c === b.c && b.wait < 20) { const { c } = b; settle(g, s, b, 25); events.push({ type: 'chased', c, seen: far(c, s.at) <= 4 }); }
      s.birds = s.birds.filter((b) => s.clock - b.at < 3);
      if (s.news && s.clock > s.news.until) { s.news = null; s.nextNews = s.clock + 15; }
      if (!s.news && s.clock > s.nextNews) { s.news = { town: Math.floor(roll(s) * g.towns.length), kind: g.kinds[Math.floor(roll(s) * g.kinds.length)], until: s.clock + 60 }; events.push({ type: 'news' }); }
      meeting(g, s, events);
    }
  }
  function meeting(g, s, events) {
    if (s.meet || townAt(g, s.at) >= 0) return;
    if (!s.calm.soldiers) {
      const p = s.soldiers.find((q) => q.c === s.at);
      if (p) { if (secrets(s).length) { s.meet = { who: 'soldiers', i: s.soldiers.indexOf(p) }; events.push({ type: 'meet' }); return; } s.calm.soldiers = 5; events.push({ type: 'greet' }); }
    }
    if (!s.calm.bands && g.land[s.at] !== LAKE) { const b = s.bands.find((q) => q.c === s.at); if (b) { s.meet = { who: 'robbers', i: s.bands.indexOf(b), strong: b.strong }; events.push({ type: 'meet' }); } }
  }

  /* ---------- On the way ---------- */

  const takes = (g, s, c) => (g.road[c] ? 1 : COST[g.land[c]]) / speed(s);
  /** One tile further. Returns what happened. */
  function go(g, s, c) {
    const events = [];
    if (s.meet || !sides(s.at).includes(c)) return events;
    const before = new Set(spotted(g, s));
    const time = takes(g, s, c);
    s.from = s.at;
    s.at = c;
    pass(g, s, time, events);
    if (!s.meet && townAt(g, c) >= 0) { note(g, s); hear(g, s); events.push({ type: 'town' }); }
    if (!s.meet && spotted(g, s).some((i) => !before.has(i))) events.push({ type: 'seen' });
    return events;
  }
  function rest(g, s, time = 2) { const events = []; if (s.meet) return events; s.from = s.at; pass(g, s, time, events); if (townAt(g, s.at) >= 0) { note(g, s); hear(g, s); } return events; }
  const spotted = (g, s) => s.bands.map((b, i) => (sees(g, s, b.c) ? i : -1)).filter((i) => i >= 0);
  /** The way to a tile, quick but round the robbers one can see. `wary`: what a tile near a rumour costs more. */
  function plan(g, s, goal, wary = 0) {
    const seen = spotted(g, s).map((i) => s.bands[i].c);
    const said = s.rumours.filter((r) => s.clock - r.at < 25).map((r) => r.c);
    return way(s.at, goal, (c) => takes(g, s, c) + (c !== goal && g.towns.includes(c) ? 0 : 0) + (seen.some((b) => far(b, c) < 2) ? 6 : 0) + (wary && said.some((b) => far(b, c) < 2) ? wary : 0)) || [];
  }
  const lasts = (g, s, path) => path.reduce((n, c) => n + takes(g, s, c), 0);

  /* ---------- Meetings ---------- */

  const clamp = (x) => Math.max(0.05, Math.min(0.95, x));
  const light = (s) => 0.12 * (1 - load(s) / SHOP.cart.steps[s.own.cart]);
  function odds(s) {
    if (!s.meet) return null;
    if (s.meet.who === 'soldiers') return { run: clamp(0.12 + 0.42 * (speed(s) - 1) + light(s)), show: SHOP.floor.steps[s.own.floor] };
    const own = SHOP.arms.steps[s.own.arms] ** 1.7;
    return { run: clamp(0.28 + 0.45 * (speed(s) - 1) + light(s)), fight: clamp(own / (own + s.meet.strong ** 1.7)) };
  }
  const value = (s, kinds = KINDS) => kinds.reduce((n, k) => n + (s.cart[k] || 0) * GOODS[k].price, 0);
  /** What the soldiers want on top when they find something. */
  const fine = (s, twice = false) => Math.min(Math.floor(s.money * 0.4), Math.round(value(s, secrets(s)) * 0.25 * (twice ? 2 : 1)));
  /** What the robbers want so that they let one go: every second piece, or some coins. */
  const toll = (s) => (load(s) ? { goods: Math.ceil(load(s) / 2) } : { coins: Math.ceil(s.money * 0.12) });
  function empty(s, kinds = KINDS) { let n = 0; for (const k of kinds) { n += s.cart[k] || 0; delete s.cart[k]; } return n; }

  /** choice: 'run', 'fight', 'give' with robbers; 'run', 'show' with soldiers. Returns { ok, goods, coins }: what was lost or won. */
  function decide(g, s, choice) {
    if (!s.meet) return null;
    const { who, i } = s.meet;
    const chance = odds(s);
    const ok = choice === 'give' || roll(s) < chance[choice];
    const out = { who, choice, ok, goods: 0, coins: 0 };
    s.meet = null;
    if (who === 'robbers') {
      const band = s.bands[i];
      if (choice === 'give') { const t = toll(s); if (t.coins) { s.money -= t.coins; out.coins = -t.coins; } else for (let n = t.goods; n > 0; n--) { const k = KINDS.filter((q) => s.cart[q]).sort((a, b) => GOODS[b].price - GOODS[a].price)[(t.goods - n) % 2 ? 0 : KINDS.filter((q) => s.cart[q]).length - 1]; if (!--s.cart[k]) delete s.cart[k]; out.goods++; } }
      if (!ok) { out.goods = empty(s); if (!out.goods) { const c = Math.ceil(s.money * 0.25); s.money -= c; out.coins = -c; } s.lost++; }
      if (ok && choice === 'fight') { out.coins = Math.round(8 + band.strong * 9); s.money += out.coins; settle(g, s, band, 30); } else { band.wait = 6; band.hunting = false; }
      s.calm.bands = 5;
    } else {
      if (!ok) { const coins = fine(s, choice === 'run'); out.goods = empty(s, secrets(s)); s.money -= coins; out.coins = -coins; s.lost++; }
      s.calm.soldiers = 8;
    }
    // Nobody is ever left with nothing at all.
    if (s.money + value(s) < 25) { out.gift = 25 - s.money; s.money = 25; }
    return out;
  }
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
  function advise(g, s) {
    if (s.meet) {
      const o = odds(s);
      if (s.meet.who === 'soldiers') return { act: 'decide', choice: o.show >= o.run ? 'show' : 'run' };
      const best = Math.max(o.run, o.fight);
      return { act: 'decide', choice: best < 0.5 ? 'give' : o.fight >= o.run ? 'fight' : 'run' };
    }
    const t = townAt(g, s.at);
    if (t < 0) { const goal = s.goal >= 0 ? s.goal : g.towns.reduce((a, b) => (far(s.at, a) <= far(s.at, b) ? a : b)); return { act: 'go', to: goal }; }
    const times = g.towns.map((c) => (c === s.at ? Infinity : lasts(g, s, plan(g, s, c, 2))));
    // On the way with goods already: fill up for the same town, then go.
    if (s.goal >= 0 && s.goal !== s.at && load(s)) {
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
        g.towns.forEach((_, e) => { if (e !== b) next = Math.max(next, deal(g, s, b, e, s.money + d.profit, SHOP.cart.steps[s.own.cart], true).profit / (4 + far(g.towns[b], g.towns[e]) / speed(s))); });
        const rate = (d.profit * (secret && d.list.some(([k]) => GOODS[k].secret) ? 1 - risk * 0.35 : 1) + held) / (times[b] + 1) + next * 0.5;
        if (!best || rate > best.rate) best = { rate, b, list: d.list };
      }
    });
    const want = best.list.find(([k]) => k);
    if (want) return { act: 'buy', kind: want[0], n: want[1], to: g.towns[best.b] };
    return { act: 'go', to: g.towns[best.b] };
  }
  function robot(g, luck = 0, limit = 4000) {
    const s = newGame(g, luck);
    let steps = 0;
    while (!done(g, s) && steps++ < limit) {
      const a = advise(g, s);
      if (a.act === 'decide') decide(g, s, a.choice);
      else if (a.act === 'sell') for (let i = 0; i < a.n; i++) sell(g, s, a.kind);
      else if (a.act === 'improve') improve(g, s, a.thing);
      else if (a.act === 'done') break;
      else {
        s.goal = a.to;
        if (a.act === 'buy') { let n = 0; while (n < a.n && buy(g, s, a.kind)) n++; if (n) continue; }
        for (let i = 0; i < 80 && s.at !== a.to && !s.meet; i++) { const path = plan(g, s, a.to, 2); if (!path.length) break; go(g, s, path[0]); }
        if (s.at === a.to) s.goal = -1;
      }
    }
    return { s, days: days(s), ok: done(g, s), steps };
  }

  /** Days the robot needs, the middle one of five tries with other luck. */
  const robotDays = (g) => [0, 1, 2, 3, 4].map((k) => { const r = robot(g, k); return r.ok ? r.days : 999; }).sort((a, b) => a - b)[2];

  // For every level the land, and the days the robot needs there.
  const PICKS = '10:4 12:4 1:5 3:5 24:6 23:7 20:7 24:7 19:8 20:10 5:9 14:10 9:10 0:11 19:12 25:12 11:12 29:12 16:13 21:14 16:14 24:14 11:15 3:17 17:16 23:18 7:19 12:18 14:19 15:18 8:20 23:20 1:19 22:18 7:19 1:20 15:22 27:20 13:20 3:20'.split(' ').map((s) => s.split(':').map(Number));
  function createLevel(level) {
    const n = level <= PICKS.length ? level : 21 + ((level - 21) % (PICKS.length - 20));
    const [seed, target] = PICKS[n - 1];
    return { ...makeLand(n, seed), level, goal: goalOf(n), target };
  }
  return { COLS, ROWS, MEADOW, FOREST, ROCK, LAKE, DAY, GOODS, KINDS, SHOP, THINGS, roll, xy, far, sides, way, makeLand, goalOf, createLevel, newGame, townAt, priceAt, load, room, speed, secrets, buy, sell, costOf, improve, sees, spotted, pass, takes, go, rest, plan, lasts, odds, value, fine, toll, decide, done, days, deal, advise, robot, robotDays, settle };
});
