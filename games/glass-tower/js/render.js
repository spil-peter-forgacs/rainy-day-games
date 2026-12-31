/* The tower in 3D: a glass box on a turntable in the garden, seen from the side. Blocks come from Wishing Well. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, create } = root.Solid;
  const { cubeShape, frameShape } = root.Pieces;
  const LAYERS = ['#e2433f', '#ff9a2e', '#ffd034', '#9bd14b', '#35a86b', '#35b8c8', '#4a8fe8', '#8f5fe0', '#e673c0', '#c9a27a', '#f4f6f7', '#e2433f'];
  const LOOK = -0.42; // one looks a little past the edge, so that two sides of every block show
  const TILT = 0.5; // how far from above
  root.Pieces.LAYERS = LAYERS;

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: false });
    if (!solid) return null;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const cube = solid.mesh(cubeShape());
    const frame = solid.mesh(frameShape(0.045));
    const edge = solid.mesh(frameShape(0.05));
    const thread = solid.mesh(new Shape().box(0, 0, 0, 1, 1, 1));
    const drop = solid.mesh(new Shape().ball(0, 0, 0, 1, { n: 8 }));
    const wall = solid.mesh(new Shape().ink('#ffffff').quad([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]));
    const towers = {};
    let state = null;
    let ghost = true;
    let shown = null;
    let sink = { from: 0, by: 0 };
    let fading = [];
    let drops = [];
    let box = { w: 1, h: 1, unit: 40 };
    let yaw = 0; // where the camera is, in quarters
    let goalYaw = 0;
    let held = false;
    let look = null;

    function garden() {
      const s = new Shape();
      const r = root.Scenery.rng(8);
      s.ink('#86bd68').pillar(0, -1.35, 0, 60, 60, 0.05, 40);
      for (let i = 0; i < 90; i++) {
        const [a, d] = [r() * 6.283, 6 + r() * 16];
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        if (i % 3 === 0) { s.ink(['#ff86bf', '#ffffff', '#ffd034', '#b88af0'][i % 4]); for (let q = 0; q < 5; q++) s.ball(x + Math.cos(q * 1.257) * 0.14, -1.1, z + Math.sin(q * 1.257) * 0.14, 0.1, { tall: 0.6, n: 6 }); s.ink('#f0a020').ball(x, -1.05, z, 0.09, { n: 6 }); } else s.ink(['#74ad59', '#94c977', '#7db861'][i % 3]).ball(x, -1.35, z, 0.25 + r() * 0.35, { tall: 0.5, n: 7 });
      }
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * 6.283 + r() * 0.2;
        const d = 24 + r() * 9;
        const [x, z] = [Math.cos(a) * d, Math.sin(a) * d];
        const k = 1.5 + r();
        s.ink('#8a5f3c').pillar(x, -1.3, z, 0.4 * k, 0.3 * k, 1.8 * k, 8);
        if (i % 3) s.ink(['#4f9d58', '#5fae5f', '#79bb5c'][i % 3]).ball(x, 2.4 * k, z, 1.7 * k, { n: 10 }).ball(x + k, 1.6 * k, z + 0.4 * k, 1.1 * k, { n: 9 }); else for (let q = 0; q < 3; q++) s.ink('#3f8a5c').pillar(x, (0.4 + q * 1.1) * k, z, (1.7 - q * 0.4) * k, 0, 1.9 * k, 9);
      }
      return solid.mesh(s);
    }
    const field = garden();

    /** Floor, posts and turntable, with the middle of the tower at 0, 0. */
    function towerFor(n, high) {
      const key = `${n}-${high}`;
      if (towers[key]) return towers[key];
      const s = new Shape();
      const h = n / 2;
      s.ink('#a9713f').pillar(0, -1.3, 0, h * 1.1, h * 1.25, 0.6, 28);
      s.ink('#c98d55').pillar(0, -0.7, 0, h * 1.72, h * 1.72, 0.42, 40).ink('#8a5a30').pillar(0, -0.62, 0, h * 1.74, h * 1.74, 0.12, 40);
      s.ink('#e8c79a'); // arrows on the turntable: it goes round
      for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.4; const p = (t, d) => [Math.cos(a + t) * d, -0.265, Math.sin(a + t) * d]; s.tri(p(0, h * 1.5), p(0.13, h * 1.57), p(0, h * 1.64), [0, 1, 0]); }
      s.ink('#5b6b73').box(0, -0.28, 0, n + 0.36, 0.26, n + 0.36);
      for (let x = 0; x < n; x++) for (let z = 0; z < n; z++) s.ink((x + z) % 2 ? '#d5e3e8' : '#bdd2da').box(x + 0.5 - h, -0.03, z + 0.5 - h, 0.97, 0.03, 0.97);
      s.ink('#d9a441');
      for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(x * (h + 0.07), 0, z * (h + 0.07), 0.13, high, 0.13).ball(x * (h + 0.07), high + 0.1, z * (h + 0.07), 0.16, { n: 10 });
      for (const k of [-1, 1]) s.box(k * (h + 0.07), high - 0.1, 0, 0.09, 0.1, n).box(0, high - 0.1, k * (h + 0.07), n, 0.1, 0.09);
      const lines = new Shape().ink('#ffffff');
      for (let y = 1; y < high; y++) lines.box(0, y - 0.012, 0, n, 0.024, 0.02);
      for (let x = 1; x < n; x++) lines.box(x - h, 0, 0, 0.024, high, 0.02);
      return (towers[key] = { body: solid.mesh(s), lines: solid.mesh(lines) });
    }

    function layout() {
      const b = stage.getBoundingClientRect();
      const wide = b.width > b.height * 1.05;
      stage.classList.toggle('wide', wide);
      solid.resize(b.width, b.height);
      const { n, high } = state || { n: 4, high: 10 };
      const tall = (high + 2.1) * Math.cos(TILT) + n * 1.75 * Math.sin(TILT);
      box = { w: b.width, h: b.height, wide, unit: Math.min((b.height - (wide ? 16 : 152)) / tall, (b.width - (wide ? 250 : 8)) / (n * 1.85)) };
    }

    const quarter = () => ((Math.round(goalYaw) % 4) + 4) % 4;
    const middle = (x, y, z) => [x - state.n / 2, y, z - state.n / 2];

    function draw(dt) {
      if (!state) return;
      const { n, high } = state;
      const h = n / 2;
      const k = reduced.matches ? 1 : 1 - Math.exp(-dt * 22);
      if (!held && Math.abs(goalYaw - yaw) > 0.0005) yaw += (goalYaw - yaw) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 11)); else if (!held) yaw = goalYaw;
      const tower = towerFor(n, high);
      const list = [{ mesh: field }, { mesh: tower.body }];
      const a = yaw * (Math.PI / 2) + LOOK;
      const from = [Math.sin(a), Math.cos(a)];
      // The two walls at the back have lines, so one sees how high and how deep everything is.
      for (let q = 0; q < 4; q++) {
        const [x, z] = [Math.sin(q * Math.PI / 2), Math.cos(q * Math.PI / 2)];
        const back = -(x * from[0] + z * from[1]);
        if (back < 0.03) continue;
        const at = { ry: q * (Math.PI / 2) };
        list.push({ mesh: wall, at: place(x * (h + 0.02) - z * h, 0, z * (h + 0.02) + x * h, { ...at, s: [n, high, 1] }), tint: night.matches ? '#4a6a8c' : '#eaf6fb', glow: 0.8, alpha: 0.34 * Math.min(1, back * 4), shade: false });
        list.push({ mesh: tower.lines, at: place(x * h, 0, z * h, at), glow: 1, alpha: 0.75 * Math.min(1, back * 4), shade: false });
      }
      sink.by = reduced.matches ? 0 : Math.max(0, sink.by - dt * 7);
      state.cells.forEach((c, i) => {
        if (!c) return;
        const y = Math.floor(i / (n * n));
        const at = place(...middle((i % n) + 0.5, y + 0.5 + (y >= sink.from ? sink.by : 0), Math.floor((i % (n * n)) / n) + 0.5));
        list.push({ mesh: cube, at, tint: LAYERS[y], shine: 0.25, glow: 0.14 }, { mesh: edge, at, tint: '#1b2c36', shade: false });
      });
      for (const f of fading) { f.t += dt * 2.6; if (f.t < 1) list.push({ mesh: cube, at: place(...middle(f.x + 0.5, f.y + 0.5, f.z + 0.5), { s: 1 - f.t * 0.7, ry: f.t * 1.5 }), tint: '#c9ecff', glow: 0.7, alpha: 0.9 * (1 - f.t), shade: false }); }
      fading = fading.filter((f) => f.t < 1);
      for (const d of drops) { d.t += dt; d.vy -= 12 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; list.push({ mesh: drop, at: place(d.x, d.y, d.z, { s: d.r }), tint: '#bfe9ff', glow: 0.6, alpha: 0.85, shade: false }); }
      drops = drops.filter((d) => d.t < 0.9);
      if (state.piece) {
        const p = state.piece;
        const goal = [p.x, p.y, p.z];
        shown = !shown || shown[1] - goal[1] > 3 || goal[1] - shown[1] > 1.5 ? goal : shown.map((v, i) => v + (goal[i] - v) * k);
        for (const c of p.cells) { const at = place(...middle(...c.map((v, i) => shown[i] + v + 0.5))); list.push({ mesh: cube, at, tint: '#ffc93c', shine: 0.3, glow: 0.3 }, { mesh: edge, at, tint: '#7a4b08', shade: false }); }
        if (ghost) {
          const end = L.landing(state);
          for (const [x, y, z] of L.blocks(end)) { const at = place(...middle(x + 0.5, y + 0.5, z + 0.5)); list.push({ mesh: cube, at, tint: '#ffd34d', glow: 0.8, alpha: 0.3, shade: false }, { mesh: frame, at, tint: '#ffb300', glow: 1, alpha: 1, shade: false }); }
          const feet = new Map();
          for (const [x, y, z] of p.cells) { const key = `${x},${z}`; if (!feet.has(key) || feet.get(key)[1] > y) feet.set(key, [x, y, z]); }
          for (const [x, y, z] of feet.values()) { const y0 = end.y + y + 1; const y1 = shown[1] + y; if (y1 > y0) for (const [u, v] of [[0.04, 0.04], [0.96, 0.04], [0.04, 0.96], [0.96, 0.96]]) list.push({ mesh: thread, at: place(...middle(end.x + x + u, y0, end.z + z + v), { s: [0.02, y1 - y0, 0.02] }), tint: '#ffb300', glow: 1, alpha: 0.6, shade: false }); }
        }
      }
      const e = 26;
      const dark = night.matches;
      const mid = (high + 1.2) / 2 - 0.35;
      const lift = box.wide ? 0 : -8 / box.unit; // the bar below is higher than the one above
      const to = [0, mid + lift, 0];
      look = {
        eye: [from[0] * Math.cos(TILT) * e, to[1] + Math.sin(TILT) * e, from[1] * Math.cos(TILT) * e], to, angle: 2 * Math.atan(box.h / box.unit / 2 / e), near: 3, end: 120,
        sun: [Math.sin(a + 0.75) * 0.6, 1, Math.cos(a + 0.75) * 0.6], sunC: dark ? '#6b7090' : '#a59a80', skyC: dark ? '#7d86a6' : '#b4bcc0', lowC: dark ? '#48516a' : '#87918c', haze: dark ? '#22355a' : '#cfe9f2', far: 75, focus: [0, high * 0.4, 0], reach: high * 0.95,
      };
      solid.draw(list, look);
    }

    /** Pixels on the screen for a step to the right and one away, as [[x, y], [x, y]]. */
    function steps() {
      if (!look || !state) return [[40, 0], [0, -30]];
      const q = quarter();
      const y = state.piece ? state.piece.y : state.high;
      const at = (v) => { const p = solid.project(...v) || [0, 0]; return [p[0] * box.w, p[1] * box.h]; };
      const o = at([0, y, 0]);
      return [L.RIGHT[q], L.AWAY[q]].map(([x, z]) => { const p = at([x, y, z]); return [p[0] - o[0], p[1] - o[1]]; });
    }
    /** Where the turntable begins on the screen: below it a finger turns the tower. */
    const tableTop = () => (look && state ? solid.project(Math.sin(yaw * Math.PI / 2 + LOOK) * state.n * 0.62, -0.1, Math.cos(yaw * Math.PI / 2 + LOOK) * state.n * 0.62)[1] * box.h : 9999);

    return {
      draw, layout, quarter, steps, tableTop,
      unit: () => box.unit,
      turning: () => held || Math.abs(goalYaw - yaw) > 0.002,
      spin(by) { goalYaw = Math.round(goalYaw) + by; },
      hold(by) { held = true; yaw += by; goalYaw = yaw; },
      letGo() { held = false; goalYaw = Math.round(yaw); },
      setGhost(on) { ghost = on; },
      setState(s) { if (s !== state) { shown = null; fading = []; drops = []; sink = { from: 0, by: 0 }; } state = s; layout(); },
      show(event) {
        if (event.type === 'settle') shown = null;
        if (event.type !== 'layers') return;
        sink = { from: event.gone[0], by: event.gone.length };
        if (reduced.matches) return;
        const h = state.n / 2;
        for (const y of event.gone) for (let i = 0; i < state.n ** 2; i++) {
          const [x, z] = [i % state.n, Math.floor(i / state.n)];
          fading.push({ x, y, z, t: 0 });
          for (let q = 0; q < 2; q++) drops.push({ x: x + 0.5 - h, y: y + 0.5, z: z + 0.5 - h, vx: (Math.random() - 0.5) * 7, vy: 2 + Math.random() * 4, vz: (Math.random() - 0.5) * 7, r: 0.06 + Math.random() * 0.08, t: 0 });
        }
      },
    };
  };
})(window);
