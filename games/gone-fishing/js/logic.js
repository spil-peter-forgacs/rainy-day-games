/* The rules of the fishing trip, without any drawing. The water is `w` wide and `d` deep; y counts down from the
   surface. An upright and a lying screen get different waters, both with the same fish to bring home. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STEP = 1 / 60;
  const WEATHER = ['day', 'day', 'rain', 'day', 'evening', 'rain', 'night'];
  /* `at`: how deep it swims, 0 to 1; `v`: speed; `long`: its length; `cm`: smallest and biggest; `when`: only then.
     `shy` ones flee from the hook, `strong` ones pull at it. */
  const FISH = [
    { id: 'perch', name: 'Perch', at: [0.1, 0.4], v: 1.1, long: 1.5, worth: 10, from: 1, cm: [18, 40] },
    { id: 'goldfish', name: 'Goldfish', at: [0.15, 0.55], v: 0.9, long: 1.35, worth: 10, from: 1, cm: [10, 25] },
    { id: 'trout', name: 'Trout', at: [0.25, 0.6], v: 1.5, long: 1.8, worth: 15, from: 2, cm: [25, 60] },
    { id: 'puffer', name: 'Puffer', at: [0.4, 0.75], v: 0.7, long: 1.5, worth: 15, from: 3, cm: [12, 35] },
    { id: 'angel', name: 'Angelfish', at: [0.3, 0.65], v: 1.2, long: 1.5, worth: 15, from: 4, cm: [10, 22] },
    { id: 'carp', name: 'Carp', at: [0.6, 0.9], v: 0.9, long: 2.1, worth: 20, from: 5, cm: [35, 90], strong: true },
    { id: 'rainfish', name: 'Rainbow fish', at: [0.05, 0.35], v: 1.7, long: 1.5, worth: 25, from: 3, cm: [12, 30], when: 'rain' },
    { id: 'eel', name: 'Eel', at: [0.75, 0.95], v: 1.3, long: 2.3, worth: 20, from: 8, cm: [45, 110] },
    { id: 'pike', name: 'Pike', at: [0.35, 0.8], v: 2, long: 2.4, worth: 25, from: 10, cm: [50, 120], strong: true },
    { id: 'seahorse', name: 'Seahorse', at: [0.55, 0.85], v: 0.45, long: 1.2, worth: 20, from: 12, cm: [6, 18], shy: true },
    { id: 'catfish', name: 'Catfish', at: [0.82, 0.96], v: 0.8, long: 2.3, worth: 25, from: 14, cm: [60, 160], strong: true },
    { id: 'lantern', name: 'Lantern fish', at: [0.65, 0.92], v: 1, long: 1.6, worth: 30, from: 7, cm: [15, 40], when: 'night' },
    { id: 'ray', name: 'Ray', at: [0.7, 0.92], v: 1.2, long: 2.2, worth: 30, from: 18, cm: [50, 140] },
    { id: 'moonfish', name: 'Moonfish', at: [0.2, 0.6], v: 1, long: 1.9, worth: 35, from: 7, cm: [40, 150], when: 'night' },
    { id: 'swordfish', name: 'Swordfish', at: [0.3, 0.7], v: 2.7, long: 2.8, worth: 40, from: 24, cm: [120, 300], strong: true },
    { id: 'koi', name: 'Golden koi', at: [0.3, 0.8], v: 2.2, long: 1.8, worth: 60, from: 4, cm: [40, 80], shy: true, rare: true },
  ];
  const kindOf = (id) => FISH.find((f) => f.id === id);

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function createLevel(number, wide = false) {
    const random = rng(number * 53 + 17);
    const weather = WEATHER[(number - 1) % WEATHER.length];
    const can = FISH.filter((f) => f.from <= number && !f.rare && (!f.when || f.when === weather));
    // Fish of this weather and new ones come first.
    const order = can.map((f) => [random() - (f.when ? 0.8 : 0) - (f.from > number - 3 && number > 2 ? 0.5 : 0), f]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const kinds = order.slice(0, number < 3 ? 1 + (number > 1) : number < 9 ? 2 : 3);
    const wanted = kinds.map((f) => ({ id: f.id, n: 1 }));
    const total = Math.min(8, 3 + Math.floor(number / 4));
    while (wanted.reduce((sum, e) => sum + e.n, 0) < total) wanted[Math.floor(random() * wanted.length)].n++;

    const [w, d] = wide ? [19, 7.6] : [10, 12.5];
    const swimmers = [];
    const place = rng(number * 91 + (wide ? 7 : 3));
    const add = (kind, more = {}) => {
      const [a, b] = kind.at;
      const y = (a + place() * (b - a)) * (d - 1.4) + 0.9;
      swimmers.push({ id: kind.id, x: place() * w, y, home: y, dir: place() < 0.5 ? -1 : 1, v: kind.v * (0.8 + place() * 0.4) * (1 + Math.min(0.35, number / 150)), wave: place() * 6.3, cm: Math.round(kind.cm[0] + place() ** 1.6 * (kind.cm[1] - kind.cm[0])), gone: 0, ...more });
    };
    for (const { id, n } of wanted) for (let i = 0; i < n + 1; i++) add(kindOf(id)); // one more than needed
    for (const kind of order.slice(kinds.length, kinds.length + 1 + (number > 8 ? 1 : 0))) for (let i = 0; i < 2; i++) add(kind);
    if (number > 3 && random() < 0.45) add(kindOf('koi'), { gone: 6 + place() * 12, once: true });
    const junk = Array.from({ length: number < 3 ? 1 : 2 + Math.floor(Math.min(3, number / 15)) }, (_, i) => ({ id: ['boot', 'can', 'key', 'boot', 'umbrella'][(number + i) % 5], junk: true, x: place() * w, y: d * (0.35 + place() * 0.5), home: d * (0.35 + place() * 0.5), dir: place() < 0.5 ? -1 : 1, v: 0.25 + place() * 0.25, wave: place() * 6.3, gone: 0, long: 1 }));
    const jellies = Array.from({ length: number < 6 ? 0 : Math.min(5, 1 + Math.floor(number / 12)) }, () => ({ x: 1 + place() * (w - 2), home: d * (0.3 + place() * 0.4), y: 0, range: 1 + place() * 1.4, wave: place() * 6.3, v: 0.5 + place() * 0.5 }));
    const level = { number, weather, w, d, wanted, swimmers: swimmers.concat(junk), jellies, time: 9999 };
    level.robot = trip(level).t;
    level.time = Math.round((level.robot * 1.7 + 22) / 5) * 5; // the robot is quick, people get much more time
    return level;
  }

  const newGame = (level) => ({ t: 0, x: level.w / 2, y: 1.2, aimX: level.w / 2, aimY: 1.2, boat: level.w / 2, fish: level.swimmers.map((s) => ({ ...s })), jellies: level.jellies.map((j) => ({ ...j })), hook: -1, got: {}, caught: [], score: 0, dizzy: 0, over: false, won: false });
  const lengthOf = (s) => (s.junk ? s.long : kindOf(s.id).long);
  const missing = (level, state) => level.wanted.map(({ id, n }) => ({ id, n: Math.max(0, n - (state.got[id] || 0)) }));

  /** One step of time. `events` gets what happened; without a `limit` the day never ends. */
  function step(level, state, events, limit = true) {
    if (state.over) return;
    const { w, d } = level;
    state.t += STEP;
    state.dizzy = Math.max(0, state.dizzy - STEP);
    const held = state.hook >= 0 ? state.fish[state.hook] : null;
    const kind = held && !held.junk ? kindOf(held.id) : null;
    if (state.dizzy) state.aimY = 0.6;
    let speed = 6.5;
    if (held) speed = held.junk ? 3.2 : kind.strong ? 2.9 : 4;
    state.aimX = clamp(state.aimX + (kind && kind.strong ? Math.sin(state.t * 5) * 2.4 * STEP : 0), 0.4, w - 0.4);
    state.aimY = clamp(state.aimY, 0, d - 0.5);
    const [dx, dy] = [state.aimX - state.x, state.aimY - state.y];
    const far = Math.hypot(dx, dy);
    if (far > 0) { const go = Math.min(1, (speed * STEP) / far); state.x += dx * go; state.y += dy * go; }
    state.boat += clamp(state.x - state.boat, -8 * STEP, 8 * STEP) * 0.9;

    for (const j of state.jellies) j.y = j.home + Math.sin(state.t * j.v + j.wave) * j.range;
    state.fish.forEach((s, i) => {
      if (i === state.hook) { s.x = state.x; s.y = state.y; return; }
      if (s.gone) { s.gone = Math.max(0, s.gone - STEP); if (!s.gone) s.x = s.dir > 0 ? -1.5 : w + 1.5; return; }
      let v = s.v;
      const away = Math.hypot(s.x - state.x, s.y - state.y);
      if (!s.junk && kindOf(s.id).shy && away < 2.6 && state.hook < 0) { v *= 2.2; s.home = clamp(s.home + Math.sign(s.y - state.y || 1) * 1.2 * STEP, 0.9, d - 0.7); }
      s.x += s.dir * v * STEP;
      s.y = s.home + Math.sin(state.t * 1.3 + s.wave) * 0.22;
      if (s.x < -1.6 || s.x > w + 1.6) { if (s.once) s.gone = 1e9; else { s.gone = 0.4 + (Math.abs(Math.sin(s.wave * 9 + state.t)) * 1.6); s.dir = Math.sin(s.wave * 5 + state.t * 3) > 0 ? 1 : -1; } }
    });

    const zap = !state.dizzy && state.jellies.find((j) => Math.hypot(j.x - state.x, j.y - state.y) < 0.72);
    if (zap) {
      if (held) { held.gone = 1.5; events.push({ type: 'lost', id: held.id }); }
      state.hook = -1;
      state.dizzy = 1.3;
      events.push({ type: 'zap', x: state.x, y: state.y });
    } else if (!held && !state.dizzy && state.y > 0.7) {
      const i = state.fish.findIndex((s) => { // the mouth is in front, but the whole front half bites
        if (s.gone) return false;
        const long = lengthOf(s);
        return Math.abs(s.y - state.y) < 0.2 + long * 0.2 && Math.abs(s.x + (s.junk ? 0 : s.dir * long * 0.2) - state.x) < 0.2 + long * 0.32;
      });
      if (i >= 0) { state.hook = i; events.push({ type: 'bite', id: state.fish[i].id, junk: !!state.fish[i].junk, x: state.x, y: state.y }); }
    } else if (held && state.y < 0.5) {
      state.hook = -1;
      if (held.junk) {
        held.gone = 1e9;
        state.score += 5;
        events.push({ type: 'junk', id: held.id, points: 5, x: state.x });
      } else {
        const need = missing(level, state).some((e) => e.id === held.id && e.n);
        const points = kind.worth;
        state.score += points;
        state.got[held.id] = (state.got[held.id] || 0) + 1;
        state.caught.push({ id: held.id, cm: held.cm });
        // Another one comes later, so there are always enough.
        Object.assign(held, held.once ? { gone: 1e9 } : { gone: 2.5, dir: -held.dir, cm: Math.round(kind.cm[0] + ((held.cm * 7.3) % 1) * (kind.cm[1] - kind.cm[0]) + (held.cm % 7)) });
        events.push({ type: 'landed', id: kind.id, cm: state.caught[state.caught.length - 1].cm, points, need, x: state.x });
        if (missing(level, state).every((e) => !e.n)) {
          const left = limit ? Math.max(0, Math.floor(level.time - state.t)) : 0;
          state.score += left;
          state.over = true;
          state.won = true;
          events.push({ type: 'over', won: true, left });
          return;
        }
      }
    }
    if (limit && state.t >= level.time) { state.over = true; events.push({ type: 'over', won: false }); }
  }

  /** Where a careful fisher would put the hook now. */
  function robot(level, state) {
    const { w } = level;
    if (state.dizzy) return [state.x, 0];
    let aim;
    if (state.hook >= 0) aim = [state.x, 0];
    else {
      const need = missing(level, state).filter((e) => e.n).map((e) => e.id);
      let best = Infinity;
      for (const s of state.fish) {
        if (s.gone || !need.includes(s.id)) continue;
        const time = Math.hypot(s.x - state.x, s.y - state.y) / 6;
        const x = s.x + s.dir * (s.v * time + lengthOf(s) * 0.2);
        if (x < 0.5 || x > w - 0.5) continue;
        const cost = time + s.y / 8;
        if (cost < best) { best = cost; aim = [x, s.y]; }
      }
      aim = aim || [w / 2, 1.2];
    }
    // Round the jellyfish, and with a free hook round the things nobody wants.
    let [x, y] = aim;
    const round = state.jellies.map((j) => [j.x, j.y, 1.35]);
    if (state.hook < 0) for (const s of state.fish) if (!s.gone && (s.junk || !missing(level, state).some((e) => e.n && e.id === s.id))) round.push([s.x, s.y, 0.5 + lengthOf(s) * 0.45]);
    for (const [a, b, r] of round) {
      const [dx, dy] = [x - state.x, y - state.y];
      const far = Math.hypot(dx, dy) || 1;
      const along = clamp(((a - state.x) * dx + (b - state.y) * dy) / far, 0, Math.min(far, 2.4));
      const [px, py] = [state.x + (dx / far) * along, state.y + (dy / far) * along];
      const near = Math.hypot(px - a, py - b);
      if (near < r) { const side = px === a ? 1 : Math.sign(px - a); x = clamp(a + side * (r + 0.35), 0.4, w - 0.4); y = Math.abs(dy) > 0.6 && Math.hypot(state.x - a, state.y - b) > r * 0.95 ? state.y + Math.sign(dy) * 0.6 : state.y; break; }
    }
    return [x, y];
  }
  function trip(level) {
    const state = newGame(level);
    while (!state.over && state.t < 600) { [state.aimX, state.aimY] = robot(level, state); step(level, state, [], level.time < 9999); }
    return state;
  }

  return { STEP, FISH, WEATHER, kindOf, lengthOf, createLevel, newGame, step, missing, robot, trip };
});
