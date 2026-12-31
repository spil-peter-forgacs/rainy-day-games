/*
 * Backgammon and a computer that plays it. No drawing in here.
 * Both sides are seen the same way: a side is a list of 26 counts, where the place is how far a stone still has to
 * go: 1 to 24 on the board, 25 when it was hit and waits, 0 when it is home. Place p of one side is 25 - p of the other.
 * The factory has no needs of its own, so the page can also run it in a worker from its text.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.Logic = factory(); root.LogicText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const RIVALS = [
    { name: 'Snail', slip: 0.75 }, // `slip`: how often it just moves something
    { name: 'Duck', slip: 0.35 },
    { name: 'Frog', slip: 0 },
    { name: 'Cat', brain: true }, // learned by playing against itself
    { name: 'Owl', brain: true, ahead: 1 }, // the same, and it thinks of all answers with all dice
  ];
  const start = () => { const side = new Array(26).fill(0); side[24] = 2; side[13] = 5; side[8] = 3; side[6] = 5; return side; };
  const pips = (side) => side.reduce((sum, n, p) => sum + n * p, 0);

  /** Can a stone go from a place with this die? Gives where it lands, or -1. */
  function landing(me, op, from, die) {
    if (!me[from] || (me[25] && from !== 25)) return -1;
    const to = from - die;
    if (to > 0) return op[25 - to] > 1 ? -1 : to;
    let far = 25;
    while (!me[far]) far--;
    if (far > 6) return -1; // not all are at home yet
    return to === 0 || far === from ? 0 : -1;
  }
  function move(me, op, from, to) {
    const a = me.slice();
    const b = op.slice();
    a[from]--;
    a[to]++;
    if (to && b[25 - to] === 1) { b[25 - to] = 0; b[25]++; }
    return [a, b];
  }

  /** All ways to play these dice, as { steps: [{ from, to, die }], me, op }; as many dice as possible have to be used. */
  function plays(me, op, dice) {
    const found = new Map();
    let most = 0;
    const go = (a, b, left, steps) => {
      let any = false;
      if (a[0] < 15) for (let i = 0; i < left.length; i++) {
        if (left.indexOf(left[i]) !== i) continue;
        const rest = left.slice(0, i).concat(left.slice(i + 1));
        for (let from = 25; from > 0; from--) {
          const to = landing(a, b, from, left[i]);
          if (to < 0) continue;
          any = true;
          const [c, d] = move(a, b, from, to);
          go(c, d, rest, steps.concat({ from, to, die: left[i] }));
        }
      }
      if (any) return;
      if (steps.length > most) { most = steps.length; found.clear(); }
      if (steps.length === most) { const key = `${a.join()}|${b.join()}`; if (!found.has(key) || steps[0].die > found.get(key).steps[0].die) found.set(key, { steps, me: a, op: b }); }
    };
    go(me, op, dice, []);
    let list = [...found.values()];
    // With only one of two dice possible, it has to be the bigger one.
    if (most === 1 && dice.length === 2 && dice[0] !== dice[1]) { const big = Math.max(...dice); if (list.some((l) => l.steps[0].die === big)) list = list.filter((l) => l.steps[0].die === big); }
    return most ? list : [];
  }
  /** Steps that are possible now so that in the end enough dice are used. */
  function steps(me, op, left) {
    const out = [];
    const all = plays(me, op, left);
    if (!all.length) return out;
    const need = all[0].steps.length;
    const forced = need === 1 && left.length === 2 ? all[0].steps[0].die : 0;
    for (const die of new Set(left)) for (let from = 25; from > 0; from--) {
      const to = landing(me, op, from, die);
      if (to < 0 || (forced && die !== forced)) continue;
      const [a, b] = move(me, op, from, to);
      const rest = left.slice();
      rest.splice(rest.indexOf(die), 1);
      const more = a[0] < 15 && rest.length ? plays(a, b, rest) : [];
      if (a[0] === 15 || 1 + (more.length ? more[0].steps.length : 0) >= need) out.push({ from, to, die });
    }
    return out;
  }

  // Of 36 rolls so many hit a stone that is so far away.
  const SHOTS = [0, 11, 12, 14, 15, 15, 17, 6, 6, 5, 3, 2, 3];
  const POINTS = [0, 2, 3, 5, 9, 11, 9, 8, 4, 2, 1, 1, 1, 2, 1, 1, 2, 2, 3, 3, 9, 10, 5, 3, 1];
  /** How good it looks for `me`, when the other one rolls next. */
  function evaluate(me, op) {
    if (me[0] === 15) return 1000;
    if (op[0] === 15) return -1000;
    let mine = 25;
    while (mine && !me[mine]) mine--;
    let other = 25;
    while (other && !op[other]) other--;
    const lead = pips(op) - pips(me) - 4; // the other one is to roll
    if (mine + other < 25) return lead * 1.6 + (me[0] - op[0]) * 5 - me[1] * 1.2 + op[1] * 1.2; // they have passed: a race
    const side = (a, b) => {
      let sum = 0;
      let wall = 0;
      let closed = 0;
      let behind = 0; // stones of the other one that still have to pass
      for (let p = 1; p < 25; p++) {
        if (a[p] > 1) {
          sum += POINTS[p] - Math.max(0, a[p] - 4) * 1.6;
          wall++;
          if (p < 7) closed++;
          if (wall > 2) { behind = 0; for (let q = 25 - p + wall; q < 26; q++) behind += b[q]; if (behind) sum += [0, 0, 0, 3, 6, 10, 18][Math.min(6, wall)]; }
        } else wall = 0;
      }
      if (b[25]) sum += b[25] * (6 + closed * closed * 1.5);
      return [sum, closed];
    };
    const [a, myWall] = side(me, op);
    const [b, opWall] = side(op, me);
    const danger = (x, y, wall, weight) => { // blots
      let sum = 0;
      for (let p = 1; p < 25; p++) {
        if (x[p] !== 1) continue;
        let miss = 1;
        for (let far = 1; far <= 12; far++) if (y[25 - p + far] > 0) { let blocked = 0; if (far > 6) for (let k = 1; k < far; k++) if (x[p - k] > 1 || (p + k < 25 && x[p + k] > 1)) blocked++; miss *= 1 - (SHOTS[far] / 36) * (blocked > 3 ? 0.4 : 1); }
        sum += (1 - miss) * (25 - p + 5 + wall * wall * 1.8) * weight;
      }
      return sum;
    };
    return lead * 0.55 + a - b - danger(me, op, opWall, 1) + danger(op, me, myWall, 0.32) - me[25] * (8 + opWall * opWall * 1.5);
  }

  /* ---------- What it learned from playing against itself, see tools/backgammon.js ---------- */

  const INPUTS = 196;
  /** The board as [number, value, number, value, ...] of all that is not zero. */
  function inputsOf(me, op) {
    const list = [];
    for (const [side, base] of [[me, 0], [op, 98]]) {
      for (let p = 1; p < 25; p++) {
        const n = side[p];
        const at = base + (p - 1) * 4;
        if (n) list.push(at, 1);
        if (n > 1) list.push(at + 1, 1);
        if (n > 2) list.push(at + 2, 1);
        if (n > 3) list.push(at + 3, (n - 3) / 2);
      }
      if (side[25]) list.push(base + 96, side[25] / 2);
      if (side[0]) list.push(base + 97, side[0] / 15);
    }
    return list;
  }
  /** How likely `me` wins when the other one rolls next, 0 to 1, with all that led to it. */
  function look(net, me, op) {
    const { w, v, hid } = net;
    const inputs = inputsOf(me, op);
    const hidden = new Float64Array(hid);
    for (let k = 0; k < inputs.length; k += 2) { const at = inputs[k] * hid; const x = inputs[k + 1]; for (let h = 0; h < hid; h++) hidden[h] += w[at + h] * x; }
    let sum = v[hid];
    for (let h = 0; h < hid; h++) { hidden[h] = Math.tanh(hidden[h]); sum += v[h] * hidden[h]; }
    return { value: 1 / (1 + Math.exp(-sum)), hidden, inputs };
  }
  const guess = (net, me, op) => (me[0] === 15 ? 1 : op[0] === 15 ? 0 : look(net, me, op).value);
  /** Makes the text of brain.js usable. */
  function unpack(brain) {
    const [w, v] = brain.map(([top, text]) => Float32Array.from(atob(text), (c) => (((c.charCodeAt(0) ^ 128) - 128) / 127) * top));
    return { w, v, hid: v.length - 1 };
  }

  /** The best way to play: { steps, value }, or null when nothing is possible. */
  function think(me, op, dice, { slip = 0, ahead = 0, net = null, random = Math.random } = {}) {
    const list = plays(me, op, dice);
    if (!list.length) return null;
    if (slip && random() < slip) return { steps: list[Math.floor(random() * list.length)].steps, value: 0 };
    const rate = net ? (a, b) => guess(net, a, b) * 200 - 100 : evaluate;
    for (const play of list) play.value = rate(play.me, play.op);
    list.sort((x, y) => y.value - x.value);
    if (ahead && list.length > 1 && list[0].value !== 1000) {
      const top = list.slice(0, 7);
      for (const play of top) {
        let sum = 0;
        for (let a = 1; a < 7; a++) for (let b = a; b < 7; b++) {
          const answers = plays(play.op, play.me, a === b ? [a, a, a, a] : [b, a]);
          let best = answers.length ? -Infinity : rate(play.op, play.me);
          for (const answer of answers) { const v = rate(answer.me, answer.op); if (v > best) best = v; }
          sum -= best * (a === b ? 1 : 2);
        }
        play.value = sum / 36;
      }
      top.sort((x, y) => y.value - x.value);
      return { steps: top[0].steps, value: top[0].value };
    }
    return { steps: list[0].steps, value: list[0].value };
  }

  /** The dice of a turn. They only depend on the game and the turn, so taking a move back never changes them. */
  function roll(seed, turn) {
    let a = (Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1) + Math.imul(turn + 1, 0x85ebca6b)) | 0;
    const die = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return 1 + Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * 6); };
    let [x, y] = [die(), die()];
    while (!turn && x === y) [x, y] = [die(), die()]; // the first roll also decides who begins
    return [x, y];
  }
  /**
   * The game after these turns, each a list of [from, die]; the last one is still open.
   * Side 1 has the first die of the first roll, side -1 the second one.
   */
  function replay(seed, turns) {
    const first = roll(seed, 0);
    let who = first[0] > first[1] ? 1 : -1;
    const sides = { 1: start(), '-1': start() };
    let state = null;
    turns.forEach((turn, n) => {
      if (n) who = -who;
      const dice = roll(seed, n);
      const left = dice[0] === dice[1] ? [...dice, ...dice] : dice.slice();
      for (const [from, die] of turn) {
        [sides[who], sides[-who]] = move(sides[who], sides[-who], from, Math.max(0, from - die));
        left.splice(left.indexOf(die), 1);
      }
      state = { who, dice, left, sides, turn: n };
    });
    state.end = sides[1][0] === 15 ? 1 : sides[-1][0] === 15 ? -1 : 0;
    state.steps = state.end ? [] : steps(sides[who], sides[-who], state.left);
    return state;
  }
  /** Where a stone can go with one or more of its steps: Map of place to list of steps. On the way it rather hits. */
  function reach(me, op, left, from) {
    const found = new Map();
    const go = (a, b, rest, at, way) => {
      for (const s of steps(a, b, rest)) {
        if (s.from !== at) continue;
        const next = way.concat(s);
        const hits = (list) => { let [x, y] = [me, op]; for (const t of list) [x, y] = move(x, y, t.from, t.to); return y[25]; };
        const old = found.get(s.to);
        if (!old || next.length < old.length || (next.length === old.length && hits(next) > hits(old))) found.set(s.to, next);
        const [c, d] = move(a, b, s.from, s.to);
        const less = rest.slice();
        less.splice(less.indexOf(s.die), 1);
        if (less.length && s.to && c[0] < 15) go(c, d, less, s.to, next);
      }
    };
    go(me, op, left, from, []);
    return found;
  }

  return { RIVALS, roll, replay, reach, start, pips, landing, move, plays, steps, evaluate, INPUTS, look, guess, unpack, think };
});
