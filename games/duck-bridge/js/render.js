/* Draws the river, the bridge and the ones who want to cross it. World units, y goes up. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const INK = '#12323b';

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let level = null;
    let scene = { beams: [], run: null, worst: null, ghost: null, hint: null, from: null, cursor: null, ends: null };
    let box = { unit: 40, x: 0, y: 0, dpr: 1, w: 0, h: 0 };
    let back = null;
    let bits = [];
    let clock = 0;
    let [last, frame] = [0, 0];

    const X = (x) => box.x + x * box.unit;
    const Y = (y) => box.y - y * box.unit;
    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
    function setLevel(next) { level = next; bits = []; place(); wake(); }
    function layout(area) {
      box.dpr = Math.min(root.devicePixelRatio || 1, 3);
      box.w = area.width;
      box.h = area.height;
      canvas.width = Math.round(area.width * box.dpr);
      canvas.height = Math.round(area.height * box.dpr);
      if (level) place();
      wake();
    }
    function place() {
      const high = Math.max(2.9, ...level.hooks.map((h) => h[1] + 0.75));
      box.unit = Math.min(box.w / (level.gap + 2.7), box.h / (high + 4.1), 76);
      box.x = box.w / 2 - (level.gap / 2) * box.unit;
      box.y = box.h / 2 + ((high - 4.1) / 2) * box.unit;
      paint();
    }
    const toWorld = (px, py) => [(px - box.x) / box.unit, (box.y - py) / box.unit];

    const disc = (c, x, y, r, fill) => { c.beginPath(); c.arc(x, y, r, 0, TURN); c.fillStyle = fill; c.fill(); };

    /** Sky, hills, banks and rocks stay as they are, so they are drawn once. */
    function paint() {
      back = document.createElement('canvas');
      back.width = canvas.width;
      back.height = canvas.height;
      const c = back.getContext('2d');
      const dark = night.matches;
      const u = box.unit;
      c.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
      const sky = c.createLinearGradient(0, 0, 0, box.h);
      sky.addColorStop(0, dark ? '#1b3a4d' : '#aee0f2');
      sky.addColorStop(1, dark ? '#2c5563' : '#e5f5f3');
      c.fillStyle = sky;
      c.fillRect(0, 0, box.w, box.h);
      const hill = (x, y, a, b, color) => { c.beginPath(); c.ellipse(X(x), Y(y), a * u, b * u, 0, 0, TURN); c.fillStyle = color; c.fill(); };
      hill(level.gap * 0.2, -3, 5, 4.4, dark ? '#27515a' : '#bfe3c6');
      hill(level.gap * 0.85, -3.2, 4.6, 5.1, dark ? '#234a50' : '#acd9b4');
      for (const [x, y, r] of [[0.2, 3.6, 0.42], [level.gap * 0.72, 4.3, 0.5]]) for (const [dx, k] of [[-1, 0.7], [0, 1], [1, 0.75]]) disc(c, X(x + dx * r * 1.1), Y(y) - k * r * u * 0.3, r * k * u, dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.75)');
      // Banks: earth with a cap of grass.
      const bank = (side) => {
        const top = side < 0 ? 0 : level.rise;
        const edge = side < 0 ? 0 : level.gap;
        const out = side < 0 ? -5 - box.w / u : level.gap + 5 + box.w / u;
        c.beginPath();
        c.moveTo(X(out), Y(top));
        c.lineTo(X(edge), Y(top));
        c.lineTo(X(edge), Y(top - 2.2));
        c.quadraticCurveTo(X(edge - side * 0.1), Y(-3), X(edge - side * 0.45), Y(-4.2) + 2);
        c.lineTo(X(edge), box.h + 9);
        c.lineTo(X(out), box.h + 9);
        c.fillStyle = dark ? '#5e4634' : '#b98a5b';
        c.fill();
        for (let i = 0; i < 7; i++) disc(c, X(edge + side * (0.35 + ((i * 0.37) % 1.2))), Y(top - 0.7 - i * 0.42), u * (0.06 + (i % 3) * 0.03), dark ? '#4c3728' : '#a37548');
        c.fillStyle = dark ? '#3a7a48' : '#6fbf5a';
        c.beginPath();
        c.roundRect(Math.min(X(edge), X(out)), Y(top) - 1, Math.abs(X(out) - X(edge)), u * 0.27, [0, 0, u * 0.12, u * 0.12]);
        c.fill();
        c.strokeStyle = dark ? '#4c9a5b' : '#8fd873';
        c.lineWidth = u * 0.05;
        c.lineCap = 'round';
        for (let i = 0; i < 9; i++) { const x = X(edge + side * (0.25 + i * 0.4)); c.beginPath(); c.moveTo(x, Y(top)); c.lineTo(x - u * 0.05, Y(top + 0.13)); c.moveTo(x + u * 0.06, Y(top)); c.lineTo(x + u * 0.12, Y(top + 0.1)); c.stroke(); }
      };
      bank(-1);
      bank(1);
      for (const r of level.rocks) {
        const grey = dark ? ['#5a6c74', '#6d8088'] : ['#8fa0a6', '#adbcc1'];
        c.beginPath();
        c.moveTo(X(r.x - r.w * 0.36), Y(r.top));
        c.lineTo(X(r.x + r.w * 0.36), Y(r.top));
        c.quadraticCurveTo(X(r.x + r.w * 0.55), Y(r.top - 0.8), X(r.x + r.w * 0.8), box.h + 9);
        c.lineTo(X(r.x - r.w * 0.8), box.h + 9);
        c.quadraticCurveTo(X(r.x - r.w * 0.55), Y(r.top - 0.8), X(r.x - r.w * 0.36), Y(r.top));
        c.fillStyle = grey[0];
        c.fill();
        c.beginPath();
        c.ellipse(X(r.x - 0.05), Y(r.top - 0.06), r.w * 0.33 * u, 0.09 * u, 0, 0, TURN);
        c.fillStyle = grey[1];
        c.fill();
      }
    }

    function beam(x1, y1, x2, y2, kind, { alpha = 1, stress = 0, slack = false, color = '' } = {}) {
      const u = box.unit;
      const [ax, ay, bx, by] = [X(x1), Y(y1), X(x2), Y(y2)];
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = kind === L.PLANK ? 'butt' : 'round';
      const stroke = (width, style) => { ctx.beginPath(); ctx.moveTo(ax, ay); if (slack) ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + u * 0.22, bx, by); else ctx.lineTo(bx, by); ctx.lineWidth = width; ctx.strokeStyle = style; ctx.stroke(); };
      const heat = (t) => { const k = Math.max(0, Math.min(1, t)); return k < 0.5 ? `rgb(${Math.round(90 + k * 330)},${Math.round(190)},80)` : `rgb(${Math.round(245 - (k - 0.5) * 30)},${Math.round(190 - (k - 0.5) * 300)},${Math.round(80 - (k - 0.5) * 40)})`; };
      if (kind === L.PLANK) { stroke(u * 0.25, '#6b4326'); stroke(u * 0.19, '#c98f52'); } else if (kind === L.STRUT) { stroke(u * 0.17, '#5a4a36'); stroke(u * 0.115, '#e0bd84'); } else { stroke(u * 0.1, '#5c4a3a'); stroke(u * 0.055, '#efe0bd'); }
      if (color) stroke(u * 0.08, color); else if (stress > 0.04) stroke(u * (kind === L.ROPE ? 0.055 : 0.08), heat(stress));
      ctx.restore();
    }
    const joint = (x, y, r = 0.1, fill = '#fffdf5') => { disc(ctx, X(x), Y(y), box.unit * (r + 0.035), INK); disc(ctx, X(x), Y(y), box.unit * r, fill); };

    function walker(w) {
      const u = box.unit;
      const { size } = L.WALKERS[w.name];
      const moving = scene.run && !scene.run.over && !w.wet && !w.falling && !reduced.matches && scene.run.clock > scene.run.settle;
      const hop = moving ? Math.abs(Math.sin(clock * 9 + w.x)) * 0.07 : 0;
      const [x, y] = [X(w.x), Y(w.y + 0.1 + hop)];
      if (w.name === 'barrow') {
        S.draw(ctx, 'mole', x - u * 0.3, y, u * 1.05);
        ctx.strokeStyle = '#7b5330';
        ctx.lineWidth = u * 0.07;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - u * 0.08, y - u * 0.36); ctx.lineTo(x + u * 0.35, y - u * 0.24); ctx.stroke();
        S.draw(ctx, 'pumpkin', x + u * 0.42, y - u * 0.33, u * 0.6);
        S.draw(ctx, 'pumpkin', x + u * 0.68, y - u * 0.31, u * 0.45);
        ctx.fillStyle = '#d6405f';
        ctx.beginPath(); ctx.moveTo(x + u * 0.18, y - u * 0.4); ctx.lineTo(x + u * 0.96, y - u * 0.4); ctx.lineTo(x + u * 0.8, y - u * 0.13); ctx.lineTo(x + u * 0.32, y - u * 0.13); ctx.fill();
        disc(ctx, x + u * 0.62, y - u * 0.09, u * 0.12, INK);
        disc(ctx, x + u * 0.62, y - u * 0.09, u * 0.05, '#cfd8de');
      } else S.draw(ctx, 'duck', x, y, size * u * 0.86, w.falling ? 0.5 : w.wet ? 0 : Math.sin(clock * 9 + w.x) * (moving ? 0.05 : 0));
    }
    function water() {
      const dark = night.matches;
      const top = Y(L.WATER + 0.18);
      for (const [shift, color] of [[0, dark ? 'rgba(47,118,150,.85)' : 'rgba(88,183,230,.8)'], [0.16, dark ? 'rgba(34,92,120,.8)' : 'rgba(60,150,205,.65)']]) {
        ctx.beginPath();
        ctx.moveTo(0, box.h);
        for (let px = 0; px <= box.w + 12; px += 12) ctx.lineTo(px, top + shift * box.unit + Math.sin(px / 26 + clock * (shift ? -1.6 : 1.9)) * box.unit * 0.05);
        ctx.lineTo(box.w, box.h);
        ctx.fillStyle = color;
        ctx.fill();
      }
      ctx.globalAlpha = 0.45;
      const deep = box.h - top;
      if (deep > box.unit * 1.3) for (const [k, speed, size] of [[0.45, 0.35, 0.62], [0.72, -0.25, 0.5]]) { const wide = box.w + 3 * box.unit; const x = ((((clock * speed + k * 9) * box.unit) % wide) + wide) % wide - 1.5 * box.unit; S.draw(ctx, 'fish', x, top + deep * k, box.unit * size, 0, speed < 0); }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!reduced.matches) clock += dt;
      const more = onFrame(dt);
      if (!level) return;
      const u = box.unit;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(back, 0, 0);
      ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
      const { run, beams, worst, ghost, hint, from, cursor, ends } = scene;
      // Little clouds hold the ropes.
      for (const [x, y] of level.hooks) { const top = Y(y) - u * 0.32; for (const [dx, k] of [[-0.36, 0.24], [0, 0.34], [0.37, 0.25]]) disc(ctx, X(x + dx), top, k * u, night.matches ? '#b9ced3' : '#fff'); disc(ctx, X(x) - u * 0.1, top - u * 0.02, u * 0.03, INK); disc(ctx, X(x) + u * 0.1, top - u * 0.02, u * 0.03, INK); ctx.strokeStyle = '#7d8b94'; ctx.lineWidth = u * 0.06; ctx.beginPath(); ctx.arc(X(x), Y(y) - u * 0.02, u * 0.1, -Math.PI / 2, Math.PI * 0.8); ctx.stroke(); }
      if (!run && ends) for (const [x, y] of ends) disc(ctx, X(x), Y(y), u * 0.075, 'rgba(214,51,108,.85)');
      else if (!run) { ctx.fillStyle = night.matches ? 'rgba(255,255,255,.2)' : 'rgba(18,50,59,.2)'; for (let x = 0; x <= level.gap; x++) for (let y = -3; y <= 4; y++) if (L.open(level, x, y)) { ctx.beginPath(); ctx.arc(X(x), Y(y), Math.max(1.3, u * 0.035), 0, TURN); ctx.fill(); } }
      if (run) {
        const { nodes, sticks, walkers } = run;
        const order = (k) => [2, 0, 1][k.kind];
        walkers.filter((w) => w.wet).forEach(walker);
        const list = sticks.slice().sort((a, b) => order(a) - order(b));
        for (const k of list) {
          const [a, b] = [nodes[k.a], nodes[k.b]];
          if (!k.broken) { beam(a.x, a.y, b.x, b.y, k.kind, { stress: k.stress, slack: k.kind === L.ROPE && !k.pulled }); continue; }
          const half = (p, q) => beam(p.x, p.y, p.x + (q.x - p.x) * 0.42, p.y + (q.y - p.y) * 0.42 - 0.3, k.kind, { alpha: 0.85 });
          half(a, b);
          half(b, a);
        }
        for (const p of nodes) joint(p.x, p.y, p.fixed ? 0.11 : 0.08, p.fixed ? '#ffc93c' : '#fffdf5');
        walkers.filter((w) => !w.wet).forEach(walker);
      } else {
        L.build(level, []).walkers.forEach(walker);
        beams.map((b, i) => [b, i]).sort((p, q) => [2, 0, 1][p[0][4]] - [2, 0, 1][q[0][4]]).forEach(([b, i]) => beam(b[0], b[1], b[2], b[3], b[4], { stress: worst ? worst[i] || 0 : 0 }));
        if (hint) { ctx.setLineDash([u * 0.16, u * 0.1]); beam(hint[0], hint[1], hint[2], hint[3], hint[4], { alpha: 0.85, color: '#d6336c' }); ctx.setLineDash([]); }
        if (ghost) beam(ghost[0], ghost[1], ghost[2], ghost[3], ghost[4], { alpha: 0.75 });
        const seen = new Set();
        for (const b of beams) for (const [x, y] of [[b[0], b[1]], [b[2], b[3]]]) { const key = `${x},${y}`; if (seen.has(key) || L.isAnchor(level, x, y)) continue; seen.add(key); joint(x, y, 0.09); }
      }
      if (!run) for (const [x, y] of level.anchors) joint(x, y, 0.115, '#ffc93c');
      if (from) { ctx.beginPath(); ctx.arc(X(from[0]), Y(from[1]), u * 0.26, 0, TURN); ctx.strokeStyle = '#d6336c'; ctx.lineWidth = u * 0.07; ctx.stroke(); }
      if (cursor) { ctx.beginPath(); ctx.arc(X(cursor[0]), Y(cursor[1]), u * 0.34, 0, TURN); ctx.strokeStyle = night.matches ? '#fff' : INK; ctx.lineWidth = u * 0.06; ctx.stroke(); }
      water();
      bits = bits.filter((b) => (b.t += dt) < b.life);
      for (const b of bits) { ctx.globalAlpha = 1 - b.t / b.life; disc(ctx, X(b.x + b.vx * b.t), Y(b.y + b.vy * b.t - b.t * b.t * 4), b.r * u, b.color); ctx.globalAlpha = 1; }
      if (more || bits.length || (!reduced.matches && !document.hidden)) frame = requestAnimationFrame(tick); else last = 0;
    }
    function burst(x, y, colors, count = 10, speed = 2) {
      for (let i = 0; i < count; i++) { const a = Math.random() * Math.PI; const v = speed * (0.5 + Math.random() * 0.7); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 1.3, r: 0.05 + Math.random() * 0.06, color: colors[i % colors.length], t: 0, life: 0.6 + Math.random() * 0.4 }); }
      wake();
    }
    return { layout, setLevel, wake, burst, toWorld, unit: () => box.unit, set(next) { Object.assign(scene, next); wake(); } };
  };
})(window);
