/* The pictures things hide in. `swap` puts other things in
   some places: { number of the thing: name, or '' for nothing }. Each scene gives its drawing and a list of everything that can be found in it:
   { name, x, y, size, turn, seen }, standing on x, y; `seen` is the part that nothing else covers. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../shared/landscape.js'));
  else root.Scenes = factory(root.Scenery);
})(typeof self !== 'undefined' ? self : this, function (S) {
  'use strict';

  const { P, L, C, E, R, G, rng, range, thing, mix } = S;
  // How wide every thing is; all are about 100 high.
  const WIDE = { duck: 115, frog: 110, snail: 120, hedgehog: 122, mole: 84, cat: 110, owl: 72, mouse: 112, bird: 115, fish: 100, ladybird: 76, butterfly: 108, bee: 80, key: 106, spoon: 36, fork: 36, candle: 66, teapot: 134, cup: 86, book: 96, ball: 66, apple: 72, pear: 70, carrot: 66, mushroom: 90, acorn: 62, leaf: 70, feather: 66, clock: 78, lantern: 58, boot: 84, glove: 70, hat: 98, sock: 72, umbrella: 106, kite: 70, bell: 78, crown: 100, ring: 56, balloon: 58, cake: 94, cherry: 80, star: 82, heart: 78, gem: 70, brush: 36, scissors: 66, anchor: 94, guitar: 54, drum: 90, pumpkin: 86, present: 78, boat: 104, can: 96, pot: 58, basket: 86 };
  const wideOf = (name) => WIDE[name] || 80;
  const HIGH = { fish: 60, key: 44, hat: 48, crown: 74, snail: 80, mouse: 78, ladybird: 60 };
  const highOf = (name) => HIGH[name] || 96;
  const TINY = ['ladybird', 'ring', 'acorn', 'gem', 'key', 'leaf', 'heart', 'star', 'bee', 'cherry', 'bell', 'feather', 'spoon', 'snail', 'mushroom', 'butterfly', 'sock', 'fork', 'mouse', 'candle'];
  const BOOKS = ['#c8503c', '#2f7a8c', '#d9a441', '#6b4a8c', '#4f8f77', '#b8455f', '#e3d3ae', '#3f5f8a'];

  /** Keeps the drawing, the things in it and what lies over what. */
  function sheet(seed, w, h, swap) {
    const random = rng(seed);
    const items = [];
    const covers = []; // ellipses in the order they were drawn
    let bag = [];
    let calls = 0;
    const page = {
      random, w, h, defs: '', o: '', outside: [], // what can be seen through the window: nobody can reach that
      add(svg) { page.o += svg; },
      pick: (list) => list[Math.floor(random() * list.length)],
      next(filter = () => true) { // every thing once before one comes back
        if (!bag.some(filter)) bag = bag.concat(Object.keys(S.THINGS).map((n) => [random(), n]).sort((a, b) => a[0] - b[0]).map((e) => e[1]));
        return bag.splice(bag.findIndex(filter), 1)[0];
      },
      cover(x, y, rx, ry) { covers.push({ x, y, rx, ry }); },
      put(name, x, y, size, { turn = 0, flip = random() < 0.5, shadow = 0.25 } = {}) {
        const id = calls++;
        if (swap.has(id)) name = swap.get(id);
        if (!name) return;
        if (shadow) page.add(E(x, y + 1, wideOf(name) * size * 0.42, 5 * size, `rgba(40,30,20,${shadow})`));
        page.add(G(x, y, size, thing(name), turn, flip));
        const a = (turn * Math.PI) / 180;
        const up = (highOf(name) / 2) * size;
        const item = { id, name, x, y, size, turn, flip, cx: x + Math.sin(a) * up, cy: y - Math.cos(a) * up, order: covers.length, rx: (wideOf(name) / 2) * size, ry: up };
        covers.push({ x: item.cx, y: item.cy, rx: item.rx * 0.86, ry: item.ry * 0.86 });
        items.push(item);
      },
      finish() {
        for (const item of items) {
          let [all, open] = [0, 0];
          for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
            if (i * i + j * j > 10) continue;
            const [x, y] = [item.cx + (i / 3.6) * item.rx, item.cy + (j / 3.6) * item.ry];
            all++;
            if (x < 6 || y < 6 || x > w - 6 || y > h - 6) continue;
            if (!covers.some((c, k) => k > item.order && ((x - c.x) / c.rx) ** 2 + ((y - c.y) / c.ry) ** 2 < 1)) open++;
          }
          item.seen = open / all;
        }
        return { width: w, height: h, items, outside: page.outside, svg: S.wrap(w, h, `<defs>${page.defs}</defs>${page.o}`, ` width="${w * 2}" height="${h * 2}"`) };
      },
    };
    return page;
  }

  /* ---------- A room with shelves ---------- */

  const ROOMS = [
    { wall: ['#f3e3c3', '#e6cfa6'], stripe: '#ecd6ae', dot: '#e7b98e', heart: '#d99a6c', wood: ['#a9713f', '#c58d56', '#7d4f2b'], cloth: '#c8503c', fold: '#a23c2c', floor: ['#b9844f', '#94643a'], rug: ['#3f7f8a', '#f3e3c3', '#c8503c', '#d9a441'] },
    { wall: ['#d4e8ec', '#b4d4dc'], stripe: '#c6dfe5', dot: '#9cc4d0', heart: '#fff', wood: ['#f0ede4', '#ffffff', '#b8b3a4'], cloth: '#f0b93a', fold: '#d1962a', floor: ['#c9a274', '#a67f52'], rug: ['#d6336c', '#fff', '#5fa8c0', '#ffd034'] },
    { wall: ['#d9e6c8', '#bdd3a6'], stripe: '#cfdfba', dot: '#a5c38c', heart: '#f3f0d0', wood: ['#8a5a33', '#a9713f', '#5f3c20'], cloth: '#7a4a9a', fold: '#5e3579', floor: ['#a8764a', '#825631'], rug: ['#6b4a8c', '#f3e3c3', '#4f8f77', '#e6a817'] },
    { wall: ['#f1d3cf', '#e0b3ae'], stripe: '#eac5c0', dot: '#d79a98', heart: '#fff', wood: ['#9c6238', '#bb7f50', '#6f4424'], cloth: '#2f7a8c', fold: '#22606f', floor: ['#9d7450', '#785536'], rug: ['#8f3f55', '#fbeee0', '#2f7a8c', '#e9b949'] },
  ];

  function room(seed, tall, swap = new Map()) {
    const [w, h] = tall ? [780, 1180] : [1180, 780];
    const page = sheet(seed, w, h, swap);
    const { random: r, add } = page;
    const look = ROOMS[seed % ROOMS.length];
    const [wood, light, dark] = look.wood;
    page.defs += S.gradient('wall', [[0, look.wall[0]], [1, look.wall[1]]]);
    add(R(0, 0, w, h, 'url(#wall)'));
    for (let i = 0; i < w / 60 + 1; i++) add(R(i * 60 + 8, 0, 24, h, look.stripe));
    for (let y = 40; y < h; y += 90) for (let x = 20; x < w; x += 60) add(G(x, y + (x % 120 ? 45 : 0), 0.3, S.flowerHead(0, 0, 16, look.dot, look.heart)));

    // The window looks into a landscape.
    const mid = w / 2 - 390; // the drawing below was made for a room 780 wide
    const land = S.landscape({ seed: seed + 20, width: 330, height: 250 }).replace(/<svg[^>]*>/, '').replace('</svg>', '');
    page.outside = Object.keys(S.THINGS).filter((name) => land.includes(thing(name)));
    add(R(mid + 217, 34, 346, 266, dark, 10) + `<svg x="${mid + 225}" y="42" width="330" height="250" viewBox="0 0 330 250">${land}</svg>` + R(mid + 385, 42, 10, 250, wood) + R(mid + 225, 160, 330, 9, wood) + R(mid + 205, 292, 370, 18, wood, 5) + R(mid + 205, 304, 370, 8, dark, 4));
    add(G(mid, 0, 1, P('M195 26h110q-6 150-84 250-26 8-26-6z', look.cloth) + P('M585 26H475q6 150 84 250 26 8 26-6z', look.cloth) + L('M225 30q-2 120-20 220M262 30q-6 120-42 210M555 30q2 120 20 220M518 30q6 120 42 210', look.fold, 4) + R(180, 18, 420, 12, dark, 6) + C(178, 24, 11, dark) + C(602, 24, 11, dark)));

    // Shelves, full of things and books.
    const side = mid + 165;
    const rows = tall ? [[20, 160, 165], [595, 160, 165], [20, 330, 165], [595, 330, 165], [30, 520, 720], [30, 700, 720], [30, 880, 720]]
      : [[20, 170, side], [w - 20 - side, 170, side], [20, 330, side], [w - 20 - side, 330, side], [30, 500, w - 60]];
    const books = (x, y, n) => {
      let u = x;
      for (let i = 0; i < n; i++) {
        const [ww, hh, c] = [13 + r() * 12, 66 + r() * 32, page.pick(BOOKS)];
        const lean = i === n - 1 && r() < 0.6 ? 9 : 0;
        add(`<g transform="rotate(${lean} ${u} ${y})">${R(u, y - hh, ww, hh, c, 2)}${R(u, y - hh + 9, ww, 4, mix(c, '#ffffff', 0.45))}${R(u, y - 16, ww, 4, mix(c, '#ffffff', 0.45))}${ww > 18 ? R(u + 4, y - hh * 0.62, ww - 8, 14, mix(c, '#ffffff', 0.6), 1) : ''}</g>`);
        u += ww + 1;
      }
      return u - x + 8;
    };
    for (const [x, y, ww] of rows) {
      add(R(x, y, ww, 16, wood, 3) + R(x, y, ww, 5, light, 2) + R(x + 4, y + 16, ww - 8, 9, 'rgba(60,30,20,.18)'));
      for (const at of [x + 18, x + ww - 30]) add(P(`M${at} ${y + 16}h12v34q-10-4-12-34z`, dark));
      let u = x + 8;
      while (u < x + ww - 30) {
        if (r() < 0.2 && x + ww - u > 130) { u += books(u, y, 4 + Math.floor(r() * 4)) + 4; continue; }
        const name = page.next((n) => n !== 'book'); // one more book would drown here
        const free = x + ww - 2 - u;
        const size = Math.min(0.68 + r() * 0.42, free / wideOf(name));
        if (size < 0.42) break;
        const long = wideOf(name) * size;
        page.put(name, u + long / 2, y, size);
        if (r() < 0.3) page.put(page.next((n) => TINY.includes(n)), u + long * (0.7 + r() * 0.25), y + 3, 0.3 + r() * 0.13, { shadow: 0.2 });
        u += long + 2;
      }
    }
    // A few sit where nobody looks: on the curtain, the window sill, the wall.
    page.put('ladybird', mid + 236 + r() * 20, 130 + r() * 90, 0.3, { turn: -60, shadow: 0 });
    page.put(page.pick(['snail', 'mouse', 'frog']), mid + 300 + r() * 200, 293, 0.36, { shadow: 0 });
    page.put(page.pick(['bee', 'butterfly']), mid + 230 + r() * 320, 372 + r() * 20, 0.32, { turn: -15, shadow: 0 });

    // The floor with its rug and a chest.
    const f = tall ? 1010 : 640;
    add(R(0, f, w, h - f, look.floor[0]));
    for (let i = 0; i < 4; i++) add(R(0, f + i * 46, w, 3, look.floor[1]));
    for (let i = 0; i < w / 70; i++) add(R((i * 173) % w, f + (i % 4) * 46, 3, 46, look.floor[1]));
    add(R(0, f - 12, w, 14, dark));
    const [cx, cy, big] = [w / 2 + 10, h - 80, tall ? 330 : 430];
    add(E(cx, cy, big, 62, look.rug[0]) + E(cx, cy, big - 32, 52, look.rug[1]) + E(cx, cy, big - 68, 43, look.rug[2]) + range(26).map((i) => { const a = (i * Math.PI * 2) / 26; return C(cx + Math.cos(a) * (big - 49), cy + Math.sin(a) * 47.5, 5, look.rug[3]); }).join(''));
    const t = f - 1010;
    add(G(0, t, 1, E(110, 1078, 112, 12, 'rgba(60,30,20,.3)') + R(18, 985, 184, 92, '#8a5a33', 8) + P('M18 990q0-46 92-46t92 46z', '#a9713f') + R(18, 985, 184, 12, '#5d6b78') + R(40, 950, 14, 126, '#5d6b78', 3) + R(166, 950, 14, 126, '#5d6b78', 3) + R(97, 980, 26, 30, '#e6a817', 4) + C(110, 994, 4, '#5a3218')));
    page.put(page.next(), 112, 954 + t, 0.62);
    const many = tall ? 6 : 9;
    for (let i = 0; i < many; i++) page.put(page.next(), 250 + ((w - 300) * (i + r() * 0.5)) / many, 1062 + t + r() * 16, 0.78 + r() * 0.4);
    for (let i = 0; i < many + 1; i++) page.put(page.next(), 40 + ((w - 60) * (i + 0.1 + r() * 0.5)) / (many + 1), h - 34 + r() * 22, 0.55 + r() * 0.45);
    for (let i = 0; i < 4; i++) page.put(page.next((n) => TINY.includes(n)), 40 + r() * (w - 80), h - 50 + r() * 42, 0.3 + r() * 0.12, { turn: r() * 80 - 40 });
    return page.finish();
  }

  /* ---------- A garden ---------- */

  function garden(seed, tall, swap = new Map()) {
    const [w, h] = tall ? [780, 1180] : [1180, 780];
    const page = sheet(seed, w, h, swap);
    const { random: r, add } = page;
    const kind = ['day', 'evening', 'rain', 'day'][seed % 4];
    const sky = S.SKIES[kind];
    const tint = sky.tree || ['#4c9a4a', '#3d8743', '#6bb253'];
    const look = { ...S.SKIES.day, ...sky, tree: tint, lit: kind !== 'day' };
    page.defs += S.gradient('sky', [[0, sky.sky[0]], [0.6, sky.sky[1]], [1, sky.sky[2]]]);
    const top = h * (tall ? 0.3 : 0.34);
    add(R(0, 0, w, top + 60, 'url(#sky)'));
    for (let i = 0; i < 5; i++) add(`<g opacity=".85">${G(w * (i + r()) / 5, 40 + r() * top * 0.35, 0.8 + r() * 0.8, S.cloud(sky.cloud))}</g>`);
    for (let i = 0; i < 4; i++) page.put(page.pick(['bird', 'kite', 'balloon', 'butterfly', 'bee', 'star']), w * (0.1 + (i + r() * 0.7) * 0.22), top * (0.35 + r() * 0.35), 0.4 + r() * 0.3, { turn: r() * 30 - 15, shadow: 0 });
    add(P(`M0 ${top - 30}Q${w * 0.25} ${top - 90} ${w * 0.5} ${top - 40}T${w} ${top - 50}V${top + 90}H0z`, sky.far));
    const greens = kind === 'evening' ? ['#b7b45e', '#a3a552', '#8b9548', '#73843f'] : kind === 'rain' ? ['#8fb287', '#7ea478', '#6c966a', '#5a875c'] : ['#a9d27c', '#93c668', '#7cb657', '#67a549'];
    const flowers = ['#ff86bf', '#ffffff', '#ffd034', '#8a3fd6', '#e23b3f', '#5fa8ff'];
    const rows = tall ? 6 : 4;
    const deep = (h - top) / rows;
    for (let i = 0; i < rows; i++) {
      const y = top + i * deep;
      const near = 0.62 + (i / rows) * 0.5;
      add(P(`M0 ${y + r() * 20 - 10}C${w * 0.3} ${y - 26} ${w * 0.6} ${y + 24} ${w} ${y + r() * 20 - 10}V${h}H0z`, greens[Math.min(3, Math.floor((i * 4) / rows))]));
      if (!i) { // houses and trees at the back
        const n = tall ? 6 : 9;
        for (let k = 0; k < n; k++) { const x = (w * (k + 0.2 + r() * 0.6)) / n; add(G(x, y + 22, 0.85 + r() * 0.35, r() < 0.4 ? S.house(r, look) : S.tree(r, look))); page.cover(x, y - 30, 40, 50); }
      }
      // Things stand in a row, and plants grow in front of them.
      let x = 10 + r() * 40;
      const base = y + deep * 0.78;
      while (x < w - 30) {
        const what = r();
        if (what < 0.13) { add(G(x + 45, base - 6, near * 1.1, S.bush(r, look))); page.cover(x + 45, base - 24 * near, 44 * near, 26 * near); x += 60 * near; continue; }
        if (what < 0.19 && i) { add(G(x + 40, base - 8, near * 1.15, S.tree(r, look))); page.cover(x + 40, base - 70 * near, 34 * near, 40 * near); x += 60 * near; continue; }
        const name = page.next();
        const size = near * (0.62 + r() * 0.42);
        const long = wideOf(name) * size;
        if (x + long > w - 6) break;
        page.put(name, x + long / 2, base + r() * 18 - 9, size, { turn: r() < 0.2 ? r() * 24 - 12 : 0 });
        x += long * (0.86 + r() * 0.35);
      }
      for (let k = 0; k < (w / 780) * 5; k++) page.put(page.next((n) => TINY.includes(n)), 20 + r() * (w - 40), base + 8 + r() * 22, (0.3 + r() * 0.14) * (0.8 + near * 0.3), { turn: r() * 50 - 25 });
      for (let k = 0; k < (w / 780) * 13; k++) {
        const [fx, fy, z] = [r() * w, base + 14 + r() * 26, near * (0.9 + r() * 0.5)];
        if (r() < 0.55) { const c = page.pick(flowers); add(G(fx, fy, z, S.stalk(c, c === '#ffd034' ? '#c9722a' : '#ffd034'), 0, r() < 0.5)); page.cover(fx, fy - 28 * z, 11 * z, 11 * z); } else { add(G(fx, fy, z, S.tuft(mix(greens[3], '#1d4a2c', 0.25)))); page.cover(fx, fy - 6 * z, 7 * z, 7 * z); }
      }
    }
    if (kind === 'rain') for (let i = 0; i < 110; i++) add(`<path d="M${Math.round(r() * w * 1.05)} ${Math.round(r() * h)}l-7 28" stroke="#eef7fa" stroke-width="2.4" stroke-opacity=".5" stroke-linecap="round"/>`);
    if (kind === 'evening') add(R(0, 0, w, h, '#ff8a5c').replace('/>', ' fill-opacity=".1"/>'));
    return page.finish();
  }

  /* ---------- Everything on one blanket ---------- */

  const CLOTHS = [['#e9c9c4', '#dba9a2', '#fbeee6'], ['#cfe0ea', '#aecadb', '#f4f9fb'], ['#efe0b8', '#e2cb90', '#fbf5e3'], ['#d6dfc4', '#b9caa0', '#f4f7ea']];

  function blanket(seed, tall, swap = new Map()) {
    const [w, h] = tall ? [780, 1180] : [1180, 780];
    const page = sheet(seed, w, h, swap);
    const { random: r, add } = page;
    const [a, b, c] = CLOTHS[Math.floor(seed / 3) % CLOTHS.length];
    add(R(0, 0, w, h, c));
    for (let x = 0; x < w; x += 130) add(R(x, 0, 65, h, a).replace('/>', ' fill-opacity=".75"/>'));
    for (let y = 0; y < h; y += 130) add(R(0, y, w, 65, b).replace('/>', ' fill-opacity=".55"/>'));
    const spots = [];
    const step = 96;
    for (let y = 70; y < h + 20; y += step) for (let x = 40; x < w; x += step) spots.push([r(), x + r() * 40 - 20, y + r() * 40 - 10]);
    spots.sort((p, q) => p[0] - q[0]);
    for (const [, x, y] of spots) page.put(page.next(), Math.min(w - 34, x), Math.min(h - 10, y + 26), 0.82 + r() * 0.42, { turn: r() * 110 - 55, shadow: 0 });
    for (let i = 0; i < 26; i++) page.put(page.next((n) => TINY.includes(n)), 34 + r() * (w - 68), 60 + r() * (h - 80), 0.36 + r() * 0.16, { turn: r() * 160 - 80, shadow: 0 });
    return page.finish();
  }

  return { room, garden, blanket, WIDE };
});
