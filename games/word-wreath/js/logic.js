/*
 * Word Wreath: words are made from a few letters and fill a crossword. No drawing in here.
 * A level is { number, letters, words: [{ word, x, y, down }], extra: other words that can be made, w, h }.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./words.js'));
  else root.Logic = factory(root.WORDS);
})(typeof self !== 'undefined' ? self : this, function (WORDS) {
  'use strict';

  const [MOST_W, MOST_H] = [10, 9];
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function shuffle(list, random) { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /** Can the word be made from these letters, each used once? */
  function makes(letters, word) {
    const left = letters.split('');
    for (const c of word) { const i = left.indexOf(c); if (i < 0) return false; left.splice(i, 1); }
    return true;
  }
  const wordsOf = (letters) => WORDS.filter((w) => w.length <= letters.length && makes(letters, w));

  // How many letters and words: easy ones first, then a wave that slowly rises.
  function shapeOf(number) {
    if (number <= 3) return [4, 3 + (number > 1)];
    if (number <= 12) return [5, 4 + Math.floor((number - 3) / 3)];
    const wave = number % 5;
    return wave === 0 ? [5, 8] : wave < 3 || number < 25 ? [6, Math.min(11, 6 + Math.floor(number / 12))] : [7, Math.min(13, 7 + Math.floor(number / 14))];
  }

  // For every number of letters the words to start from, mixed once; two with the same letters count as one.
  const starts = {};
  function startsFor(size) {
    if (starts[size]) return starts[size];
    const seen = new Set();
    const list = shuffle(WORDS.filter((w) => w.length === size), rng(size * 7 + 1)).filter((w) => { const key = [...w].sort().join(''); if (seen.has(key)) return false; seen.add(key); return true; });
    return (starts[size] = list.map((word) => [word, wordsOf(word).length]));
  }
  function startFor(number) {
    const [size, many] = shapeOf(number);
    const good = startsFor(size).filter(([, n]) => n >= many + 1);
    let before = 0;
    for (let i = 1; i < number; i++) if (shapeOf(i)[0] === size) before++;
    return good[before % good.length][0];
  }

  /** Lays words crosswise. Gives [{ word, x, y, down }] with as many of them as fit, up to `many`. */
  function lay(words, many, random) {
    const grid = new Map();
    const ways = new Set(); // cells with the direction of the words on them
    const key = (x, y) => x * 100 + y;
    const placed = [];
    let [x0, x1, y0, y1] = [0, 0, 0, 0];
    const can = (word, x, y, down) => {
      const [dx, dy] = down ? [0, 1] : [1, 0];
      if (grid.has(key(x - dx, y - dy)) || grid.has(key(x + dx * word.length, y + dy * word.length))) return -1;
      let cross = 0;
      for (let i = 0; i < word.length; i++) {
        const [a, b] = [x + dx * i, y + dy * i];
        const c = grid.get(key(a, b));
        if (c) { if (c !== word[i] || ways.has(`${a},${b},${down}`)) return -1; cross++; } else if (grid.has(key(a + dy, b + dx)) || grid.has(key(a - dy, b - dx))) return -1;
      }
      return cross < word.length ? cross : -1;
    };
    const put = (word, x, y, down) => {
      const [dx, dy] = down ? [0, 1] : [1, 0];
      for (let i = 0; i < word.length; i++) { grid.set(key(x + dx * i, y + dy * i), word[i]); ways.add(`${x + dx * i},${y + dy * i},${down}`); }
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + dx * (word.length - 1)), Math.max(y1, y + dy * (word.length - 1))];
      placed.push({ word, x, y, down });
    };
    put(words[0], 40, 40, false);
    [x0, x1, y0, y1] = [40, 39 + words[0].length, 40, 40];
    for (const word of words.slice(1)) {
      if (placed.length >= many) break;
      let best = null;
      for (const [k, c] of grid) for (let i = 0; i < word.length; i++) {
        if (word[i] !== c) continue;
        for (const down of [false, true]) {
          const [x, y] = [Math.floor(k / 100) - (down ? 0 : i), (k % 100) - (down ? i : 0)];
          const cross = can(word, x, y, down);
          if (cross < 1) continue;
          const w = Math.max(x1, x + (down ? 0 : word.length - 1)) - Math.min(x0, x) + 1;
          const h = Math.max(y1, y + (down ? word.length - 1 : 0)) - Math.min(y0, y) + 1;
          if (w > MOST_W || h > MOST_H) continue;
          const cost = w * h + Math.abs(w - h) * 2 - cross * 9 + random() * 3;
          if (!best || cost < best.cost) best = { cost, x, y, down };
        }
      }
      if (best) put(word, best.x, best.y, best.down);
    }
    return { words: placed.map((p) => ({ ...p, x: p.x - x0, y: p.y - y0 })), w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }

  function createLevel(number) {
    const [, many] = shapeOf(number);
    const start = startFor(number);
    const random = rng(number * 13 + 5);
    const all = wordsOf(start);
    let best = null;
    for (let i = 0; i < 30; i++) {
      // The whole word always comes first, then rather longer ones.
      const others = all.filter((w) => w !== start).map((w) => [w.length + random() * 2.6, w]).sort((a, b) => b[0] - a[0]).map((e) => e[1]);
      const made = lay([start, ...others], many, random);
      const cost = -made.words.length * 100 + made.w * made.h;
      if (!best || cost < best.cost) best = { cost, ...made };
    }
    const used = new Set(best.words.map((e) => e.word));
    let letters = shuffle([...start], random).join('');
    while (letters === start) letters = shuffle([...start], random).join('');
    return { number, letters, words: best.words, extra: all.filter((w) => !used.has(w)), w: best.w, h: best.h };
  }

  const cellsOf = ({ word, x, y, down }) => [...word].map((c, i) => [x + (down ? 0 : i), y + (down ? i : 0), c]);
  /** What a word is: 'word' of the crossword, 'extra', or '' when it is not known. */
  const kindOf = (level, word) => (level.words.some((e) => e.word === word) ? 'word' : level.extra.includes(word) ? 'extra' : '');
  /** All letters that can be seen: Map of "x,y" to the letter. */
  function open(level, { found, shown }) {
    const map = new Map();
    for (const e of level.words) for (const [x, y, c] of cellsOf(e)) if (found.includes(e.word) || shown.includes(`${x},${y}`)) map.set(`${x},${y}`, c);
    return map;
  }
  /** Words whose letters all can be seen count as found too. */
  function complete(level, state) {
    const map = open(level, state);
    return level.words.filter((e) => cellsOf(e).every(([x, y]) => map.has(`${x},${y}`))).map((e) => e.word);
  }
  /** The next letter for a hint: the first one that is missing in the word that is nearest to being whole. */
  function hint(level, state) {
    const map = open(level, state);
    let best = null;
    for (const e of level.words) {
      const left = cellsOf(e).filter(([x, y]) => !map.has(`${x},${y}`));
      if (left.length && (!best || left.length / e.word.length < best.part)) best = { part: left.length / e.word.length, word: e.word, cell: `${left[0][0]},${left[0][1]}` };
    }
    return best;
  }

  return { WORDS, makes, shapeOf, createLevel, cellsOf, kindOf, open, complete, hint };
});
