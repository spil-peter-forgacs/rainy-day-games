/*
 * How somebody at the card table decides. They only get what they could know: `view` is the game without the cards of
 * the others. For every move worth a try, many ways the hidden cards may lie are played to the end, and the move that
 * went best on average wins. The game brings `G`:
 *   moves(s), ideas?(s) -> moves worth a try, go(s, move) changes s, turn(s) seat to move or -1 at the end,
 *   fill(view, seat, random) -> a full game with the hidden cards dealt at random, quick(s, random) -> a simple move
 *   from what the seat to move knows, gain(s, seat) -> how good the end is for a seat.
 * `games` is how many ways are tried, `slip` how often somebody just plays anything, `bold` how much more a big win counts.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.CardMind = factory(); root.CardMindText = factory.toString(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function decide(G, view, seat, { games = 60, ms = 900, slip = 0, bold = 0, random = Math.random } = {}) {
    const all = G.moves(view);
    if (all.length === 1) return all[0];
    const list = G.ideas ? G.ideas(view) : all;
    if (list.length === 1) return list[0];
    if (random() < slip) return list[Math.floor(random() * list.length)];
    if (!games) return G.quick(view, random);
    const sum = list.map(() => 0);
    const end = Date.now() + ms;
    for (let n = 0; n < games && (n < 8 || Date.now() < end); n++) {
      const deal = G.fill(view, seat, random);
      list.forEach((move, i) => {
        const s = G.copy(deal);
        G.go(s, move);
        for (let guard = 0; G.turn(s) >= 0 && guard < 400; guard++) G.go(s, G.quick(s, random));
        const v = G.gain(s, seat);
        sum[i] += v > 0 ? v * (1 + bold) : v;
      });
    }
    let best = 0;
    sum.forEach((v, i) => { if (v > sum[best]) best = i; });
    return list[best];
  };
});
