/* Rules of Drip Drop: a melody that grows by one drop every round. Also runs in Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const MODES = [{ name: 'Four pots', pots: 4 }, { name: 'Six pots', pots: 6 }, { name: 'Nine pots', pots: 9 }];
  // Notes of a five-tone scale, so every melody sounds friendly.
  const NOTES = [262, 294, 330, 392, 440, 523, 587, 659, 784];

  const newGame = () => ({ melody: [], at: 0, second: true, over: false });

  /** Adds a drop. The same pot comes three times in a row at most. */
  function grow(game, pots, random = Math.random) {
    const { melody } = game;
    let next;
    do next = Math.floor(random() * pots); while (melody.length > 1 && next === melody[melody.length - 1] && next === melody[melody.length - 2]);
    return { ...game, melody: melody.concat(next), at: 0 };
  }

  /** A tap on a pot. Returns [game, what happened]: 'right', 'round', 'again' or 'over'. */
  function tap(game, pot) {
    if (game.melody[game.at] === pot) {
      const at = game.at + 1;
      return [{ ...game, at }, at === game.melody.length ? 'round' : 'right'];
    }
    if (game.second) return [{ ...game, at: 0, second: false }, 'again'];
    return [{ ...game, over: true }, 'over'];
  }

  /** Complete rounds played. */
  const score = (game) => Math.max(0, game.melody.length - 1);
  /** Seconds between two drops; longer melodies go faster. */
  const beat = (length) => Math.max(0.34, 0.72 - length * 0.022);

  return { MODES, NOTES, newGame, grow, tap, score, beat };
});
