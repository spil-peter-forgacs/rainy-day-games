/* Which picture a level has and what has to be found in it. A picture exists upright and lying;
   only things that can be seen well in both are asked for, so the phone can be turned at any time. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./scenes.js'), require('../../../shared/scenery.js'));
  else root.Logic = factory(root.Scenes, root.Scenery);
})(typeof self !== 'undefined' ? self : this, function (Scenes, Scenery) {
  'use strict';

  const NAMES = { can: 'watering can', pot: 'flower pot', cherry: 'cherries' };
  const nameOf = (thing) => NAMES[thing] || thing;
  const KINDS = ['room', 'garden', 'blanket'];
  const TITLES = { room: 'Room', garden: 'Garden', blanket: 'Blanket' };
  const SEEN = 0.62; // at least this much of a wanted thing is free

  /** Leaves only one of everything that is wanted; the others become something else of about the same width. */
  function once(view, wanted, draw) {
    const others = Object.keys(Scenes.WIDE).filter((name) => !wanted.includes(name));
    const extra = view.items.filter((item) => wanted.includes(item.name) && item !== find(view, item.name));
    if (!extra.length) return view;
    for (let tries = 0; tries < 9; tries++) { // a new neighbour could hide something, then others are tried, at last nothing
      const swap = new Map(extra.map(({ id, name }) => {
        const like = others.slice().sort((a, b) => Math.abs(Scenes.WIDE[a] - Scenes.WIDE[name]) - Math.abs(Scenes.WIDE[b] - Scenes.WIDE[name]));
        return [id, tries < 8 ? like[(id + tries) % 7] : ''];
      }));
      const next = draw(swap);
      if (wanted.every((name) => find(next, name).seen >= SEEN)) return next;
    }
    return view;
  }

  function createLevel(number) {
    const kind = KINDS[(number - 1) % 3];
    const seed = number * 17 + 5;
    const mode = number > 7 && number % 4 === 0 ? 'words' : number > 5 && number % 4 === 2 ? 'shadows' : 'pictures';
    const views = [Scenes[kind](seed, true), Scenes[kind](seed, false)];
    const random = Scenery.rng(seed * 3 + 1);
    const good = views.map(({ items }) => {
      const best = new Map(); // of the ones that can be seen, how big is the biggest
      for (const item of items) if (item.seen >= SEEN) best.set(item.name, Math.max(best.get(item.name) || 0, item.size));
      return best;
    });
    const count = Math.min(12, 5 + Math.floor(number / 4));
    // Small things are harder to find: later levels ask for more of them.
    const small = Math.min(1, number / 40);
    const wanted = [...good[0].keys()].filter((name) => good[1].has(name) && !views.some((view) => view.outside.includes(name)))
      .map((name) => [good[0].get(name) * (0.4 + small) + random() * (1.3 - small * 0.6), name])
      .sort((a, b) => a[0] - b[0]).slice(0, count).map((e) => e[1]);
    return { number, kind, title: TITLES[kind], mode, views: views.map((view, i) => once(view, wanted, (swap) => Scenes[kind](seed, !i, swap))), wanted };
  }

  /** What lies under a finger: the nearest wanted thing within reach. */
  function at(view, wanted, x, y, reach = 0) {
    let best = null;
    let near = Infinity;
    for (const item of view.items) {
      if (!wanted.includes(item.name) || item.seen < 0.15) continue;
      const away = Math.hypot((x - item.cx) / Math.max(item.rx, 22 + reach), (y - item.cy) / Math.max(item.ry, 22 + reach));
      if (away < 1.12 && away < near) { near = away; best = item; }
    }
    return best;
  }

  /** The thing of this name that can be seen best. */
  const find = (view, name) => view.items.filter((item) => item.name === name).sort((a, b) => (b.seen >= SEEN) - (a.seen >= SEEN) || b.size - a.size)[0];

  return { createLevel, at, find, nameOf, SEEN };
});
