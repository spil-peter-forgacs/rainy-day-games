/* Which drawings a level has and where its points lie. No drawing in here. All measures are those of the
   drawings, each in a box of 160 x 136. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./outlines.js'));
  else root.Logic = factory(root.OUTLINES);
})(typeof self !== 'undefined' ? self : this, function (OUTLINES) {
  'use strict';

  const FIRST = ['heart', 'fish', 'apple', 'boot', 'star', 'cup', 'duck', 'mushroom', 'boat', 'bell']; // easy shapes to begin with
  const NAMES = { can: 'a watering can', pot: 'a flower pot', cherry: 'a pair of cherries', scissors: 'a pair of scissors' };
  const nameOf = (thing) => NAMES[thing] || `${/^[aeiou]/.test(thing) ? 'an' : 'a'} ${thing}`;

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** The outline as many points about 1.5 apart, clockwise, beginning near the top left. */
  function outlineOf(name) {
    const flat = OUTLINES[name];
    const corners = [];
    for (let i = 0; i < flat.length; i += 2) corners.push([flat[i], flat[i + 1]]);
    const area = corners.reduce((sum, [x, y], i) => { const [u, v] = corners[(i + 1) % corners.length]; return sum + x * v - u * y; }, 0);
    if (area < 0) corners.reverse();
    const line = [];
    corners.forEach(([x, y], i) => {
      const [u, v] = corners[(i + 1) % corners.length];
      const n = Math.max(1, Math.round(Math.hypot(u - x, v - y) / 1.5));
      for (let k = 0; k < n; k++) line.push([x + ((u - x) * k) / n, y + ((v - y) * k) / n]);
    });
    const start = line.reduce((best, [x, y], i) => (x + y * 1.6 < line[best][0] + line[best][1] * 1.6 ? i : best), 0);
    return line.slice(start).concat(line.slice(0, start));
  }

  /** Up to `count` places on the outline that show its shape best, at least `apart` from each other. */
  function pointsOf(line, count, apart) {
    const n = line.length;
    const chosen = [0];
    const far = (i, j) => Math.hypot(line[i][0] - line[j][0], line[i][1] - line[j][1]);
    while (chosen.length < count) {
      let best = -1;
      let most = 0;
      for (let k = 0; k < chosen.length; k++) {
        const from = chosen[k];
        const to = k + 1 < chosen.length ? chosen[k + 1] : n;
        const [[ax, ay], [bx, by]] = [line[from], line[to % n]];
        const long = Math.hypot(bx - ax, by - ay);
        for (let i = from + 1; i < to; i++) {
          const [x, y] = line[i];
          const away = long < 1 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / long;
          const even = Math.min(i - from, to - i) * 0.12; // long straight parts get some too
          if (away + even > most && chosen.every((c) => far(c, i) >= apart)) { most = away + even; best = i; }
        }
      }
      if (best < 0) break;
      chosen.push(best);
      chosen.sort((a, b) => a - b);
    }
    return chosen;
  }

  function shapeOf(number) {
    const parts = number >= 30 && number % 5 === 0 ? 4 : number >= 12 && number % 3 === 0 ? 2 : 1;
    const each = parts === 4 ? 13 + Math.min(7, Math.floor(number / 20)) : parts === 2 ? Math.min(28, 13 + Math.floor(number / 6)) : Math.min(42, 8 + Math.floor(number * 0.75));
    const step = number >= 14 && number % 4 === 2 ? [2, 5, 10, 3, 4][Math.floor(number / 4) % 5] : 1;
    return { parts, each, step, down: number >= 20 && number % 7 === 0 };
  }

  /** All drawings in an order that repeats only when every one had its turn. */
  function thingAt(index) {
    const names = Object.keys(OUTLINES);
    if (index < FIRST.length) return FIRST[index];
    const round = Math.floor((index - FIRST.length) / names.length);
    const random = rng(round + 5);
    return names.map((name) => [random() + (!round && FIRST.includes(name) ? 1 : 0), name]).sort((a, b) => a[0] - b[0])[(index - FIRST.length) % names.length][1];
  }

  function createLevel(number) {
    const { parts, each, step, down } = shapeOf(number);
    let index = 0;
    for (let n = 1; n < number; n++) index += shapeOf(n).parts;
    const things = Array.from({ length: parts }, (_, i) => {
      const name = thingAt(index + i);
      const line = outlineOf(name);
      return { name, line, points: pointsOf(line, each, parts === 4 ? 15 : 9.5) };
    });
    const total = things.reduce((sum, thing) => sum + thing.points.length, 0);
    let k = 0;
    for (const thing of things) thing.labels = thing.points.map(() => { k++; return (down ? total + 1 - k : k) * step; });
    return { number, things, total, step, down };
  }

  /** Which thing and which of its points the k-th point is. */
  function where(level, k) {
    let i = 0;
    while (i < level.things.length - 1 && k >= level.things[i].points.length) { k -= level.things[i].points.length; i++; }
    return { thing: i, point: k };
  }

  return { createLevel, where, nameOf, outlineOf, pointsOf };
});
