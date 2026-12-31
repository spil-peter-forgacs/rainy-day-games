/*
 * Rules of Garden Cafe, without any drawing.
 *
 * Guests take a seat and ask for one to three things. Fruit lies ready on the shelf; tea and cake
 * have to be made first, and burn when they are left too long. What you take goes on the tray,
 * which holds three things. Giving the tray to a guest hands over everything they asked for. The
 * happier a guest still is, the bigger the tip. The day ends when everybody has been.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STEP = 1 / 30;
  const TRAY = 3;
  const SHELF = ['apple', 'cherry', 'pear', 'carrot', 'mushroom'];
  const COOKED = { cup: { time: 2.6, price: 7 }, cake: { time: 4.4, price: 10 }, pumpkin: { time: 6, price: 13 } };
  const PRICE = 4; // for what lies on the shelf
  const BURN = 7; // seconds until something that is ready burns
  const GUESTS = ['mouse', 'frog', 'cat', 'hedgehog', 'owl', 'duck', 'mole', 'snail', 'bird'];
  const LEAVE = 0.7; // seconds a guest needs to go away

  const priceOf = (food) => (COOKED[food] ? COOKED[food].price : PRICE);

  function shapeOf(day) {
    return {
      shelf: SHELF.slice(0, day < 2 ? 2 : day < 4 ? 3 : day < 10 ? 4 : 5),
      cooked: Object.keys(COOKED).slice(0, day < 3 ? 0 : day < 6 ? 1 : day < 12 ? 2 : 3),
      spots: day < 8 ? 1 : 2, // of every machine
      seats: day < 5 ? 2 : day < 14 ? 3 : 4,
      guests: Math.min(6 + Math.floor(day * 0.6), 22),
      patience: Math.max(13, 27 - day * 0.32),
      gap: Math.max(1.7, 5 - day * 0.09),
      most: day < 2 ? 1 : day < 7 ? 2 : 3,
      burns: day >= 9,
    };
  }

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** The same guests with the same wishes every time a day is played. */
  function createDay(day) {
    const shape = shapeOf(day);
    const random = rng(day * 6761 + 17);
    const pick = (list) => list[Math.floor(random() * list.length)];
    let at = 0.6;
    let last = '';
    const guests = Array.from({ length: shape.guests }, (_, i) => {
      let who = pick(GUESTS);
      while (who === last) who = pick(GUESTS);
      last = who;
      const count = 1 + Math.floor(random() * shape.most * 0.999 * (i ? 1 : 0.5));
      const wants = Array.from({ length: count }, () => (shape.cooked.length && random() < 0.42 ? pick(shape.cooked) : pick(shape.shelf)));
      const guest = { who, at, wants };
      at += shape.gap * (0.6 + random() * 0.8);
      return guest;
    });
    return { day, shape, guests };
  }

  function newGame(level) {
    const { shape } = level;
    return {
      time: 0, coins: 0, happy: 0, lost: 0, next: 0, over: false,
      seats: new Array(shape.seats).fill(null),
      tray: [],
      machines: shape.cooked.map((food) => ({ food, spots: new Array(shape.spots).fill(null) })), // seconds, or null when empty
    };
  }

  function step(level, state, events) {
    if (state.over) return;
    state.time += STEP;
    const { shape, guests } = level;
    state.machines.forEach((m, k) => m.spots.forEach((t, i) => {
      if (t === null) return;
      const { time } = COOKED[m.food];
      m.spots[i] = t + STEP;
      if (t < time && m.spots[i] >= time) events.push({ type: 'ready', machine: k, spot: i, food: m.food });
      if (shape.burns && t < time + BURN && m.spots[i] >= time + BURN) events.push({ type: 'burnt', machine: k, spot: i, food: m.food });
    }));
    state.seats.forEach((g, i) => {
      if (!g) return;
      if (g.gone !== undefined) { g.gone += STEP; if (g.gone >= LEAVE) state.seats[i] = null; return; }
      g.waited += STEP;
      if (g.waited < shape.patience) return;
      g.gone = 0;
      g.angry = true;
      state.lost++;
      events.push({ type: 'angry', seat: i });
    });
    const free = state.seats.indexOf(null);
    if (state.next < guests.length && free >= 0 && state.time >= guests[state.next].at) {
      const { who, wants } = guests[state.next++];
      state.seats[free] = { who, wants: wants.slice(), waited: 0 };
      events.push({ type: 'guest', seat: free, who, wants });
    }
    if (state.next >= guests.length && state.seats.every((g) => !g)) { state.over = true; events.push({ type: 'over' }); }
  }

  /** Puts something from the shelf on the tray. */
  function take(state, food) {
    if (state.over || state.tray.length >= TRAY) return false;
    state.tray.push(food);
    return true;
  }
  const isReady = (m, t) => t !== null && t >= COOKED[m.food].time;
  const isBurnt = (level, m, t) => level.shape.burns && t !== null && t >= COOKED[m.food].time + BURN;
  /** Taps a machine: takes what is ready, throws away what is burnt, or starts a new one. Returns what it did. */
  function use(level, state, k) {
    if (state.over) return '';
    const m = state.machines[k];
    const ready = m.spots.findIndex((t) => isReady(m, t) && !isBurnt(level, m, t));
    if (ready >= 0) {
      if (state.tray.length >= TRAY) return '';
      m.spots[ready] = null;
      state.tray.push(m.food);
      return 'take';
    }
    const burnt = m.spots.findIndex((t) => isBurnt(level, m, t));
    if (burnt >= 0) { m.spots[burnt] = null; return 'clean'; }
    const empty = m.spots.indexOf(null);
    if (empty < 0) return '';
    m.spots[empty] = 0;
    return 'start';
  }
  /** Takes something off the tray again. */
  function drop(state, i) { if (state.tray[i] === undefined) return false; state.tray.splice(i, 1); return true; }

  /** From 1, just arrived, to 0. */
  const moodOf = (level, g) => Math.max(0, 1 - g.waited / level.shape.patience);

  /** Gives a guest everything on the tray that they asked for. Returns the foods, and coins when that was all. */
  function serve(level, state, seat, events) {
    const g = state.seats[seat];
    if (state.over || !g || g.gone !== undefined) return [];
    const given = [];
    for (let i = 0; i < state.tray.length;) {
      const k = g.wants.indexOf(state.tray[i]);
      if (k < 0) { i++; continue; }
      given.push(state.tray[i]);
      g.paid = (g.paid || 0) + priceOf(state.tray[i]);
      g.wants.splice(k, 1);
      state.tray.splice(i, 1);
    }
    if (given.length) g.waited = Math.max(0, g.waited - given.length * 1.2);
    if (given.length && !g.wants.length) {
      const tip = Math.ceil(moodOf(level, g) * 6);
      state.coins += g.paid + tip;
      state.happy++;
      g.gone = 0;
      events.push({ type: 'happy', seat, coins: g.paid + tip, tip });
    }
    return given;
  }

  /** What a careful player who needs `pace` seconds for every tap would do next: [what, which] or null. */
  function plan(level, state) {
    const { shape } = level;
    const seated = state.seats.map((g, i) => [g, i]).filter(([g]) => g && g.gone === undefined).sort((a, b) => moodOf(level, a[0]) - moodOf(level, b[0]));
    // Whom can the tray make completely happy?
    const has = (wants, tray) => { const left = tray.slice(); return wants.filter((f) => { const k = left.indexOf(f); if (k < 0) return false; left.splice(k, 1); return true; }); };
    for (const [g, i] of seated) if (has(g.wants, state.tray).length === g.wants.length) return ['serve', i];
    if (state.tray.length === TRAY) {
      for (const [g, i] of seated) if (has(g.wants, state.tray).length) return ['serve', i];
      return ['drop', 0];
    }
    for (const [k, m] of state.machines.entries()) if (m.spots.some((t) => isBurnt(level, m, t))) return ['use', k];
    // Start what somebody will need.
    for (const [k, m] of state.machines.entries()) {
      const needed = seated.reduce((n, [g]) => n + g.wants.filter((f) => f === m.food).length, 0);
      const there = state.tray.filter((f) => f === m.food).length + m.spots.filter((t) => t !== null).length;
      if (needed > there && m.spots.includes(null) && !m.spots.some((t) => isReady(m, t))) return ['use', k];
    }
    for (const [g] of seated) {
      const missing = g.wants.slice();
      for (const f of state.tray) { const k = missing.indexOf(f); if (k >= 0) missing.splice(k, 1); }
      for (const f of missing) {
        if (shape.shelf.includes(f)) { if (g.wants.every((w) => shape.shelf.includes(w) || state.tray.includes(w) || state.machines.some((m) => m.food === w && m.spots.some((t) => t !== null && t > COOKED[w].time - 1)))) return ['take', f]; } else {
          const k = state.machines.findIndex((m) => m.food === f);
          if (state.machines[k].spots.some((t) => isReady(state.machines[k], t))) return ['use', k];
        }
      }
    }
    return null;
  }

  function act(level, state, [what, which], events) {
    if (what === 'serve') serve(level, state, which, events);
    if (what === 'drop') drop(state, which);
    if (what === 'use') use(level, state, which);
    if (what === 'take') take(state, which);
  }

  /** Plays a whole day at a human speed and tells the coins. */
  function robot(level, pace = 0.62) {
    const state = newGame(level);
    let think = 1;
    while (!state.over && state.time < 900) {
      step(level, state, []);
      think -= STEP;
      if (think > 0) continue;
      const next = plan(level, state);
      if (next) { act(level, state, next, []); think = pace; }
    }
    return state;
  }
  /** Coins that are enough for the next day. */
  const goalOf = (level) => Math.round((robot(level).coins * 0.6) / 5) * 5;

  return { STEP, TRAY, SHELF, COOKED, BURN, GUESTS, LEAVE, priceOf, createDay, newGame, step, take, use, drop, serve, moodOf, isReady, isBurnt, plan, act, robot, goalOf };
});
