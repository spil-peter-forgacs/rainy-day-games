/*
 * Rules, levels and solver of Marble Run, without any drawing.
 *
 * Ramps hang on a board at places (x, y) with x + y odd. A marble on a ramp rolls to the next
 * row, one place to the left or right. `kind` of a place: NONE (it falls straight on, two rows
 * down), RAMP and SEESAW can be turned by a tap, FIXED can't. A seesaw also tips over after
 * every marble. A setting is a list with -1 or 1 for every place.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const COLS = 7;
  const [NONE, RAMP, SEESAW, FIXED] = [0, 1, 2, 3];
  const MOST = 12; // ramps that can be turned

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, random) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  /**
   * Lets one marble roll. Changes `setting` where seesaws tip. Returns its road as a list of
   * [x, y], from the place it is dropped to the cup.
   */
  function roll({ rows, kinds }, setting, from) {
    const road = [[from, 0]];
    let x = from;
    let y = 0;
    while (y < rows) {
      const at = y * COLS + x;
      if (kinds[at] === NONE) y += 2;
      else {
        x += setting[at];
        y++;
        if (kinds[at] === SEESAW) setting[at] = -setting[at];
      }
      road.push([x, y]);
    }
    return road;
  }

  /** Lets all marbles roll, one after the other. Returns their roads and how many ended well. */
  function run(level, setting) {
    const now = setting.slice();
    const roads = level.marbles.map(({ from }) => roll(level, now, from));
    const right = roads.map((road, i) => level.cups[road[road.length - 1][0]] === level.marbles[i].c);
    return { roads, right, after: now };
  }

  const isSolved = (level, setting) => run(level, setting).right.every(Boolean);

  /** All ways to set the ramps that work, as settings. */
  function solutions(level) {
    const { turnable } = level;
    const found = [];
    const setting = level.start.slice();
    for (let bits = 0; bits < 2 ** turnable.length; bits++) {
      turnable.forEach((at, k) => { setting[at] = (bits >> k) & 1 ? 1 : -1; });
      const now = setting.slice();
      if (level.marbles.every(({ from, c }) => { const road = roll(level, now, from); return level.cups[road[road.length - 1][0]] === c; })) found.push(setting.slice());
    }
    return found;
  }

  const distance = (level, a, b) => level.turnable.reduce((n, at) => n + (a[at] !== b[at] ? 1 : 0), 0);
  /** The working setting that needs the fewest taps from here. */
  function nearest(level, setting) {
    level.answers = level.answers || solutions(level);
    return level.answers.reduce((best, s) => (!best || distance(level, setting, s) < distance(level, setting, best) ? s : best), null);
  }

  /* ---------- Levels ---------- */

  function shapeOf(level) {
    return {
      rows: level < 3 ? 3 : level < 7 ? 4 : level < 18 ? 5 : level < 40 ? 6 : 7,
      marbles: Math.min(2 + Math.floor((level + 1) / 3), level < 18 ? 5 : level < 40 ? 7 : 8),
      colors: level < 5 ? 2 : level < 18 ? 3 : 4,
      seesaws: level < 4 ? 0 : Math.min(0.25 + level * 0.012, 0.65),
      drops: level < 4 ? [1, 5] : level < 12 ? [3] : level % 2 ? [1, 5] : [3, 1],
      taps: Math.min(2 + Math.floor(level / 6), 6),
    };
  }

  function tryLevel(shape, random) {
    const { rows, marbles: count, colors, seesaws, drops } = shape;
    const n = COLS * rows;
    const kinds = new Array(n).fill(NONE);
    const right = new Array(n).fill(1); // a setting that will work
    for (let y = 0; y < rows; y++) {
      for (let x = (y + 1) % 2; x < COLS; x += 2) {
        const at = y * COLS + x;
        const edge = x === 0 ? 1 : x === COLS - 1 ? -1 : 0;
        if (edge) { kinds[at] = FIXED; right[at] = edge; continue; }
        if (y > 0 && y < rows - 1 && random() < 0.1) continue;
        kinds[at] = random() < seesaws ? SEESAW : random() < 0.12 && y ? FIXED : RAMP;
        right[at] = random() < 0.5 ? -1 : 1;
      }
    }
    const turnable = kinds.map((k, at) => (k === RAMP || k === SEESAW ? at : -1)).filter((at) => at >= 0);
    for (const at of shuffle(turnable.slice(), random).slice(MOST)) { kinds[at] = FIXED; turnable.splice(turnable.indexOf(at), 1); }
    const level = { rows, kinds, turnable, marbles: [], cups: new Array(COLS).fill(-1) };
    const now = right.slice();
    const ends = [];
    for (let i = 0; i < count; i++) {
      const from = drops[i % drops.length];
      const road = roll(level, now, from);
      ends.push({ from, cup: road[road.length - 1][0] });
    }
    const cups = [...new Set(ends.map((e) => e.cup))];
    if (cups.length < Math.min(colors, count, 2)) return null;
    const palette = shuffle([0, 1, 2, 3], random).slice(0, colors);
    shuffle(cups, random).forEach((x, i) => { level.cups[x] = palette[i % colors]; });
    for (let x = rows % 2 ? 0 : 1; x < COLS; x += 2) if (level.cups[x] < 0) level.cups[x] = random() < 0.5 ? palette[Math.floor(random() * colors)] : -1; // tempting or empty
    level.marbles = ends.map(({ from, cup }) => ({ from, c: level.cups[cup] }));
    if (new Set(level.marbles.map((m) => m.c)).size < 2) return null;
    level.start = right;
    level.answers = solutions(level);
    // A start that is far from every answer.
    let best = null;
    for (let i = 0; i < 40; i++) {
      const start = right.slice();
      for (const at of turnable) start[at] = random() < 0.5 ? -1 : 1;
      const taps = distance(level, start, nearest(level, start));
      if (taps && (!best || Math.abs(taps - shape.taps) < Math.abs(best.taps - shape.taps))) best = { start, taps };
    }
    if (!best) return null;
    return { ...level, start: best.start, taps: best.taps };
  }

  /** Same level number, same board, on every device. */
  function createLevel(number) {
    const shape = shapeOf(number);
    const random = rng(number * 9311);
    let best = null;
    for (let attempt = 0; attempt < 200; attempt++) {
      const level = tryLevel(shape, random);
      if (!level) continue;
      // The fewer answers the better, and the number of taps should be as planned.
      const score = Math.log2(level.answers.length) + Math.abs(level.taps - shape.taps) * 2;
      if (!best || score < best.score) best = { ...level, score };
      if (attempt > 6 && best.score < 3.2) break;
      if (attempt > 24 && best) break;
    }
    return best;
  }

  return { COLS, NONE, RAMP, SEESAW, FIXED, roll, run, isSolved, solutions, nearest, distance, shapeOf, createLevel };
});
