/* Builds a hole out of 3D shapes and shows it from behind the ball or from above. The lawn's y is z here. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, create } = root.Solid;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const ROUND = 7; // garden round the course
  const PX = 44; // size of the painted lawn: so many points a metre
  const ANGLE = 0.95;

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: true });
    if (!solid) return null;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let level = null;
    let still = []; // what never moves: { mesh, ... }
    let trail = [];
    let rings = [];
    let eye = null; // [x, y, z] of the camera, and what it looks at
    let to = null;
    let above = false;
    let glass = []; // how solid each mill looks now
    const high = (x, y) => L.height(level, x, y);

    /** The ground goes on outside the course, but gets flat there. */
    function ground(x, y) {
      const d = Math.max(0, -x, x - level.w, -y, y - level.h) / (ROUND - 0.5);
      const k = Math.min(1, d);
      return high(x, y) * (1 - k * k * (3 - 2 * k));
    }

    /* ---------- Things that are the same on every hole ---------- */

    const ball = solid.mesh(new Shape().ball(0, 0, 0, 1, { n: 24 }));
    const flat = solid.mesh((() => { const s = new Shape(); for (let i = 0; i < 28; i++) { const [a, b] = [i, i + 1].map((k) => (k / 28) * TURN); s.tri([0, 0, 0], [Math.cos(b), 0, Math.sin(b)], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0]); } return s; })());
    const ring = solid.mesh((() => { const s = new Shape(); for (let i = 0; i < 32; i++) { const [a, b] = [i, i + 1].map((k) => (k / 32) * TURN); const p = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; s.quad(p(a, 1), p(a, 0.8), p(b, 0.8), p(b, 1)); } return s; })());
    const pole = solid.mesh(new Shape().ink('#ffffff').pillar(0, 0, 0, 0.035, 0.035, 1.9, 8).ink('#ffd034').ball(0, 1.92, 0, 0.07, { n: 8 }));
    const flag = solid.mesh((() => { const s = new Shape().ink('#d6336c'); for (let i = 0; i < 6; i++) { const [a, b] = [i, i + 1].map((k) => k / 6); const p = (k, side) => [k * 0.95, side * 0.3 * (1 - k * 0.75), Math.sin(k * 5) * 0.06]; s.quad(p(a, -1), p(b, -1), p(b, 1), p(a, 1)); } return s; })());
    const sails = [3, 4].map((n) => {
      const s = new Shape();
      for (let i = 0; i < n; i++) {
        s.ink('#8a5a33').at(0, 0, 0, { rz: (i / n) * TURN }).box(0, -1.98, 0, 0.09, 1.98, 0.07);
        s.ink('#fff6e2').box(0.2, -1.95, 0, 0.32, 1.45, 0.04);
        s.ink('#e2504a').box(0.2, -1.95, 0.004, 0.36, 0.1, 0.05).box(0.2, -1.25, 0.004, 0.36, 0.1, 0.05).box(0.2, -0.6, 0.004, 0.36, 0.1, 0.05);
      }
      return solid.mesh(s.at().ink('#ffd034').ball(0, 0, 0.05, 0.17, { n: 12 }));
    });
    const mill = solid.mesh((() => {
      const s = new Shape().ink('#f3e6cb');
      for (const k of [-1, 1]) s.box(k * 0.88, -0.3, 0, 0.64, 1.35, 1.1);
      s.box(0, 1.05, 0, 2.4, 0.25, 1.1).ink('#b9793f').box(0, 1.28, 0, 2.56, 0.12, 1.26);
      s.ink('#fbf1dc').pillar(0, 1.4, 0, 0.92, 0.62, 1.5, 8).ink('#c8413c').pillar(0, 2.9, 0, 0.82, 0, 0.75, 8);
      s.ink('#5c89b0').box(0, 1.75, 0.8, 0.3, 0.4, 0.1).ink('#6b4327').box(0, 2.2, 0.66, 0.12, 0.12, 0.5);
      for (const k of [-1, 1]) s.ink('#6b4327').box(k * 0.6, -0.3, 0.02, 0.1, 1.36, 1.14);
      return s.box(0, 0.98, 0.02, 1.3, 0.1, 1.14);
    })());
    const mushroom = solid.mesh((() => {
      const s = new Shape().ink('#f6ead2').pillar(0, -0.2, 0, 0.55, 0.42, 0.75, 14).ink('#e2433f').ball(0, 0.42, 0, 1.06, { tall: 0.75, to: 0.5, n: 22 }).ink('#fbdcc4').pillar(0, 0.36, 0, 0.5, 1.06, 0.06, 22);
      s.ink('#ffffff');
      for (const [a, b, r] of [[0, 0.02, 0.2], [0.3, 0.55, 0.15], [1.5, 0.62, 0.17], [2.8, 0.55, 0.14], [4, 0.62, 0.17], [5.2, 0.58, 0.14]]) s.ball(Math.cos(a) * Math.sin(b * 1.6) * 1.02, 0.42 + Math.cos(b * 1.6) * 0.765, Math.sin(a) * Math.sin(b * 1.6) * 1.02, r, { tall: 0.45, n: 9 });
      return s;
    })());
    const duck = solid.mesh((() => {
      const s = new Shape().ink('#ffd034').ball(0, 0.16, 0, 0.42, { tall: 0.62, n: 14 }).ball(-0.32, 0.3, 0, 0.17, { n: 8 }).ball(0.3, 0.55, 0, 0.24, { n: 14 });
      return s.ink('#f07f23').ball(0.54, 0.52, 0, 0.1, { tall: 0.5, n: 8 }).ink('#12323b').ball(0.42, 0.63, 0.16, 0.04, { n: 6 }).ball(0.42, 0.63, -0.16, 0.04, { n: 6 });
    })());
    const barrier = solid.mesh((() => { const s = new Shape(); for (let i = 0; i < 6; i++) s.ink(i % 2 ? '#ffffff' : '#e23b3f').box((i + 0.5) / 6, 0.05, 0, 1 / 6, 0.4, 0.2); return s; })());

    /* ---------- One hole ---------- */

    function paintLawn(random) {
      const c = document.createElement('canvas');
      const [w, h] = [level.w + ROUND * 2, level.h + ROUND * 2];
      c.width = Math.round(w * PX);
      c.height = Math.round(h * PX);
      const g = c.getContext('2d');
      g.scale(PX, PX);
      g.translate(ROUND, ROUND);
      g.fillStyle = '#6aa757';
      g.fillRect(-ROUND, -ROUND, w, h);
      const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };
      const shape = (points) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
      const zone = ([x, y, rx, ry, square], more = 0) => { g.beginPath(); if (square) g.roundRect(x - rx - more, y - ry - more, 2 * (rx + more), 2 * (ry + more), 0.35); else g.ellipse(x, y, rx + more, ry + more, 0, 0, TURN); };
      for (let i = 0; i < 900; i++) {
        const [x, y] = [random() * w - ROUND, random() * h - ROUND];
        const edge = Math.min(x + ROUND, y + ROUND, w - ROUND - x, h - ROUND - y);
        if (edge < 1) continue;
        if (random() < 0.3) { const k = ['#ff86bf', '#ffffff', '#ffd034', '#b88af0'][Math.floor(random() * 4)]; for (let a = 0; a < 5; a++) disc(x + Math.cos(a * 1.257) * 0.09, y + Math.sin(a * 1.257) * 0.09, 0.07, k); disc(x, y, 0.05, '#f0a020'); } else disc(x, y, 0.1 + random() * 0.25, ['#74b060', '#619c50', '#7cb868'][i % 3]);
      }
      g.save();
      shape(level.edge);
      g.clip();
      for (let i = 0; i < level.h; i++) { g.fillStyle = i % 2 ? '#8fcb66' : '#80bd59'; g.fillRect(0, i, level.w, 1.01); }
      // Darker where it goes up, lighter where it goes down, so hills can be read from above as well.
      if (level.hills.length || level.ramps.length) for (let y = 0; y < level.h; y += 0.25) for (let x = 0; x < level.w; x += 0.25) { const [, k] = L.slope(level, x, y); if (Math.abs(k) > 0.03) { g.fillStyle = k > 0 ? `rgba(255,255,200,${Math.min(0.3, k * 0.4)})` : `rgba(20,70,40,${Math.min(0.3, -k * 0.4)})`; g.fillRect(x, y, 0.25, 0.25); } }
      for (const z of level.sand) { zone(z, 0.1); g.fillStyle = '#d9bd77'; g.fill(); zone(z); g.fillStyle = '#efd99c'; g.fill(); for (let i = 0; i < 60; i++) disc(z[0] + (random() - 0.5) * z[2] * 1.35, z[1] + (random() - 0.5) * z[3] * 1.35, 0.03, '#cfae66'); }
      for (const z of level.water) { zone(z, 0.12); g.fillStyle = '#e6d9b0'; g.fill(); zone(z); g.fillStyle = '#4f9fd0'; g.fill(); }
      for (const [a, b, p, q] of level.moles) for (const [x, y] of [[a, b], [p, q]]) { disc(x, y, 0.62, '#8a5f3c'); disc(x, y, 0.36, '#2c1b10'); }
      g.strokeStyle = 'rgba(255,255,255,.8)';
      g.lineWidth = 0.07;
      g.beginPath();
      g.arc(...level.tee, 0.45, 0, TURN);
      g.stroke();
      disc(...level.cup, L.CUP + 0.09, 'rgba(255,255,255,.95)');
      disc(...level.cup, L.CUP, '#16301f');
      g.restore();
      return c;
    }

    function build() {
      for (const item of still) { item.mesh.own && item.mesh.free(); if (item.picture) solid.free(item.picture); }
      const random = S.rng(level.number * 7 + 3);
      const range = (a, b) => a + random() * (b - a);
      const own = (shape) => Object.assign(solid.mesh(shape), { own: true });

      const land = new Shape();
      const [w, h] = [level.w + ROUND * 2, level.h + ROUND * 2];
      const [nx, ny] = [Math.ceil(w / 0.3), Math.ceil(h / 0.3)];
      const at = (i, k) => { const [x, y] = [(i / nx) * w - ROUND, (k / ny) * h - ROUND]; return [x, ground(x, y), y]; };
      const spots = [];
      for (let k = 0; k <= ny; k++) for (let i = 0; i <= nx; i++) { const [x, y, z] = at(i, k); const e = 0.05; spots.push([[x, y, z], root.Solid.unit([ground(x - e, z) - ground(x + e, z), 2 * e, ground(x, z - e) - ground(x, z + e)]), [i / nx, k / ny]]); }
      for (let k = 0; k < ny; k++) for (let i = 0; i < nx; i++) { const a = k * (nx + 1) + i; for (const j of [a, a + nx + 1, a + nx + 2, a, a + nx + 2, a + 1]) land.point(...spots[j]); }
      still = [{ mesh: own(land), picture: solid.picture(paintLawn(random)) }];

      const s = new Shape();
      const wood = (x1, y1, x2, y2) => {
        const long = Math.hypot(x2 - x1, y2 - y1);
        const n = Math.max(1, Math.round(long / 0.5));
        const [dx, dy] = [((x2 - x1) / long) * 0.13, ((y2 - y1) / long) * 0.13];
        for (let i = 0; i < n; i++) {
          const [a, b] = [i / n, (i + 1) / n].map((k) => [x1 + (x2 - x1) * k, y1 + (y2 - y1) * k]);
          s.ink(Math.floor(i / 3) % 2 ? '#b57a45' : '#ab7140').slab([[a[0] - dy, a[1] + dx], [b[0] - dy, b[1] + dx], [b[0] + dy, b[1] - dx], [a[0] + dy, a[1] - dx]], (x, y) => high(x, y) - 0.4, (x, y) => high(x, y) + 0.3);
        }
      };
      const post = (x, y) => s.ink('#8a5a33').pillar(x, high(x, y) - 0.4, y, 0.19, 0.19, 0.8, 10).ink('#c98f58').ball(x, high(x, y) + 0.4, y, 0.19, { n: 10, to: 0.5, tall: 0.6 });
      level.edge.forEach((p, i) => { wood(...p, ...level.edge[(i + 1) % level.edge.length]); post(...p); });
      for (const [a, b, c, d] of level.walls) { wood(a, b, c, d); post(a, b); post(c, d); }
      for (const block of level.blocks) {
        s.ink('#3f8a4c').slab(block, (x, y) => high(x, y) - 0.4, (x, y) => high(x, y) + 0.7);
        const [xs, ys] = [0, 1].map((k) => block.map((p) => p[k]));
        for (let i = 0; i < 46; i++) { const [x, y] = [range(Math.min(...xs) + 0.25, Math.max(...xs) - 0.25), range(Math.min(...ys) + 0.25, Math.max(...ys) - 0.25)]; s.ink(['#4f9d5b', '#35793f', '#5fae68'][i % 3]).ball(x, high(x, y) + 0.65, y, range(0.2, 0.34), { n: 7 }); if (i % 6 === 0) s.ink(i % 4 ? '#ffffff' : '#ff86bf').ball(x, high(x, y) + 1, y, 0.09, { n: 6 }); }
      }
      for (const [x, y, r] of level.rocks) s.ink('#97a0a6').at(x, high(x, y) + r * 0.1, y, { ry: x * 3 }).ball(0, 0, 0, r, { tall: 0.85, n: 8 }).at();
      for (const line of level.moles) for (let k = 0; k < 4; k += 2) for (let i = 0; i < 11; i++) { const [x, y] = [line[k] + Math.cos(i * 0.571) * 0.52, line[k + 1] + Math.sin(i * 0.571) * 0.52]; s.ink(i % 2 ? '#9c6e47' : '#7a5233').ball(x, high(x, y), y, 0.15 + (i % 3) * 0.02, { n: 7, tall: 0.6 }); }

      // The garden round it: trees, bushes, umbrellas and a few houses of the village.
      const taken = [];
      const free = (r) => {
        for (let i = 0; i < 60; i++) {
          const [x, y] = [range(-ROUND + 0.5, level.w + ROUND - 0.5), range(-ROUND + 0.5, level.h + ROUND - 0.5)];
          const out = Math.max(level.edge[0][0] * 0 - x, x - level.w, -y, y - level.h);
          if (out < r * 0.7 || (y > level.h && Math.abs(x - level.tee[0]) < 4) || taken.some(([a, b, c]) => Math.hypot(a - x, b - y) < c + r)) continue;
          taken.push([x, y, r]);
          return [x, ground(x, y), y];
        }
        return null;
      };
      for (let i = 0; i < 3; i++) {
        const p = free(2);
        if (!p) continue;
        const [wall, roof] = [['#fbe3b5', '#c8553d'], ['#f6c9c2', '#5a62b0'], ['#d5e8ee', '#8f5a3c']][i];
        s.at(...p, { ry: range(-0.6, 0.6) + (p[2] < 0 ? 0 : p[0] < 0 ? Math.PI / 2 : -Math.PI / 2) });
        s.ink(wall).box(0, -0.3, 0, 2.4, 2, 2).ink(roof);
        s.quad([-1.4, 1.6, 1.25], [1.4, 1.6, 1.25], [1.4, 2.8, 0], [-1.4, 2.8, 0]).quad([1.4, 1.6, -1.25], [-1.4, 1.6, -1.25], [-1.4, 2.8, 0], [1.4, 2.8, 0]);
        s.ink(wall).tri([1.2, 1.7, 1], [1.2, 1.7, -1], [1.2, 2.66, 0]).tri([-1.2, 1.7, -1], [-1.2, 1.7, 1], [-1.2, 2.66, 0]);
        s.ink('#7a4a2a').box(0.55, -0.3, 1, 0.55, 1.35, 0.08).ink('#fff3a8').box(-0.55, 0.55, 1, 0.6, 0.6, 0.08).ink('#ffffff').box(-0.55, 0.83, 1.02, 0.6, 0.05, 0.08).box(-0.55, 0.55, 1.02, 0.05, 0.6, 0.08);
        s.ink('#a35b45').box(-0.8, 2, -0.4, 0.35, 1.1, 0.35).at();
      }
      for (let i = 0; i < 4; i++) {
        const p = free(1.2);
        if (!p) continue;
        const colors = [['#e23b3f', '#fff6e2'], ['#ffc021', '#fff6e2'], ['#3f8fe5', '#fff6e2'], ['#8f5fe0', '#ffd6ea']][i];
        s.at(...p, { rx: range(-0.12, 0.12), rz: range(-0.12, 0.12) }).ink('#fffaf0').pillar(0, -0.2, 0, 0.05, 0.05, 2.1, 8);
        for (let k = 0; k < 8; k++) { const [a, b] = [k, k + 1].map((q) => (q / 8) * TURN); s.ink(colors[k % 2]).tri([0, 2.05, 0], [Math.cos(b) * 1.15, 1.45, Math.sin(b) * 1.15], [Math.cos(a) * 1.15, 1.45, Math.sin(a) * 1.15]); }
        s.ink(colors[0]).ball(0, 2.06, 0, 0.07, { n: 6 }).at();
      }
      for (let i = 0; i < 46; i++) {
        const p = free(0.95);
        if (!p) continue;
        const k = range(0.75, 1.25);
        s.at(...p, { ry: range(0, 6), s: k });
        if (i % 4 === 0) { for (let q = 0; q < 4; q++) s.ink(['#4f9d5b', '#5fae68'][q % 2]).ball(Math.cos(q * 1.6) * 0.42, 0.28, Math.sin(q * 1.6) * 0.42, 0.45, { n: 8 }); for (let q = 0; q < 5; q++) s.ink(['#ff86bf', '#ffffff', '#ffd034'][i % 3]).ball(Math.cos(q * 1.3) * 0.62, 0.52, Math.sin(q * 1.3) * 0.62, 0.08, { n: 5 }); } else if (i % 4 === 1) {
          s.ink('#7a5233').pillar(0, -0.2, 0, 0.16, 0.12, 0.8, 7);
          for (let q = 0; q < 3; q++) s.ink(['#2f7a4a', '#378854', '#41965e'][q]).pillar(0, 0.5 + q * 0.62, 0, 1 - q * 0.24, 0, 1.15, 9);
        } else {
          s.ink('#8a5f3c').pillar(0, -0.2, 0, 0.18, 0.13, 1.4, 7);
          const leaf = [['#5fae58', '#76c069'], ['#7ab548', '#93c95c'], ['#e59a3c', '#f0b050'], ['#e58ab0', '#f3a9c6']][Math.floor(random() * (i % 5 ? 2 : 4))];
          s.ink(leaf[0]).ball(0, 1.9, 0, 0.95, { n: 10 }).ink(leaf[1]).ball(0.4, 2.35, 0.25, 0.6, { n: 9 }).ball(-0.5, 2.2, -0.2, 0.55, { n: 9 });
        }
        s.at();
      }
      still.push({ mesh: own(s) });

      const far = new Shape(); // meadow and round hills up to the horizon
      const [x0, x1, y0, y1, out] = [-ROUND, level.w + ROUND, -ROUND, level.h + ROUND, 150];
      far.ink('#6aa757');
      for (const [a, b, c, d] of [[-out, y1, out, out], [-out, -out, out, y0], [-out, y0, x0, y1], [x1, y0, out, y1]]) far.tri([a, 0, b], [a, 0, d], [c, 0, d], [0, 1, 0]).tri([a, 0, b], [c, 0, d], [c, 0, b], [0, 1, 0]);
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TURN + range(-0.15, 0.15); const d = range(42, 62); far.ink(['#5f9c56', '#73ae62', '#558f55'][i % 3]).ball(level.w / 2 + Math.cos(a) * d, -2, level.h / 2 + Math.sin(a) * d, range(9, 15), { tall: range(0.4, 0.75), n: 16, to: 0.5 }); }
      still.push({ mesh: own(far), shade: false });
      const sky = new Shape().ink('#ffffff');
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TURN + range(0, 0.4); const [x, y, z] = [level.w / 2 + Math.cos(a) * 52, range(15, 25), level.h / 2 + Math.sin(a) * 52]; for (let k = -2; k < 3; k++) sky.ball(x - Math.sin(a) * k * 2.2, y + (k % 2 ? 0 : 0.7), z + Math.cos(a) * k * 2.2, 2.6 - Math.abs(k) * 0.6, { tall: 0.7, n: 10 }); }
      still.push({ mesh: own(sky), shade: false, glow: 0.55 });

      for (const [x, y, r] of level.mushrooms) still.push({ mesh: mushroom, at: place(x, high(x, y), y, { s: r }) });
      for (const z of level.water) {
        const k = new Shape();
        const n = 32;
        const p = (i) => { const a = (i / n) * TURN; if (!z[4]) return [z[0] + Math.cos(a) * z[2], z[1] + Math.sin(a) * z[3]]; const f = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [z[0] + Math.cos(a) * f * z[2], z[1] + Math.sin(a) * f * z[3]]; };
        const level0 = high(z[0], z[1]) + 0.02;
        for (let i = 0; i < n; i++) { const [a, b] = [p(i), p(i + 1)]; k.tri([z[0], level0, z[1]], [b[0], level0, b[1]], [a[0], level0, a[1]], [0, 1, 0]); }
        still.push({ mesh: own(k), tint: '#6cc0ea', shine: 0.7, shade: false });
      }
    }

    /* ---------- Camera ---------- */

    const aspect = () => canvas.width / canvas.height;
    function wanted(state, angle) {
      if (above) {
        const [w, h] = [level.w - 1, level.h + 0.6];
        const t = Math.tan(ANGLE / 2);
        const lying = aspect() > 1.1;
        const d = lying ? Math.max(w / 2 / t, h / 2 / t / aspect()) * 1.12 : Math.max(h / 2 / t, w / 2 / t / aspect()) * 1.08;
        const mid = [level.w / 2, 0, level.h / 2];
        return lying ? [[mid[0] - d * 0.28, d, mid[2]], mid] : [[mid[0], d, mid[2] + d * 0.28], mid];
      }
      const [x, y, z] = [state.x, high(state.x, state.y), state.y];
      const back = aspect() > 1.1 ? 4.6 : 5.2;
      const e = [x - Math.cos(angle) * back, 0, z - Math.sin(angle) * back];
      e[1] = Math.max(y + back * 0.56, ground(e[0], e[2]) + 1.5);
      return [e, [x + Math.cos(angle) * 4, y + 0.2, z + Math.sin(angle) * 4]];
    }

    function resize() { const box = stage.getBoundingClientRect(); solid.resize(box.width, box.height); }

    /** `aim` holds { angle, power, path, hint } while somebody aims; `angle` is where one looks. */
    function draw(state, { aim, angle, clock, dt, cursor }) {
      const t = reduced.matches ? 0 : clock;
      const [e, target] = wanted(state, angle);
      if (!eye || reduced.matches) [eye, to] = [e, target];
      else {
        const k = 1 - Math.exp(-dt * (aim ? 14 : 4.2));
        eye = eye.map((v, i) => v + (e[i] - v) * k);
        to = to.map((v, i) => v + (target[i] - v) * k);
      }
      const list = still.slice();
      const put = (mesh, x, y, up, more, how = {}) => list.push({ mesh, at: place(x, high(x, y) + up, y, how), ...more });

      level.mills.forEach(([x, y], i) => { // like glass when the ball is inside or behind it
        const [dx, dy] = [state.x - eye[0], state.y - eye[2]];
        let hides = Math.abs(state.x - x) < 1.3 && Math.abs(state.y - y) < 2.4;
        for (let k = 0.15; k < 1 && !hides && !above; k += 0.05) hides = Math.abs(eye[0] + dx * k - x) < 1.45 && Math.abs(eye[2] + dy * k - y) < 0.95;
        const want = hides && !state.over ? 0.14 : 1;
        glass[i] = glass[i] === undefined || reduced.matches ? want : glass[i] + Math.sign(want - glass[i]) * Math.min(Math.abs(want - glass[i]), dt * 4);
        list.push({ mesh: mill, at: place(x, high(x, y), y), ...(glass[i] < 1 ? { alpha: glass[i] } : {}) });
      });
      level.mills.forEach(([x, y, n, turn], i) => list.push({ ...(glass[i] < 1 ? { alpha: glass[i] } : {}), mesh: sails[n - 3], at: place(x, high(x, y) + 2.12, y + 0.86, { rz: state.t * turn * TURN }) }));
      for (const [a, b, c, d] of L.moving({ ...level, mills: [] }, state.t)) list.push({ mesh: barrier, at: place(a, high(a, b), b, { ry: -Math.atan2(d - b, c - a), s: [Math.hypot(c - a, d - b), 1, 1] }) });
      level.water.forEach((z, i) => { if (Math.min(z[2], z[3]) < 0.95) return; const a = t * 0.3 + i * 2; put(duck, z[0] + Math.cos(a) * z[2] * 0.45, z[1] + Math.sin(a) * z[3] * 0.45, 0.02 + Math.sin(t * 2 + i) * 0.03, {}, { ry: -a - Math.PI / 2, s: 0.85 }); });
      const [cx, cy] = level.cup;
      const near = Math.hypot(state.x - cx, state.y - cy) < 2 ? 0.45 : 1; // the pole lets one see a ball close by
      put(pole, cx, cy, 0, near < 1 ? { alpha: near } : {});
      const side = Math.atan2(eye[2] - cy, eye[0] - cx);
      put(flag, cx, cy, 1.55, near < 1 ? { alpha: near + 0.2 } : {}, { ry: Math.PI / 2 - side + Math.sin(t * 2.2) * 0.25 });

      if (state.rolling && dt) { trail.push([state.x, state.y]); if (trail.length > 24) trail.shift(); } else if (trail.length) trail.shift();
      trail.forEach(([x, y], i) => { if (i < trail.length - 2) put(flat, x, y, 0.035, { tint: '#ffffff', alpha: (i / trail.length) * 0.35, shade: false }, { s: L.BALL * 0.8 }); });
      for (const r of rings) { r.t += dt; put(ring, r.x, r.y, 0.07, { tint: r.color, alpha: Math.max(0.01, 1 - r.t * 1.8), glow: 1, shade: false }, { s: 0.25 + r.t * 2 }); }
      rings = rings.filter((r) => r.t < 0.55);

      if (aim && aim.path) {
        const color = aim.hint ? '#d6336c' : root.powerColor(aim.power);
        aim.path.forEach(([x, y], i) => { if (i) put(ball, x, y, 0.13, { tint: color, glow: 0.75, shade: false }, { s: 0.115 - i * 0.004 }); });
      }
      if (!state.over) {
        put(ball, state.x, state.y, L.BALL, { tint: '#ffffff', shine: 0.5, glow: 0.12 }, { s: L.BALL });
        if (!state.rolling) put(ring, state.x, state.y, 0.05, { tint: cursor ? '#d6336c' : '#ffffff', alpha: 0.85, glow: 1, shade: false }, { s: 0.42 + Math.sin(t * 4) * 0.04 });
      }
      const dark = night.matches;
      const mid = above ? [level.w / 2, 0, level.h / 2] : [state.x + Math.cos(angle) * 5, high(state.x, state.y), state.y + Math.sin(angle) * 5];
      solid.draw(list, {
        eye, to, angle: ANGLE, near: 0.15, end: 260, up: [0, 1, 0],
        sun: dark ? [-0.5, 0.75, 0.35] : [0.55, 1, 0.42], sunC: dark ? '#4a5a86' : '#b0a283', skyC: dark ? '#3d4c78' : '#98a6b2', lowC: dark ? '#25323f' : '#6d7a62',
        haze: dark ? '#22355a' : '#cfe9f2', far: above ? 400 : 62, focus: mid, reach: above ? level.h * 0.62 : 15,
      });
    }

    return {
      draw, resize,
      setLevel(l) { level = l; glass = []; trail = []; rings = []; build(); above = true; const [e, target] = wanted(L.newGame(l), 0); above = false; if (!reduced.matches) [eye, to] = [e, target]; else eye = null; },
      ring(x, y, color) { rings.push({ x, y, t: 0, color }); },
      look(up) { above = up; },
      get above() { return above; },
      get busy() { return rings.length > 0 || trail.length > 0; },
    };
  };
  root.powerColor = (power) => { const f = (n) => { const k = (n + (130 - power * 125) / 30) % 12; return Math.round(255 * (0.5 - 0.42 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
})(window);
