/*
 * Rules of Little Garden, without any drawing. Time is counted in minutes. A plant that got water grows; bigger ones are
 * thirsty again when they are half grown. Nothing ever withers, it only waits. Twelve animals would like to move in, one
 * after the other: each one wishes to see certain plants in bloom, and brings seeds and a new kind of plant along.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Logic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const BEDS = 20;
  const OPEN = 6; // beds that are dug at the start
  const BED = 4; // seeds for a new one
  const GIFT = { seeds: 3, minutes: 10 }; // what a game finished elsewhere brings
  const SHOWER = 6; // minutes the weather stays the same
  // cost in seeds, seeds one gets for picking it, minutes to bloom
  const PLANTS = {
    daisy: { name: 'Daisy', many: 'daisies', cost: 1, gives: 2, minutes: 0.5 }, tulip: { name: 'Tulip', many: 'tulips', cost: 2, gives: 4, minutes: 1 },
    carrot: { name: 'Carrots', many: 'carrots', cost: 2, gives: 5, minutes: 2 }, mushroom: { name: 'Toadstool', many: 'toadstools', cost: 3, gives: 7, minutes: 3 },
    sunflower: { name: 'Sunflower', many: 'sunflowers', cost: 4, gives: 10, minutes: 5 }, lavender: { name: 'Lavender', many: 'lavender', cost: 5, gives: 12, minutes: 7 },
    strawberry: { name: 'Strawberries', many: 'strawberries', cost: 6, gives: 15, minutes: 10 }, pumpkin: { name: 'Pumpkin', many: 'pumpkins', cost: 8, gives: 20, minutes: 15 },
    rose: { name: 'Rose', many: 'roses', cost: 10, gives: 24, minutes: 20 }, cactus: { name: 'Cactus', many: 'cactuses', cost: 12, gives: 29, minutes: 30 },
    apple: { name: 'Apple tree', many: 'apple trees', cost: 16, gives: 38, minutes: 45 }, rainbow: { name: 'Rainbow flower', many: 'rainbow flowers', cost: 25, gives: 60, minutes: 60 },
  };
  const KINDS = Object.keys(PLANTS);
  // The animals in their order: what they wish to see in bloom at the same time, and what they bring.
  const WISHES = [
    { animal: 'butterfly', name: 'Butterfly', wants: { daisy: 3 }, seeds: 4, brings: 'tulip' },
    { animal: 'ladybird', name: 'Ladybird', wants: { tulip: 2, daisy: 1 }, seeds: 5, brings: 'carrot' },
    { animal: 'mouse', name: 'Mouse', wants: { carrot: 3 }, seeds: 6, brings: 'mushroom' },
    { animal: 'hedgehog', name: 'Hedgehog', wants: { mushroom: 3, tulip: 1 }, seeds: 8, brings: 'sunflower' },
    { animal: 'bird', name: 'Bluebird', wants: { sunflower: 3, carrot: 1 }, seeds: 10, brings: 'lavender' },
    { animal: 'bee', name: 'Bee', wants: { lavender: 3, sunflower: 1 }, seeds: 12, brings: 'strawberry' },
    { animal: 'snail', name: 'Snail', wants: { strawberry: 3, mushroom: 2 }, seeds: 14, brings: 'pumpkin' },
    { animal: 'mole', name: 'Mole', wants: { pumpkin: 3, carrot: 2 }, seeds: 16, brings: 'rose' },
    { animal: 'cat', name: 'Cat', wants: { rose: 3, lavender: 2 }, seeds: 20, brings: 'cactus' },
    { animal: 'frog', name: 'Frog', wants: { cactus: 2, strawberry: 2, mushroom: 1 }, seeds: 24, brings: 'apple' },
    { animal: 'owl', name: 'Owl', wants: { apple: 2, pumpkin: 1, rose: 1 }, seeds: 30, brings: 'rainbow' },
    { animal: 'duck', name: 'Duck', wants: { rainbow: 1, apple: 1, sunflower: 1, daisy: 1 }, seeds: 40, brings: '' },
  ];

  const chance = (n) => { let t = Math.imul(n * 7919 + 104742, 0x6D2B79F5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rains = (now) => chance(Math.floor(now / SHOWER)) < 0.16;

  const empty = () => ({ dug: true });
  const newGarden = (now) => ({ v: 2, now, since: now, seeds: 4, step: 0, beds: Array.from({ length: BEDS }, (_, i) => (i < OPEN ? empty() : { dug: false })) });
  /** Gardens from the time when plants needed whole days: beds and seeds stay. */
  function fromDays(old, now) {
    const days = { daisy: 1, mushroom: 1, tulip: 2, carrot: 2, sunflower: 3, lavender: 3, strawberry: 3, rose: 4, pumpkin: 5, cactus: 6, apple: 7, rainbow: 7 };
    const s = newGarden(now);
    s.seeds = Math.max(4, old.seeds || 0);
    s.beds = old.beds.map((b) => (b.kind ? { dug: true, kind: b.kind, grown: Math.min(1, b.grown / days[b.kind]) * PLANTS[b.kind].minutes, water: 2 } : { dug: !!b.dug }));
    return s;
  }

  const isReady = (bed) => !!bed.kind && bed.grown >= PLANTS[bed.kind].minutes;
  const drinks = (kind) => (PLANTS[kind].minutes >= 5 ? 2 : 1); // how often it wants water
  const limit = (bed) => (PLANTS[bed.kind].minutes * bed.water) / drinks(bed.kind);
  const isThirsty = (bed) => !!bed.kind && !isReady(bed) && bed.grown >= limit(bed);
  /** From 0 (just sown) to 1 (in bloom). */
  const stage = (bed) => Math.min(1, bed.grown / PLANTS[bed.kind].minutes);
  /** Minutes until it blooms, if it gets its water. */
  const rest = (bed) => Math.max(0, PLANTS[bed.kind].minutes - bed.grown);

  function grow(s, minutes, bloomed) {
    for (const b of s.beds) { if (!b.kind || isReady(b)) continue; b.grown = Math.min(limit(b), b.grown + minutes); if (isReady(b)) bloomed.push(b.kind); }
  }
  /** Lets the time pass until `now`; showers on the way give water. Returns the kinds that came into bloom. */
  function pass(s, now) {
    const bloomed = [];
    if (now - s.now > 600) { const skip = now - 600; grow(s, skip - s.now, bloomed); s.now = skip; } // ten hours of weather are enough
    while (s.now < now) {
      const next = Math.min(now, (Math.floor(s.now / SHOWER) + 1) * SHOWER);
      if (rains(s.now)) for (const b of s.beds) if (isThirsty(b)) b.water++;
      grow(s, next - s.now, bloomed);
      s.now = next;
    }
    if (!s.seeds && !s.beds.some((b) => b.kind)) s.seeds = 2; // the wind brings some
    return bloomed;
  }
  /** Games finished elsewhere: seeds, and all that has water grows a good deal. */
  function gift(s, games) { const bloomed = []; s.seeds += games * GIFT.seeds; grow(s, games * GIFT.minutes, bloomed); return bloomed; }

  const count = (s) => { const n = Object.fromEntries(KINDS.map((k) => [k, 0])); for (const b of s.beds) if (isReady(b)) n[b.kind]++; return n; };
  const sown = (s, kind) => s.beds.filter((b) => b.kind === kind).length;
  const wish = (s) => WISHES[s.step] || null;
  /** [[kind, how many are in bloom, how many are wanted]] for the animal that waits. */
  function progress(s) { const w = wish(s); if (!w) return []; const n = count(s); return Object.entries(w.wants).map(([k, m]) => [k, Math.min(m, n[k]), m]); }
  const fulfilled = (s) => !!wish(s) && progress(s).every(([, has, wants]) => has >= wants);
  function moveIn(s) { if (!fulfilled(s)) return null; const w = wish(s); s.step++; s.seeds += w.seeds; return w; }

  const has = (s, kind) => kind === 'daisy' || WISHES.slice(0, s.step).some((w) => w.brings === kind);
  function sow(s, i, kind) {
    if (!s.beds[i].dug || s.beds[i].kind || !has(s, kind) || s.seeds < PLANTS[kind].cost) return false;
    s.seeds -= PLANTS[kind].cost;
    s.beds[i] = { dug: true, kind, grown: 0, water: rains(s.now) ? 1 : 0 };
    return true;
  }
  function water(s, i) { if (!isThirsty(s.beds[i])) return false; s.beds[i].water++; return true; }
  function dig(s, i) { if (s.beds[i].dug || s.seeds < BED) return false; s.seeds -= BED; s.beds[i] = empty(); return true; }
  const worth = (bed) => (isReady(bed) ? PLANTS[bed.kind].gives : PLANTS[bed.kind].cost);
  function pick(s, i) { const bed = s.beds[i]; if (!bed.kind) return 0; const n = worth(bed); s.seeds += n; s.beds[i] = empty(); return n; }
  /** Beds in bloom that the waiting animal doesn't need. */
  function spare(s) {
    const need = { ...(wish(s) ? wish(s).wants : {}) };
    const out = [];
    s.beds.forEach((b, i) => { if (!isReady(b)) return; if (need[b.kind] > 0) need[b.kind]--; else out.push(i); });
    return out;
  }

  /** What to do next: { act: 'invite' | 'water' | 'sow' | 'pick' | 'dig' | 'wait' | 'free', kind, n, minutes }. */
  function advise(s) {
    if (!wish(s)) return { act: 'free' };
    if (fulfilled(s)) return { act: 'invite' };
    const dry = s.beds.filter(isThirsty).length;
    if (dry) return { act: 'water', n: dry };
    const missing = Object.entries(wish(s).wants).map(([kind, m]) => [kind, m - sown(s, kind)]).filter(([, n]) => n > 0);
    const spares = spare(s).length;
    const free = s.beds.some((b) => b.dug && !b.kind);
    const growing = s.beds.filter((b) => b.kind && !isReady(b));
    if (missing.length) {
      const [kind, n] = missing[0];
      if (free && s.seeds >= PLANTS[kind].cost) return { act: 'sow', kind, n };
      if (spares) return { act: 'pick', n: spares };
      if (!free && s.seeds >= BED && s.beds.some((b) => !b.dug)) return { act: 'dig' };
      if (free) { const other = KINDS.filter((k) => has(s, k) && PLANTS[k].cost <= s.seeds && PLANTS[k].minutes <= 5).pop(); if (other) return { act: 'sow', kind: other, n: 1, save: true }; }
    }
    return { act: 'wait', minutes: growing.length ? Math.min(...growing.map(rest)) : 0, kind: growing.length ? growing.reduce((a, b) => (rest(a) <= rest(b) ? a : b)).kind : '' };
  }
  return { BEDS, OPEN, BED, GIFT, PLANTS, KINDS, WISHES, rains, newGarden, fromDays, isReady, isThirsty, stage, rest, pass, gift, count, wish, progress, fulfilled, moveIn, has, sow, water, dig, worth, pick, spare, advise };
});
