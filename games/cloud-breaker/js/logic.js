/* The rules of the cloud breaker, without any drawing. The sky is 10 wide and 15 high, y counts down, times are in
   seconds. Clouds lie in a grid of 10 columns; each is 1 wide and 0.62 high. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [W, H] = [10, 15];
  const [CW, CH, TOP] = [1, 0.62, 1.5]; // a cloud, and where the first row begins
  const PADDLE = 13.9; // its upper side
  const R = 0.27; // of the sun
  const HEARTS = 3;
  const STEP = 1 / 240;
  const GIFTS = ['wide', 'three', 'slow', 'fire', 'wide', 'three', 'heart'];

  /* 1, 2, 3: so many hits; x: a rock that stays; . is free sky. */
  const MAPS = [
    ['..........', '.11111111.', '.11111111.', '.11111111.'],
    ['1.1.1.1.1.', '.1.1.1.1.1', '1.1.1.1.1.', '.1.1.1.1.1', '1.1.1.1.1.'],
    ['....11....', '...1221...', '..122221..', '.12222221.', '..122221..', '...1221...', '....11....'],
    ['1111..1111', '1221..1221', '1111..1111', '..........', '..111111..', '..122221..', '..111111..'],
    ['.11....11.', '1221..1221', '1222112221', '.12222221.', '..122221..', '...1221...', '....11....'],
    ['2222222222', '..........', '1111111111', '..........', '2222222222', '..........', '1111111111'],
    ['x...11...x', '...1111...', '..112211..', '.11222211.', '..112211..', '...1111...', 'x...11...x'],
    ['1........1', '11......11', '121....121', '1221..1221', '121....121', '11......11', '1........1'],
    ['..111111..', '.1......1.', '1.22..22.1', '1........1', '1.2....2.1', '1..2222..1', '.1......1.', '..111111..'],
    ['1111111111', '1.x.11.x.1', '1111111111', '..........', '.22.22.22.', '.22.22.22.'],
    ['.....1....', '....121...', '...12321..', '....121...', '.1...1....', '121.......', '.1...1....', '....121...', '.....1....'],
    ['2.2.2.2.2.', '1111111111', '.2.2.2.2.2', '1111111111', '2.2.2.2.2.', '1111111111'],
    ['...x..x...', '.11111111.', '.13311331.', '.11111111.', '...x..x...', '.22222222.'],
    ['3333333333', '2........2', '2.111111.2', '2.1....1.2', '2.111111.2', '2........2', '22......22'],
    ['.1.....1..', '.11...11..', '.1221221..', '.1222221..', '.1.222.1..', '..12221...', '...111....', '....1.....'],
    ['1x1x11x1x1', '1111111111', '..2222.2..', '..2.2222..', '1111111111', '1x1x11x1x1'],
    ['....33....', '...3223...', '..321123..', '.32111123.', '..321123..', '...3223...', '....33....', 'x........x'],
    ['11.11.11.1', '1.11.11.11', '.22.22.22.', '22.22.22.2', '2.33.33.33', '.33.33.33.'],
    ['.xx....xx.', '1111111111', '2222222222', '3333333333', '..........', '..xx..xx..', '.11111111.'],
    ['2111111112', '1211111121', '1121111211', '1112112111', '1111221111', '1112112111', '1121111211', '1211111121', '2111111112'],
    ['....x.....', '.3.111.3..', '333111333.', '.3.111.3..', '..11x11...', '.1111111..', '222222222.'],
    ['x111111111', '........1x', '1111111111', 'x1........', '1111111111', '........1x', '2222222222'],
    ['.33333333.', '3........3', '3.2.22.2.3', '3.2.xx.2.3', '3.2.22.2.3', '3........3', '.33....33.'],
    ['3232323232', '2323232323', '1.1.1.1.1.', '.1.1.1.1.1', '3232323232', '2323232323', 'x...xx...x'],
  ];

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

  function createLevel(number) {
    const round = Math.floor((number - 1) / MAPS.length);
    const random = rng(number * 77 + 1);
    const map = MAPS[(number - 1) % MAPS.length];
    const rows = round % 2 ? map.slice().reverse() : map; // the second time upside down
    const clouds = [];
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c === '.') return;
      const rock = c === 'x';
      clouds.push({ x: x * CW + CW / 2, y: TOP + y * CH + CH / 2, hits: rock ? Infinity : Math.min(3, +c + (random() < round * 0.25 ? 1 : 0)), rock, gift: !rock && random() < 0.13 ? GIFTS[Math.floor(random() * GIFTS.length)] : '' });
    }));
    return { number, clouds, speed: Math.min(10.5, 7 + number * 0.09) };
  }

  const newGame = (level) => ({
    t: 0, x: W / 2, aim: W / 2, half: 1.15, wide: 0, slow: 0, fire: 0, hearts: HEARTS, score: 0, row: 0, idle: 0,
    clouds: level.clouds.map((c) => ({ ...c, most: c.hits })), suns: [{ x: W / 2, y: PADDLE - R, vx: 0, vy: 0, held: 0 }], gifts: [], over: false, won: false,
  });

  /** Sends off the suns that lie on the paddle. */
  function launch(state) {
    let any = false;
    for (const sun of state.suns) if (sun.held !== null) { const a = clamp((sun.held / state.half) * 0.9 + (Math.abs(sun.held) < 0.1 ? 0.25 : 0), -1, 1); sun.vx = Math.sin(a); sun.vy = -Math.cos(a); sun.held = null; any = true; }
    return any;
  }
  const paceOf = (level, state) => (level.speed + Math.min(2.2, state.t * 0.018)) * (state.slow > 0 ? 0.66 : 1);

  /** One step of time. `events` gets what happened. */
  function step(level, state, events) {
    if (state.over) return;
    state.t += STEP;
    state.idle += STEP;
    for (const key of ['wide', 'slow', 'fire']) state[key] = Math.max(0, state[key] - STEP);
    const half = state.wide ? 1.75 : 1.15;
    state.half += clamp(half - state.half, -3 * STEP, 3 * STEP);
    state.aim = clamp(state.aim, state.half, W - state.half);
    state.x += clamp(state.aim - state.x, -26 * STEP, 26 * STEP);
    const pace = paceOf(level, state) * STEP;
    for (const sun of state.suns) {
      if (sun.held !== null) { sun.x = state.x + sun.held; sun.y = PADDLE - R; continue; }
      sun.x += sun.vx * pace;
      sun.y += sun.vy * pace;
      if (sun.x < R) { sun.x = R; sun.vx = Math.abs(sun.vx); events.push({ type: 'wall' }); }
      if (sun.x > W - R) { sun.x = W - R; sun.vx = -Math.abs(sun.vx); events.push({ type: 'wall' }); }
      if (sun.y < R) { sun.y = R; sun.vy = Math.abs(sun.vy); events.push({ type: 'wall' }); }
      if (sun.vy > 0 && sun.y > PADDLE - R && sun.y < PADDLE + 0.35 && Math.abs(sun.x - state.x) < state.half + R * 0.8) {
        const a = clamp((sun.x - state.x) / state.half, -1, 1) * 1.05; // the side of the paddle steers
        sun.vx = Math.sin(a) + sun.vx * 0.15;
        sun.vy = -Math.cos(a);
        sun.y = PADDLE - R;
        state.row = 0;
        events.push({ type: 'paddle', x: sun.x });
      }
      for (const cloud of state.clouds) {
        const dx = sun.x - cloud.x;
        const dy = sun.y - cloud.y;
        if (Math.abs(dx) > CW / 2 + R || Math.abs(dy) > CH / 2 + R) continue;
        const nx = dx - clamp(dx, -CW / 2, CW / 2);
        const ny = dy - clamp(dy, -CH / 2, CH / 2);
        const far = Math.hypot(nx, ny);
        if (far > R) continue;
        if (!state.fire || cloud.rock) {
          // It bounces off the side it came to, or off the corner.
          let [ux, uy] = far > 0.001 ? [nx / far, ny / far] : CW / 2 - Math.abs(dx) < CH / 2 - Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
          const along = sun.vx * ux + sun.vy * uy;
          if (along < 0) { sun.vx -= 2 * along * ux; sun.vy -= 2 * along * uy; }
          sun.x += ux * (R - far);
          sun.y += uy * (R - far);
        } else if (cloud.touched && state.t - cloud.touched < 0.25) continue;
        cloud.touched = state.t;
        if (cloud.rock) { events.push({ type: 'rock', x: cloud.x, y: cloud.y }); break; }
        state.idle = 0;
        cloud.hits -= state.fire ? 3 : 1;
        state.row++;
        const points = 10 * Math.min(5, 1 + Math.floor(state.row / 5));
        state.score += points;
        events.push({ type: cloud.hits > 0 ? 'hit' : 'break', cloud, points, x: cloud.x, y: cloud.y });
        if (cloud.hits <= 0 && cloud.gift) state.gifts.push({ kind: cloud.gift, x: cloud.x, y: cloud.y });
        break;
      }
      // Never flat, and never the same way round for ever.
      if (state.idle > 7) { state.idle = 3; const a = Math.atan2(sun.vy, sun.vx) + 0.35 * (Math.sin(state.t * 13) > 0 ? 1 : -1); sun.vx = Math.cos(a); sun.vy = Math.sin(a); }
      if (Math.abs(sun.vy) < 0.24) sun.vy = 0.24 * (Math.sign(sun.vy) || 1);
      const n = Math.hypot(sun.vx, sun.vy);
      sun.vx /= n;
      sun.vy /= n;
    }
    state.clouds = state.clouds.filter((c) => c.hits > 0);
    for (const gift of state.gifts) {
      gift.y += 3.1 * STEP;
      if (gift.y > PADDLE - 0.35 && gift.y < PADDLE + 0.5 && Math.abs(gift.x - state.x) < state.half + 0.4) {
        gift.y = 99;
        state.score += 20;
        if (gift.kind === 'wide') state.wide = 16;
        if (gift.kind === 'slow') state.slow = 12;
        if (gift.kind === 'fire') state.fire = 6;
        if (gift.kind === 'heart') state.hearts = Math.min(5, state.hearts + 1);
        if (gift.kind === 'three') { const from = state.suns.find((s) => s.held === null); if (from && state.suns.length < 7) for (const turn of [-0.4, 0.4]) { const a = Math.atan2(from.vy, from.vx) + turn; state.suns.push({ ...from, vx: Math.cos(a), vy: Math.sin(a) }); } }
        events.push({ type: 'gift', kind: gift.kind, x: gift.x });
      }
    }
    state.gifts = state.gifts.filter((g) => g.y < H + 1);
    if (state.clouds.every((c) => c.rock)) {
      state.over = true;
      state.won = true;
      state.score += 100 * state.hearts;
      events.push({ type: 'over', won: true });
      return;
    }
    state.suns = state.suns.filter((s) => s.y < H + 0.6);
    if (!state.suns.length) {
      state.hearts--;
      state.row = 0;
      Object.assign(state, { wide: 0, slow: 0, fire: 0, idle: 0, gifts: [] });
      if (!state.hearts) { state.over = true; events.push({ type: 'over', won: false }); return; }
      state.suns = [{ x: state.x, y: PADDLE - R, vx: 0, vy: 0, held: 0 }];
      events.push({ type: 'lost' });
    }
  }

  /** Where the paddle should go: under the sun that comes first, a bit aside to aim at what is left. */
  function robot(state) {
    const sun = state.suns.filter((s) => s.held === null && s.vy > 0).sort((a, b) => (PADDLE - a.y) / a.vy - (PADDLE - b.y) / b.vy)[0];
    if (!sun) return state.gifts.length ? state.gifts[0].x : state.x;
    let x = sun.x + (sun.vx / sun.vy) * (PADDLE - R - sun.y); // where it lands, with the walls
    for (let i = 0; i < 6 && (x < R || x > W - R); i++) x = x < R ? 2 * R - x : 2 * (W - R) - x;
    const goals = state.clouds.filter((c) => !c.rock);
    const goal = goals[Math.floor(state.t / 3) % goals.length];
    const a = clamp(Math.atan2(goal.x - x, PADDLE - goal.y), -0.9, 0.9);
    return x - (a / 1.05) * state.half * 0.9;
  }

  return { W, H, CW, CH, PADDLE, R, HEARTS, STEP, MAPS, createLevel, newGame, launch, step, robot };
});
