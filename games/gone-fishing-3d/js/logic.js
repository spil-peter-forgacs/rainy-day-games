/*
 * The rules of fishing from the jetty, without any drawing. The angler stands at 0, 0 and looks towards -z over the
 * lake; one unit is a metre. A trip is: cast, wait, strike when the float goes under, reel in.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STEP = 1 / 60;
  const BAITS = [{ id: 'worm', name: 'Worm', many: 'worms' }, { id: 'corn', name: 'Corn', many: 'corn' }, { id: 'fly', name: 'Fly', many: 'flies' }];
  const WEATHER = ['day', 'day', 'rain', 'day', 'evening', 'night'];
  const [NEAR, FAR, SIDE] = [3.5, 25, 1.15]; // how far one can cast, and how far one can turn

  /* bait: what it likes; home: where it lives; pull: how strong it is; cm: smallest and biggest; from: first level;
     when: only in this weather. */
  const FISH = [
    { id: 'perch', name: 'Perch', bait: 'worm', home: 'reeds', pull: 0.25, v: 0.7, cm: [16, 42], from: 1 },
    { id: 'goldfish', name: 'Goldfish', bait: 'corn', home: 'lilies', pull: 0.15, v: 0.5, cm: [10, 26], from: 1 },
    { id: 'trout', name: 'Trout', bait: 'fly', home: 'open', pull: 0.45, v: 1.1, cm: [24, 65], from: 2 },
    { id: 'carp', name: 'Carp', bait: 'corn', home: 'lilies', pull: 0.7, v: 0.5, cm: [35, 95], from: 4 },
    { id: 'rainfish', name: 'Rainbow fish', bait: 'fly', home: 'open', pull: 0.35, v: 1, cm: [12, 32], from: 3, when: 'rain' },
    { id: 'pike', name: 'Pike', bait: 'worm', home: 'reeds', pull: 0.85, v: 0.6, cm: [50, 125], from: 7 },
    { id: 'eel', name: 'Eel', bait: 'worm', home: 'open', pull: 0.5, v: 0.6, cm: [40, 110], from: 5, when: 'evening' },
    { id: 'moonfish', name: 'Moonfish', bait: 'fly', home: 'lilies', pull: 0.4, v: 0.6, cm: [30, 90], from: 6, when: 'night' },
    { id: 'catfish', name: 'Catfish', bait: 'worm', home: 'open', pull: 1, v: 0.4, cm: [60, 170], from: 10 },
    { id: 'koi', name: 'Golden koi', bait: 'corn', home: 'lilies', pull: 0.75, v: 0.9, cm: [40, 85], from: 8, rare: true },
  ];
  const kindOf = (id) => FISH.find((f) => f.id === id);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** The lake with its plants, who lives there and what to bring home. */
  function createLevel(number) {
    const random = rng(number * 37 + 5);
    const range = (a, b) => a + random() * (b - a);
    const weather = WEATHER[(number - 1) % WEATHER.length];
    const can = FISH.filter((f) => f.from <= number && !f.rare && (!f.when || f.when === weather));
    const order = can.map((f) => [random() - (f.when ? 0.8 : 0) - (f.from > number - 3 && number > 2 ? 0.5 : 0), f]).sort((a, b) => a[0] - b[0]).map((e) => e[1]);
    const kinds = order.slice(0, number < 2 ? 1 : number < 9 ? 2 : 3);
    const wanted = kinds.map((f) => ({ id: f.id, n: 1 }));
    const total = Math.min(6, 2 + Math.floor(number / 5));
    while (wanted.reduce((sum, e) => sum + e.n, 0) < total) wanted[Math.floor(random() * wanted.length)].n++;

    // Islands of lilies and reeds, apart from each other: [x, z, radius].
    const spots = [];
    const spot = (angle, far, r) => {
      for (let i = 0; i < 40; i++) {
        const [a, d] = [angle(), far()];
        const [x, z] = [Math.sin(a) * d, -Math.cos(a) * d];
        if (spots.every(([p, q, s]) => Math.hypot(p - x, q - z) > s + r + 2.4)) { spots.push([x, z, r]); return [x, z, r]; }
      }
      return null;
    };
    const lilies = Array.from({ length: 2 + (number > 3) }, () => spot(() => range(-0.85, 0.85), () => range(8, 20), range(1.5, 2.2))).filter(Boolean);
    const reeds = Array.from({ length: 2 + (number > 6) }, (_, i) => spot(() => (i % 2 ? 1 : -1) * range(0.45, 1), () => range(9, 21), range(1.1, 1.7))).filter(Boolean);
    const level = { number, weather, wanted, lilies, reeds, fish: [] };
    const add = (kind) => {
      const homes = kind.home === 'lilies' ? lilies : kind.home === 'reeds' ? reeds : [];
      const i = level.fish.length;
      const home = homes.length ? homes[i % homes.length] : [Math.sin(range(-0.7, 0.7)) * range(9, 18), -range(9, 18), 0];
      level.fish.push({ id: kind.id, cm: Math.round(kind.cm[0] + random() ** 1.5 * (kind.cm[1] - kind.cm[0])), hx: home[0], hz: home[1], ring: home[2] + (homes.length ? 0.9 : 1.8), turn: (random() < 0.5 ? -1 : 1) * kind.v / (home[2] + 1.6), wave: range(0, 6.28) });
    };
    for (const { id, n } of wanted) for (let i = 0; i < n + 1; i++) add(kindOf(id));
    for (const kind of order.slice(kinds.length, kinds.length + 2)) add(kind);
    if (number > 7 && random() < 0.4) add(kindOf('koi'));
    return level;
  }

  const newGame = (level) => ({
    t: 0, phase: 'ready', bait: 'worm', casts: 0, got: {}, seed: level.number * 101 + 7, over: false,
    float: { x: 0, y: 0, z: 0 }, from: null, to: null, fly: 0, wait: 0, nibbles: 0, bite: 0, hook: -1, tension: 0, run: 0, rest: 0, tired: 0, hold: false,
    fish: level.fish.map((f) => ({ ...f, ...home(f, 0), dir: 0, gone: 0, scared: 0 })),
  });
  /** Where a fish swims when nothing happens: round its home. */
  function home(f, t) { const a = f.wave + t * f.turn; const r = f.ring + Math.sin(t * 0.4 + f.wave * 3) * 0.5; return { x: f.hx + Math.cos(a) * r, z: f.hz + Math.sin(a) * r }; }
  const chance = (s) => { s.seed = (s.seed * 48271) % 2147483647; return s.seed / 2147483647; };
  const missing = (level, s) => level.wanted.map(({ id, n }) => ({ id, n: Math.max(0, n - (s.got[id] || 0)) }));
  const landing = (angle, power) => { const d = NEAR + power * (FAR - NEAR); return [Math.sin(angle) * d, -Math.cos(angle) * d]; };

  function cast(s, angle, power) {
    const [x, z] = landing(clamp(angle, -SIDE, SIDE), clamp(power, 0, 1));
    Object.assign(s, { phase: 'fly', from: [Math.sin(angle) * 1.2, 2.6, -Math.cos(angle) * 1.2], to: [x, z], fly: 0, long: 0.55 + power * 0.6, hook: -1, nibbles: 0, bite: 0, wait: 0, hold: false });
    s.casts++;
  }
  /** A tap while waiting: strikes when a fish bites, else takes the line out of the water. */
  function strike(s, events) {
    if (s.phase === 'bite') {
      const f = s.fish[s.hook];
      Object.assign(s, { phase: 'fight', tension: 0.35, run: 0, rest: 0.9, tired: 0, slack: 0 });
      events.push({ type: 'hooked', id: f.id });
    } else if (s.phase === 'wait') {
      const near = s.hook >= 0;
      if (near) flee(s, s.fish[s.hook]);
      Object.assign(s, { phase: 'ready', hook: -1 });
      events.push({ type: near ? 'early' : 'back' });
    }
  }
  function flee(s, f, long = 7) { f.scared = long; f.fx = Math.sign(f.x - s.float.x || chance(s) - 0.5) * 0.6; f.fz = -0.8; }

  /** One step of time. `s.hold` says whether the angler reels in; `events` gets what happened. */
  function step(level, s, events) {
    s.t += STEP;
    s.fish.forEach((f, i) => {
      if (f.gone || (i === s.hook && s.phase !== 'wait')) return;
      let [tx, tz, v] = [0, 0, kindOf(f.id).v * 1.3];
      if (f.scared > 0) { f.scared -= STEP; [tx, tz, v] = [f.x + f.fx * 9, f.z + f.fz * 9, f.scared > 5 ? 4.5 : 0.8]; } else if (i === s.hook) { [tx, tz] = [s.float.x, s.float.z]; v = Math.min(1.5, Math.hypot(f.x - tx, f.z - tz) * 1.6); } else { const h = home(f, s.t); [tx, tz] = [h.x, h.z]; }
      const [dx, dz] = [tx - f.x, tz - f.z];
      const far = Math.hypot(dx, dz);
      const go = Math.min(far, v * STEP);
      if (far > 0.001) { f.x += (dx / far) * go; f.z += (dz / far) * go; }
      if (far > 0.05) { const want = Math.atan2(dx, dz); f.dir += clamp(Math.atan2(Math.sin(want - f.dir), Math.cos(want - f.dir)), -4 * STEP, 4 * STEP); }
    });

    if (s.phase === 'fly') {
      s.fly += STEP / s.long;
      const k = Math.min(1, s.fly);
      s.float.x = s.from[0] + (s.to[0] - s.from[0]) * k;
      s.float.z = s.from[2] + (s.to[1] - s.from[2]) * k;
      s.float.y = s.from[1] * (1 - k) + Math.sin(k * Math.PI) * (0.8 + Math.hypot(...s.to) * 0.08);
      if (s.fly < 1) return;
      s.float.y = 0;
      s.phase = 'wait';
      const tangled = level.lilies.some(([x, z, r]) => Math.hypot(x - s.float.x, z - s.float.z) < r * 0.85) || level.reeds.some(([x, z, r]) => Math.hypot(x - s.float.x, z - s.float.z) < r * 0.85);
      if (tangled) { s.phase = 'ready'; events.push({ type: 'tangled', x: s.float.x, z: s.float.z }); return; }
      events.push({ type: 'plop', x: s.float.x, z: s.float.z });
      for (const f of s.fish) if (!f.gone && Math.hypot(f.x - s.float.x, f.z - s.float.z) < 0.75) flee(s, f); // right on its head
    } else if (s.phase === 'wait') {
      s.wait += STEP;
      if (s.hook < 0) {
        // Who sees the bait? Its favourite one is seen from much further away.
        let best = Infinity;
        s.fish.forEach((f, i) => {
          if (f.gone || f.scared > 0 || s.wait < 0.6) return;
          const far = Math.hypot(f.x - s.float.x, f.z - s.float.z);
          if (far < (kindOf(f.id).bait === s.bait ? 3.6 : 1.5) && far < best) { best = far; s.hook = i; s.nibbles = 1 + Math.floor(chance(s) * 3); s.next = 0.5; }
        });
        if (s.hook >= 0) events.push({ type: 'seen', id: s.fish[s.hook].id });
      } else {
        const f = s.fish[s.hook];
        if (Math.hypot(f.x - s.float.x, f.z - s.float.z) > 0.3) return;
        s.next -= STEP;
        if (s.next > 0) return;
        if (s.nibbles-- > 0) { s.next = 0.5 + chance(s) * 1.1; events.push({ type: 'nibble' }); return; }
        s.phase = 'bite';
        s.bite = Math.max(0.75, 1.3 - level.number * 0.012);
        events.push({ type: 'bite' });
      }
    } else if (s.phase === 'bite') {
      s.bite -= STEP;
      if (s.bite > 0) return;
      flee(s, s.fish[s.hook]);
      Object.assign(s, { phase: 'wait', hook: -1, wait: 0 });
      events.push({ type: 'missed' });
    } else if (s.phase === 'fight') {
      const f = s.fish[s.hook];
      const kind = kindOf(f.id);
      const pull = kind.pull * (0.6 + (0.6 * (f.cm - kind.cm[0])) / (kind.cm[1] - kind.cm[0]));
      let d = Math.hypot(s.float.x, s.float.z);
      let a = Math.atan2(s.float.x, -s.float.z);
      if (s.run > 0) {
        s.run -= STEP;
        s.tension += (s.hold ? 0.45 + pull * 0.75 : -0.85) * STEP;
        if (!s.hold) d += (0.5 + pull * 1.3) * STEP;
        a += s.side * (0.05 + pull * 0.09) * STEP;
        if (s.run <= 0) { s.rest = 1.1 + chance(s) * 1 + s.tired * 0.35; s.tired++; events.push({ type: 'calm' }); }
      } else {
        s.rest -= STEP;
        s.tension += ((s.hold ? 0.42 : 0.1) - s.tension) * 1.6 * STEP;
        if (s.hold) d -= (3 - pull * 1.1) * STEP;
        if (s.rest <= 0) { s.run = Math.max(0.5, 0.7 + pull * 1.5 - s.tired * 0.12); s.side = Math.abs(a) > 0.8 ? -Math.sign(a) : chance(s) < 0.5 ? -1 : 1; events.push({ type: 'run', jump: chance(s) < 0.45 }); }
      }
      s.tension = Math.max(0, s.tension);
      d = Math.min(d, FAR + 3);
      a = clamp(a, -SIDE, SIDE);
      s.float.x = Math.sin(a) * d;
      s.float.z = -Math.cos(a) * d;
      f.x = s.float.x;
      f.z = s.float.z;
      f.dir = s.run > 0 ? Math.atan2(Math.sin(a) + s.side * 0.8 * Math.cos(a), -Math.cos(a) + s.side * 0.8 * Math.sin(a)) : a + Math.sin(s.t * 6) * 0.3 + Math.PI;
      if (s.tension >= 1) {
        flee(s, f, 9);
        Object.assign(s, { phase: 'ready', hook: -1 });
        events.push({ type: 'snap', id: f.id });
      } else if (d < 2.4) {
        f.gone = 1;
        s.got[f.id] = (s.got[f.id] || 0) + 1;
        const need = level.wanted.some((e) => e.id === f.id && e.n >= s.got[f.id]);
        Object.assign(s, { phase: 'ready', hook: -1 });
        // There are always enough of the wanted ones left.
        for (const { id, n } of missing(level, s)) if (n && !s.fish.some((o) => o.id === id && !o.gone)) { const old = s.fish.find((o) => o.id === id); if (old) Object.assign(old, { gone: 0, scared: 0, ...home(old, s.t), wave: old.wave + 1 }); }
        s.over = missing(level, s).every((e) => !e.n);
        events.push({ type: 'landed', id: f.id, cm: f.cm, need, over: s.over });
      }
    }
  }

  /** A good cast for the robot and the hint: { angle, power, bait, id }, beside a fish that is wanted. */
  function advise(level, s) {
    const need = missing(level, s).filter((e) => e.n).map((e) => e.id);
    let best = null;
    for (const f of s.fish) {
      if (f.gone || f.scared > 0 || !need.includes(f.id)) continue;
      const { bait } = kindOf(f.id);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const [x, z] = [f.x + Math.cos(a) * 1.7, f.z + Math.sin(a) * 1.7];
        const [d, angle] = [Math.hypot(x, z), Math.atan2(x, -z)];
        if (d < NEAR || d > FAR || Math.abs(angle) > SIDE - 0.02) continue;
        const free = Math.min(...level.lilies.concat(level.reeds).map(([p, q, r]) => Math.hypot(p - x, q - z) - r));
        if (free < 0.25) continue;
        const others = s.fish.filter((o) => o !== f && !o.gone && !need.includes(o.id) && kindOf(o.id).bait === bait && Math.hypot(o.x - x, o.z - z) < 3.6).length;
        const cost = d * 0.1 + others * 3 - Math.min(1, free);
        if (!best || cost < best.cost) best = { angle, power: (d - NEAR) / (FAR - NEAR), bait, id: f.id, cost };
      }
    }
    return best;
  }
  /** Plays a whole trip like a careful angler. */
  function trip(level, most = 60) {
    const s = newGame(level);
    let ready = 0;
    while (!s.over && s.casts < most && s.t < 3000) {
      const events = [];
      if (s.phase === 'ready' && ++ready > 40) { const c = advise(level, s); if (c) { s.bait = c.bait; cast(s, c.angle, c.power); ready = 0; } }
      if (s.phase === 'bite' && s.bite < 0.6) strike(s, events);
      if (s.phase === 'wait' && s.wait > 9 && s.hook < 0) strike(s, events);
      s.hold = s.phase === 'fight' && (s.run <= 0 || s.tension < 0.3);
      step(level, s, events);
    }
    return s;
  }

  return { STEP, BAITS, WEATHER, FISH, NEAR, FAR, SIDE, kindOf, createLevel, newGame, missing, landing, cast, strike, step, advise, trip };
});
