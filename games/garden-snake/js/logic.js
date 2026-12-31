/* The rules of the snake, without any drawing. The garden is 15 wide and 17 high; places count row by row.
   Everything that happens follows from the seed and the turns, so a game can be stored and gone on with. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const [W, H] = [15, 17];
  const [RIGHT, DOWN, LEFT, UP] = [0, 1, 2, 3];
  const STEPS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const HEARTS = 3;
  const TREAT = 42; // steps a treat stays
  const START = [3, 14]; // the head at the beginning, looking right

  const at = (x, y) => y * W + x;
  const box = (x, y, w, h) => Array.from({ length: w * h }, (_, i) => at(x + (i % w), y + Math.floor(i / w)));
  const EDGE = [...box(0, 0, W, 1), ...box(0, H - 1, W, 1), ...box(0, 1, 1, H - 2), ...box(W - 1, 1, 1, H - 2)];

  /** `goal` is how much to eat, without one it goes on for ever. `holes` are pairs: in at one, out at the other. */
  const GARDENS = [
    { name: 'Endless meadow', hedges: [] },
    { name: 'Endless garden', hedges: EDGE },
    { name: 'Meadow', goal: 10, hedges: [] },
    { name: 'Four bushes', goal: 12, hedges: [box(3, 4, 2, 2), box(10, 4, 2, 2), box(3, 10, 2, 2), box(10, 10, 2, 2)].flat() },
    { name: 'Hedge', goal: 12, hedges: EDGE },
    { name: 'Two benches', goal: 14, hedges: [EDGE, box(4, 5, 7, 1), box(4, 11, 7, 1)].flat() },
    { name: 'Mole holes', goal: 14, hedges: EDGE, holes: [[at(3, 3), at(11, 11)]] },
    { name: 'Crossing', goal: 14, hedges: [box(7, 2, 1, 5), box(7, 10, 1, 4), box(1, 8, 5, 1), box(9, 8, 5, 1)].flat() },
    { name: 'Corners', goal: 15, hedges: [EDGE, box(3, 3, 3, 1), box(3, 4, 1, 2), box(9, 3, 3, 1), box(11, 4, 1, 2), box(3, 12, 3, 1), box(3, 10, 1, 2), box(9, 12, 3, 1), box(11, 10, 1, 2)].flat() },
    { name: 'Lanes', goal: 15, hedges: [box(3, 1, 1, 9), box(7, 4, 1, 9), box(11, 1, 1, 9)].flat() },
    { name: 'Two sides', goal: 15, hedges: [EDGE, box(1, 8, 13, 1)].flat(), holes: [[at(3, 4), at(11, 12)], [at(11, 4), at(3, 11)]] },
    { name: 'Pond', goal: 16, hedges: [EDGE, box(5, 6, 5, 4)].flat() },
    { name: 'Stepping posts', goal: 16, hedges: Array.from({ length: 12 }, (_, i) => at(3 + (i % 3) * 4, 1 + Math.floor(i / 3) * 4)) },
    { name: 'Four rooms', goal: 16, hedges: [EDGE, box(7, 1, 1, 3), box(7, 6, 1, 5), box(7, 13, 1, 3), box(1, 8, 2, 1), box(5, 8, 5, 1), box(12, 8, 2, 1)].flat() },
    { name: 'Gate', goal: 17, hedges: [box(2, 2, 1, 10), box(12, 2, 1, 10), box(5, 7, 5, 1)].flat() },
    { name: 'Snail shell', goal: 17, hedges: [EDGE, box(3, 3, 9, 1), box(11, 4, 1, 9), box(5, 12, 2, 1), box(9, 12, 2, 1), box(5, 6, 1, 6), box(6, 6, 3, 1)].flat() },
    { name: 'Molehill', goal: 18, hedges: [box(5, 5, 5, 1), box(5, 11, 5, 1), box(5, 6, 1, 5), box(9, 6, 1, 5)].flat(), holes: [[at(7, 8), at(1, 1)]] },
    { name: 'Garden maze', goal: 18, hedges: [EDGE, box(3, 1, 1, 5), box(6, 3, 6, 1), box(3, 8, 5, 1), box(10, 6, 1, 5), box(3, 11, 5, 1), box(10, 13, 1, 3), box(6, 5, 1, 1)].flat() },
  ];

  const lies = GARDENS.map((g) => { const map = new Uint8Array(W * H); for (const p of g.hedges) map[p] = 1; return map; });
  const isHedge = (mode, p) => lies[mode][p] === 1;

  function random(state) { // moves the seed on
    state.seed = (state.seed * 48271) % 2147483647;
    return state.seed / 2147483647;
  }

  /** Where one gets from p in a direction; through a hole when there is one. */
  function ahead(mode, p, dir) {
    const [dx, dy] = STEPS[dir];
    const next = at(((p % W) + dx + W) % W, (Math.floor(p / W) + dy + H) % H);
    for (const [a, b] of GARDENS[mode].holes || []) { if (next === a) return b; if (next === b) return a; }
    return next;
  }

  const young = () => [2, 1, 0].map((i) => at(START[0] - 2 + i, START[1]));
  function newGame(mode, seed = 1) {
    const state = { mode, seed: (seed % 2147483646) + 1, body: young(), left: at(START[0] - 2, START[1]), dir: RIGHT, turns: [], grow: 2, food: -1, treat: null, eaten: 0, score: 0, hearts: GARDENS[mode].goal ? HEARTS : 1, since: 0, stuck: false, over: false, won: false };
    for (let i = 0; i < 5; i++) random(state);
    state.food = place(state);
    return state;
  }

  /** A free place where one can get out again. */
  function place(state) {
    const { mode, body } = state;
    const head = body[0];
    const holes = (GARDENS[mode].holes || []).flat();
    const free = [];
    for (let p = 0; p < W * H; p++) {
      if (isHedge(mode, p) || body.includes(p) || holes.includes(p) || p === state.food || (state.treat && state.treat.p === p)) continue;
      const far = Math.abs((p % W) - (head % W)) + Math.abs(Math.floor(p / W) - Math.floor(head / W));
      if (far < 3 || STEPS.filter((_, d) => !isHedge(mode, ahead(mode, p, d))).length < 2) continue;
      free.push(p);
    }
    return free.length ? free[Math.floor(random(state) * free.length)] : -1;
  }

  /** Remembers a turn; two can wait. Turning back is not possible. */
  function turn(state, dir) {
    const now = state.turns.length ? state.turns[state.turns.length - 1] : state.dir;
    if (dir === now || dir === (now + 2) % 4 || state.turns.length > 1) return false;
    state.turns.push(dir);
    return true;
  }

  /** Seconds for one step: faster with every bite. */
  const pace = (state) => Math.max(0.115, 0.215 - state.eaten * (GARDENS[state.mode].goal ? 0.0035 : 0.002));

  /** One step. `events` gets what happened. */
  function step(state, events) {
    if (state.over) return;
    state.since++;
    if (state.turns.length) state.dir = state.turns.shift();
    const { mode, body } = state;
    const next = ahead(mode, body[0], state.dir);
    const bites = body.includes(next) && !(next === body[body.length - 1] && !state.grow);
    if (isHedge(mode, next) || bites) {
      if (!state.stuck) { state.stuck = true; events.push({ type: 'close' }); return; } // one step to think again
      state.stuck = false;
      state.hearts--;
      events.push({ type: 'crash', p: body[0], bites });
      if (!state.hearts) { state.over = true; events.push({ type: 'over' }); return; }
      Object.assign(state, { body: young(), left: young()[2], dir: RIGHT, turns: [], grow: 2 });
      if (state.body.includes(state.food)) state.food = place(state);
      return;
    }
    state.stuck = false;
    body.unshift(next);
    if (state.grow) { state.grow--; state.left = body[body.length - 1]; } else state.left = body.pop();
    if (state.treat && --state.treat.t <= 0) state.treat = null;
    if (state.treat && next === state.treat.p) {
      state.treat = null;
      state.score += 30;
      events.push({ type: 'treat', p: next, points: 30 });
    }
    if (next !== state.food) return;
    const points = 10 + Math.max(0, 10 - Math.floor(state.since / 5)); // quick bites are worth more
    state.score += points;
    state.eaten++;
    state.grow += 2;
    state.since = 0;
    events.push({ type: 'eat', p: next, points });
    const { goal } = GARDENS[mode];
    if (goal && state.eaten >= goal) {
      state.score += 50 * state.hearts;
      state.over = true;
      state.won = true;
      events.push({ type: 'won' });
      return;
    }
    state.food = place(state);
    if (state.food < 0) { state.over = true; state.won = true; events.push({ type: 'won' }); return; }
    if (state.eaten % 5 === 0) { const p = place(state); if (p >= 0) state.treat = { p, t: TREAT }; }
  }

  /** A careful robot: the shortest way to the food if it can still reach its own tail afterwards. */
  function robot(state) {
    const { mode, body } = state;
    const search = (from, blocked, to) => {
      const came = new Map([[from, null]]);
      const queue = [from];
      for (let i = 0; i < queue.length; i++) {
        const p = queue[i];
        if (p === to) { const way = []; for (let q = p; came.get(q); [q] = came.get(q)) way.unshift(came.get(q)[1]); return way; }
        for (let d = 0; d < 4; d++) { const q = ahead(mode, p, d); if (!came.has(q) && !isHedge(mode, q) && (!blocked.has(q) || q === to)) { came.set(q, [p, d]); queue.push(q); } }
      }
      return null;
    };
    const way = search(body[0], new Set(body), state.food);
    if (way) {
      let there = body.slice();
      let grow = state.grow;
      for (const d of way) { there.unshift(ahead(mode, there[0], d)); if (grow) grow--; else there.pop(); }
      if (search(there[0], new Set(there), there[there.length - 1])) return way[0];
    }
    // Otherwise after the tail, by the longest detour.
    const tail = body[body.length - 1];
    let best = [-1, state.dir];
    for (let d = 0; d < 4; d++) {
      const q = ahead(mode, body[0], d);
      if (d === (state.dir + 2) % 4 || isHedge(mode, q) || (body.includes(q) && !(q === tail && !state.grow))) continue;
      const after = q === tail ? [] : search(q, new Set(body), tail);
      const worth = after ? 1000 + after.length : 0;
      if (worth > best[0]) best = [worth, d];
    }
    return best[1];
  }

  return { W, H, STEPS, GARDENS, HEARTS, TREAT, at, isHedge, ahead, newGame, turn, step, pace, robot };
});
