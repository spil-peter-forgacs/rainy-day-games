/* The lake in 3D, seen from the end of the jetty. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const { Shape, place, between, create } = root.Solid;
  const TURN = Math.PI * 2;
  const SKY = {
    day: { roof: '#6dbbe6', haze: '#d3ebf2', sun: [0.5, 1, 0.35], sunC: '#aa9e84', skyC: '#9aa8b2', lowC: '#6d7a62', water: '#3f93b4', bed: '#5d8f86' },
    rain: { roof: '#7f98a6', haze: '#c3d0d4', sun: [0.2, 1, 0.3], sunC: '#4f5659', skyC: '#a3b0b6', lowC: '#6f7c74', water: '#4e7f93', bed: '#56796f' },
    evening: { roof: '#7a78b8', haze: '#ffc9a0', sun: [-0.75, 0.55, -0.5], sunC: '#c78a5c', skyC: '#a08f9c', lowC: '#6a5f5c', water: '#5a7f9c', bed: '#5f7a74' },
    night: { roof: '#0f1a3c', haze: '#2f4470', sun: [-0.45, 0.8, -0.3], sunC: '#6f80ac', skyC: '#6272a2', lowC: '#3d4a5c', water: '#3c7196', bed: '#4a7386' },
  };

  root.createView = function (canvas, stage) {
    const solid = create(canvas, { alpha: true });
    if (!solid) return null;
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let sky = SKY.day;
    let still = [];
    let rings = [];
    let drops = [];
    let leap = 0; // seconds since the fish jumped, 0 when it does not
    let yaw = 0; // where one looks
    let pitch = 0;
    let bend = 0;
    let show = null; // { id, cm, t }: the fish in the hand

    const fish = Object.fromEntries(L.FISH.map((f) => [f.id, solid.mesh(root.Fish.shape(f.id))]));
    const ball = solid.mesh(new Shape().ball(0, 0, 0, 1, { n: 14 }));
    const stick = solid.mesh(new Shape().pillar(0, 0, 0, 1, 1, 1, 8));
    const ring = solid.mesh((() => { const s = new Shape(); for (let i = 0; i < 36; i++) { const [a, b] = [i, i + 1].map((k) => (k / 36) * TURN); const p = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; s.quad(p(a, 1), p(a, 0.84), p(b, 0.84), p(b, 1)); } return s; })());
    const float = solid.mesh(new Shape().ink('#ffffff').ball(0, 0, 0, 0.13, { n: 14 }).ink('#e23b3f').ball(0, 0.012, 0, 0.133, { n: 14, to: 0.5 }).ink('#ffd034').pillar(0, 0.1, 0, 0.022, 0.022, 0.3, 7).ink('#e23b3f').ball(0, 0.42, 0, 0.04, { n: 7 }));
    const reel = solid.mesh(new Shape().ink('#c8a06a').pillar(0, -0.3, 0, 0.024, 0.02, 0.42, 9).ink('#3b4a52').pillar(0, 0.12, 0, 0.026, 0.026, 0.05, 9).ball(0.05, 0.02, 0, 0.05, { n: 10 }).ink('#e2504a').ball(0.1, 0.02, 0.03, 0.022, { n: 7 }));
    const lamp = solid.mesh(new Shape().ink('#5a4a36').pillar(0, 0, 0, 0.09, 0.09, 0.04, 9).pillar(0, 0.2, 0, 0.1, 0.02, 0.08, 9));
    const water = solid.mesh((() => {
      const s = new Shape();
      const rows = [0.5];
      while (rows[rows.length - 1] < 62) rows.push(rows[rows.length - 1] * 1.09 + 0.12);
      const n = 72;
      const p = (r, k) => [Math.sin((k / n) * TURN) * r, 0, -Math.cos((k / n) * TURN) * r];
      for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) { const [a, b, c, d] = [p(rows[i], k), p(rows[i], k + 1), p(rows[i + 1], k + 1), p(rows[i + 1], k)]; for (const v of [a, b, c, a, c, d]) s.point(v, [0, 1, 0]); }
      return s;
    })());
    const streaks = solid.mesh((() => { const s = new Shape(); const r = root.Scenery.rng(5); for (let i = 0; i < 260; i++) { const [a, d] = [r() * 2.6 - 1.3, 1.5 + r() * 13]; s.box(Math.sin(a) * d, r() * 10, -Math.cos(a) * d, 0.008 + d * 0.0012, 0.45, 0.008); } return s; })());

    function build() {
      for (const item of still) if (item.own) item.mesh.free();
      const random = root.Scenery.rng(level.number * 5 + 1);
      const range = (a, b) => a + random() * (b - a);
      const put = (shape, more = {}) => still.push({ mesh: solid.mesh(shape), own: true, ...more });
      still = [];

      // The bottom of the lake, and the land round it.
      const land = new Shape();
      const bank = (a) => 31 + Math.sin(a * 3 + level.number) * 2.4 + Math.sin(a * 7 + 1) * 1.1;
      const n = 90;
      const rows = [[-34, -2.6], [-7, -2.3], [-1.6, -0.7], [0, 0.12], [2, 0.6], [9, 1.2], [36, 2.2], [110, 2]];
      const at = (k, [r, y]) => { const a = (k / n) * TURN; const d = r < -30 ? 0.01 : bank(a) + r; return [Math.sin(a) * d, y + (r > 1 && r < 60 ? Math.sin(a * 9 + r) * 0.25 : 0), -Math.cos(a) * d]; };
      for (let i = 0; i < rows.length - 1; i++) for (let k = 0; k < n; k++) land.ink(i < 2 ? sky.bed : i === 2 ? '#d9c792' : ['#e2d3a0', '#82bd62', '#76b058', '#6aa757'][Math.min(3, i - 3)]).quad(at(k, rows[i]), at(k, rows[i + 1]), at(k + 1, rows[i + 1]), at(k + 1, rows[i]));
      put(land, { shade: false });

      const s = new Shape();
      const taken = [];
      const spot = (r, low, high) => { for (let i = 0; i < 40; i++) { const a = range(-2, 2); const d = bank(a) + range(low, high); const [x, z] = [Math.sin(a) * d, -Math.cos(a) * d]; if (taken.every(([p, q, o]) => Math.hypot(p - x, q - z) > r + o)) { taken.push([x, z, r]); return [x, 0.85 + (d - bank(a)) * 0.03, z, a]; } } return null; };
      const homes = [['#fbe3b5', '#c8553d'], ['#f6c9c2', '#5a62b0'], ['#d5e8ee', '#8f5a3c'], ['#e6dcf3', '#3f7f6a'], ['#fff0c9', '#c98a2f']];
      const windows = level.weather === 'night' || level.weather === 'evening' ? '#ffdf70' : '#c8e8f4';
      const lit = new Shape();
      homes.forEach(([wall, roof], i) => {
        const p = spot(2.6, 3, 7);
        if (!p) return;
        const how = { ry: -p[3] + range(-0.3, 0.3), s: 1.35 };
        for (const o of [s, lit]) o.at(p[0], p[1], p[2], how);
        s.ink(wall).box(0, -0.6, 0, 2.4, 2.3, 2).ink(roof).quad([-1.4, 1.6, 1.25], [1.4, 1.6, 1.25], [1.4, 2.8, 0], [-1.4, 2.8, 0]).quad([1.4, 1.6, -1.25], [-1.4, 1.6, -1.25], [-1.4, 2.8, 0], [1.4, 2.8, 0]);
        s.ink(wall).tri([1.2, 1.7, 1], [1.2, 1.7, -1], [1.2, 2.66, 0]).tri([-1.2, 1.7, -1], [-1.2, 1.7, 1], [-1.2, 2.66, 0]).ink('#7a4a2a').box(0.55, -0.3, 1, 0.55, 1.35, 0.08);
        lit.ink(windows).box(-0.55, 0.5, 1, 0.65, 0.65, 0.08);
        if (i % 2) s.ink('#a35b45').box(-0.8, 2, -0.4, 0.35, 1.1, 0.35);
        for (const o of [s, lit]) o.at();
      });
      const m = spot(2.4, 5, 9);
      if (m) { s.at(m[0], m[1], m[2], { ry: -m[3], s: 1.7 }).ink('#fbf1dc').pillar(0, -0.5, 0, 1.05, 0.7, 3.2, 8).ink('#c8413c').pillar(0, 2.7, 0, 0.9, 0, 0.9, 8).ink('#7a4a2a').box(0, -0.4, 0.85, 0.5, 1.2, 0.2); s.at(); level.mill = [m[0] + Math.sin(m[3] + Math.PI) * 1.6, m[1] + 4.4, m[2] - Math.cos(m[3] + Math.PI) * 1.6, -m[3]]; }
      for (let i = 0; i < 74; i++) {
        const p = spot(1.3, 1.6, 17);
        if (!p) continue;
        s.at(p[0], p[1], p[2], { ry: range(0, 6), s: range(1.1, 1.9) });
        if (i % 3 === 0) { s.ink('#7a5233').pillar(0, -0.4, 0, 0.16, 0.12, 1, 6); for (let q = 0; q < 3; q++) s.ink(['#2f7a4a', '#378854', '#41965e'][q]).pillar(0, 0.5 + q * 0.62, 0, 1 - q * 0.24, 0, 1.15, 8); } else {
          const leaf = [['#5fae58', '#76c069'], ['#7ab548', '#93c95c'], ['#e59a3c', '#f0b050'], ['#e58ab0', '#f3a9c6']][Math.floor(random() * (i % 5 ? 2 : 4))];
          s.ink('#8a5f3c').pillar(0, -0.4, 0, 0.18, 0.13, 1.6, 6).ink(leaf[0]).ball(0, 1.9, 0, 0.95, { n: 9 }).ink(leaf[1]).ball(0.4, 2.35, 0.25, 0.6, { n: 8 }).ball(-0.5, 2.2, -0.2, 0.55, { n: 8 });
        }
        s.at();
      }
      put(s, { shade: false });
      put(lit, { shade: false, glow: windows === '#ffdf70' ? 0.9 : 0.1 });
      const far = new Shape();
      for (let i = 0; i < 15; i++) { const a = (i / 15) * TURN + range(-0.15, 0.15); const d = range(68, 90); far.ink(['#5f9c56', '#73ae62', '#558f55'][i % 3]).ball(Math.sin(a) * d, -2, -Math.cos(a) * d, range(13, 22), { tall: range(0.5, 0.95), n: 16, to: 0.5 }); }
      put(far, { shade: false });
      const clouds = new Shape().ink(level.weather === 'rain' ? '#b4c0c5' : level.weather === 'night' ? '#4a5c8c' : level.weather === 'evening' ? '#ffd9c0' : '#ffffff');
      for (let i = 0; i < (level.weather === 'rain' ? 16 : 8); i++) { const a = range(-1.9, 1.9); const y = range(19, 34); for (let k = -2; k < 3; k++) clouds.ball(Math.sin(a) * 74 + Math.cos(a) * k * 3.4, y + (k % 2 ? 0 : 1), -Math.cos(a) * 74 + Math.sin(a) * k * 3.4, 4 - Math.abs(k) * 0.9, { tall: 0.62, n: 10 }); }
      put(clouds, { shade: false, glow: 0.6 });
      if (level.weather === 'night') { const o = new Shape().ink('#fff6cf').ball(-22, 40, -86, 4.6, { n: 24 }); for (let i = 0; i < 90; i++) { const [a, y] = [range(-2.2, 2.2), range(18, 78)]; o.ball(Math.sin(a) * 100, y, -Math.cos(a) * 100, range(0.12, 0.3), { n: 4 }); } put(o, { shade: false, glow: 1, clear: true }); } else if (level.weather === 'evening') put(new Shape().ink('#fff0b0').ball(-34, 13, -92, 6, { n: 24 }), { shade: false, glow: 1, clear: true });

      // Jetty, with a bucket for the fish.
      const j = new Shape();
      for (let i = 0; i < 11; i++) j.ink(['#b9854f', '#ad7843', '#c08d58'][i % 3]).box(0, 0.5 + (i % 2) * 0.006, 2.7 - i * 0.36, 2.3, 0.07, 0.33);
      for (const x of [-1.12, 1.12]) for (const z of [-0.85, 1.4]) j.ink('#7a5233').pillar(x, -2.4, z, 0.11, 0.11, 3, 9).ink('#e8dcc0').pillar(x, 0.6, z, 0.12, 0.12, 0.05, 9);
      j.ink('#5c89b0').pillar(-0.78, 0.57, -0.55, 0.16, 0.21, 0.32, 16).ink('#2c4c66').pillar(-0.78, 0.85, -0.55, 0.185, 0.19, 0.045, 16);
      put(j);

      // Lilies and reeds.
      const g = new Shape();
      for (const [x, z, r] of level.lilies) {
        for (let i = 0; i < 26; i++) {
          const [a, d, q] = [i * 2.4, Math.sqrt((i + 0.5) / 26) * r, range(0.26, 0.44)];
          const [px, pz, open] = [x + Math.cos(a) * d, z + Math.sin(a) * d, range(0, 6)];
          g.ink(['#4f9d4b', '#5fae58', '#448c48'][i % 3]);
          for (let k = 0; k < 11; k++) { const [p, o] = [k, k + 1].map((v) => open + (v / 12) * TURN); g.tri([px, 0.1, pz], [px + Math.cos(o) * q, 0.115, pz + Math.sin(o) * q], [px + Math.cos(p) * q, 0.115, pz + Math.sin(p) * q], [0, 1, 0]); }
          if (i % 6 === 1) { for (let k = 0; k < 7; k++) g.ink(i % 4 === 1 ? '#ff9ac6' : '#fffafc').ball(px + Math.cos(k * 0.9) * 0.1, 0.19, pz + Math.sin(k * 0.9) * 0.1, 0.075, { tall: 1.3, n: 7 }); g.ink('#ffd034').ball(px, 0.24, pz, 0.06, { n: 7 }); }
        }
      }
      for (const [x, z, r] of level.reeds) for (let i = 0; i < 34; i++) {
        const [a, d, h] = [i * 2.4, Math.sqrt((i + 0.5) / 34) * r, range(1.1, 2.1)];
        const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
        g.ink(['#6fa04a', '#86b558', '#5b8c42'][i % 3]).at(px, -0.5, pz, { rx: range(-0.14, 0.14), rz: range(-0.14, 0.14) }).pillar(0, 0, 0, 0.045, 0.008, h + 0.5, 5);
        if (i % 4 === 0) g.ink('#7a4a2a').pillar(0, h + 0.15, 0, 0.055, 0.055, 0.32, 7);
        g.at();
      }
      put(g);
    }
    const sails = solid.mesh((() => { const s = new Shape(); for (let i = 0; i < 4; i++) s.ink('#8a5a33').at(0, 0, 0, { rz: (i / 4) * TURN }).box(0, -3, 0, 0.12, 3, 0.1).ink('#fff6e2').box(0.28, -2.9, 0, 0.46, 2.2, 0.05); return s.at().ink('#ffd034').ball(0, 0, 0.05, 0.25, { n: 10 }); })());

    function resize() { const box = stage.getBoundingClientRect(); solid.resize(box.width, box.height); }

    /** `aim` holds { angle, power, hint, bad } while somebody aims; `look` is where the angler looks. */
    function draw(state, { aim, look, clock, dt }) {
      const t = reduced.matches ? 3 : clock;
      const out = state.phase !== 'ready';
      const want = out && state.phase !== 'fly' ? Math.atan2(state.float.x, -state.float.z) : look;
      const k = reduced.matches ? 1 : 1 - Math.exp(-dt * (aim ? 16 : 5));
      yaw += (want - yaw) * k;
      const far = out ? Math.hypot(state.float.x, state.float.z) : 14;
      pitch += ((out && far < 9 ? -0.34 : -0.23) - pitch) * k;
      const tall = canvas.height > canvas.width;
      const eye = [0, 2.25, 0.75];
      const [sx, cx] = [Math.sin(yaw), Math.cos(yaw)];
      /** From what one sees (right, up, ahead) to the world. */
      const hand = (x, y, z) => [eye[0] + cx * x + sx * z, eye[1] + y, eye[2] + sx * x - cx * z];
      const to = hand(0, Math.sin(pitch) * 10, Math.cos(pitch) * 10);
      const list = still.filter((i) => !i.clear);
      if (level.mill) list.push({ mesh: sails, at: place(level.mill[0], level.mill[1], level.mill[2], { ry: level.mill[3], rz: t * 0.4 }), shade: false });

      const swim = [];
      state.fish.forEach((f, i) => {
        if (f.gone) return;
        const on = i === state.hook && state.phase === 'fight';
        const size = 0.9 + f.cm / 70;
        let [y, tilt] = [-0.3 - (f.scared > 4 ? 0.5 : 0) - (i % 3) * 0.08, 0];
        if (on) {
          y = -0.25;
          if (leap) { const p = leap / 0.8; y = Math.sin(p * Math.PI) * 1.25 - 0.2; tilt = Math.cos(p * Math.PI) * 0.9; }
        }
        const item = { mesh: fish[f.id], at: place(f.x, y, f.z, { ry: f.dir - Math.PI / 2 + Math.sin(t * (on ? 16 : 5) + i) * (on ? 0.3 : 0.13), rz: tilt, s: size }) };
        list.push({ ...item, shine: 0.4 });
        if (y < 0) swim.push({ ...item, alpha: 0.6, glow: 0.4, shade: false }); // once more above the water, or one would hardly see it
        if (!on && !reduced.matches && Math.random() < dt * 0.12) ripple(f.x, f.z, 0.5, 1.3);
      });
      list.push({ mesh: water, at: place(0, 0, 0), tint: sky.water, alpha: 0.66, shine: level.weather === 'rain' ? 0.15 : 0.9, wave: 40 + t, shade: false }, ...swim);

      // Rod, line and float.
      const pull = state.phase === 'fight' ? 0.25 + state.tension * 0.75 : aim ? -aim.power * 0.7 : state.phase === 'bite' ? 0.25 : 0;
      bend += (pull - bend) * (reduced.matches ? 1 : 1 - Math.exp(-dt * 9));
      const right = tall ? 0.36 : 0.62;
      const parts = [];
      for (let i = 0; i <= 9; i++) { const p = i / 9; parts.push(hand(right - p * 0.28 + Math.sin(bend * 3) * 0.02, -0.98 + p * 1.22 - Math.max(0, bend) * p * p * 0.5 + Math.max(0, -bend) * p * 0.35, 0.95 + p * 1.75 + bend * p * p * 0.2 - Math.max(0, -bend) * p * 1.3)); }
      list.push({ mesh: reel, at: between(hand(right + 0.03, -1.1, 0.86), parts[0], 1), shade: false });
      for (let i = 0; i < 9; i++) list.push({ mesh: stick, at: between(parts[i], parts[i + 1], 0.021 - i * 0.0018), tint: i % 3 === 2 ? '#e2504a' : '#c8955a', shine: 0.4, shade: false });
      const tip = parts[9];
      const dip = state.phase === 'bite' ? -0.34 : state.phase === 'wait' ? Math.sin(t * 2.2) * 0.03 - (state.dip || 0) * 0.17 : 0;
      const end = out ? [state.float.x, state.phase === 'fight' ? 0 : state.float.y + dip, state.float.z] : [tip[0] + Math.sin(t * 1.4) * 0.03, tip[1] - 0.55, tip[2]];
      if (leap && state.phase === 'fight') end[1] = Math.sin((leap / 0.8) * Math.PI) * 1.2;
      const sag = !out ? 0 : state.phase === 'fight' ? (1 - Math.min(1, state.tension * 2)) * 0.8 : state.phase === 'fly' ? 0.3 : 0.7;
      let old = tip;
      const n = out ? 16 : 2;
      for (let i = 1; i <= n; i++) {
        const p = i / n;
        const q = [0, 1, 2].map((a) => tip[a] + (end[a] - tip[a]) * p);
        if (out) q[1] = Math.max(q[1] - Math.sin(p * Math.PI) * sag, 0.04);
        const near = Math.hypot(q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]);
        list.push({ mesh: stick, at: between(old, q, 0.0014 + near * 0.0008), tint: state.phase === 'fight' && state.tension > 0.7 ? '#ff6a5c' : '#ffffff', glow: 0.85, shade: false });
        old = q;
      }
      if (state.phase !== 'fight') list.push({ mesh: float, at: place(end[0], end[1] + (out ? 0.03 : -0.1), end[2], { rx: state.phase === 'wait' ? Math.sin(t * 1.7) * 0.12 : 0, s: out ? 1 + Math.max(0, Math.hypot(...end) - 6) * 0.05 : 0.5 }), shine: 0.4 });

      if (aim) {
        const [x, z] = L.landing(aim.angle, aim.power);
        const color = aim.hint ? '#d6336c' : aim.bad ? '#e2504a' : '#ffffff';
        for (const [r, a] of [[0.75, 0.95], [0.32, 0.7]]) list.push({ mesh: ring, at: place(x, 0.16, z, { s: r }), tint: color, glow: 1, alpha: a, shade: false });
        for (let i = 1; i < 14; i++) { const p = i / 14; list.push({ mesh: ball, at: place(tip[0] + (x - tip[0]) * p, tip[1] * (1 - p) + Math.sin(p * Math.PI) * (0.8 + Math.hypot(x, z) * 0.08), tip[2] + (z - tip[2]) * p, { s: 0.03 + p * 0.07 }), tint: color, glow: 0.9, alpha: 0.85, shade: false }); }
      }
      for (const r of rings) { r.t += dt; if (r.t > 0) list.push({ mesh: ring, at: place(r.x, 0.13, r.z, { s: 0.15 + r.t * r.v }), tint: '#ffffff', glow: 0.8, alpha: Math.max(0.01, 0.8 * (1 - r.t / r.long)), shade: false }); }
      rings = rings.filter((r) => r.t < r.long);
      for (const d of drops) { d.t += dt; d.vy -= 9 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y > 0) list.push({ mesh: ball, at: place(d.x, d.y, d.z, { s: d.r }), tint: '#dff3fb', glow: 0.7, alpha: 0.9, shade: false }); }
      drops = drops.filter((d) => d.y > 0 && d.t < 2);
      if (state.phase === 'fight' && !reduced.matches) { if (Math.random() < dt * (state.run > 0 ? 9 : 2.5)) ripple(state.float.x, state.float.z, 1.4, 0.8); }
      if (leap) { leap += dt; if (leap > 0.8) { leap = 0; splash(state.float.x, state.float.z, 14); } }
      if (level.weather === 'rain' && !reduced.matches) {
        for (const o of [0, 10]) list.push({ mesh: streaks, at: place(eye[0], o - ((clock * 11) % 10), eye[2], { ry: -yaw }), tint: '#e6f2f6', glow: 0.8, alpha: 0.38, shade: false });
        if (Math.random() < dt * 16) { const [a, d] = [yaw + (Math.random() - 0.5) * 1.6, 3 + Math.random() * 17]; ripple(Math.sin(a) * d, -Math.cos(a) * d, 0.7, 0.55); }
      }
      if (level.weather === 'night' || level.weather === 'evening') { list.push({ mesh: lamp, at: place(1.12, 0.65, -0.85) }); list.push({ mesh: ball, at: place(1.12, 0.78, -0.85, { s: 0.085 }), tint: '#ffe08a', glow: 1, shade: false }); }
      list.push(...still.filter((i) => i.clear));

      if (show) {
        show.t += dt;
        const p = Math.min(1, reduced.matches ? 1 : show.t * 2.2);
        const at = hand(0, -0.3 + (1 - (1 - p) ** 3) * 0.24, 1.75);
        const [size] = [Math.min(tall ? 0.82 : 1.15, (tall ? 0.52 : 0.7) + show.cm / 330)];
        list.push({ mesh: fish[show.id], at: place(...at, { ry: -yaw + Math.sin(t * 1.1) * 0.55, rz: Math.sin(t * 2.4) * 0.05, s: size * (0.4 + p * 0.6) }), shine: 0.55, glow: 0.12, shade: false });
      }
      solid.draw(list, { eye, to, angle: tall ? 1.02 : 0.86, near: 0.12, end: 240, sun: sky.sun, sunC: sky.sunC, skyC: sky.skyC, lowC: sky.lowC, haze: sky.haze, roof: sky.roof, far: 118, focus: [sx * 9, 0, -cx * 9], reach: 17 });
    }

    function ripple(x, z, v = 1.6, long = 1.1, wait = 0) { rings.push({ x, z, v, long, t: -wait }); }
    function splash(x, z, n = 10) {
      ripple(x, z);
      ripple(x, z, 1.6, 1.1, 0.16);
      if (!reduced.matches) for (let i = 0; i < n; i++) { const [a, v] = [Math.random() * TURN, 0.5 + Math.random() * 1.2]; drops.push({ x, y: 0.05, z, vx: Math.cos(a) * v, vy: 1.6 + Math.random() * 2.4, vz: Math.sin(a) * v, r: 0.025 + Math.random() * 0.045, t: 0 }); }
    }
    return {
      draw, resize, ripple, splash,
      setLevel(l) { level = l; sky = SKY[l.weather]; canvas.style.background = `linear-gradient(${sky.roof}, ${sky.haze} 44%)`; rings = []; drops = []; leap = 0; show = null; yaw = 0; build(); },
      jump() { if (!reduced.matches) leap = 0.001; },
      hold(f) { show = f ? { ...f, t: 0 } : null; },
      get showing() { return !!show; },
      get shown() { return show ? show.t : 0; },
      get busy() { return rings.length > 0 || drops.length > 0; },
    };
  };
})(window);
