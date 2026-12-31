/* The cube in 3D, on a tree stump in the garden. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, mul, unit, cross, create } = root.Solid;
  const TURN = Math.PI * 2;
  const CELL = 192; // points for one sticker
  const ANGLE = 0.62;
  // A leaf and a caterpillar for each side: +x, -x, +y, -y, +z, -z. Leaves differ in brightness, caterpillars in pattern.
  const FACES = [
    { leaf: '#e2433f', body: ['#ffd9a8', '#ffb35c'], flower: '#fff3c4' },
    { leaf: '#ff9a2e', body: ['#8a4fc9', '#b98af0'], flower: '#ffffff' },
    { leaf: '#fff4d2', body: ['#58b368', '#8fd46a'], flower: '#ff86bf' },
    { leaf: '#ffd034', body: ['#e2504a', '#ff8f6a'], flower: '#ffffff' },
    { leaf: '#4fae58', body: ['#ffe066', '#fff3b0'], flower: '#ffffff' },
    { leaf: '#3f7fe0', body: ['#ff9ac6', '#ffd0e4'], flower: '#ffe066' },
  ];

  /** One picture for all six sides of a cube of n by n: every side a caterpillar that curls round a flower. */
  function paint(n) {
    const c = document.createElement('canvas');
    const size = n * CELL;
    c.width = 3 * size;
    c.height = 2 * size;
    const g = c.getContext('2d');
    g.lineCap = g.lineJoin = 'round';
    FACES.forEach((face, i) => {
      g.save();
      g.translate((i % 3) * size, Math.floor(i / 3) * size);
      g.fillStyle = face.leaf;
      g.fillRect(0, 0, size, size);
      const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };
      // Veins of the leaf.
      g.strokeStyle = 'rgba(255,255,255,.28)';
      g.lineWidth = size * 0.012;
      for (let k = -1; k < 3; k++) for (const s of [0, 1]) { g.beginPath(); g.moveTo(size * (0.1 + k * 0.3), size * (s ? 0.96 : 0.04)); g.lineTo(size * (0.3 + k * 0.3), size * 0.5); g.stroke(); }
      const mid = size / 2;
      const r = n === 2 ? size * 0.27 : size / 3;
      const thick = n === 2 ? CELL * 0.3 : CELL * 0.34;
      const many = n === 2 ? 12 : 16;
      const at = (k) => { const a = -Math.PI * 0.75 + (k / many) * TURN * 0.93; const w = n === 3 ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) ** 0.62 : 1; return [mid + Math.cos(a) * r * w, mid + Math.sin(a) * r * w]; };
      for (let k = many - 1; k > 0; k--) { // feet, then rings from the tail to the head
        const [x, y] = at(k);
        for (const s of [-1, 1]) { const [dx, dy] = [(x - mid) / r, (y - mid) / r]; disc(x + dx * s * thick * 0.92, y + dy * s * thick * 0.92, thick * 0.2, '#12323b'); }
      }
      for (let k = many - 1; k > 0; k--) { const [x, y] = at(k); const t = thick * (k > many - 3 ? 0.78 : 1); disc(x, y, t + size * 0.008, 'rgba(18,50,59,.55)'); disc(x, y, t, face.body[k % 2]); disc(x - t * 0.25, y - t * 0.3, t * 0.26, 'rgba(255,255,255,.4)'); }
      const [x, y] = at(0);
      const h = thick * 1.22;
      g.strokeStyle = '#12323b';
      g.lineWidth = size * 0.016;
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(x + s * h * 0.3, y - h * 0.7); g.quadraticCurveTo(x + s * h * 0.4, y - h * 1.15, x + s * h * 0.75, y - h * 1.18); g.stroke(); disc(x + s * h * 0.78, y - h * 1.18, h * 0.13, '#12323b'); }
      disc(x, y, h + size * 0.008, 'rgba(18,50,59,.55)');
      disc(x, y, h, face.body[1]);
      for (const s of [-1, 1]) { disc(x + s * h * 0.36, y - h * 0.12, h * 0.25, '#fff'); disc(x + s * h * 0.38, y - h * 0.08, h * 0.14, '#12323b'); disc(x + s * h * 0.62, y + h * 0.3, h * 0.16, 'rgba(255,110,130,.55)'); }
      g.beginPath();
      g.arc(x, y + h * 0.18, h * 0.34, 0.25, Math.PI - 0.25);
      g.stroke();
      // The flower in the middle looks the same from all sides.
      const f = n === 2 ? CELL * 0.24 : CELL * 0.36;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TURN; disc(mid + Math.cos(a) * f * 0.72, mid + Math.sin(a) * f * 0.72, f * 0.34, face.flower); }
      disc(mid, mid, f * 0.42, '#e59a1c');
      g.restore();
    });
    return c;
  }
  // For each side: the axes that run right and down on its picture, seen from outside.
  const FRAME = [
    [[0, 0, -1], [0, -1, 0]], [[0, 0, 1], [0, -1, 0]],
    [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1]],
    [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]],
  ];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const norm = (axis, way) => { const v = [0, 0, 0]; v[axis] = way; return v; };

  /** A block with rounded edges that carries its stickers. */
  function blockShape(n, home) {
    const s = new Shape().ink('#3a2a20');
    const [h, b] = [0.985, 0.13]; // half its size, and how much of the edge is cut
    const i = h - b;
    for (let axis = 0; axis < 3; axis++) for (const way of [-1, 1]) {
      const [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
      const pt = (a, c, d) => { const v = [0, 0, 0]; v[axis] = way * a; v[p] = c; v[q] = d; return v; };
      s.quad(pt(h, -i, -i), pt(h, i, -i), pt(h, i, i), pt(h, -i, i));
      for (const w2 of [-1, 1]) { const e = (a, c, d) => { const v = [0, 0, 0]; v[axis] = a; v[p] = c; v[q] = d; return v; }; s.quad(e(way * h, w2 * i, -i), e(way * h, w2 * i, i), e(way * i, w2 * h, i), e(way * i, w2 * h, -i)); }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) s.tri([x * h, y * i, z * i], [x * i, y * h, z * i], [x * i, y * i, z * h]);
    return s;
  }
  function stickerShape(n, home) {
    const s = new Shape();
    const size = 2 * n;
    for (const [axis, way] of L.sides(n, home)) {
      const f = axis * 2 + (way > 0 ? 0 : 1);
      const [right, down] = FRAME[f];
      const out = norm(axis, way);
      const [cx, cy] = [(dot(home, right) + n) / size, (dot(home, down) + n) / size]; // middle of it on its picture
      const pts = [];
      const [half, round] = [0.86, 0.24];
      for (const [x, y, a] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= 5; k++) { const t = (a + k / 5) * Math.PI / 2; pts.push([x * (half - round) + Math.cos(t) * round, y * (half - round) + Math.sin(t) * round]); }
      const at = ([x, y], up) => [0, 1, 2].map((j) => right[j] * x + down[j] * y + out[j] * up);
      const uv = ([x, y]) => [((f % 3) + cx + x / size) / 3, (Math.floor(f / 3) + cy + y / size) / 2];
      pts.forEach((a, k) => {
        const b = pts[(k + 1) % pts.length];
        s.point(at([0, 0], 1.03), out, uv([0, 0])); s.point(at(a, 1.03), out, uv(a)); s.point(at(b, 1.03), out, uv(b));
        const side = unit([0, 1, 2].map((j) => right[j] * (a[0] + b[0]) + down[j] * (a[1] + b[1]) + out[j]));
        for (const [v, up] of [[a, 1.03], [b, 1.03], [b, 0.96], [a, 1.03], [b, 0.96], [a, 0.96]]) s.point(at(v, up), side, uv(v));
      });
    }
    return s;
  }

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: true });
    if (!solid) return null;
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const kits = {}; // n -> { picture, blocks }
    let cube = null;
    let kit = null;
    let look = null; // matrix: how the cube as a whole is turned
    let eye = [0, 5, 12];
    let flies = [];

    const garden = (() => {
      const s = new Shape();
      const r = root.Scenery.rng(4);
      s.ink('#8a5f3c').pillar(0, -1.15, 0, 3.35, 2.85, 0.95, 26).ink('#e3bd87').pillar(0, -0.2, 0, 2.85, 2.8, 0.08, 26);
      for (const [q, k] of [[2.2, '#cfa369'], [2.1, '#e3bd87'], [1.4, '#cfa369'], [1.3, '#e3bd87'], [0.6, '#cfa369'], [0.5, '#e3bd87']]) s.ink(k).pillar(0, -0.12, 0, q, q, 0.004 + (2.3 - q) * 0.002, 26);
      for (let i = 0; i < 9; i++) { const a = i * 0.7; s.ink('#7a5233').ball(Math.cos(a) * 3.1, -1.05, Math.sin(a) * 3.1, 0.62, { tall: 0.8, n: 8 }); }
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
    const HIGH = 2.35;
    const scale = () => 1.52 / cube.n;
    const to = [0, HIGH - 0.32, 0];

    function resize() {
      const box = stage.getBoundingClientRect();
      solid.resize(box.width, box.height);
      const aspect = box.width / box.height;
      const far = Math.max(10.4, 9 / Math.min(1.2, aspect)); // so that the cube always fits
      eye = [0, HIGH + far * 0.3, far * 0.95];
    }
    /** Turns the whole cube the way a finger moves, in radians to the right and down. */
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
        const k = (way * cube.n - o[axis]) / d[axis];
        const p = o.map((v, i) => v + d[i] * k);
        if (k > 0 && p.every((v, i) => i === axis || Math.abs(v) <= cube.n) && (!best || k < best.k)) best = { k, axis, way, at: p };
      }
      if (!best) return null;
      best.block = best.at.map((v, i) => (i === best.axis ? best.way * (cube.n - 1) : 2 * Math.min(cube.n - 1, Math.floor((v + cube.n) / 2)) - cube.n + 1));
      return best;
    }
    /** How a small way on the cube looks on the stage, in parts of its width and height. */
    function seen(at, along) {
      const m = whole();
      const p = [0, 0.05].map((k) => { const v = at.map((a, i) => a + along[i] * k); return solid.project(m[0] * v[0] + m[4] * v[1] + m[8] * v[2] + m[12], m[1] * v[0] + m[5] * v[1] + m[9] * v[2] + m[13], m[2] * v[0] + m[6] * v[1] + m[10] * v[2] + m[14]); });
      return [(p[1][0] - p[0][0]) * 20, (p[1][1] - p[0][1]) * 20];
    }

    /** `move` is { axis, layer, angle } while a layer turns. */
    function draw({ move, clock, dt }) {
      const base = whole();
      const list = [{ mesh: garden }];
      const bent = move ? about(move.axis, move.angle) : null;
      for (const [i, b] of cube.list.entries()) {
        let at = mul(place(...b.at), rows(b.m));
        if (move && L.layerOf(cube, b.at, move.axis) === move.layer) at = mul(bent, at);
        at = mul(base, at);
        list.push({ mesh: kit.blocks[i][0], at }, { mesh: kit.blocks[i][1], at, picture: kit.picture, shine: 0.25, glow: 0.12 });
      }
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
      solid.draw(list, { eye, to, angle: ANGLE, near: 0.5, end: 160, sun: [0.42, 0.9, 1], sunC: dark ? '#6a7088' : '#a89c86', skyC: dark ? '#767f9c' : '#aeb8be', lowC: dark ? '#4c566a' : '#7d887c', haze: dark ? '#22355a' : '#cfe9f2', far: dark ? 40 : 58, focus: [0, 1, 0], reach: 5.6 });
    }

    return {
      draw, resize, spin, pick, seen,
      setCube(c, fresh) {
        cube = c;
        if (!kits[c.n]) kits[c.n] = { picture: solid.picture(paint(c.n)), blocks: L.newCube(c.n).list.map((b) => [solid.mesh(blockShape(c.n, b.home)), solid.mesh(stickerShape(c.n, b.home))]) };
        kit = kits[c.n];
        if (fresh) { look = place(); spin(-0.62, 0.32); flies = []; }
      },
      get look() { return look; },
      set look(m) { look = m; },
      party() { flies = FACES.flatMap((f, i) => [0, 1].map((k) => ({ a: i * 1.05 + k * 0.5, t: -i * 0.13 - k * 0.35, v: 0.5 + ((i * 7) % 5) * 0.12, up: 0.25 + ((i * 3 + k) % 4) * 0.12, color: k ? f.body[0] : f.leaf }))); },
      get busy() { return flies.length > 0; },
    };
  };
})(window);
