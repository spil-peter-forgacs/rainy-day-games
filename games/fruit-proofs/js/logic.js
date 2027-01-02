/*
 * The rules of Fruit Proofs: change one side of an equation step by step, each step by a law or a known fact, until
 * the other side stands there.
 *
 * An expression is a number, a name ('a'), or a list: ['+', ...] a sum and ['*', ...] a product, in which the order does
 * not matter, or ['.', ...] a row, in which it does. Products reckon their numbers by themselves, nothing else does.
 */
(function (root) {
  'use strict';

  const isSum = (e) => Array.isArray(e) && e[0] === '+';
  const isProd = (e) => Array.isArray(e) && e[0] === '*';
  const isRow = (e) => Array.isArray(e) && e[0] === '.';
  const key = (e) => (Array.isArray(e) ? `(${e[0]} ${e.slice(1).map(key).join(' ')})` : String(e));
  const terms = (e) => (isSum(e) ? e.slice(1) : [e]);
  const factors = (e) => (isProd(e) ? e.slice(1) : [e]);
  const size = (e) => (Array.isArray(e) ? e.slice(1).reduce((n, x) => n + size(x), 0) : 1);

  const degree = (e) => (typeof e === 'number' ? 0 : typeof e === 'string' ? 1 : isProd(e) ? e.slice(1).reduce((n, x) => n + degree(x), 0) : Math.max(0, ...e.slice(1).map(degree)));
  const rank = (e) => (typeof e === 'number' ? 0 : typeof e === 'string' ? 1 : 2);
  const bare = (e) => key(norm(['*', ...factors(e).filter((f) => typeof f !== 'number')]));
  /** The usual form: flat, in the usual order, without 1 · and + 0. */
  function norm(e) {
    if (!Array.isArray(e)) return e;
    const op = e[0];
    let list = [];
    for (const x of e.slice(1).map(norm)) { if (Array.isArray(x) && x[0] === op) list.push(...x.slice(1)); else list.push(x); }
    if (op === '.') return ['.', ...list];
    if (op === '*') {
      const n = list.filter((x) => typeof x === 'number').reduce((a, b) => a * b, 1);
      list = list.filter((x) => typeof x !== 'number');
      if (n === 0) return 0;
      list.sort((a, b) => rank(a) - rank(b) || (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0));
      if (n !== 1 || !list.length) list.unshift(n);
    } else {
      list = list.filter((x) => x !== 0);
      const known = new Map(list.map((x) => [x, [degree(x), Array.isArray(x) || typeof x !== 'number' ? bare(x) : '~']]));
      list.sort((a, b) => known.get(b)[0] - known.get(a)[0] || (known.get(a)[1] < known.get(b)[1] ? -1 : known.get(a)[1] > known.get(b)[1] ? 1 : 0) || number(b) - number(a) || (key(a) < key(b) ? -1 : 1));
    }
    return list.length === 1 ? list[0] : list.length ? [op, ...list] : op === '*' ? 1 : 0;
  }

  /* ---------- Reading and writing ---------- */

  /** '2(m+n)+1' -> expression. Letters are names, signs as usual; 'a b' in words of a row is made by row(). */
  function read(text) {
    const s = text.replace(/\s+/g, '').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3');
    let i = 0;
    function sum() {
      const list = [];
      let sign = 1;
      if (s[i] === '-') { sign = -1; i++; }
      for (;;) { const t = product(); list.push(sign < 0 ? ['*', -1, t] : t); if (s[i] === '+') { sign = 1; i++; } else if (s[i] === '-') { sign = -1; i++; } else break; }
      return list.length === 1 ? list[0] : ['+', ...list];
    }
    function product() {
      const list = [];
      while (i < s.length && /[0-9a-z(]/.test(s[i])) {
        let x;
        if (s[i] === '(') { i++; x = sum(); i++; } else if (/\d/.test(s[i])) { let n = ''; while (/\d/.test(s[i] || '')) n += s[i++]; x = +n; } else x = s[i++];
        let times = 1;
        if (s[i] === '^') { times = +s[i + 1]; i += 2; }
        for (let k = 0; k < times; k++) list.push(x);
      }
      return list.length === 1 ? list[0] : ['*', ...list];
    }
    return norm(sum());
  }
  /** 'aab' -> a row; '' is the empty row. */
  const row = (text) => ['.', ...text];
  /** 'aab' -> a heap of fruit. */
  const heap = (text) => norm(['+', ...text]);

  /* ---------- Steps ---------- */

  const at = (e, path) => path.reduce((x, i) => x[i], e);
  function put(e, path, x) { if (!path.length) return x; const copy = e.slice(); copy[path[0]] = put(e[path[0]], path.slice(1), x); return copy; }
  function* walk(e, path = []) { yield [e, path]; if (Array.isArray(e)) for (let i = 1; i < e.length; i++) yield* walk(e[i], path.concat(i)); }
  /** Numbers of the places in `list` (from 1) that hold all of `want`, or null. */
  function inside(list, want) {
    const free = list.map(key);
    const found = [];
    for (const w of want) { const i = free.indexOf(key(w)); if (i < 0) return null; free[i] = null; found.push(i + 1); }
    return found;
  }
  function gcd(a, b) { [a, b] = [Math.abs(a), Math.abs(b)]; while (b) [a, b] = [b, a % b]; return a; }
  /** What is left of a term without this factor, or null. */
  function without(term, f) {
    const list = factors(term).slice();
    if (typeof f === 'number') { const n = typeof list[0] === 'number' ? list[0] : 1; return n % f ? null : norm(['*', n / f, ...list.filter((x) => typeof x !== 'number')]); }
    const i = list.map(key).indexOf(key(f));
    if (i < 0) return null;
    list.splice(i, 1);
    return norm(list.length ? ['*', ...list] : 1);
  }
  const number = (t) => (typeof t === 'number' ? t : isProd(t) && typeof t[1] === 'number' ? t[1] : 1);

  /**
   * All next steps: { law, from, to, spots, next }. `spots` are the paths of the parts that change, `from` and `to`
   * what stands there before and after.
   */
  function moves(e, level) {
    const list = [];
    const seen = new Set([key(e)]);
    const add = (law, path, from, to, spots, whole) => {
      const next = norm(put(e, path, whole));
      const k = key(next);
      if (seen.has(k) || size(next) > (level.most || 18)) return;
      seen.add(k);
      list.push({ law, from: norm(from), to: norm(to), spots: spots.map((i) => (i === null ? path : path.concat(i))), next });
    };
    const laws = level.laws || '';
    for (const [x, path] of walk(e)) {
      // Known facts, in both directions
      (level.facts || []).forEach((fact, n) => {
        for (const [p, q] of [[fact[0], fact[1]], [fact[1], fact[0]]]) {
          const law = `fact${n}`;
          if (isRow(x)) {
            const [want, give] = [p.slice(1), q.slice(1)];
            for (let i = 1; i + want.length <= x.length; i++) {
              if (!want.every((w, k) => x[i + k] === w)) continue;
              const spots = want.length ? want.map((w, k) => i + k) : x.length === 1 ? [null] : [Math.max(1, i - 1)];
              add(law, path, p, q, spots, ['.', ...x.slice(1, i), ...give, ...x.slice(i + want.length)]);
            }
          } else if (isSum(p) && isSum(x)) {
            const places = inside(x.slice(1), p.slice(1));
            if (places) add(law, path, p, q, places, ['+', ...x.slice(1).filter((t, i) => !places.includes(i + 1)), q]);
          } else if (isProd(p) && isProd(x)) {
            const places = inside(x.slice(1), p.slice(1));
            if (places) add(law, path, p, q, places, ['*', ...x.slice(1).filter((t, i) => !places.includes(i + 1)), q]);
          } else if (!isRow(p) && key(p) === key(x)) add(law, path, p, q, [null], q);
        }
      });
      if (laws.includes('m') && isProd(x)) {
        x.slice(1).forEach((f, i) => {
          if (!isSum(f)) return;
          const others = x.slice(1).filter((y, k) => k !== i);
          const to = ['+', ...f.slice(1).map((t) => ['*', ...others, t])];
          add('multiply', path, x, to, [null], to);
        });
      }
      if (isSum(x)) {
        const t = x.slice(1);
        if (laws.includes('a')) {
          // All that is alike at once, and for those who want it also two by two
          const alike = new Map();
          t.forEach((y, i) => { const k = typeof y === 'number' ? '#' : bare(y); alike.set(k, (alike.get(k) || []).concat(i)); });
          for (const g of [...alike.values()].filter((l) => l.length > 1).flatMap((l) => (l.length === 2 ? [l] : [l, ...l.flatMap((a, i) => l.slice(i + 1).map((b) => [a, b]))]))) {
            const sum = g.reduce((n, i) => n + number(t[i]), 0);
            const to = ['*', sum, ...factors(t[g[0]]).filter((f) => typeof f !== 'number')];
            add('add', path, ['+', ...g.map((i) => t[i])], to, g.map((i) => i + 1), ['+', ...t.filter((y, k) => !g.includes(k)), to]);
          }
        }
        if (laws.includes('f')) {
          const pool = new Map();
          for (const y of t) for (const f of factors(y)) if (typeof f !== 'number') pool.set(key(f), f);
          for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const g = gcd(number(t[i]), number(t[j])); for (let f = 2; f <= Math.min(g, 9); f++) if (g % f === 0) pool.set(key(f), f); }
          for (const f of pool.values()) {
            const places = t.map((y, i) => (without(y, f) === null ? -1 : i)).filter((i) => i >= 0);
            // A bracket that also lies there without brackets: n(n+1) + n + 1
            if (isSum(f)) for (const i of places) {
              const loose = inside(t.map((y, k) => (k === i ? '' : y)), f.slice(1));
              if (loose) { const g = [i, ...loose.map((k) => k - 1)]; const to = ['*', f, ['+', without(t[i], f), 1]]; add('factor', path, ['+', ...g.map((k) => t[k])], to, g.map((k) => k + 1), ['+', ...t.filter((y, k) => !g.includes(k)), to]); }
            }
            if (places.length < 2) continue;
            const groups = [places];
            if (places.length > 2) for (let a = 0; a < places.length; a++) for (let b = a + 1; b < places.length; b++) groups.push([places[a], places[b]]);
            for (const g of groups) {
              const to = ['*', f, ['+', ...g.map((i) => without(t[i], f))]];
              add('factor', path, ['+', ...g.map((i) => t[i])], to, g.map((i) => i + 1), ['+', ...t.filter((y, k) => !g.includes(k)), to]);
            }
          }
        }
      }
    }
    return list;
  }

  /** The shortest proof from `from` to the goal: a list of steps, or null when none was found with `budget` lines. */
  function prove(level, from = level.start, budget = 30000) {
    const goal = key(level.goal);
    if (key(from) === goal) return [];
    const came = new Map([[key(from), null]]);
    let list = [from];
    while (list.length) {
      const more = [];
      for (const e of list) for (const m of moves(e, level)) {
        const k = key(m.next);
        if (came.has(k)) continue;
        came.set(k, { before: key(e), step: m });
        if (k === goal) { const way = []; for (let c = came.get(k); c; c = came.get(c.before)) way.unshift(c.step); return way; }
        if (came.size > budget) return null;
        more.push(m.next);
      }
      list = more;
    }
    return null;
  }

  /* ---------- Levels ---------- */

  const FRUIT = { a: 'apple', p: 'pear', c: 'cherry', k: 'pumpkin', s: 'star', r: 'carrot', m: 'mushroom' };
  const F = (start, goal, facts, say, tip) => ({ kind: 'fruit', start: heap(start), goal: heap(goal), facts: facts.map((f) => f.split('=').map(heap)), say, tip, most: 16 });
  const R = (start, goal, facts, say, tip, kind = 'turn', most = 10) => ({ kind, start: row(start), goal: row(goal), facts: facts.map((f) => f.split('=').map(row)), say, tip, most });
  const A = (start, goal, laws, say, tip, facts = []) => ({ kind: 'letters', start: read(start), goal: read(goal), laws, facts: facts.map((f) => f.split('=').map(read)), say, tip, most: 20 });
  const LEVELS = [
    F('aa', 'p', ['aa=p'], 'Two apples weigh as much as a pear.', 'Tap an apple and see what it can become'),
    F('aaaa', 'k', ['aa=p', 'pp=k'], 'Four apples weigh as much as a pumpkin. You have proved it!', 'Each line weighs the same as the one before'),
    F('k', 'aaaa', ['aa=p', 'pp=k'], 'A known fact can be read from both sides.', 'Facts work in both directions'),
    F('cccccc', 'p', ['ccc=a', 'aa=p'], 'Six cherries for a pear.'),
    F('kk', 'ppa', ['k=pc', 'a=cc'], 'Two pumpkins are two pears and an apple.'),
    A('3(a+2)', '3a+6', 'm', 'True for every number a. That is what the letter says!', 'A letter stands for any number. Tap the brackets'),
    A('2a+3a+a', '6a', 'a', 'Two and three and one of the same thing are six of it.', 'The same letters can be added'),
    A('2m+2n', '2(m+n)', 'f', 'So the sum of two even numbers is always even.', 'What is in both parts can go before the brackets'),
    A('n+n+1+n+2', '3(n+1)', 'af', 'Three numbers in a row: their sum can always be divided by 3.', 'These are three numbers in a row'),
    A('2m+1+2n+1', '2(m+n+1)', 'af', 'So the sum of two odd numbers is always even.', '2m + 1 is an odd number, whatever m is'),
    R('LR', '', ['LR='], 'Left and right again, and you look where you looked before.', 'In a row the order counts. These are turns on the spot'),
    R('LLL', 'R', ['LLLL=', 'LR='], 'Three times left is once right. Try it in your room!', 'Nothing at all can also become something'),
    R('RR', 'LL', ['LLLL=', 'RL='], 'Twice right is twice left.'),
    F('kkk', 'aaaaaaa', ['k=aac', 'ccc=a', 'ka=pp'], 'Three pumpkins, seven apples, and the pears were not needed at all.', 'Not every fact is needed'),
    A('(a+1)(a+2)', 'a²+3a+2', 'ma', 'Each in the first brackets times each in the second.', 'Multiply out one pair of brackets, then the other'),
    A('(a+b)²', 'a²+2ab+b²', 'ma', 'The most famous one of all. In a square of side a + b you can see it.', 'The little 2 means: times itself'),
    A('(a+b)(a-b)', 'a²-b²', 'ma', 'So 21 · 19 is 400 − 1. Now you can do it in your head!', 'Something minus itself is nothing'),
    A('(n+1)²-n²', '2n+1', 'ma', 'From one square number to the next it is always an odd number.'),
    A('mn', '4jk', '', 'So two even numbers multiplied can always be divided by 4.', 'What m and n are is known', ['m=2j', 'n=2k']),
    A('mn+m', '2j(n+1)', 'f', 'If m is even, then m times anything is even.', '', ['m=2j']),
    A('n(n+1)+2(n+1)', '(n+1)(n+2)', 'f', 'The step with which one proves that 1 + 2 + … + n is half of n(n + 1).', 'Brackets can be taken out like a letter'),
    A('ab+ac+db+dc', '(a+d)(b+c)', 'f', 'Four parts become two brackets.'),
    R('abab', '', ['aa=', 'bb=', 'ab=ba'], 'When the order doesn’t matter, doing both twice is doing nothing.', 'Each of these undoes itself', 'tile'),
    R('abba', '', ['aa=', 'bb='], 'Shoes and socks: undo them the other way round.', '', 'tile'),
    R('babab', 'a', ['aa=', 'bb=', 'aba=bab'], 'Two swaps that braid: a real one from the theory of groups.', '', 'tile'),
    R('ababab', '', ['aa=', 'bb=', 'aba=bab'], 'Six swaps, and all is back in its place.', '', 'tile'),
    A('(2n+1)²', '4n(n+1)+1', 'maf', 'The square of an odd number is odd, and one more than a multiple of 4. Even of 8!'),
    A('(2m+1)(2n+1)', '2(2mn+m+n)+1', 'maf', 'So odd times odd is always odd.'),
    A('n+n+1+n+2+n+3+n+4', '5(n+2)', 'af', 'Five numbers in a row: five times the one in the middle.'),
    A('n(n+2)+1', '(n+1)²', 'maf', 'Two neighbours of a number, multiplied, are one less than its square: 9 · 11 is 99.', 'One of the parts can also be written as two', ['2n=n+n']),
    A('a(b+c)-b(a+c)', 'c(a-b)', 'maf', 'What is the same on both sides goes away.'),
    A('(x+y)²', 'z+2xy', 'ma', 'Half of a proof of Pythagoras’ theorem.', 'Here x² + y² = z is known', ['x²+y²=z']),
    A('(a-b)(a²+ab+b²)', 'a³-b³', 'ma', 'Six parts, and four of them are gone.'),
    A('(a+b)³', 'a³+3a²b+3ab²+b³', 'ma', '1, 3, 3, 1: a row of Pascal’s triangle.'),
    A('(a+b)²-(a-b)²', '4ab', 'ma', 'Two squares, and only the corners are left.'),
    R('abcabc', '', ['aa=', 'bb=', 'cc=', 'ab=ba', 'bc=cb', 'ac=ca'], 'Three that don’t mind each other.', '', 'tile', 8),
  ];
  const DRAWN = LEVELS.length;
  const TARGETS = [1, 3, 3, 3, 3, 1, 1, 1, 3, 2, 1, 2, 3, 4, 3, 4, 4, 4, 2, 2, 1, 3, 3, 2, 3, 4, 5, 3, 3, 4, 4, 5, 6, 9, 9, 6];

  function rng(seed) {
    let a = (seed * 2654435761) >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Fruit with secret weights: all facts are true on a pair of scales. */
  function market(seed, want) {
    const random = rng(seed);
    const names = ['a', 'p', 'c', 'k', 'r', 'm'].sort(() => random() - 0.5).slice(0, 3 + Math.floor(random() * 2));
    const weight = Object.fromEntries(names.map((n, i) => [n, i ? 2 + Math.floor(random() * 5) : 1]));
    const pack = (w, most) => { const list = []; while (w > 0 && list.length < most) { const fit = names.filter((n) => weight[n] <= w); const n = fit[Math.floor(random() * fit.length)]; list.push(n); w -= weight[n]; } return w ? null : list.sort().join(''); };
    const facts = [];
    for (let n = 0; n < 60 && facts.length < names.length; n++) {
      const w = 2 + Math.floor(random() * 7);
      const [l, r] = [pack(w, 4), pack(w, 4)];
      if (!l || !r || [...l].some((c) => r.includes(c)) || l.length + r.length < 3 || facts.some((f) => f === `${l}=${r}` || f === `${r}=${l}`)) continue;
      facts.push(`${l}=${r}`);
    }
    const start = pack(5 + Math.floor(random() * 7), 6);
    if (!start || facts.length < 2) return null;
    const level = F(start, start, facts, 'All of it is true on a pair of scales.');
    level.most = 11;
    // Goes as far as it is wanted, and takes the last line found there.
    let list = [level.start];
    const seen = new Set([key(level.start)]);
    for (let d = 0; d < want; d++) {
      const more = [];
      for (const e of list) for (const m of moves(e, level)) { const k = key(m.next); if (!seen.has(k)) { seen.add(k); more.push(m.next); } }
      if (!more.length || seen.size > 4000) return null;
      list = more;
    }
    const goals = list.filter((e) => terms(e).length <= 6);
    if (!goals.length) return null;
    level.goal = goals[Math.floor(random() * goals.length)];
    level.target = want;
    return level;
  }
  const cache = new Map();
  function createLevel(number) {
    if (cache.has(number)) return cache.get(number);
    let level = null;
    if (number <= DRAWN) level = { ...LEVELS[number - 1], target: TARGETS[number - 1] };
    else for (let seed = number * 7001; !level; seed++) level = market(seed, 4 + Math.min(4, Math.floor((number - DRAWN) / 8)) + (number % 2));
    level.level = number;
    cache.set(number, level);
    return level;
  }

  const api = { DRAWN, TARGETS, FRUIT, isSum, isProd, isRow, key, norm, read, row, heap, terms, factors, size, moves, prove, createLevel, at };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.Logic = api;
})(typeof self !== 'undefined' ? self : this);
