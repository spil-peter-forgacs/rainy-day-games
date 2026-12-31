/* The well in 3D, seen from above, with grass and flowers round it. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, create } = root.Solid;
  const TURN = Math.PI * 2;
  // Every layer has its own colour, so one sees how high a block lies.
  const LAYERS = ['#e2433f', '#ff9a2e', '#ffd034', '#9bd14b', '#35a86b', '#35b8c8', '#4a8fe8', '#8f5fe0', '#e673c0', '#c9a27a', '#ffffff', '#ffffff'];

  function cubeShape() {
    const s = new Shape().ink('#ffffff');
    const [h, b] = [0.48, 0.07];
    const i = h - b;
    for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      const v = (a, c, d) => { const o = [0, 0, 0]; o[axis] = a; o[p] = c; o[q] = d; return o; };
      s.quad(v(way * h, -i, -i), v(way * h, i, -i), v(way * h, i, i), v(way * h, -i, i));
      for (const w of [-1, 1]) s.quad(v(way * h, w * i, -i), v(way * h, w * i, i), v(way * i, w * h, i), v(way * i, w * h, -i));
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) s.tri([x * h, y * i, z * i], [x * i, y * h, z * i], [x * i, y * i, z * h]);
    return s;
  }
  function frameShape(w) {
    const s = new Shape().ink('#ffffff');
    for (const a of [-0.49, 0.49]) for (const b of [-0.49, 0.49]) { s.box(0, a - w / 2, b, 1, w, w); s.box(a, -0.5, b, w, 1, w); s.box(a, b - w / 2, 0, w, w, 1); }
    return s;
  }

  /** Small pictures of all pieces, for what comes next. */
  function pictures() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 150;
    const solid = create(canvas, { alpha: true, shadow: 256 });
    if (!solid) return [];
    const cube = solid.mesh(cubeShape());
    const out = L.KINDS.map(({ cells }) => {
      const mid = [0, 1, 2].map((i) => (Math.min(...cells.map((c) => c[i])) + Math.max(...cells.map((c) => c[i]))) / 2);
      solid.draw(cells.map((c) => ({ mesh: cube, at: place(...c.map((v, i) => v - mid[i])), tint: '#ffc94d' })), { eye: [2.2, 6.4, 5], to: [0, 0, 0], angle: 0.42, sun: [-0.4, 1, 0.5], sunC: '#a0947c', skyC: '#a4acb2', lowC: '#6d7472', haze: '#ffffff', far: 999, reach: 3 });
      return canvas.toDataURL('image/png');
    });
    const lose = solid.gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    return out;
  }

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: false });
    if (!solid) return null;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const cube = solid.mesh(cubeShape());
    const frame = solid.mesh(frameShape(0.045));
    const thin = solid.mesh(frameShape(0.03));
    const thread = solid.mesh(new Shape().box(0, 0, 0, 1, 1, 1));
    const edge = solid.mesh(frameShape(0.05));
    const drop = solid.mesh(new Shape().ball(0, 0, 0, 1, { n: 8 }));
    const wells = {};
    let state = null;
    let ghost = true;
    let shown = null; // where the falling piece is drawn: [x, y, z]
    let sink = { from: 0, by: 0 }; // layers that come down
    let fading = []; // { x, y, z, t, color }
    let drops = [];
    let box = { w: 1, h: 1, unit: 40 };

    function wellFor(n, high) {
      const key = `${n}-${high}`;
      if (wells[key]) return wells[key];
      const s = new Shape();
      const r = root.Scenery.rng(n * 3 + 1);
      const dark = (hex, k) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
      const gap = 0.03;
      // Behind the stones it is dark, so the joints show.
      for (const [a, b, c, d] of [[0, 0, n, 0], [n, 0, n, n], [n, n, 0, n], [0, n, 0, 0]]) {
        const [dx, dz] = [(c - a) / n, (d - b) / n];
        const [ox, oz] = [dz * 0.03, -dx * 0.03];
        s.ink('#2c3a44').quad([a + ox, 0, b + oz], [c + ox, 0, d + oz], [c + ox, high, d + oz], [a + ox, high, b + oz]);
        for (let y = 0; y < high; y++) for (let i = 0; i < n; i++) {
          s.ink(dark(['#a9b6bd', '#9dabb3', '#b4bfc4', '#a3b0b4'][Math.floor(r() * 4)], 0.7 + 0.3 * (y / high)));
          const p = (k, v) => [a + dx * (i + k), y + v, b + dz * (i + k)];
          s.quad(p(gap, gap), p(1 - gap, gap), p(1 - gap, 1 - gap), p(gap, 1 - gap));
        }
      }
      s.ink('#17364a').quad([0, -0.02, 0], [n, -0.02, 0], [n, -0.02, n], [0, -0.02, n]);
      for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) s.ink((x + z) % 2 ? '#3f87a8' : '#377a9b').quad([x + gap, 0, z + gap], [x + 1 - gap, 0, z + gap], [x + 1 - gap, 0, z + 1 - gap], [x + gap, 0, z + 1 - gap]);
      // The rim: round stones, and grass with flowers.
      const wide = 0.62;
      for (let i = 0; i < 4 * (n + 1); i++) {
        const side = Math.floor(i / (n + 1));
        const long = (n + wide) / (n + 1);
        const k = ((i % (n + 1)) + 0.5) * long - wide;
        const [x, z] = [[k, -wide / 2], [n + wide / 2, k], [n - k, n + wide / 2], [-wide / 2, n - k]][side];
        s.ink(['#a9b4b9', '#9aa7ad', '#b5bfc3'][i % 3]).box(x, high - 0.35, z, side % 2 ? wide * 0.95 : long * 0.95, 0.42 + r() * 0.06, side % 2 ? long * 0.95 : wide * 0.95);
      }
      const g = high - 0.12;
      s.ink('#6aa757');
      const [o, f] = [-0.4, 40];
      for (const [a, b, c, d] of [[-f, -f, f, o], [-f, n - o, f, f], [-f, o, o, n - o], [n - o, o, f, n - o]]) s.quad([a, g, d], [c, g, d], [c, g, b], [a, g, b]);
      for (let i = 0; i < 420; i++) {
        const [x, z] = [n / 2 + (r() - 0.5) * (n + 15), n / 2 + (r() - 0.5) * (n + 17)];
        if (Math.max(Math.abs(x - n / 2), Math.abs(z - n / 2)) < n / 2 + 0.95) continue;
        if (i % 4 === 0) { const k = ['#ff86bf', '#ffffff', '#ffd034', '#b88af0'][Math.floor(r() * 4)]; for (let q = 0; q < 5; q++) s.ink(k).ball(x + Math.cos(q * 1.257) * 0.13, g + 0.1, z + Math.sin(q * 1.257) * 0.13, 0.1, { tall: 0.5, n: 6 }); s.ink('#f0a020').ball(x, g + 0.14, z, 0.08, { n: 6 }); } else s.ink(['#5b9c4c', '#78b963', '#619f52'][i % 3]).ball(x, g - 0.05, z, 0.16 + r() * 0.3, { tall: 0.45, n: 7 });
      }
      return (wells[key] = solid.mesh(s));
    }

    function layout() {
      const b = stage.getBoundingClientRect();
      const wide = b.width > b.height * 1.05;
      stage.classList.toggle('wide', wide);
      solid.resize(b.width, b.height);
      const n = state ? state.n : 4;
      box = { w: b.width, h: b.height, unit: wide ? Math.min((b.width - 260) / (n + 1.4), b.height / (n + 1.5)) : Math.min(b.width / (n + 1.35), (b.height - 178) / (n + 1.4)) };
    }

    function draw(dt) {
      if (!state) return;
      const { n, high } = state;
      const k = reduced.matches ? 1 : 1 - Math.exp(-dt * 22);
      const list = [{ mesh: wellFor(n, high) }];
      sink.by = reduced.matches ? 0 : Math.max(0, sink.by - dt * 7);
      state.cells.forEach((c, i) => {
        if (!c) return;
        const y = Math.floor(i / (n * n));
        list.push({ mesh: cube, at: place((i % n) + 0.5, y + 0.5 + (y >= sink.from ? sink.by : 0), Math.floor((i % (n * n)) / n) + 0.5), tint: LAYERS[y], shine: 0.15, glow: 0.18 }, { mesh: edge, at: place((i % n) + 0.5, y + 0.5 + (y >= sink.from ? sink.by : 0), Math.floor((i % (n * n)) / n) + 0.5), tint: '#1b2c36', shade: false });
      });
      for (const f of fading) { f.t += dt * 2.6; if (f.t < 1) list.push({ mesh: cube, at: place(f.x + 0.5, f.y + 0.5, f.z + 0.5, { s: 1 - f.t * 0.7, ry: f.t * 1.5 }), tint: '#c9ecff', glow: 0.7, alpha: 0.9 * (1 - f.t), shade: false }); }
      fading = fading.filter((f) => f.t < 1);
      for (const d of drops) { d.t += dt; d.vy -= 12 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; list.push({ mesh: drop, at: place(d.x, d.y, d.z, { s: d.r }), tint: '#bfe9ff', glow: 0.6, alpha: 0.85, shade: false }); }
      drops = drops.filter((d) => d.t < 0.8);
      if (state.piece) {
        const p = state.piece;
        const goal = [p.x, p.y, p.z];
        shown = !shown || shown[1] - goal[1] > 3 || goal[1] - shown[1] > 1.5 ? goal : shown.map((v, i) => v + (goal[i] - v) * k);
        if (ghost) {
          const end = L.landing(state);
          for (const [x, y, z] of L.blocks(end)) { const at = place(x + 0.5, y + 0.5, z + 0.5); list.push({ mesh: cube, at, tint: '#ffd34d', glow: 0.75, alpha: 0.82, shade: false }, { mesh: thin, at, tint: '#ffffff', glow: 1, alpha: 0.95, shade: false }); }
          // Threads from the piece down to where it will stay.
          const feet = new Map();
          for (const [a, b, c] of p.cells) { const k = `${a},${c}`; if (!feet.has(k) || feet.get(k)[1] > b) feet.set(k, [a, b, c]); }
          for (const [a, b, c] of feet.values()) { const y0 = end.y + b + 1; const y1 = shown[1] + b; if (y1 > y0) for (const [u, v] of [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]]) list.push({ mesh: thread, at: place(end.x + a + u, y0, end.z + c + v, { s: [0.016, y1 - y0, 0.016] }), tint: '#ffe27a', glow: 1, alpha: 0.5, shade: false }); }
        }
        // Glass, so that one sees what lies below it.
        for (const [a, b, c] of p.cells) { const at = place(shown[0] + a + 0.5, shown[1] + b + 0.5, shown[2] + c + 0.5); list.push({ mesh: cube, at, tint: '#ffd34d', glow: 0.45, alpha: 0.14, shade: false }, { mesh: frame, at, tint: '#fff3c4', glow: 1, alpha: 0.95, shade: false }); }
      }
      const e = n * 3; // from further away the well looks less deep
      const dark = night.matches;
      const mid = n / 2;
      const up = stage.classList.contains('wide') ? 0 : 4 / box.unit;
      solid.draw(list, {
        eye: [mid, high + e, mid + n * 0.42 + up], to: [mid, high * 0.2, mid + up], up: [0, 0, -1], angle: 2 * Math.atan(box.h / box.unit / 2 / e), near: 0.4, end: 80,
        sun: [-0.13, 1, -0.12], sunC: dark ? '#6b7090' : '#8f8674', skyC: dark ? '#7d86a6' : '#b4bcc0', lowC: dark ? '#48516a' : '#7b8584', haze: dark ? '#22355a' : '#cfe9f2', far: 90, focus: [mid, high * 0.55, mid], reach: high * 0.85,
      });
    }

    return {
      draw, layout,
      unit: () => box.unit,
      setGhost(on) { ghost = on; },
      setState(s) { if (!state || state.n !== s.n || s !== state) { shown = null; fading = []; drops = []; sink = { from: 0, by: 0 }; } state = s; layout(); },
      show(e) {
        if (e.type === 'settle') shown = null;
        if (e.type !== 'layers') return;
        sink = { from: e.gone[0], by: e.gone.length };
        if (reduced.matches) return;
        for (const y of e.gone) for (let i = 0; i < state.n ** 2; i++) {
          const [x, z] = [i % state.n, Math.floor(i / state.n)];
          fading.push({ x, y, z, t: 0 });
          if (i % 2) drops.push({ x: x + 0.5, y: y + 1, z: z + 0.5, vx: (Math.random() - 0.5) * 2, vy: 4 + Math.random() * 5, vz: (Math.random() - 0.5) * 2, r: 0.05 + Math.random() * 0.07, t: 0 });
        }
      },
    };
  };
  root.Pieces = { pictures, LAYERS, cubeShape, frameShape }; // Glass Tower uses them too
})(window);
