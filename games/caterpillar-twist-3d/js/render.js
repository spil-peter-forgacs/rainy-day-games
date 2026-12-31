/* The box with its tiles in 3D, on a bird bath in the garden. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, mul, unit, cross, create } = root.Solid;
  const TURN = Math.PI * 2;
  const ANGLE = 0.62;
  const BODY = ['#ffd34d', '#ff9a3c'];
  // The floor has one colour for every side of the box, as it is in the end: greens, browns and sand.
  const FLOOR = ['#5fae58', '#b9793f', '#a8d65a', '#7a5a3a', '#e6cf8f', '#2f8a6a'];
  const WINGS = ['#ffd34d', '#ff9a3c', '#ff86bf', '#8f5fe0', '#4a8fe8', '#e2433f'];

  /** The leaf below everything: a plate with round corners; x right, y up, z out of the box. */
  function plate(s) {
    const pts = [];
    const [half, round] = [0.94, 0.28];
    for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 5; k++) { const t = (a + k / 5) * Math.PI / 2; pts.push([x * (half - round) + Math.cos(t) * round, y * (half - round) + Math.sin(t) * round]); }
    s.ink('#ffffff');
    pts.forEach((a, k) => {
      const b = pts[(k + 1) % pts.length];
      const n = unit([a[0] + b[0], a[1] + b[1], 0.6]);
      s.tri([0, 0, 0.1], [...a.map((v) => v * 0.95), 0.1], [...b.map((v) => v * 0.95), 0.1], [0, 0, 1]);
      s.quad([...a, 0.02], [...b, 0.02], [...b.map((v) => v * 0.95), 0.1], [...a.map((v) => v * 0.95), 0.1]);
      for (const v of [[...a, 0.02], [...b, -0.2], [...b, 0.02], [...a, 0.02], [...a, -0.2], [...b, -0.2]]) s.point(v, n);
    });
    s.ink('#dfe9d2');
    for (const [x, y, w, h, a] of [[0, 0, 0.05, 1.5, 0.785], [0.28, -0.12, 0.04, 0.55, 0], [-0.12, 0.28, 0.04, 0.55, 1.571], [-0.2, -0.62, 0.04, 0.4, 0], [-0.62, -0.2, 0.04, 0.4, 1.571]]) s.at(x, y, 0.104, { rz: a }).quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]).at();
    return s;
  }
  /** A part of the caterpillar. The first opening is up, that of a bend goes to the left as well; rings get smaller to the tail. */
  function partShape(kind, size) {
    const s = new Shape();
    const ring = (x, y, a, i, r = 0.52 * size) => { // a ring of the body with two feet; a is the way it goes
      for (const w of [-1, 1]) s.ink('#7a3f1a').ball(x + Math.cos(a) * w * r * 0.92, y + Math.sin(a) * w * r * 0.92, 0.16, 0.12, { n: 7 });
      s.ink(BODY[i % 2]).ball(x, y, 0.14 + r * 0.72, r, { n: 16 });
    };
    if (kind === L.LINE) [0.667, 0, -0.667].forEach((y, i) => ring(0, y, 0, i));
    if (kind === L.BEND) [1, 3, 5].forEach((k, i) => { const a = -(k / 6) * Math.PI / 2; ring(-1 + Math.cos(a), 1 + Math.sin(a), a, i); });
    if (kind === L.TAIL) { ring(0, 0.667, 0, 0, 0.3); ring(0, 0.2, 0, 1, 0.25); s.ink(BODY[0]).ball(0, -0.18, 0.24, 0.18, { n: 12 }).ink('#d6336c').ball(0, -0.38, 0.26, 0.09, { n: 8 }); }
    if (kind === L.HEAD) {
      ring(0, 0.667, 0, 0);
      const z = 0.56;
      s.ink('#ffdf70').ball(0, -0.1, z, 0.64, { n: 20 });
      for (const w of [-1, 1]) {
        s.ink('#ffffff').ball(w * 0.25, -0.22, z + 0.5, 0.19, { n: 12 }).ink('#12323b').ball(w * 0.26, -0.27, z + 0.63, 0.105, { n: 10 });
        s.ink('#ff8f8f').ball(w * 0.44, -0.46, z + 0.27, 0.1, { n: 8 });
        for (let k = 0; k < 4; k++) s.ink('#7a3f1a').ball(w * (0.2 + k * 0.05), 0.02 + k * 0.05, z + 0.6 + k * 0.13, 0.045, { n: 6 });
        s.ink('#d6336c').ball(w * 0.42, 0.24, z + 1.12, 0.1, { n: 8 });
      }
      for (let k = -3; k < 4; k++) s.ink('#7a3f1a').ball(k * 0.06, -0.56 + k * k * 0.012, z + 0.44 - k * k * 0.006, 0.035, { n: 6 });
    }
    return s;
  }
  const frameOf = (at, up, out) => { const [u, o] = [L.vector(up), L.vector(out)]; const x = cross(u, o); return new Float32Array([...x, 0, ...u, 0, ...o, 0, ...at, 1]); };

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: true });
    if (!solid) return null;
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const floor = solid.mesh(plate(new Shape()));
    const parts = new Map();
    /** The mesh for a part, made once for every kind and size. */
    function partOf(kind, home) {
      const size = kind === L.LINE || kind === L.BEND ? Math.round((1.08 - 0.5 * (order[home] / long)) * 20) / 20 : 1;
      const key = `${kind}-${size}`;
      if (!parts.has(key)) parts.set(key, solid.mesh(partShape(kind, size)));
      return parts.get(key);
    }
    let order = [];
    let long = 1;
    const wood = solid.mesh(new Shape().ink('#6b4327').box(0, -1, 0, 2, 2, 2));
    let dims = [2, 2, 2];
    let state = null;
    let look = null; // matrix: how the box as a whole is turned
    let eye = [0, 5, 12];
    let flies = [];

    const garden = (() => {
      const s = new Shape();
      const r = root.Scenery.rng(4);
      s.ink('#b9c4c9').pillar(0, -1.15, 0, 1.9, 1.5, 0.28, 24).pillar(0, -0.87, 0, 0.85, 0.7, 0.5, 20).ink('#cdd6da').pillar(0, -0.4, 0, 1.1, 2.9, 0.42, 30).ink('#dbe2e5').pillar(0, 0.02, 0, 2.95, 2.95, 0.1, 30).ink('#8fcfe6').pillar(0, 0.1, 0, 2.6, 2.6, 0.03, 30).ink('#b5e2f0').pillar(0, 0.12, 0, 1.6, 1.6, 0.012, 30).ink('#8fcfe6').pillar(0, 0.125, 0, 1.5, 1.5, 0.012, 30);
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TURN; s.ink(i % 2 ? '#c3ccd0' : '#e6ebed').ball(Math.cos(a) * 2.82, 0.12, Math.sin(a) * 2.82, 0.17, { n: 8 }); }
      for (let i = 0; i < 150; i++) { const [a, d] = [r() * TURN, 3.9 + r() * 12]; const [x, z] = [Math.cos(a) * d, Math.sin(a) * d]; if (i % 3) { for (let k = -1; k < 2; k++) s.ink(['#5b9c4c', '#6fb35a', '#4f8f46'][i % 3]).at(x + k * 0.12, -1.1, z, { rz: -k * 0.35 }).pillar(0, 0, 0, 0.07, 0, 0.35 + r() * 0.4, 4); s.at(); } else { const k = ['#ff86bf', '#ffffff', '#ffd034', '#b88af0'][i % 4]; s.ink('#4f8f46').pillar(x, -1.1, z, 0.03, 0.03, 0.5, 5); for (let q = 0; q < 5; q++) s.ink(k).ball(x + Math.cos(q * 1.257) * 0.14, -0.58, z + Math.sin(q * 1.257) * 0.14, 0.11, { tall: 0.6, n: 6 }); s.ink('#f0a020').ball(x, -0.54, z, 0.09, { n: 6 }); } }
      for (const [x, z, q] of [[-4.6, -2.2, 0.7], [5, -3, 0.9], [4.4, 1.6, 0.45]]) s.ink('#f6ead2').pillar(x, -1.15, z, q * 0.42, q * 0.32, q * 1.1, 10).ink('#e2433f').ball(x, -1.15 + q * 0.95, z, q, { tall: 0.8, to: 0.5, n: 16 }).ink('#ffffff').ball(x, -1.15 + q * 1.72, z, q * 0.2, { tall: 0.4, n: 7 }).ball(x + q * 0.55, -1.15 + q * 1.5, z + q * 0.3, q * 0.15, { tall: 0.6, n: 7 }).ball(x - q * 0.4, -1.15 + q * 1.5, z + q * 0.5, q * 0.16, { tall: 0.6, n: 7 });
      s.ink('#6aa757');
      for (let i = 0; i < 40; i++) { const [a, b] = [i, i + 1].map((k) => (k / 40) * TURN); s.tri([0, -1.12, 0], [Math.cos(b) * 90, -1.12, Math.sin(b) * 90], [Math.cos(a) * 90, -1.12, Math.sin(a) * 90], [0, 1, 0]); }
      for (let i = 0; i < 22; i++) { const [a, d] = [(i / 22) * TURN, 17 + r() * 9]; const [x, z, q] = [Math.cos(a) * d, Math.sin(a) * d, 1.6 + r()]; s.ink('#8a5f3c').pillar(x, -1.2, z, 0.3 * q, 0.22 * q, 1.6 * q, 7).ink(['#5fae58', '#7ab548', '#4f9d55', '#e58ab0'][i % 4]).ball(x, 1.4 * q, z, 1.15 * q, { n: 10 }); }
      return solid.mesh(s);
    })();
    const wing = solid.mesh((() => { const s = new Shape(); s.quad([0, 0, 0.05], [0.7, 0, -0.35], [0.95, 0, 0.1], [0.55, 0, 0.35]).quad([0, 0, 0.1], [0.55, 0, 0.35], [0.62, 0, 0.75], [0.2, 0, 0.6]); return s; })());
    const trunk = solid.mesh(new Shape().ink('#12323b').ball(0, 0, 0, 0.09, { n: 8 }).ball(0, 0, 0.18, 0.08, { n: 8 }).ball(0, 0, 0.35, 0.06, { n: 8 }).ball(0, 0, -0.16, 0.11, { n: 8 }));

    const rows = (m) => new Float32Array([m[0][0], m[1][0], m[2][0], 0, m[0][1], m[1][1], m[2][1], 0, m[0][2], m[1][2], m[2][2], 0, 0, 0, 0, 1]);
    const about = (axis, a) => { const [c, s] = [Math.cos(a), Math.sin(a)]; const m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; const [p, q] = [(axis + 1) % 3, (axis + 2) % 3]; m[p][p] = c; m[p][q] = -s; m[q][p] = s; m[q][q] = c; return rows(m); };
    const around = (v, a) => { const [x, y, z] = v; const [c, s, t] = [Math.cos(a), Math.sin(a), 1 - Math.cos(a)]; return rows([[t * x * x + c, t * x * y - s * z, t * x * z + s * y], [t * x * y + s * z, t * y * y + c, t * y * z - s * x], [t * x * z - s * y, t * y * z + s * x, t * z * z + c]]); };
    const HIGH = 2.6;
    const scale = () => 2.62 / Math.hypot(...dims);
    const to = [0, HIGH - 0.32, 0];

    function resize() {
      const box = stage.getBoundingClientRect();
      solid.resize(box.width, box.height);
      const aspect = box.width / box.height;
      const far = Math.max(10.4, 9 / Math.min(1.2, aspect)); // so that the box always fits
      eye = [0, HIGH + far * 0.3, far * 0.95];
    }
    /** Turns the whole box the way a finger moves, in radians to the right and down. */
    function spin(dx, dy) {
      const n = unit([eye[0] - to[0], eye[1] - to[1], eye[2] - to[2]]);
      const right = unit(cross([0, 1, 0], n));
      const up = cross(n, right);
      look = mul(mul(around(up, dx), around(right, dy)), look);
      // Rounding would slowly bend it.
      const [a, b] = [unit([look[0], look[1], look[2]]), [look[4], look[5], look[6]]];
      const c = unit(cross(a, b));
      const d = cross(c, a);
      look = new Float32Array([...a, 0, ...d, 0, ...c, 0, 0, 0, 0, 1]);
    }
    const whole = () => { const s = scale(); return mul(place(0, HIGH, 0, { s }), look); };

    /** What lies under a point of the stage (0 to 1): { axis, way, at } or null. */
    function pick(px, py) {
      const z = unit([to[0] - eye[0], to[1] - eye[1], to[2] - eye[2]]);
      const x = unit(cross(z, [0, 1, 0]));
      const y = cross(x, z);
      const t = Math.tan(ANGLE / 2);
      const [a, b] = [(px * 2 - 1) * t * (canvas.width / canvas.height), (1 - py * 2) * t];
      const ray = [0, 1, 2].map((i) => z[i] + x[i] * a + y[i] * b);
      const s = scale();
      const local = (v) => [0, 1, 2].map((c) => (look[c * 4] * v[0] + look[c * 4 + 1] * v[1] + look[c * 4 + 2] * v[2]) / s);
      const [o, d] = [local([eye[0], eye[1] - HIGH, eye[2]]), local(ray)];
      let best = null;
      for (let axis = 0; axis < 3; axis++) {
        const way = o[axis] > 0 ? 1 : -1;
        const k = (way * dims[axis] - o[axis]) / d[axis];
        const p = o.map((v, i) => v + d[i] * k);
        if (k > 0 && p.every((v, i) => i === axis || Math.abs(v) <= dims[i]) && (!best || k < best.k)) best = { k, axis, way, at: p };
      }
      if (!best) return null;
      best.block = best.at.map((v, i) => Math.max(0, Math.min(dims[i] - 1, Math.floor((v + dims[i]) / 2))));
      return best;
    }
    /** How a small way on the box looks on the stage, in parts of its width and height. */
    function seen(at, along) {
      const m = whole();
      const p = [0, 0.05].map((k) => { const v = at.map((a, i) => a + along[i] * k); return solid.project(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]); });
      return [(p[1][0] - p[0][0]) * 20, (p[1][1] - p[0][1]) * 20];
    }

    function push(list, kind, home, under, at) {
      list.push({ mesh: floor, at: under, tint: FLOOR[L.boxOf(dims).cells[home].out], shine: 0.2 });
      if (kind) list.push({ mesh: partOf(kind, home), at, shine: 0.25 });
    }

    /** `move` is { axis, layer, slip } while a belt slides, in tiles; `wave` lets the caterpillar breathe. */
    function draw({ move, clock, dt, wave }) {
      const base = whole();
      const list = [{ mesh: garden }, { mesh: wood, at: mul(base, place(0, 0, 0, { s: dims.map((d) => d - 0.06) })), shine: 0.1 }];
      const box = L.boxOf(dims);
      const moving = new Map();
      if (move && move.slip) {
        const belt = box.belts[move.axis][move.layer];
        const n = belt.length;
        const k = Math.floor(move.slip);
        const part = move.slip - k;
        const slid = L.slide(dims, state, [move.axis, move.layer, k]);
        belt.forEach(([cell, d], i) => {
          const from = box.cells[cell];
          const [, after] = belt[(i + 1) % n];
          let at = frameOf(from.at, slid.up[cell], from.out);
          if (after === d) { const v = L.vector(d); at = mul(place(...v.map((x) => x * 2 * part)), at); } else {
            const o = L.vector(from.out); // round the edge: a quarter turn about the line one tile below
            const p = from.at.map((x, j) => x - o[j]);
            at = mul(mul(mul(place(...p), about(move.axis, part * Math.PI / 2)), place(...p.map((x) => -x))), at);
          }
          moving.set(cell, true);
          push(list, slid.kind[cell], slid.home[cell], mul(base, at), mul(base, at));
        });
      }
      const line = wave ? L.trace(dims, state) : [];
      box.cells.forEach((c, i) => {
        if (moving.has(i)) return;
        const under = mul(base, frameOf(c.at, state.up[i], c.out));
        let at = under;
        const k = line.indexOf(i);
        if (k >= 0) at = mul(at, place(0, 0, 0, { s: [1, 1, 1 + Math.max(0, Math.sin(clock * 7 - k * 0.7)) * 0.4] }));
        push(list, state.kind[i], state.home[i], under, at);
      });
      for (const f of flies) {
        f.t += dt;
        if (f.t < 0) continue;
        const p = [Math.cos(f.a + f.t * 0.9) * (1.3 + f.t * f.v), HIGH + 0.4 + f.t * f.up + Math.sin(f.t * 5 + f.a) * 0.2, Math.sin(f.a + f.t * 0.9) * (1.3 + f.t * f.v)];
        const how = place(...p, { ry: -f.a - f.t * 0.9 + Math.PI, s: 0.75 });
        const flap = Math.sin(clock * 17 + f.a * 3) * 0.95;
        list.push({ mesh: trunk, at: how });
        for (const s of [1, -1]) list.push({ mesh: wing, at: mul(how, place(0, 0, 0, { rz: s * flap, s: [s, 1, 1] })), tint: f.color, glow: 0.35 });
      }
      flies = flies.filter((f) => f.t < 5);
      const dark = night.matches;
      solid.draw(list, { eye, to, angle: ANGLE, near: 0.5, end: 160, sun: [0.42, 0.9, 1], sunC: dark ? '#6a7088' : '#a89c86', skyC: dark ? '#767f9c' : '#aeb8be', lowC: dark ? '#4c566a' : '#7d887c', haze: dark ? '#22355a' : '#cfe9f2', far: dark ? 40 : 58, focus: [0, 1.2, 0], reach: 5.8 });
    }

    return {
      draw, resize, spin, pick, seen,
      set(size, s, fresh, path) {
        if (path) { order = path; long = Math.max(...path) + 1; }
        dims = size;
        state = s;
        if (fresh) {
          // Begin so that one sees where the caterpillar belongs.
          const { out } = L.boxOf(dims).cells[order.indexOf(0)]; // the side where the head belongs
          let best = -Infinity;
          let good = null;
          for (let k = 0; k < 4; k++) for (const dy of [0.42, -0.42]) {
            look = place();
            spin(0.62 + (k * Math.PI) / 2, dy);
            const v = L.vector(out);
            const [y, z] = [1, 2].map((i) => look[i] * v[0] + look[4 + i] * v[1] + look[8 + i] * v[2]);
            const fit = z + y * 0.25 + (dy > 0 ? 0.15 : 0);
            if (fit > best) { best = fit; good = look; }
          }
          look = good;
          flies = [];
        }
      },
      get look() { return look; },
      set look(m) { look = m; },
      party() { flies = WINGS.flatMap((color, i) => [0, 1].map((k) => ({ a: i * 1.05 + k * 0.5, t: -i * 0.13 - k * 0.35, v: 0.5 + ((i * 7) % 5) * 0.12, up: 0.25 + ((i * 3 + k) % 4) * 0.12, color }))); },
      get busy() { return flies.length > 0; },
    };
  };
})(window);
