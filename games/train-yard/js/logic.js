/*
 * Rules of Train Yard and a solver, without any drawing.
 *
 * Every track is a dead end: a list of wagons, the innermost one first. The engine comes from the
 * open end, takes some of the last wagons, as many as it is strong enough for, and pushes them onto
 * another track, where they stay in the same order. Track 0 is the platform; the train is ready when exactly the wanted
 * wagons stand there in the wanted order.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./levels.js'));
  else root.Logic = factory(root.LEVELS);
})(typeof self !== 'undefined' ? self : this, function (LEVELS) {
  'use strict';

  const LAST = LEVELS.length;
  const CARGO = ['apple', 'pumpkin', 'present', 'ball', 'gem', 'carrot', 'lantern'];

  function rng(seed) {
    let s = seed | 0;
    return () => {
      s = (s + 0x6D2B79F5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** A yard from a seed: { room: places per track, pull: most wagons at a time, start: tracks, goal: wagons for the platform }. */
  function make(seed, room, wagons, kinds, length, pull) {
    const random = rng(seed * 4177 + 3);
    const shuffle = (list) => { for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; } return list; };
    const names = shuffle(CARGO.map((_, i) => i)).slice(0, kinds);
    const all = shuffle(Array.from({ length: wagons }, (_, i) => names[i % kinds]));
    const start = room.map(() => []);
    const order = shuffle(room.map((_, i) => i));
    for (const wagon of all) { // the platform is often not empty either
      const free = order.filter((t) => start[t].length < room[t]);
      start[free[Math.floor(random() * free.length)]].push(wagon);
    }
    return { room, pull, start, goal: shuffle(all.slice()).slice(0, length) };
  }

  function createLevel(number) {
    const [seed, room, wagons, kinds, length, pull, target] = LEVELS[(number - 1) % LAST];
    const shift = Math.floor((number - 1) / LAST) % CARGO.length; // later on with other cargo
    const level = make(seed, room.split('').map(Number), wagons, kinds, length, pull);
    const other = (list) => list.map((w) => (w + shift) % CARGO.length);
    return { number, target, room: level.room, pull, start: level.start.map(other), goal: other(level.goal) };
  }

  const isDone = ({ goal }, tracks) => tracks[0].length === goal.length && goal.every((w, i) => tracks[0][i] === w);

  /** Takes the last `n` wagons of track `from` to track `to`. Returns the new tracks, or null. */
  function shunt({ room, pull }, tracks, from, to, n) {
    if (from === to || n < 1 || n > pull || tracks[from].length < n || tracks[to].length + n > room[to]) return null;
    return tracks.map((t, i) => (i === from ? t.slice(0, -n) : i === to ? t.concat(tracks[from].slice(-n)) : t));
  }

  const keyOf = (tracks) => tracks.map((t) => t.join('')).join('|');

  /** The shortest way: a list of [from, to, n], or null when it takes more than `most` yards to find out. */
  function solve(level, start, most = 260000) {
    if (isDone(level, start)) return [];
    const { room } = level;
    const seen = new Set([keyOf(start)]);
    const queue = [{ tracks: start, from: null, move: null }];
    for (let at = 0; at < queue.length && queue.length < most; at++) {
      const node = queue[at];
      for (let a = 0; a < room.length; a++) {
        for (let n = 1; n <= Math.min(level.pull, node.tracks[a].length); n++) {
          for (let b = 0; b < room.length; b++) {
            const tracks = shunt(level, node.tracks, a, b, n);
            if (!tracks) continue;
            const key = keyOf(tracks);
            if (seen.has(key)) continue;
            seen.add(key);
            const next = { tracks, from: node, move: [a, b, n] };
            if (isDone(level, tracks)) {
              const way = [];
              for (let k = next; k.from; k = k.from) way.unshift(k.move);
              return way;
            }
            queue.push(next);
          }
        }
      }
    }
    return null;
  }

  return { LAST, CARGO, make, createLevel, isDone, shunt, solve };
});
