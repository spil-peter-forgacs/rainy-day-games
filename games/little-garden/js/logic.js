/*
 * Rules of Little Garden, without any drawing. Days are numbers, one more each midnight. A plant that got water grows by a
 * day until the next morning; half of that can be seen at once. Nothing ever withers, it only waits. Finished games
 * elsewhere bring seeds, and what is in bloom brings visitors.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BEDS = 20;
  const OPEN = 8; // beds that are dug at the start
  const BED = 3; // seeds for a new one
  // cost in seeds, days to bloom, and how many finds in the album it takes before one gets the seeds
  const PLANTS = {
    daisy: { name: 'Daisy', cost: 1, days: 1, after: 0 }, mushroom: { name: 'Toadstool', cost: 2, days: 1, after: 0 }, tulip: { name: 'Tulip', cost: 2, days: 2, after: 0 },
    carrot: { name: 'Carrots', cost: 2, days: 2, after: 1 }, sunflower: { name: 'Sunflower', cost: 3, days: 3, after: 2 }, lavender: { name: 'Lavender', cost: 3, days: 3, after: 4 },
    strawberry: { name: 'Strawberries', cost: 3, days: 3, after: 6 }, rose: { name: 'Rose', cost: 4, days: 4, after: 8 }, pumpkin: { name: 'Pumpkin', cost: 5, days: 5, after: 10 },
    cactus: { name: 'Cactus', cost: 5, days: 6, after: 12 }, apple: { name: 'Apple tree', cost: 8, days: 7, after: 14 }, rainbow: { name: 'Rainbow flower', cost: 12, days: 7, after: 17 },
  };
  const KINDS = Object.keys(PLANTS);
  // who comes, and what they want to see in bloom
  const VISITORS = {
    butterfly: { name: 'Butterfly', wants: 'any flower', when: (n) => n.flowers >= 1 }, ladybird: { name: 'Ladybird', wants: 'three things in bloom', when: (n) => n.all >= 3 },
    bee: { name: 'Bee', wants: 'lavender or two sunflowers', when: (n) => n.lavender >= 1 || n.sunflower >= 2 }, snail: { name: 'Snail', wants: 'strawberries or two beds of carrots', when: (n) => n.strawberry >= 1 || n.carrot >= 2 },
    mouse: { name: 'Mouse', wants: 'strawberries and a toadstool', when: (n) => n.strawberry >= 1 && n.mushroom >= 1 }, bird: { name: 'Bluebird', wants: 'two sunflowers', when: (n) => n.sunflower >= 2 },
    duck: { name: 'Duck', wants: 'a rainy day and four things in bloom', when: (n, rain) => rain && n.all >= 4 }, hedgehog: { name: 'Hedgehog', wants: 'a pumpkin or three toadstools', when: (n) => n.pumpkin >= 1 || n.mushroom >= 3 },
    frog: { name: 'Frog', wants: 'six kinds in bloom', when: (n) => n.kinds >= 6 }, mole: { name: 'Mole', wants: 'carrots and a cactus', when: (n) => n.carrot >= 1 && n.cactus >= 1 },
    owl: { name: 'Owl', wants: 'an apple tree', when: (n) => n.apple >= 1 }, cat: { name: 'Cat', wants: 'a rose and nine kinds in bloom', when: (n) => n.rose >= 1 && n.kinds >= 9 },
  };
  const ANIMALS = Object.keys(VISITORS);
  const FLOWERS = ['daisy', 'tulip', 'sunflower', 'lavender', 'rose', 'cactus', 'rainbow'];

  const chance = (day, salt) => { let t = Math.imul(day * 7919 + salt * 104729 + 13, 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rains = (day) => chance(day, 1) < 0.27;

  function newGarden(day, gift = 0) {
    const s = { day, since: day, seeds: 6 + Math.min(20, gift), beds: Array.from({ length: BEDS }, (_, i) => (i < OPEN ? { dug: true } : { dug: false })), album: {}, visitors: [], news: [] };
    s.beds[5] = { dug: true, kind: 'daisy', grown: 1, wet: -1 }; // one flower is there already
    s.album.daisy = 1;
    visit(s);
    return s;
  }
  const isReady = (bed) => !!bed.kind && bed.grown >= PLANTS[bed.kind].days;
  /** From 0 (just sown) to 1 (in bloom); water can be seen at once. */
  const stage = (bed, day) => Math.min(1, (bed.grown + (bed.wet === day && !isReady(bed) ? 0.5 : 0)) / PLANTS[bed.kind].days);
  const found = (s) => Object.keys(s.album).length;
  const count = (s) => { const n = Object.fromEntries(KINDS.map((k) => [k, 0])); for (const b of s.beds) if (isReady(b)) n[b.kind]++; n.all = KINDS.reduce((a, k) => a + n[k], 0); n.flowers = FLOWERS.reduce((a, k) => a + n[k], 0); n.kinds = KINDS.filter((k) => n[k]).length; return n; };

  function grow(bed) {
    if (!bed.kind || isReady(bed)) return false;
    bed.grown += 1;
    return isReady(bed);
  }
  /** Who is there today. Everybody who likes what he sees comes on two of three days. */
  function visit(s) {
    const n = count(s);
    const rain = rains(s.day);
    s.visitors = ANIMALS.filter((a, i) => VISITORS[a].when(n, rain) && (!s.album[a] || chance(s.day, 20 + i) < 0.66)).slice(0, 5);
    const fresh = s.visitors.filter((a) => !s.album[a]);
    for (const a of s.visitors) s.album[a] = (s.album[a] || 0) + 1;
    return fresh;
  }
  /** Morning of another day. Gives what is new: { days, bloomed: [kinds], fresh: [names], rain }. */
  function wake(s, day) {
    const news = { days: Math.max(0, day - s.day), bloomed: [], fresh: [], rain: false };
    if (day <= s.day) return news;
    for (let d = s.day; d < day; d++) for (const b of s.beds) if (b.kind && (b.wet === d || rains(d)) && grow(b)) { news.bloomed.push(b.kind); if (!s.album[b.kind]) { news.fresh.push(b.kind); s.album[b.kind] = 1; } else s.album[b.kind]++; }
    s.day = day;
    s.seeds += 2; // a small gift for coming back
    news.rain = rains(day);
    news.fresh.push(...visit(s));
    return news;
  }

  const has = (s, kind) => found(s) >= PLANTS[kind].after;
  function sow(s, i, kind) {
    const bed = s.beds[i];
    if (!bed.dug || bed.kind || !has(s, kind) || s.seeds < PLANTS[kind].cost) return false;
    s.seeds -= PLANTS[kind].cost;
    s.beds[i] = { dug: true, kind, grown: 0, wet: rains(s.day) ? s.day : -1 };
    return true;
  }
  function water(s, i) {
    const bed = s.beds[i];
    if (!bed.kind || isReady(bed) || bed.wet === s.day) return false;
    bed.wet = s.day;
    return true;
  }
  function dig(s, i) {
    if (s.beds[i].dug || s.seeds < BED) return false;
    s.seeds -= BED;
    s.beds[i] = { dug: true };
    return true;
  }
  /** Picking gives the seeds back and one or two more. */
  const worth = (kind) => PLANTS[kind].cost + (PLANTS[kind].days > 3 ? 2 : 1);
  function pick(s, i) {
    const bed = s.beds[i];
    if (!bed.kind) return 0;
    const n = isReady(bed) ? worth(bed.kind) : Math.floor(PLANTS[bed.kind].cost / 2);
    s.seeds += n;
    s.beds[i] = { dug: true };
    return n;
  }
  const ALL = KINDS.length + ANIMALS.length;
  return { BEDS, OPEN, BED, PLANTS, KINDS, VISITORS, ANIMALS, ALL, rains, newGarden, isReady, stage, found, count, visit, wake, has, sow, water, dig, worth, pick };
});
