/* Draws the garden, the plants and the visitors. One unit is one tile; lying down, the garden runs from left to right. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const INK = '#12323b';

  /* ---------- Plants: drawn around 0,0 with the tile from -.5 to .5; `kick` goes from 1 to 0 after a shot ---------- */

  function pen(ctx) {
    const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const egg = (x, y, a, b, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const line = (points, color, width) => { ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(); };
    const shape = (d, fill) => { ctx.fillStyle = fill; ctx.fill(new Path2D(d)); };
    return { disc, egg, line, shape };
  }
  const HEADS = [[[0, -0.16]], [[-0.17, -0.1], [0.16, -0.22]], [[-0.22, -0.06], [0.22, -0.08], [0, -0.3]]];
  function drawPlant(ctx, kind, size, { kick = 0, turn = 0, clock = 0 } = {}) {
    const { disc, egg, line, shape } = pen(ctx);
    const sway = Math.sin(clock * 1.7) * 0.02;
    if (kind !== 'hedge') egg(0, 0.34, 0.36, 0.11, 'rgba(18,50,59,.2)');
    if (kind === 'hedge') {
      ctx.fillStyle = '#2f7a43';
      ctx.beginPath();
      ctx.roundRect(-0.42, -0.3, 0.84, 0.74, 0.16);
      ctx.fill();
      ctx.fillStyle = '#4fa055';
      ctx.beginPath();
      ctx.roundRect(-0.42, -0.4, 0.84, 0.6, 0.16);
      ctx.fill();
      for (const [x, y, r] of [[-0.24, -0.24, 0.1], [0.08, -0.28, 0.08], [0.26, -0.12, 0.11], [-0.1, -0.05, 0.1], [-0.28, 0.06, 0.07], [0.14, 0.07, 0.08]]) disc(x, y, r, '#66b562');
      disc(-0.02, -0.17, 0.035, '#fff');
      disc(0.3, 0.06, 0.03, '#fff');
    } else if (kind === 'daisy') {
      for (const [x, y] of HEADS[size]) line([[x * 0.3, 0.32], [x + sway, y]], '#3f8f45', 0.06);
      egg(-0.15, 0.24, 0.15, 0.06, '#57ad55', 0.4);
      egg(0.15, 0.24, 0.15, 0.06, '#57ad55', -0.4);
      for (const [x, y] of HEADS[size]) {
        const r = (size ? 0.155 : 0.2) * (1 + kick * 0.18);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TURN + clock * 0.25; egg(x + sway + Math.cos(a) * r * 0.85, y + Math.sin(a) * r * 0.85, r * 0.52, r * 0.3, '#fff', a); }
        disc(x + sway, y, r * 0.55, '#ffc928');
        disc(x + sway - r * 0.18, y - r * 0.08, r * 0.09, INK);
        disc(x + sway + r * 0.18, y - r * 0.08, r * 0.09, INK);
      }
    } else if (kind === 'sprinkler') {
      const color = ['#3d9fd8', '#2f7fd0', '#6a5be0'][size];
      line([[-0.24, 0.32], [0, 0.12], [0.24, 0.32]], '#7d8b94', 0.07);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-0.12, -0.14, 0.24, 0.32, 0.07);
      ctx.fill();
      ctx.save();
      ctx.translate(0, -0.18);
      const spin = Math.cos(clock * (2 + size) + kick);
      line([[-0.27 * spin, 0.02], [0, -0.03], [0.27 * spin, 0.02]], '#cfd8de', 0.075);
      disc(-0.27 * spin, 0.02, 0.055, color);
      disc(0.27 * spin, 0.02, 0.055, color);
      disc(0, -0.05, 0.075, '#ffd034');
      ctx.restore();
      for (let i = 0; i <= size; i++) disc((i - size / 2) * 0.075, 0.03, 0.025, '#fff');
    } else if (kind === 'thistle') {
      const heads = [[[0, -0.12]], [[-0.17, -0.05], [0.15, -0.16]], [[-0.23, 0], [0.23, -0.02], [0, -0.23]]][size];
      for (const [x, y] of heads) line([[0, 0.32], [x, y + 0.1]], '#3b7d4e', 0.065);
      for (const d of [-1, 1]) shape(`M0 .32L${d * 0.2} .26L${d * 0.17} .18L${d * 0.31} .2L${d * 0.27} .1L${d * 0.38} .08L${d * 0.2} .34z`, '#4f9a62');
      for (const [x, y] of heads) {
        const r = (size ? 0.14 : 0.18) * (1 + kick * 0.35);
        for (let i = 0; i < 9; i++) { const a = -Math.PI * (0.08 + (i / 8) * 0.84); line([[x, y], [x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5]], i % 2 ? '#c04be0' : '#9a35c4', 0.05); }
        disc(x, y + 0.04, r * 0.72, '#4f9a62');
        for (const [a, b] of [[-0.06, 0.02], [0.05, 0.01], [0, 0.08]]) disc(x + a, y + b + 0.02, 0.018, '#d8f0c8');
      }
    } else if (kind === 'sunflower') {
      const high = -0.14 - size * 0.05;
      line([[0, 0.34], [sway, high]], '#3f8f45', 0.08);
      egg(-0.17, 0.2, 0.17, 0.07, '#57ad55', 0.5);
      egg(0.17, 0.13, 0.17, 0.07, '#57ad55', -0.5);
      const r = 0.21 + size * 0.035;
      for (let i = 0; i < 12 + size * 2; i++) { const a = (i / (12 + size * 2)) * TURN; egg(sway + Math.cos(a) * r, high + Math.sin(a) * r, r * 0.42, r * 0.2, i % 2 ? '#ffc021' : '#f5a30a', a); }
      disc(sway, high, r * 0.72, '#7b4a24');
      disc(sway - 0.06, high - 0.03, 0.026, '#fff');
      disc(sway + 0.06, high - 0.03, 0.026, '#fff');
      line([[sway - 0.06, high + 0.045], [sway, high + 0.075], [sway + 0.06, high + 0.045]], '#ffe2ae', 0.028);
    } else if (kind === 'pumpkin') {
      // A bent twig throws the pumpkins; the pile tells the size.
      const pile = [[[-0.2, 0.2]], [[-0.24, 0.22], [0.24, 0.22]], [[-0.26, 0.24], [0.26, 0.24], [0, 0.26]]][size];
      line([[-0.2, 0.32], [0, 0.02], [0.2, 0.32]], '#7b5330', 0.075);
      ctx.save();
      ctx.translate(0, 0.04);
      ctx.scale(Math.cos(turn) < 0 ? -1 : 1, 1);
      ctx.rotate(kick > 0 ? 0.9 * kick - 0.2 : -0.55);
      line([[-0.03, 0.12], [0, -0.3]], '#a3703c', 0.075);
      egg(0, -0.32, 0.13, 0.05, '#7b5330');
      if (kick < 0.35) { egg(-0.05, -0.41, 0.08, 0.1, '#e87a1e'); egg(0.05, -0.41, 0.08, 0.1, '#e87a1e'); egg(0, -0.41, 0.075, 0.11, '#f7922e'); }
      ctx.restore();
      for (const [x, y] of pile) { egg(x - 0.05, y, 0.075, 0.09, '#e87a1e'); egg(x + 0.05, y, 0.075, 0.09, '#e87a1e'); egg(x, y, 0.07, 0.1, '#f7922e'); line([[x, y - 0.09], [x + 0.02, y - 0.14]], '#57803a', 0.03); }
    }
  }

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let garden = null;
    let state = null;
    let box = { unit: 40, left: 0, top: 0, wide: false, dpr: 1 };
    let ground = null; // the lawn, drawn once
    let bits = [];
    let words = [];
    let ghost = null; // { kind, c, size, ok, only }
    let kicks = new Map();
    let clock = 0;
    let [last, frame] = [0, 0];

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
    function setGarden(next, nextState) { garden = next; state = nextState; bits = []; words = []; ghost = null; kicks = new Map(); paint(); wake(); }
    const at = (x, y) => (box.wide ? [y, L.COLS - x] : [x, y]);
    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(area.width * dpr);
      canvas.height = Math.round(area.height * dpr);
      const [up, side] = [Math.min(area.width / L.COLS, area.height / L.ROWS), Math.min(area.width / L.ROWS, area.height / L.COLS)];
      const wide = side > up * 1.05;
      const unit = Math.min(Math.max(up, side), 84);
      box = { unit, dpr, wide, left: (area.width - unit * (wide ? L.ROWS : L.COLS)) / 2, top: (area.height - unit * (wide ? L.COLS : L.ROWS)) / 2 };
      if (garden) paint();
      wake();
    }
    /** The tile under a point of the canvas, or -1. */
    function tileAt(px, py) {
      const [a, b] = [(px - box.left) / box.unit, (py - box.top) / box.unit];
      const [x, y] = box.wide ? [L.COLS - b, a] : [a, b];
      return x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS ? -1 : Math.floor(y) * L.COLS + Math.floor(x);
    }
    const middle = (c) => at((c % L.COLS) + 0.5, Math.floor(c / L.COLS) + 0.5);
    /** Where a tile is, in pixels of the canvas. */
    const place = (c) => { const [x, y] = middle(c); return [box.left + x * box.unit, box.top + y * box.unit, box.unit]; };

    /* ---------- The lawn ---------- */

    const noise = (c, k = 1) => { const v = Math.sin(c * 91.7 * k + garden.level * 13.3) * 1000; return v - Math.floor(v); };
    function paint() {
      ground = document.createElement('canvas');
      ground.width = canvas.width;
      ground.height = canvas.height;
      const g = ground.getContext('2d');
      const { disc, egg, line } = pen(g);
      const dark = night.matches;
      const k = box.unit * box.dpr;
      g.setTransform(k, 0, 0, k, box.left * box.dpr, box.top * box.dpr);
      g.fillStyle = dark ? '#2f5745' : '#bfe39a';
      g.fillRect(-20, -20, 60, 60);
      garden.cells.forEach((kind, c) => {
        const [x, y] = middle(c);
        if (((c % L.COLS) + Math.floor(c / L.COLS)) % 2) { g.fillStyle = dark ? '#335e4a' : '#b7dd90'; g.fillRect(x - 0.5, y - 0.5, 1, 1); }
        if (kind === L.LAWN && noise(c) < 0.3) for (const d of [-0.1, 0, 0.1]) line([[x + d + noise(c, 3) * 0.4 - 0.2, y + 0.2], [x + d * 1.7 + noise(c, 3) * 0.4 - 0.2, y + 0.06]], dark ? '#47785d' : '#94c56d', 0.045);
      });
      // The earth of the cabbage bed.
      const [ex, ey] = at(garden.end + 0.5, L.ROWS - 0.5);
      g.save();
      g.translate(ex, ey);
      if (box.wide) g.rotate(Math.PI / 2);
      g.fillStyle = dark ? '#5a4232' : '#a9774c';
      g.beginPath();
      g.roundRect(-1.45, -0.46, 2.9, 0.94, 0.3);
      g.fill();
      g.restore();
      // A fence at the top, with a gate for the visitors.
      for (let x = 0; x < L.COLS; x++) {
        const gate = garden.gates.includes(x);
        const post = (a, b, w, h, color) => { const [px, py] = at(x + a, b); g.fillStyle = color; g.beginPath(); if (box.wide) g.roundRect(px - h / 2, py - w / 2, h, w, 0.04); else g.roundRect(px - w / 2, py - h / 2, w, h, 0.04); g.fill(); };
        if (gate) { post(0.5, 0.14, 0.72, 0.28, dark ? '#7a6248' : '#e9cf9d'); for (const a of [0.06, 0.94]) post(a, 0.12, 0.13, 0.3, '#8a5a33'); } else { post(0.5, 0.1, 1, 0.07, dark ? '#a9b8b2' : '#fff'); for (const a of [0.17, 0.5, 0.83]) post(a, 0.1, 0.14, 0.24, dark ? '#c4d0cb' : '#fffdf5'); }
      }
      garden.cells.forEach((kind, c) => {
        if (kind !== L.STONE || c >= L.COLS * (L.ROWS - 1)) return;
        const [x, y] = middle(c);
        egg(x, y + 0.24, 0.38, 0.12, 'rgba(18,50,59,.2)');
        if (noise(c, 4) < 0.5) { egg(x, y + 0.04, 0.36, 0.27, dark ? '#6d7f86' : '#a7b5ba'); egg(x - 0.07, y - 0.05, 0.21, 0.13, dark ? '#81939a' : '#c1ccd0', -0.2); egg(x + 0.2, y + 0.16, 0.16, 0.12, dark ? '#5d6f76' : '#94a4aa'); } else { disc(x, y - 0.06, 0.33, dark ? '#3a7a48' : '#5ba65a'); disc(x - 0.17, y + 0.09, 0.22, dark ? '#33703f' : '#4f994f'); disc(x + 0.18, y + 0.08, 0.23, dark ? '#44864f' : '#68b364'); for (const [a, b] of [[-0.1, -0.14], [0.13, 0.02], [-0.17, 0.12]]) disc(x + a, y + b, 0.045, '#ff86bf'); }
      });
    }

    /* ---------- Everything that moves ---------- */

    const NAMES = { snail: 'snail', stout: 'snail', ladybird: 'ladybird', butterfly: 'butterfly', mole: 'mole' };
    const SIZES = { snail: 0.68, stout: 0.9, ladybird: 0.62, butterfly: 0.7, mole: 1.15 };
    function drawVisitor(v) {
      const [x, y] = at(v.x, v.y);
      const [nx] = at(v.tx, v.ty);
      if (Math.abs(nx - x) > 0.05) v.left = nx < x;
      const size = SIZES[v.kind];
      const bob = reduced.matches ? 0 : Math.sin(clock * (v.kind === 'ladybird' ? 16 : 7) + v.id) * 0.03;
      const fly = v.kind === 'butterfly' ? 0.3 + Math.sin(clock * 3 + v.id) * 0.06 : 0;
      ctx.beginPath();
      ctx.ellipse(x, y + 0.24, size * 0.36, size * 0.11, 0, 0, TURN);
      ctx.fillStyle = 'rgba(18,50,59,.22)';
      ctx.fill();
      ctx.save();
      ctx.translate(x, y + 0.27 - fly);
      if (v.kind === 'butterfly') ctx.scale(0.55 + Math.abs(Math.sin(clock * 9 + v.id)) * 0.45, 1); else if (v.kind !== 'ladybird') ctx.scale(1 + bob, 1 - bob);
      S.draw(ctx, NAMES[v.kind], 0, 0, size, 0, !!v.left);
      if (v.kind === 'stout') { // a flower pot as a helmet
        const f = v.left ? -1 : 1;
        ctx.fillStyle = '#c8623a';
        ctx.beginPath();
        ctx.moveTo(f * 0.33, -0.56); ctx.lineTo(f * 0.61, -0.56); ctx.lineTo(f * 0.56, -0.77); ctx.lineTo(f * 0.38, -0.77);
        ctx.fill();
        ctx.fillStyle = '#dd774a';
        ctx.beginPath();
        ctx.roundRect(Math.min(f * 0.29, f * 0.65), -0.6, 0.36, 0.08, 0.03);
        ctx.fill();
      }
      if (v.hit > 0) { ctx.globalAlpha = 0.5; pen(ctx).disc(0, -size * 0.32, size * 0.34, '#fff'); ctx.globalAlpha = 1; }
      ctx.restore();
      if (v.slow > 0) for (let i = 0; i < 3; i++) { const a = clock * 2 + i * 2.1 + v.id; pen(ctx).disc(x + Math.cos(a) * size * 0.42, y - 0.05 - fly + Math.sin(a * 1.7) * 0.16, 0.045, '#6cc4f0'); }
      if (v.life < v.full) {
        const w = Math.min(0.7, 0.34 + v.full / 160);
        const top = y - fly - size * 0.78;
        ctx.fillStyle = 'rgba(18,50,59,.55)';
        ctx.beginPath(); ctx.roundRect(x - w / 2 - 0.025, top - 0.025, w + 0.05, 0.13, 0.06); ctx.fill();
        ctx.fillStyle = v.life / v.full > 0.4 ? '#8fe06a' : '#ffb03a';
        ctx.beginPath(); ctx.roundRect(x - w / 2, top, w * Math.max(0.08, v.life / v.full), 0.08, 0.04); ctx.fill();
      }
    }
    function drawCabbages() {
      const { disc, egg } = pen(ctx);
      const [ex, ey] = at(garden.end + 0.5, L.ROWS - 0.5);
      for (let i = 0; i < L.CABBAGES; i++) {
        const [a, b] = [(i % 5) * 0.52 - 1.04, i < 5 ? -0.17 : 0.17];
        const [x, y] = box.wide ? [ex + b, ey + a] : [ex + a, ey + b];
        if (i >= state.cabbages) { egg(x, y, 0.13, 0.06, 'rgba(40,20,5,.35)'); continue; }
        disc(x, y, 0.19, '#4f9f4d');
        egg(x - 0.05, y - 0.02, 0.13, 0.15, '#79c267', 0.4);
        egg(x + 0.05, y, 0.12, 0.14, '#8fd27b', -0.4);
        disc(x, y - 0.01, 0.075, '#c5eda8');
      }
    }
    function drawReach(x, y, reach, ok = true) {
      if (!reach) return;
      ctx.beginPath();
      ctx.arc(x, y, reach, 0, TURN);
      ctx.fillStyle = ok ? 'rgba(255,255,255,.26)' : 'rgba(226,59,63,.2)';
      ctx.fill();
      ctx.strokeStyle = ok ? 'rgba(255,255,255,.9)' : '#e23b3f';
      ctx.lineWidth = 0.05;
      ctx.stroke();
    }

    /** The way the visitors will take, also with the plant one is just holding over a tile. */
    let [ways, wayKey] = [[], ''];
    function drawWay(disc) {
      const trial = ghost && ghost.fresh && ghost.c >= 0 && ghost.ok ? [ghost.c] : [];
      const key = `${garden.level}:${garden.gates}:${state.plants.map((p) => p.c)}|${trial}`;
      if (key !== wayKey) { wayKey = key; const dist = L.field(garden, state.plants, trial); ways = garden.gates.map((gate) => L.route(dist, gate)); }
      const drift = reduced.matches ? 0.5 : (clock * 0.9) % 1;
      for (const way of ways) for (let i = 0; i < way.length - 1; i++) {
        const [ax, ay] = middle(way[i]);
        const [bx, by] = middle(way[i + 1]);
        const t = drift;
        ctx.save();
        ctx.translate(ax + (bx - ax) * t, ay + (by - ay) * t);
        ctx.rotate(Math.atan2(by - ay, bx - ax));
        ctx.beginPath();
        ctx.moveTo(-0.07, -0.12); ctx.lineTo(0.07, 0); ctx.lineTo(-0.07, 0.12);
        ctx.strokeStyle = night.matches ? 'rgba(255,240,200,.55)' : 'rgba(120,80,30,.5)';
        ctx.lineWidth = 0.075;
        ctx.lineCap = ctx.lineJoin = 'round';
        ctx.stroke();
        ctx.restore();
      }
    }
    function tick(now) {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!reduced.matches) clock += dt;
      const more = onFrame(dt);
      if (!garden) return;
      const k = box.unit * box.dpr;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(ground, 0, 0);
      ctx.setTransform(k, 0, 0, k, box.left * box.dpr, box.top * box.dpr);
      drawCabbages();
      const { disc } = pen(ctx);
      drawWay(disc);
      if (ghost && ghost.kind && !ghost.only) garden.cells.forEach((_, c) => { if (L.free(garden, state, c, ghost.kind)) { const [x, y] = middle(c); disc(x, y, 0.06, 'rgba(255,255,255,.75)'); } });
      if (ghost && ghost.c >= 0) { const [x, y] = middle(ghost.c); drawReach(x, y, L.reachOf({ kind: ghost.kind, size: ghost.size || 0 }), ghost.ok); }
      const list = state.plants.map((p) => ({ y: at(p.x, p.y)[1], p })).concat(state.visitors.map((v) => ({ y: at(v.x, v.y)[1] + 0.1, v }))).sort((a, b) => a.y - b.y);
      for (const { p, v } of list) {
        if (v) { drawVisitor(v); continue; }
        const [x, y] = at(p.x, p.y);
        const left = Math.max(0, (kicks.get(p.c) || 0) - dt * 4.5);
        kicks.set(p.c, left);
        const goal = box.wide ? Math.atan2(-Math.cos(p.turn), Math.sin(p.turn)) : p.turn;
        ctx.save();
        ctx.translate(x, y - 0.03);
        ctx.scale(1.16, 1.16);
        drawPlant(ctx, p.kind, p.size, { kick: left, turn: goal, clock: clock + p.c });
        ctx.restore();
      }
      if (ghost && ghost.c >= 0 && !ghost.size && ghost.fresh) { const [x, y] = middle(ghost.c); ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 0.7; ctx.scale(1.16, 1.16); drawPlant(ctx, ghost.kind, 0, { clock }); ctx.restore(); }
      for (const s of state.shots) {
        const t = 1 - s.left / s.time;
        const [ax, ay] = at(s.fromX, s.fromY);
        const [bx, by] = at(s.x, s.y);
        const [x, y] = [ax + (bx - ax) * t, ay - 0.15 + (by - ay + 0.05) * t - (s.wide ? Math.sin(t * Math.PI) * 0.9 : 0)];
        if (s.wide) { disc(x, y, 0.14, '#f7922e'); disc(x - 0.05, y, 0.09, '#e87a1e'); } else { disc(x, y, 0.085, '#fff'); disc(x, y, 0.045, '#ffc928'); }
      }
      bits = bits.filter((b) => (b.t += dt) < b.life);
      for (const b of bits) {
        const t = b.t / b.life;
        ctx.globalAlpha = 1 - t;
        if (b.ring) { ctx.beginPath(); ctx.arc(b.x, b.y, b.ring * (0.4 + t * 0.6), 0, TURN); ctx.strokeStyle = b.color; ctx.lineWidth = 0.07; ctx.stroke(); } else disc(b.x + b.vx * b.t, b.y + b.vy * b.t + b.t * b.t * 1.6, b.r, b.color);
        ctx.globalAlpha = 1;
      }
      words = words.filter((w) => (w.t += dt) < 1.1);
      ctx.textAlign = 'center';
      ctx.font = "800 .42px 'Bricolage Grotesque', sans-serif";
      for (const w of words) { ctx.globalAlpha = Math.min(1, 2.4 - w.t * 2.2); ctx.lineWidth = 0.09; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.strokeText(w.text, w.x, w.y - w.t * 0.6); ctx.fillStyle = w.color; ctx.fillText(w.text, w.x, w.y - w.t * 0.6); ctx.globalAlpha = 1; }
      const busy = [...kicks.values()].some((v) => v > 0);
      if (more || bits.length || words.length || busy || (!reduced.matches && !state.over && !document.hidden)) frame = requestAnimationFrame(tick); else last = 0;
    }

    function burst(x, y, colors, count = 8, speed = 1.5) {
      const [a, b] = at(x, y);
      for (let i = 0; i < count; i++) { const r = Math.random() * TURN; const v = speed * (0.4 + Math.random() * 0.6); bits.push({ x: a, y: b - 0.2, vx: Math.cos(r) * v, vy: Math.sin(r) * v - 0.7, r: 0.04 + Math.random() * 0.05, color: colors[i % colors.length], t: 0, life: 0.5 + Math.random() * 0.4 }); }
      wake();
    }
    return {
      layout, setGarden, wake, tileAt, place, burst,
      kick(x, y) { kicks.set(Math.floor(y) * L.COLS + Math.floor(x), 1); },
      ring(x, y, r, color) { const [a, b] = at(x, y); bits.push({ x: a, y: b, ring: r, color, t: 0, life: 0.45 }); },
      word(x, y, text, color = '#ffe27a') { const [a, b] = at(x, y); words.push({ x: a, y: b - 0.35, text, color, t: 0 }); wake(); },
      setGhost(next) { ghost = next; wake(); },
    };
  };
  /** A plant for the shelf. */
  root.createRenderer.icon = function (canvas, kind) {
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.height = 120;
    ctx.setTransform(118, 0, 0, 118, 60, 66);
    drawPlant(ctx, kind, 0, { clock: 1 });
  };
})(window);
