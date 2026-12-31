/* Figures that can be drawn in one go: every line exactly once. No drawing in here.
   A level has points { x, y } between 0 and 1 and lines [a, b]. A state is the way so far, a list of points. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** A field of points, or rings of points round a middle like in a web; `twin` is the mirror image of each point. */
  function field(kind, w, h) {
    const points = [];
    const all = []; // every line that could be there
    if (kind === 'web') {
      const n = w; // threads from the middle, h rings
      points.push({ x: 0.5, y: 0.5 });
      for (let r = 1; r <= h; r++) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2 + Math.PI / 2; points.push({ x: 0.5 + (Math.cos(a) * r * 0.5) / h, y: 0.5 + (Math.sin(a) * r * 0.5) / h }); }
      const id = (r, i) => (r ? 1 + (r - 1) * n + ((i + n) % n) : 0);
      for (let r = 1; r <= h; r++) for (let i = 0; i < n; i++) { all.push([id(r - 1, i), id(r, i)], [id(r, i), id(r, i + 1)]); }
      return { points, all, twin: points.map((_, p) => (p ? id(Math.floor((p - 1) / n) + 1, n - 1 - ((p - 1) % n)) : 0)) };
    }
    const most = Math.max(w, h) - 1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) points.push({ x: 0.5 + (x - (w - 1) / 2) / most, y: 0.5 + (y - (h - 1) / 2) / most });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) if (x + a >= 0 && x + a < w && y + b < h) all.push([y * w + x, (y + b) * w + x + a]);
    return { points, all, twin: points.map((_, p) => Math.floor(p / w) * w + w - 1 - (p % w)) };
  }

  const degrees = (count, lines) => { const d = new Array(count).fill(0); for (const [a, b] of lines) { d[a]++; d[b]++; } return d; };
  function connected(lines) {
    if (!lines.length) return true;
    const seen = new Set([lines[0][0]]);
    for (let more = true; more;) { more = false; for (const [a, b] of lines) if (seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); more = true; } }
    return lines.every(([a]) => seen.has(a));
  }
  /** Can these lines be drawn in one go, starting at `from` (or anywhere)? */
  function drawable(count, lines, from = -1) {
    if (!lines.length) return true;
    if (!connected(lines)) return false;
    const d = degrees(count, lines);
    const odd = d.map((n, p) => (n % 2 ? p : -1)).filter((p) => p >= 0);
    if (odd.length > 2) return false;
    return from < 0 ? true : odd.length ? odd.includes(from) : d[from] > 0;
  }

  function shapeOf(number) {
    const k = Math.min(1, number / 120);
    const web = number > 3 && number % 3 === 0;
    const size = number < 8 ? [3, 3] : number < 25 ? [3, 4] : number < 60 ? [4, 4] : number < 110 ? [5, 4] : [5, 5];
    const rings = number < 30 ? [6, 2] : number < 80 ? [8, 2] : [7, 3];
    return { kind: web ? 'web' : 'field', size: web ? rings : size, count: Math.round(5 + Math.min(number, 12) * 0.7 + 22 * k) };
  }

  function createLevel(number) {
    const { kind, size, count } = shapeOf(number);
    const { points, all, twin } = field(kind, ...size);
    const random = rng(number * 101 + 9);
    const same = ([a, b], [c, d]) => (a === c && b === d) || (a === d && b === c);
    const pairs = []; // a line with its mirror image
    for (const line of all) if (!pairs.some((pair) => pair.some((l) => same(l, line)))) { const other = [twin[line[0]], twin[line[1]]]; pairs.push(same(line, other) ? [line] : [line, other]); }
    for (let tries = 0; tries < 200000; tries++) {
      // Grows from one line to the next, always as its own mirror image.
      const left = pairs.slice();
      const lines = [];
      const seen = new Set();
      while (lines.length < count && left.length) {
        const near = lines.length ? left.filter((pair) => pair.some(([a, b]) => seen.has(a) || seen.has(b))) : left;
        if (!near.length) break;
        const pair = near[Math.floor(random() * near.length)];
        left.splice(left.indexOf(pair), 1);
        for (const [a, b] of pair) { lines.push([a, b]); seen.add(a); seen.add(b); }
      }
      if (lines.length < count || lines.length > count + 2) continue;
      if (!drawable(points.length, lines)) continue;
      const d = degrees(points.length, lines);
      if (number > 6 && number % 4 && !d.some((n) => n % 2)) continue; // mostly it matters where one begins
      if (Math.max(...d) < 3) continue; // more than one bare ring
      const used = [...seen].sort((a, b) => a - b);
      return { number, kind, points: used.map((p) => points[p]), lines: lines.map(([a, b]) => [used.indexOf(a), used.indexOf(b)]) };
    }
    return null;
  }

  /** The number of the line between two points, or -1. */
  const lineOf = (level, a, b) => level.lines.findIndex(([c, d]) => (a === c && b === d) || (a === d && b === c));
  const drawn = (level, way) => way.slice(1).map((p, i) => lineOf(level, way[i], p));
  function canGo(level, way, p) {
    if (!way.length) return level.lines.some((line) => line.includes(p));
    const line = lineOf(level, way[way.length - 1], p);
    return line >= 0 && !drawn(level, way).includes(line);
  }
  const isDone = (level, way) => way.length === level.lines.length + 1;
  const isStuck = (level, way) => way.length > 0 && !isDone(level, way) && !level.points.some((_, p) => canGo(level, way, p));

  function rest(level, way) { const done = new Set(drawn(level, way)); return level.lines.filter((_, i) => !done.has(i)); }
  /** Can the figure still be finished from here? */
  const isAlive = (level, way) => (way.length ? drawable(level.points.length, rest(level, way), way[way.length - 1]) : true);

  /** A good next point, or -1 when the way so far leads nowhere. */
  function best(level, way) {
    if (!way.length) { const d = degrees(level.points.length, level.lines); const odd = d.findIndex((n) => n % 2); return odd >= 0 ? odd : d.indexOf(Math.max(...d)); }
    if (!isAlive(level, way)) return -1;
    const next = level.points.map((_, p) => p).filter((p) => canGo(level, way, p) && isAlive(level, way.concat(p)));
    return next.length ? next[0] : -1;
  }

  return { createLevel, canGo, lineOf, drawn, isDone, isStuck, isAlive, best, drawable, degrees };
});
