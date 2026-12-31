/*
 * Word Search, without any drawing: words hidden in a square of letters, in more directions from level to level.
 * A level is { theme, size, letters: [row by row], words: [{ word, x, y, dx, dy }] }, always the same for its number.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./themes.js'));
  else root.Logic = factory(root.THEMES);
})(typeof self !== 'undefined' ? self : this, function (THEMES) {
  'use strict';

  const WAYS = [[1, 0], [0, 1], [1, 1], [1, -1], [-1, 0], [0, -1], [-1, 1], [-1, -1]];
  function rng(seed) {
    let s = seed | 0;
    return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const planOf = (level) => ({ size: Math.min(11, 7 + Math.floor((level + 1) / 4)), count: Math.min(11, 5 + Math.floor(level / 3)), ways: level < 3 ? 2 : level < 8 ? 3 : level < 14 ? 4 : level < 20 ? 6 : 8 });

  /** How often a word can be read in the square. */
  function times(letters, size, word) {
    let n = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (const [dx, dy] of WAYS) { let k = 0; while (k < word.length && x + dx * k >= 0 && x + dx * k < size && y + dy * k >= 0 && y + dy * k < size && letters[(y + dy * k) * size + x + dx * k] === word[k]) k++; if (k === word.length) n++; }
    return n;
  }
  function attempt(level, round) {
    const random = rng(level * 5471 + round * 99991);
    const { size, count, ways } = planOf(level);
    const theme = THEMES[(level * 7 + 3) % THEMES.length];
    const pool = theme.words.map((w) => w.toUpperCase()).filter((w) => w.length <= size);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    const chosen = [];
    for (const w of pool) if (chosen.length < count && !chosen.some((o) => o.includes(w) || w.includes(o))) chosen.push(w);
    chosen.sort((a, b) => b.length - a.length);
    const letters = new Array(size * size).fill('');
    const words = [];
    for (const word of chosen) {
      let best = null;
      for (let t = 0; t < 160; t++) {
        const [dx, dy] = WAYS[Math.floor(random() * ways)];
        const [x, y] = [Math.floor(random() * size), Math.floor(random() * size)];
        const [ex, ey] = [x + dx * (word.length - 1), y + dy * (word.length - 1)];
        if (ex < 0 || ey < 0 || ex >= size || ey >= size) continue;
        let shared = 0;
        let fits = true;
        for (let k = 0; k < word.length && fits; k++) { const l = letters[(y + dy * k) * size + x + dx * k]; if (l && l !== word[k]) fits = false; if (l === word[k]) shared++; }
        if (fits && shared < word.length && (!best || shared > best.shared)) best = { word, x, y, dx, dy, shared };
        if (best && t > 60) break;
      }
      if (!best) return null;
      for (let k = 0; k < word.length; k++) letters[(best.y + best.dy * k) * size + best.x + best.dx * k] = word[k];
      words.push({ word, x: best.x, y: best.y, dx: best.dx, dy: best.dy });
    }
    // The rest is filled with letters of the words, so that nothing gives itself away.
    const bag = chosen.join('');
    for (let c = 0; c < letters.length; c++) if (!letters[c]) letters[c] = random() < 0.6 ? bag[Math.floor(random() * bag.length)] : 'ABCDEFGHIKLMNOPRSTUW'[Math.floor(random() * 20)];
    if (words.some((w) => times(letters, size, w.word) !== 1)) return null;
    words.sort((a, b) => (a.word < b.word ? -1 : 1));
    return { level, theme: theme.name, size, letters, words };
  }
  function createLevel(level) { for (let r = 0; ; r++) { const made = attempt(level, r); if (made) return made; } }

  /** The straight line of cells from one to another, or the nearest one to it. */
  function line(size, a, b) {
    const [ax, ay, bx, by] = [a % size, Math.floor(a / size), b % size, Math.floor(b / size)];
    const [dx, dy] = [bx - ax, by - ay];
    if (!dx && !dy) return [a];
    const turn = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    const [sx, sy] = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]][(turn + 8) % 8];
    const n = sx && sy ? Math.round((Math.abs(dx) + Math.abs(dy)) / 2) : Math.max(Math.abs(dx), Math.abs(dy));
    const cells = [a];
    for (let k = 1; k <= n; k++) { const [x, y] = [ax + sx * k, ay + sy * k]; if (x < 0 || y < 0 || x >= size || y >= size) break; cells.push(y * size + x); }
    return cells;
  }
  const cellsOf = (level, w) => Array.from({ length: w.word.length }, (_, k) => (w.y + w.dy * k) * level.size + w.x + w.dx * k);
  /** The hidden word on these cells, forwards or backwards, or -1. */
  function match(level, cells) {
    const text = cells.map((c) => level.letters[c]).join('');
    const back = [...text].reverse().join('');
    return level.words.findIndex((w) => w.word === text || w.word === back);
  }
  return { WAYS, planOf, times, createLevel, line, cellsOf, match };
});
