/*
 * Rules, codes and computer player of Umbrella Code. No DOM access, so it also runs in Node.
 *
 * A code is a list of colours. An answer is [suns, clouds]: right colour in the right place,
 * and right colour elsewhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const ROWS = 9; // guesses before the code is shown

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** What level k is like. `twice` says a colour may come more than once. */
  function shapeOf(level) {
    if (level < 3) return { length: 3, colors: 4, twice: false };
    if (level < 6) return { length: 3, colors: 5, twice: level % 2 === 1 };
    if (level < 12) return { length: 4, colors: 5, twice: level % 2 === 1 };
    if (level < 25) return { length: 4, colors: 6, twice: level % 2 === 1 };
    if (level < 45) return { length: 4, colors: 7, twice: level % 2 === 1 };
    return { length: 5, colors: 7, twice: level % 3 === 0 };
  }

  function answer(code, guess) {
    let suns = 0;
    const left = new Array(8).fill(0);
    code.forEach((c, i) => { if (guess[i] === c) suns++; else left[c]++; });
    let clouds = 0;
    guess.forEach((c, i) => { if (code[i] !== c && left[c] > 0) { left[c]--; clouds++; } });
    return [suns, clouds];
  }

  /** Every code that this level could have. */
  function allCodes({ length, colors, twice }) {
    let list = [[]];
    for (let i = 0; i < length; i++) list = list.flatMap((code) => [...Array(colors).keys()].filter((c) => twice || !code.includes(c)).map((c) => [...code, c]));
    return list;
  }

  const agrees = (code, guess, [suns, clouds]) => { const [a, b] = answer(code, guess); return a === suns && b === clouds; };
  /** Codes that fit all answers so far; `tries` is a list of { guess, answer }. */
  const possible = (shape, tries) => tries.reduce((list, t) => list.filter((code) => agrees(code, t.guess, t.answer)), allCodes(shape));

  /** The possible code that tells most: its answers split the rest into small groups. */
  function bestGuess(shape, tries) {
    if (!tries.length) return shape.twice ? [0, 0, 1, 1, 2].slice(0, shape.length) : [0, 1, 2, 3, 4].slice(0, shape.length);
    const list = possible(shape, tries);
    const step = Math.max(1, Math.ceil(list.length / 90)); // enough to choose well, also on a phone
    let best = null;
    for (let i = 0; i < list.length; i += step) {
      const groups = {};
      for (let j = 0; j < list.length; j += step) { const key = answer(list[j], list[i]).join(); groups[key] = (groups[key] || 0) + 1; }
      const size = Object.values(groups).reduce((sum, n) => sum + n * n, 0);
      if (!best || size < best.size) best = { size, guess: list[i] };
    }
    return best.guess;
  }

  /** Same level number, same code, on every device. */
  function createLevel(level) {
    const shape = shapeOf(level);
    const random = rng(level * 5281);
    for (let i = 0; i < 5; i++) random();
    for (;;) {
      const code = Array.from({ length: shape.length }, () => Math.floor(random() * shape.colors));
      if (shape.twice || new Set(code).size === code.length) return { ...shape, code };
    }
  }

  /** How many guesses the computer needs. */
  function computer(level) {
    const tries = [];
    for (;;) {
      const guess = bestGuess(level, tries);
      tries.push({ guess, answer: answer(level.code, guess) });
      if (tries[tries.length - 1].answer[0] === level.length) return tries.length;
    }
  }

  return { ROWS, shapeOf, answer, allCodes, possible, bestGuess, createLevel, computer };
});
