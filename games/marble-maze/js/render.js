/* The board in 3D on the kitchen table. The board's y is z here, and its middle is 0, 0. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, create, mul } = root.Solid;
  const TURN = Math.PI * 2;
  const PX = 96; // painted points for a cell
  const LEAN = 0.2; // the most the board tilts, in radians

  root.createView = function (canvas) {
    const solid = create(canvas, { alpha: false });
    if (!solid) return null;
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let maze = null;
    let parts = null;
    let spin = place(); // how the marble has rolled
    let last = null;
    let [wide, high] = [1, 1];
    let stars = [];

    const marble = solid.mesh((() => { // glass with a twist of colour in it
      const s = new Shape();
      const n = 26;
      const p = (i, k) => { const [a, b] = [(i / n) * TURN, (k / 13) * Math.PI]; return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]; };
      for (let k = 0; k < 13; k++) for (let i = 0; i < n; i++) { const twist = (i + k * 1.4) % (n / 2); s.ink(twist < 3 ? '#ffffff' : twist < 5 ? '#ffd034' : '#e2436c'); const [a, b, c, d] = [p(i, k), p(i + 1, k), p(i + 1, k + 1), p(i, k + 1)]; for (const v of [a, b, c, a, c, d]) s.point(v, v); }
      return s;
    })());
    const ringMesh = solid.mesh((() => { const s = new Shape().ink('#ffc93c'); for (let i = 0; i < 28; i++) { const [a, b] = [i, i + 1].map((k) => (k / 28) * TURN); const p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; s.quad(p(a, 0.36, 0.04), p(a, 0.28, 0.04), p(b, 0.28, 0.04), p(b, 0.36, 0.04)); } return s; })());
    const starMesh = solid.mesh((() => { const s = new Shape().ink('#ffd034'); const pts = Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.1 : 0.24; const a = (i / 10) * TURN; return [Math.sin(a) * r, Math.cos(a) * r]; }); s.slab(pts, -0.035, 0.035); return s; })());
    const bit = solid.mesh(new Shape().box(0, -0.5, 0, 1, 1, 0.3));

    /** The floor of the board with its holes, painted. */
    function floor() {
      const c = document.createElement('canvas');
      c.width = maze.cols * PX;
      c.height = maze.rows * PX;
      const g = c.getContext('2d');
      g.scale(PX, PX);
      g.fillStyle = '#f0d3a2';
      g.fillRect(0, 0, maze.cols, maze.rows);
      for (let x = 0; x < maze.cols * 2; x++) { g.fillStyle = ['#eecb95', '#f3d9ab', '#ebc78f', '#f1d2a0'][(x * 7) % 4]; g.fillRect(x / 2, 0, 0.49, maze.rows); }
      g.lineWidth = 0.012;
      g.strokeStyle = 'rgba(150,100,45,.28)';
      for (let i = 0; i < maze.cols * 7; i++) { const x = ((i * 0.618) % 1) * maze.cols; const y = ((i * 0.377) % 1) * maze.rows; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 0.05, y + 0.4, x - 0.05, y + 0.8, x + 0.02, y + 1.3); g.stroke(); }
      const disc = (x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };
      disc(...maze.start, 0.34, 'rgba(47,111,143,.2)');
      const [gx, gy] = maze.goal;
      disc(gx, gy, 0.4, '#57a546');
      disc(gx, gy, 0.33, '#8fd873');
      for (const [x, y] of maze.holes) {
        disc(x, y, L.HOLE + 0.055, '#c08a4d');
        const deep = g.createRadialGradient(x, y - 0.06, 0.02, x, y, L.HOLE);
        deep.addColorStop(0, '#1c120a');
        deep.addColorStop(0.75, '#2e1d10');
        deep.addColorStop(1, '#5a3a20');
        disc(x, y, L.HOLE, deep);
        g.beginPath(); g.arc(x, y, L.HOLE - 0.02, Math.PI * 0.15, Math.PI * 0.85); g.strokeStyle = 'rgba(240,200,140,.55)'; g.lineWidth = 0.035; g.stroke();
      }
      return c;
    }
    function cloth() {
      const c = document.createElement('canvas');
      c.width = c.height = 1024;
      const g = c.getContext('2d');
      const dark = night.matches;
      g.fillStyle = dark ? '#2c4a55' : '#e9f1f0';
      g.fillRect(0, 0, 1024, 1024);
      g.fillStyle = dark ? 'rgba(120,175,195,.18)' : 'rgba(79,143,176,.32)';
      for (let i = 0; i < 64; i += 2) { g.fillRect(i * 16, 0, 16, 1024); g.fillRect(0, i * 16, 1024, 16); }
      return c;
    }
    function setMaze(next) {
      if (parts) { for (const m of [parts.wood, parts.top]) m.free(); solid.free(parts.paint); }
      maze = next;
      const [cx, cy] = [maze.cols / 2, maze.rows / 2];
      const top = new Shape();
      const corner = (x, z, u, v) => top.point([x, 0, z], [0, 1, 0], [u, v]);
      corner(-cx, cy, 0, 1); corner(cx, cy, 1, 1); corner(cx, -cy, 1, 0); corner(-cx, cy, 0, 1); corner(cx, -cy, 1, 0); corner(-cx, -cy, 0, 0);
      const wood = new Shape();
      for (const [x1, y1, x2, y2] of maze.walls) {
        const edge = (x1 === x2 && (x1 === 0 || x1 === maze.cols)) || (y1 === y2 && (y1 === 0 || y1 === maze.rows));
        if (edge) continue;
        wood.ink('#a8632f').box((x1 + x2) / 2 - cx, -0.02, (y1 + y2) / 2 - cy, x2 - x1 + L.WALL * 2, 0.3, y2 - y1 + L.WALL * 2);
        wood.ink('#c98148').box((x1 + x2) / 2 - cx, 0.28, (y1 + y2) / 2 - cy, x2 - x1 + L.WALL * 2, 0.025, y2 - y1 + L.WALL * 2);
      }
      const t = 0.34;
      wood.ink('#7f4722');
      for (const k of [-1, 1]) { wood.box(k * (cx + t / 2 - L.WALL), -0.4, 0, t, 0.8, maze.rows + t * 2 - L.WALL * 2); wood.box(0, -0.4, k * (cy + t / 2 - L.WALL), maze.cols - L.WALL * 2, 0.8, t); }
      wood.ink('#935529');
      for (const k of [-1, 1]) { wood.box(k * (cx + t / 2 - L.WALL), 0.4, 0, t - 0.08, 0.03, maze.rows + t * 2 - 0.2); wood.box(0, 0.4, k * (cy + t / 2 - L.WALL), maze.cols, 0.03, t - 0.08); }
      wood.ink('#6b3a1b').box(0, -0.4, 0, maze.cols, 0.36, maze.rows);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) wood.ink('#d9a45a').ball(a * (cx + t / 2 - L.WALL), 0.42, b * (cy + t / 2 - L.WALL), 0.1, { n: 12, to: 0.5, tall: 0.7 });
      if (!setMaze.table) { const s = new Shape(); const put = (x, z, u, v) => s.point([x, 0, z], [0, 1, 0], [u, v]); put(-26, 26, 0, 1); put(26, 26, 1, 1); put(26, -26, 1, 0); put(-26, 26, 0, 1); put(26, -26, 1, 0); put(-26, -26, 0, 0); setMaze.table = { mesh: solid.mesh(s), paint: solid.picture(cloth()) }; }
      parts = { top: solid.mesh(top), wood: solid.mesh(wood), paint: solid.picture(floor()) };
      spin = place();
      last = null;
      stars = [];
    }
    function resize(w, h) { [wide, high] = [w, h]; solid.resize(w, h); }

    function show(s, clock) {
      if (!maze) return;
      const board = place(0, 0.55, 0, { rx: s.ly * LEAN, rz: -s.lx * LEAN });
      const [cx, cy] = [maze.cols / 2, maze.rows / 2];
      const [x, z] = [s.x - cx, s.y - cy];
      if (last) {
        const [dx, dz] = [x - last[0], z - last[1]];
        const d = Math.hypot(dx, dz);
        if (d > 1e-5 && d < 0.5) { const a = d / L.R; const [ax, az] = [dz / d, -dx / d]; const [c, i] = [Math.cos(a), Math.sin(a)]; const k = 1 - c; spin = mul(new Float32Array([c + ax * ax * k, az * i, ax * az * k, 0, -az * i, c, ax * i, 0, ax * az * k, -ax * i, c + az * az * k, 0, 0, 0, 0, 1]), spin); }
      }
      last = [x, z];
      const small = 1 - s.sink * 0.45;
      const list = [
        { mesh: setMaze.table.mesh, picture: setMaze.table.paint },
        { mesh: parts.wood, at: board, shine: 0.18 },
        { mesh: parts.top, at: board, picture: parts.paint, shine: 0.12 },
        { mesh: marble, at: mul(mul(board, place(x, L.R * small - s.sink * 0.16, z, { s: L.R * small })), spin), shine: 1.1, tint: s.sink > 0.4 ? '#8a8a8a' : '#ffffff' },
      ];
      maze.rings.forEach((r, i) => list.push({ mesh: ringMesh, at: mul(board, place(r[0] - cx, i <= s.ring ? 0 : 0.03 + Math.sin(clock * 3 + i) * 0.02, r[1] - cy)), tint: i <= s.ring ? '#9adf8a' : '#ffffff', glow: 0.35, shade: false }));
      const g = maze.goal;
      list.push({ mesh: starMesh, at: mul(board, place(g[0] - cx, 0.36 + (s.over ? Math.min(1.5, (clock - show.won) * 2) : Math.sin(clock * 2.5) * 0.05), g[1] - cy, { ry: clock * 1.2, s: 1.15 })), shine: 0.5, glow: 0.2 });
      if (!s.over) show.won = clock;
      stars = stars.filter((b) => clock - b.t < 1.4);
      for (const b of stars) { const t = clock - b.t; list.push({ mesh: bit, at: place(b.x + b.vx * t, 1 + b.vy * t - 4 * t * t, b.z + b.vz * t, { rx: t * 7, rz: t * 5, s: 0.13 }), tint: b.color, shade: false }); }
      // The eye stands so far away that the whole board can be seen.
      const angle = 0.72;
      const aspect = wide / high;
      const [w, h] = [maze.cols + 1.7, maze.rows + 1.5];
      const far = Math.max(h / 2 / Math.tan(angle / 2), w / 2 / Math.tan(angle / 2) / aspect) * 0.985 + 0.9;
      solid.draw(list, {
        eye: [0, far * 0.955, far * 0.3], to: [0, 0.2, 0.12], angle, sun: [-0.45, 1, 0.3], sunC: night.matches ? '#a89a80' : '#a5977e', skyC: night.matches ? '#7d8a98' : '#858f99', lowC: '#6a6259', haze: night.matches ? '#16292f' : '#dfeaea', far: 90, focus: [0, 0, 0], reach: Math.max(w, h) * 0.75,
      });
    }
    function party(clock) { for (let i = 0; i < 40; i++) stars.push({ x: maze.goal[0] - maze.cols / 2, z: maze.goal[1] - maze.rows / 2, vx: (Math.random() - 0.5) * 5, vz: (Math.random() - 0.5) * 5, vy: 3 + Math.random() * 3, color: ['#ff86bf', '#ffd034', '#6fb8ff', '#8fe06a', '#ffffff'][i % 5], t: clock }); }
    return { setMaze, resize, show, party, celebrating: () => stars.length > 0 };
  };
})(window);
