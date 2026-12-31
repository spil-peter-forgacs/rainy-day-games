/* The tunnel in 3D: arches in all colours of the rainbow, and the balls that come out of the light at its end. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, create, unit } = root.Solid;
  const PALETTE = [['red', '#e8383d'], ['yellow', '#ffcf2b'], ['blue', '#2f62ea'], ['aqua', '#27cdb8'], ['purple', '#8f43dc'], ['pink', '#ff86bf']].map(([name, hex]) => ({ name, hex }));
  const EYE = [0, 0.7, 9.4];
  const TO = [0, -0.25, 0];
  const [W, H] = [L.COLS / 2 + 0.25, L.ROWS / 2 + 0.25];

  /** One mark per colour, lying on the front of a ball. */
  function marks() {
    const flat = (list) => { const s = new Shape().ink('#0d232b'); for (const poly of list) for (let i = 1; i + 1 < poly.length; i++) s.tri([...poly[0], 0], [...poly[i], 0], [...poly[i + 1], 0], [0, 0, 1]); return s; };
    const ring = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * 6.2832) * r, Math.sin(turn + (i / n) * 6.2832) * r]);
    const bar = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]];
    return [flat([ring(16, 0.17)]), flat([ring(3, 0.22, 1.571)]), flat([bar(0.15, 0.15)]), flat([bar(0.2, 0.07), bar(0.07, 0.2)]), flat([ring(4, 0.22)]), flat([[[0, -0.2], [0.2, 0.05], [0.1, 0.17], [0, 0.09]], [[0, -0.2], [0, 0.09], [-0.1, 0.17], [-0.2, 0.05]]])];
  }

  function tunnel(dark) {
    const s = new Shape();
    const colours = dark ? ['#8c3d52', '#8f5a3c', '#8d7a38', '#3f7a52', '#3a6d97', '#5b4a94'] : ['#f58a9b', '#ffb483', '#ffe08a', '#a5dda0', '#92cdf2', '#b9a6ee'];
    // The profile, against the clock: a floor, straight sides and a round roof.
    const line = [[-W, -H], [W, -H], [W, H * 0.6]];
    for (let i = 1; i < 10; i++) line.push([Math.cos((i / 10) * Math.PI) * W, H * 0.6 + Math.sin((i / 10) * Math.PI) * (H * 0.4 + 0.7)]);
    line.push([-W, H * 0.6]);
    const out = 0.35;
    for (let k = 0; k < 26; k++) {
      const [z0, z1] = [6 - k, 5 - k];
      line.forEach(([x, y], i) => {
        const [p, q] = line[(i + 1) % line.length];
        s.ink(i ? colours[k % 6] : dark ? ['#4a5a72', '#53647c'][k % 2] : ['#d8e4ea', '#e6eff3'][k % 2]);
        s.quad([x, y, z0], [x, y, z1], [p, q, z1], [p, q, z0]);
        if (!i || k % 2) return; // every second arch stands out a little
        const n = unit([(x + p) / 2, (y + q) / 2 - 0.4, 0]);
        const [a, b] = [[x - n[0] * 0.12, y - n[1] * 0.12], [p - n[0] * 0.12, q - n[1] * 0.12]];
        s.ink(dark ? '#a9b8cc' : '#ffffff').quad([...a, z0], [...a, z0 - 0.22], [...b, z0 - 0.22], [...b, z0]).quad([x, y, z0], [...a, z0], [...b, z0], [p, q, z0]);
      });
    }
    const far = -20 - out;
    for (let i = 1; i + 1 < line.length; i++) s.ink(dark ? '#8fa6d8' : '#fffbe6').tri([...line[0], far], [...line[i], far], [...line[i + 1], far], [0, 0, 1]);
    return s;
  }

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: false });
    if (!solid) return null;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const ball = solid.mesh(new Shape().ink('#ffffff').ball(0, 0, 0, 0.48, { n: 14 }));
    const round = solid.mesh(new Shape().ink('#ffffff').ball(0, 0, 0, 0.48, { n: 30 })); // for the near ones
    const drop = solid.mesh(new Shape().ink('#ffffff').ball(0, 0, 0, 1, { n: 7 }));
    const signs = marks().map((m) => solid.mesh(m));
    const rays = new Shape().ink('#ff9d1e');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; const p = (t, r, z) => [Math.cos(a + t) * r, Math.sin(a + t) * r, z]; for (const z of [0.12, -0.12]) rays.tri(p(-0.2, 0.42, 0), p(0.2, 0.42, 0), p(0, 0.62, z), [0, 0, Math.sign(z)]); }
    const crown = solid.mesh(rays);
    const pane = new Shape().ink('#ffffff');
    for (const [x, y, w, h] of [[0, -H, 2 * W, 0.12], [-W + 0.05, -H, 0.12, H * 1.6], [W - 0.05, -H, 0.12, H * 1.6]]) pane.box(x, y, 0, w, h, 0.05);
    const frame = solid.mesh(pane);
    const ringShape = new Shape().ink('#ffffff');
    for (let i = 0; i < 24; i++) { const [a, b] = [(i / 24) * 6.2832, ((i + 1) / 24) * 6.2832]; ringShape.quad([Math.cos(a) * 0.44, Math.sin(a) * 0.44, 0], [Math.cos(a) * 0.54, Math.sin(a) * 0.54, 0], [Math.cos(b) * 0.54, Math.sin(b) * 0.54, 0], [Math.cos(b) * 0.44, Math.sin(b) * 0.44, 0]); }
    const ring = solid.mesh(ringShape);
    const tunnels = {};
    let symbols = false;
    let pops = [];
    let falls = [];
    let drops = [];
    let clock = 0;
    let joy = 0; // after winning the sun comes through the tunnel
    let slide = 1;
    let shake = 0;
    let box = { w: 1, h: 1, angle: 1 };

    function layout() {
      const b = stage.getBoundingClientRect();
      solid.resize(b.width, b.height);
      const deep = EYE[2] - 0.3;
      const high = Math.max(H * 2 + 0.7, ((W * 2 + 0.1) * b.height) / b.width);
      box = { w: b.width, h: b.height, angle: 2 * Math.atan(high / 2 / deep) };
    }

    /** The way one looks through a point of the stage, as a direction of length 1. */
    function ray(x, y) {
      const z = unit([EYE[0] - TO[0], EYE[1] - TO[1], EYE[2] - TO[2]]);
      const up = [0, z[2], -z[1]];
      const t = Math.tan(box.angle / 2);
      const [a, b] = [((x / box.w) * 2 - 1) * t * (box.w / box.h), (1 - (y / box.h) * 2) * t];
      return unit([a, up[1] * b - z[1], up[2] * b - z[2]]);
    }
    /** The direction of a shot at what one sees at x, y. */
    function aimAt(s, x, y) {
      const d = ray(x, y);
      let best = 40;
      s.layers.forEach((l, k) => l.cells.forEach((v, i) => {
        if (v === L.NONE) return;
        const p = L.at(s, k, i).map((q, j) => q - EYE[j]);
        const along = p[0] * d[0] + p[1] * d[1] + p[2] * d[2];
        const off = p[0] ** 2 + p[1] ** 2 + p[2] ** 2 - along * along;
        if (off < 0.3) best = Math.min(best, along - Math.sqrt(0.3 - off));
      }));
      if (best === 40) best = (EYE[2] - L.nearest(s) + 0.8) / -d[2];
      return unit(EYE.map((e, j) => e + d[j] * best - L.SHOOTER[j]));
    }
    const project = (p) => { const q = solid.project(...p); return q ? [q[0] * box.w, q[1] * box.h] : [0, 0]; };

    function draw(s, dt, aim) {
      const dark = night.matches;
      if (!reduced.matches) clock += dt;
      slide = Math.min(1, slide + dt * 7);
      shake = Math.max(0, shake - dt);
      const list = [{ mesh: tunnels[dark] || (tunnels[dark] = solid.mesh(tunnel(dark))), glow: 0.72, shade: false }];
      const put = (x, y, z, v, size = 1) => {
        if (v === L.SUN) list.push({ mesh: ball, at: place(x, y, z, { s: size * 0.92 }), tint: '#ffe45c', glow: 0.65, shine: 0.4 }, { mesh: crown, at: place(x, y, z, { rz: clock * 0.8, s: size }), glow: 0.5, shade: false });
        else {
          list.push({ mesh: z > 1 ? round : ball, at: place(x, y, z, { s: size }), tint: PALETTE[v].hex, shine: 0.75, glow: 0.12 });
          if (symbols) { const d = unit([EYE[0] - x, EYE[1] - y, EYE[2] - z]); list.push({ mesh: signs[v], at: place(x + d[0] * 0.49 * size, y + d[1] * 0.49 * size, z + d[2] * 0.49 * size, { ry: Math.atan2(d[0], d[2]), rx: -Math.asin(d[1]), s: size }), tint: v === 2 || v === 4 ? '#ffffff' : '#ffffff', glow: 1, shade: false }); }
        }
      };
      s.layers.forEach((l, k) => l.cells.forEach((v, i) => { if (v !== L.NONE) put(...L.at(s, k, i), v); }));
      if (s.won) {
        joy = Math.min(1, joy + dt * 0.8);
        const k = joy * joy * (3 - 2 * joy);
        const [y, z] = [0.6 + (reduced.matches ? 0 : Math.sin(clock * 3) * 0.12), -15 + k * 13];
        list.push({ mesh: round, at: place(0, y, z, { s: 3.4 }), tint: '#ffe45c', glow: 0.8, shade: false }, { mesh: crown, at: place(0, y, z - 0.2, { rz: clock * 0.6, s: 3.9 }), glow: 0.8, shade: false });
        const skin = (a, b, s) => place(a, y + b, z + Math.sqrt(Math.max(0, 1.63 ** 2 - a * a - b * b)), { s }); // on the front of the sun
        for (const side of [-1, 1]) list.push({ mesh: drop, at: skin(side * 0.52, 0.34, 0.15), tint: '#12323b', glow: 1, shade: false });
        for (let i = 0; i <= 18; i++) { const a = Math.PI + 0.5 + (i / 18) * (Math.PI - 1); list.push({ mesh: drop, at: skin(Math.cos(a) * 0.82, 0.1 + Math.sin(a) * 0.72, 0.085), tint: '#12323b', glow: 1, shade: false }); }
      } else joy = 0;
      const danger = Math.max(0, Math.min(1, (L.nearest(s) - L.LIMIT + 2.4) / 2));
      list.push({ mesh: frame, at: place(0, 0, L.LIMIT + 0.5), tint: danger > 0.02 ? '#e8336d' : '#ffffff', glow: 1, alpha: 0.35 + danger * (0.5 + (reduced.matches ? 0 : Math.sin(clock * 9) * 0.14)), shade: false });
      if (aim) {
        const way = L.trace(s, aim);
        if (way) {
          for (let f = 1; f < way.far - 0.3; f += 0.75) list.push({ mesh: drop, at: place(...L.SHOOTER.map((q, j) => q + aim[j] * f), { s: 0.07 }), tint: dark ? '#ffffff' : '#12323b', glow: 1, shade: false });
          const p = L.at(s, ...way.spot);
          list.push({ mesh: ball, at: place(...p), tint: PALETTE[s.now].hex, glow: 0.6, alpha: 0.5, shade: false }, { mesh: ring, at: place(p[0], p[1], p[2] + 0.5), tint: '#ffffff', glow: 1, alpha: 0.95, shade: false });
        }
      }
      if (s.ball) put(...L.SHOOTER.map((q, j) => q + s.ball.d[j] * s.ball.far), s.ball.color);
      // The ball in hand and the next one.
      const e = 1 - (1 - slide) ** 3;
      const [x, y, z] = L.SHOOTER;
      put(x - 0.95 * (1 - e), y, z, s.now, 0.62 + 0.38 * e);
      put(x - 0.95, y - 0.06, z, s.next, 0.6 * e);
      for (const p of pops) {
        const before = p.t;
        p.t += dt;
        if (p.t < 0) { put(p.x, p.y, p.z, p.c); continue; }
        if (before < 0) for (let i = 0; i < 4; i++) drops.push({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - 0.5) * 7, vy: Math.random() * 5, vz: Math.random() * 6, c: p.c, r: 0.05 + Math.random() * 0.07, t: 0 });
        const k = Math.min(1, p.t / 0.2);
        list.push({ mesh: ball, at: place(p.x, p.y, p.z, { s: 1 + k * (p.c === L.SUN ? 2 : 0.5) }), tint: p.c === L.SUN ? '#ffe45c' : PALETTE[p.c].hex, glow: 0.8, alpha: 0.7 * (1 - k), shade: false });
      }
      pops = pops.filter((p) => p.t < 0.2);
      for (const f of falls) {
        if ((f.t += dt) > 0) { f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.y < -H + 0.45 && f.vy < 0) { f.y = -H + 0.45; f.vy *= -0.55; } }
        put(f.x, f.y, f.z, f.c, Math.min(1, Math.max(0.01, (1.5 - f.t) * 4)));
      }
      falls = falls.filter((f) => f.t < 1.45);
      for (const d of drops) { d.t += dt; d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; list.push({ mesh: drop, at: place(d.x, d.y, d.z, { s: d.r }), tint: d.c === L.SUN ? '#ffc021' : PALETTE[d.c].hex, glow: 0.4, shade: false }); }
      drops = drops.filter((d) => d.t < 0.6);
      const wobble = shake > 0 && !reduced.matches ? Math.sin(shake * 60) * 0.12 * shake : 0;
      solid.draw(list, {
        eye: [EYE[0] + wobble, EYE[1], EYE[2]], to: TO, angle: box.angle, near: 1, end: 60,
        sun: [0.25, 0.8, 0.75], sunC: dark ? '#8f94b4' : '#a8a08c', skyC: dark ? '#7580a4' : '#c2c8cc', lowC: dark ? '#4c5574' : '#98a3aa', haze: dark ? '#5d74a8' : '#fff6da', far: 34, focus: [0, 0, -2.5], reach: 6.5,
      });
    }

    return {
      layout, draw, aimAt, project,
      slide() { slide = reduced.matches ? 1 : 0; },
      shake() { shake = 0.5; },
      setSymbols(on) { symbols = on; },
      clear() { pops = []; falls = []; drops = []; slide = 1; },
      busy: () => pops.length + falls.length + drops.length > 0 || slide < 1 || shake > 0,
      burst({ at, popped, fallen }) {
        if (reduced.matches) return;
        const away = (p) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]);
        for (const p of popped) pops.push({ x: p[0], y: p[1], z: p[2], c: p[3], t: -away(p) * 0.05 });
        for (const p of fallen) falls.push({ x: p[0], y: p[1], z: p[2], c: p[3], t: -0.1 - away(p) * 0.02, vx: (Math.random() - 0.5) * 2, vy: Math.random() * 1.5, vz: 1 + Math.random() * 3 });
      },
    };
  };
  root.Balls = { PALETTE };
})(window);
