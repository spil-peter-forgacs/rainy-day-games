/* Canvas renderer: earth, tunnels, stones, gems and the mole. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const WALK = 0.12; // seconds for a step
  const PULL = 46; // cells per second, per second

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let cells = []; // as shown now
    let mole = [0, 0];
    let state = null;
    let queue = []; // steps still to be shown
    let falls = []; // { d, x, y, to, t, time, hit, end }
    let slide = null; // a stone being pushed
    let flip = false;
    let look = 0;
    let dizzy = false;
    let bits = [];
    let arrow = null;
    let party = 0;
    let bump = null;
    let unit = 40;
    let left = 0;
    let top = 0;
    let theme = {};
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      theme = { ink: v('--ink'), accent: v('--accent'), earth: v('--earth'), earth2: v('--earth2'), earth3: v('--earth3'), tunnel: v('--tunnel'), tunnel2: v('--tunnel2'), rock: v('--rock'), rock2: v('--rock2'), stone: v('--stone'), stone2: v('--stone2') };
      wake();
    }

    const xy = (c) => [c % level.w, Math.floor(c / level.w)];
    /** Always the same number from 0 to 1 for a place. */
    const chance = (c, k = 0) => { const s = Math.sin(c * 127.1 + k * 74.7 + level.number * 3.3) * 43758.5453; return s - Math.floor(s); };

    function setLevel(next) { level = next; }
    function setState(next) {
      state = next;
      cells = next.cells.slice();
      mole = xy(next.mole);
      queue = [];
      falls = [];
      slide = null;
      dizzy = next.squashed;
      bits = [];
      arrow = null;
      party = 0;
      wake();
    }

    /** Shows a step after those that are still going on. */
    function go(result, way) {
      state = result.state;
      arrow = null;
      if (reduced.matches) { const s = result.state; setState(s); if (way < 2) flip = way === 1; return; }
      queue.push({ ...result, way, t: 0, begun: false });
      wake();
    }
    /** The way is blocked: a little nudge. */
    function nudge(way) { if (!reduced.matches) { bump = { way, t: 0 }; if (way < 2) flip = way === 1; wake(); } }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      unit = Math.min(area.width / (level.w + 0.3), area.height / (level.h + 0.3), 72);
      left = area.left + (area.width - unit * level.w) / 2;
      top = area.top + (area.height - unit * level.h) / 2;
      wake();
    }
    function cellAt(px, py) {
      const [x, y] = [Math.floor((px - left) / unit), Math.floor((py - top) / unit)];
      return x < 0 || y < 0 || x >= level.w || y >= level.h ? -1 : y * level.w + x;
    }

    /* ---------- Drawing ---------- */

    const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const oval = (x, y, rx, ry, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, turn, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };

    function drawGround() {
      const { w, h } = level;
      ctx.beginPath();
      ctx.roundRect(-0.12, -0.12, w + 0.24, h + 0.24, 0.28);
      ctx.fillStyle = theme.rock;
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 0.18);
      ctx.clip();
      ctx.fillStyle = theme.tunnel;
      ctx.fillRect(0, 0, w, h);
      for (let c = 0; c < w * h; c++) if (chance(c, 9) > 0.62) { const [x, y] = xy(c); disc(x + 0.2 + chance(c, 1) * 0.6, y + 0.2 + chance(c, 2) * 0.6, 0.05, theme.tunnel2); }
      // Earth: cells grow together, and their free corners are round.
      const solid = (x, y) => x < 0 || y < 0 || x >= w || y >= h || cells[y * w + x] === L.EARTH || cells[y * w + x] === L.ROCK;
      ctx.fillStyle = theme.earth;
      ctx.beginPath();
      cells.forEach((d, c) => {
        if (d !== L.EARTH) return;
        const [x, y] = xy(c);
        const r = (u, v) => (!solid(x + u, y) && !solid(x, y + v) ? 0.3 : 0);
        ctx.roundRect(x - 0.005, y - 0.005, 1.01, 1.01, [r(-1, -1), r(1, -1), r(1, 1), r(-1, 1)]);
      });
      ctx.fill();
      cells.forEach((d, c) => {
        const [x, y] = xy(c);
        if (d === L.EARTH) {
          for (let k = 0; k < 3; k++) oval(x + 0.15 + chance(c, k * 2) * 0.7, y + 0.18 + chance(c, k * 2 + 1) * 0.66, 0.045 + chance(c, k + 7) * 0.04, 0.035, k % 2 ? theme.earth2 : theme.earth3, chance(c, k) * 3);
          if (y === 0) { ctx.fillStyle = '#6fb052'; ctx.fillRect(x, 0, 1, 0.13); for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.moveTo(x + k * 0.2, 0.12); ctx.lineTo(x + k * 0.2 + 0.1, 0.24); ctx.lineTo(x + k * 0.2 + 0.2, 0.12); ctx.fill(); } }
        }
        if (d === L.ROCK) {
          ctx.beginPath();
          ctx.roundRect(x + 0.02, y + 0.02, 0.96, 0.96, 0.12);
          ctx.fillStyle = theme.rock;
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(x + 0.08, y + 0.6);
          ctx.lineTo(x + 0.2, y + 0.12);
          ctx.lineTo(x + 0.72, y + 0.08);
          ctx.lineTo(x + 0.5, y + 0.5);
          ctx.closePath();
          ctx.fillStyle = theme.rock2;
          ctx.fill();
        }
        if (d === L.BURROW) drawBurrow(x, y);
      });
      ctx.restore();
    }

    function drawBurrow(x, y) {
      const open = state.left === 0;
      oval(x + 0.5, y + 0.52, 0.45, 0.43, '#8a5a33');
      oval(x + 0.5, y + 0.55, 0.35, 0.34, open ? '#ffd86b' : '#3a2a20');
      if (open) { oval(x + 0.5, y + 0.58, 0.25, 0.25, '#fff1a8'); return; }
      ctx.strokeStyle = '#a9713f';
      ctx.lineWidth = 0.1;
      ctx.lineCap = 'round';
      for (const v of [0.42, 0.62]) { ctx.beginPath(); ctx.moveTo(x + 0.18, y + v); ctx.lineTo(x + 0.82, y + v + 0.04); ctx.stroke(); }
      ctx.fillStyle = '#fff'; // how many gems are still missing
      ctx.font = '800 .34px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = '#3a2a20';
      ctx.strokeText(state.left, x + 0.5, y + 0.55);
      ctx.fillText(state.left, x + 0.5, y + 0.55);
    }

    function drawStone(x, y, roll = 0) {
      ctx.save();
      ctx.translate(x + 0.5, y + 0.52);
      ctx.rotate(roll);
      disc(0, 0, 0.45, theme.stone);
      oval(-0.1, -0.12, 0.26, 0.2, theme.stone2, -0.5);
      disc(0.18, 0.17, 0.06, 'rgba(20,30,40,.18)');
      disc(-0.16, 0.24, 0.045, 'rgba(20,30,40,.18)');
      disc(0.24, -0.1, 0.04, 'rgba(20,30,40,.18)');
      ctx.restore();
    }
    function drawGem(x, y, c = 0) {
      const wink = reduced.matches ? 0 : Math.max(0, Math.sin(clock * 1.6 + c * 1.7) - 0.93) * 12;
      S.draw(ctx, 'gem', x + 0.5, y + 0.86, 1.02);
      if (wink > 0) { ctx.save(); ctx.translate(x + 0.3, y + 0.3); ctx.scale(wink, wink); ctx.fillStyle = '#fff'; ctx.beginPath(); for (let i = 0; i < 8; i++) ctx.lineTo(Math.cos(i * TURN / 8) * (i % 2 ? 0.04 : 0.17), Math.sin(i * TURN / 8) * (i % 2 ? 0.04 : 0.17)); ctx.fill(); ctx.restore(); }
    }

    function drawMole() {
      const now = queue[0];
      const hop = now && now.begun ? Math.abs(Math.sin((now.t / WALK) * Math.PI)) * 0.06 : party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 8)) * 0.2 : 0;
      let [x, y] = mole;
      if (bump) { const k = Math.sin((bump.t / 0.16) * Math.PI) * 0.12; x += L.WAYS[bump.way][0] * k; y += L.WAYS[bump.way][1] * k; }
      ctx.save();
      ctx.translate(x + 0.5, y + 0.97 - hop);
      if (dizzy) { ctx.scale(1.2, 0.42); }
      S.draw(ctx, 'mole', 0, 0, 1.12, dizzy ? 0 : look, flip);
      ctx.restore();
      if (dizzy) for (let i = 0; i < 3; i++) { const a = (reduced.matches ? 0 : clock * 3) + (i * TURN) / 3; S.draw(ctx, 'star', x + 0.5 + Math.cos(a) * 0.42, y + 0.45 + Math.sin(a) * 0.13, 0.3); }
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      if (!level || !state) return;
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawGround();
      cells.forEach((d, c) => { const [x, y] = xy(c); if (d === L.STONE) drawStone(x, y); if (d === L.GEM) drawGem(x, y, c); });
      if (slide) { const k = Math.min(1, slide.t / WALK); drawStone(slide.from[0] + (slide.to[0] - slide.from[0]) * k, slide.from[1], (slide.to[0] - slide.from[0]) * k * 1.2); }
      if (!dizzy) drawMole();
      for (const f of falls) if (!f.done) { const y = Math.min(f.end, f.y + 0.5 * PULL * Math.max(0, f.t) ** 2); if (f.d === L.STONE) drawStone(f.x, y); else drawGem(f.x, y); }
      if (dizzy) drawMole();
      if (arrow !== null) {
        const [u, v] = L.WAYS[arrow];
        const k = reduced.matches ? 0 : ((clock * 1.1) % 1) * 0.25;
        ctx.save();
        ctx.translate(mole[0] + 0.5 + u * (0.6 + k), mole[1] + 0.5 + v * (0.6 + k));
        ctx.rotate(Math.atan2(v, u));
        ctx.beginPath();
        for (const [a, b] of [[0, -0.11], [0.2, -0.11], [0.2, -0.27], [0.52, 0], [0.2, 0.27], [0.2, 0.11], [0, 0.11]]) ctx.lineTo(a, b);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.09;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        ctx.fillStyle = theme.accent;
        ctx.fill();
        ctx.restore();
      }
      for (const p of bits) { ctx.globalAlpha = Math.min(1, p.life * 4); disc(p.x, p.y, p.r, p.fill); }
      ctx.globalAlpha = 1;
    }

    function burst(x, y, fills, n, force = 3) {
      for (let i = 0; i < n; i++) bits.push({ x, y, fill: fills[i % fills.length], vx: (Math.random() - 0.5) * force, vy: -Math.random() * force, r: 0.03 + Math.random() * 0.045, life: 0.25 + Math.random() * 0.3 });
    }

    function tick(now) {
      let dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      const fast = queue.length > 4 ? 1.8 : 1;
      if (falls.length) {
        for (const f of falls) {
          f.t += dt * fast;
          if (f.done || f.t < f.time) continue;
          f.done = true;
          if (f.hit && f.d === L.STONE) { dizzy = true; burst(f.x + 0.5, f.end + 0.6, ['#fff', '#ffd034'], 12, 5); cells[f.to] = L.STONE; } else if (f.hit) burst(f.x + 0.5, f.end + 0.8, ['#5fd3c4', '#fff', '#b5f0e6'], 12);
          else { cells[f.to] = f.d; burst(f.x + 0.5, f.end + 0.95, [theme.earth3, theme.earth2], 4, 1.6); }
        }
        if (falls.every((f) => f.done)) falls = [];
      } else if (queue.length) {
        const s = queue[0];
        const goal = xy(s.state.mole);
        if (!s.begun) {
          s.begun = true;
          s.from = mole.slice();
          if (s.way < 2) flip = s.way === 1;
          look = s.way === 2 ? 0.18 * (flip ? -1 : 1) : s.way === 3 ? -0.18 * (flip ? -1 : 1) : 0;
          if (s.dug) burst(goal[0] + 0.5, goal[1] + 0.6, [theme.earth, theme.earth3], 7);
          if (s.gem) burst(goal[0] + 0.5, goal[1] + 0.5, ['#5fd3c4', '#fff', '#b5f0e6'], 14, 4);
          if (!s.state.home) cells[s.state.mole] = L.EMPTY;
          if (s.push) slide = { from: xy(s.push.from), to: xy(s.push.to), t: 0 };
        }
        s.t += dt * fast;
        if (slide) slide.t += dt * fast;
        const k = Math.min(1, s.t / WALK);
        mole = [s.from[0] + (goal[0] - s.from[0]) * k, s.from[1] + (goal[1] - s.from[1]) * k];
        if (k === 1) {
          queue.shift();
          look = 0;
          if (slide) { cells[s.push.to] = L.STONE; slide = null; }
          falls = s.falls.map(({ d, from, to, hit }) => {
            const [x, y] = xy(from);
            const end = xy(to)[1] - (hit && d === L.STONE ? 0 : 0);
            cells[from] = L.EMPTY;
            return { d, x, y, to, hit, end, t: -0.03, time: Math.sqrt((2 * (end - y)) / PULL) };
          });
          if (!queue.length && !falls.length) { cells = state.cells.slice(); mole = xy(state.mole); }
        }
      }
      if (!queue.length && !falls.length && !slide) cells = state.cells.slice();
      if (bump && (bump.t += dt) >= 0.16) bump = null;
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      draw();
      dt = 0;
      const moving = queue.length || falls.length || bits.length || bump || ((party > 0 || arrow !== null || dizzy) && !reduced.matches);
      if (moving && !document.hidden) frame = requestAnimationFrame(tick); else last = 0;
    }
    for (const name of ['mole', 'gem', 'star']) S.image(name).addEventListener('load', wake);

    return {
      setLevel, setState, go, nudge, layout, readTheme, cellAt,
      cellSize: () => unit,
      busy: () => queue.reduce((sum, s) => sum + WALK + (s.falls.length ? 0.3 : 0), 0) + (falls.length ? 0.25 : 0),
      setArrow(way) { arrow = way; wake(); },
      celebrate() { party = 3; wake(); },
    };
  };
})(window);
