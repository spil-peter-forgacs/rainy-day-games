/* Canvas renderer: hedges, sunny spots, flower pots and the mole. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const PETALS = ['#ff86bf', '#e23b3f', '#8a3fd6', '#ffffff', '#ff9a3c'];
  const [WALK, PUSH] = [0.085, 0.15]; // seconds per step
  const EDGE = 0.72; // width of the hedge around the garden

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let state = null;
    let shown = null; // { mole: [x, y], pots: [[x, y]] } as drawn now
    let steps = []; // still to be shown: { from, to, way, pushed, t }
    let facing = 2; // the way the mole looks
    let bloom = []; // 0 to 1 per pot
    let picked = -1;
    let places = []; // where the picked pot can go
    let arrow = null; // { cell, way } of a hint
    let cursor = -1;
    let bits = [];
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let theme = {};
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      theme = { ink: v('--ink'), accent: v('--accent'), grass: v('--grass'), grass2: v('--grass2'), hedge: v('--hedge'), hedge2: v('--hedge2'), hedge3: v('--hedge3'), sun: v('--sun'), sun2: v('--sun2') };
      wake();
    }

    function setLevel(next) {
      level = next;
    }

    function setState(next) {
      state = next;
      steps = [];
      settle();
      bloom = state.pots.map((p) => (level.sunny[p] ? 1 : 0));
      picked = -1;
      places = [];
      arrow = null;
      bits = [];
      party = 0;
      wake();
    }

    function settle() {
      shown = { mole: level.spots[state.mole].slice(), pots: state.pots.map((p) => level.spots[p].slice()) };
    }

    /** Shows one more step of the mole after those that are still going on. */
    function go(before, after, way) {
      state = after;
      if (reduced.matches) { facing = way; settle(); bloom = state.pots.map((p) => (level.sunny[p] ? 1 : 0)); wake(); return; }
      steps.push({ mole: level.spots[before.mole], to: level.spots[after.mole], way, pushed: after.pushed, potTo: after.pushed >= 0 ? after.pots[after.pushed] : -1, t: 0 });
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const [w, h] = [level.w + 2 * EDGE, level.h + 2 * EDGE];
      unit = Math.min(area.width / w, area.height / h, 78);
      left = area.left + (area.width - unit * level.w) / 2;
      top = area.top + (area.height - unit * level.h) / 2;
      wake();
    }

    /** The cell under a screen point, or -1. */
    function cellAt(px, py) {
      const [x, y] = [Math.floor((px - left) / unit), Math.floor((py - top) / unit)];
      return level.spots.findIndex(([u, v]) => u === x && v === y);
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function oval(x, y, rx, ry, fill, turn = 0) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, turn, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    function shape(fill, ...points) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    /** Always the same number from 0 to 1 for a place. */
    const chance = (x, y, k = 0) => { const s = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

    function drawGarden() {
      const inside = new Set(level.spots.map(([x, y]) => `${x},${y}`));
      const is = (x, y) => inside.has(`${x},${y}`);
      // Hedge cells: everything beside the grass.
      const hedge = [];
      for (let y = -1; y <= level.h; y++) for (let x = -1; x <= level.w; x++) {
        if (is(x, y)) continue;
        let near = false;
        for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) near = near || is(x + u, y + v);
        if (near) hedge.push([x, y]);
      }
      const puffs = (r, fill, dy) => {
        for (const [x, y] of hedge) {
          for (const [k, u, v] of [[0, 0.27, 0.27], [1, 0.73, 0.27], [2, 0.27, 0.73], [3, 0.73, 0.73], [4, 0.5, 0.5]]) {
            const [px, py] = [x + u + (chance(x, y, k) - 0.5) * 0.1, y + v + (chance(x, y, k + 9) - 0.5) * 0.1];
            if (px < -EDGE + r - 0.1 || py < -EDGE + r - 0.1 || px > level.w + EDGE - r + 0.1 || py > level.h + EDGE - r + 0.1) continue;
            disc(px, py + dy, r, fill);
          }
        }
      };
      puffs(0.36, theme.hedge, 0.05);
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of level.spots) {
        const round = (u, v) => (!is(x + u, y) && !is(x, y + v) ? 0.26 : 0);
        ctx.roundRect(x - 0.004, y - 0.004, 1.008, 1.008, [round(-1, -1), round(1, -1), round(1, 1), round(-1, 1)]);
      }
      ctx.fillStyle = theme.grass;
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = theme.grass2;
      for (const [x, y] of level.spots) if ((x + y) % 2) ctx.fillRect(x, y, 1, 1);
      for (const [x, y] of level.spots) {
        if (chance(x, y, 3) > 0.45) continue;
        const [px, py] = [x + 0.2 + chance(x, y, 4) * 0.6, y + 0.25 + chance(x, y, 5) * 0.5];
        ctx.strokeStyle = theme.hedge3;
        ctx.lineWidth = 0.035;
        ctx.lineCap = 'round';
        ctx.globalAlpha = 0.7;
        for (const s of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(px + s * 0.03, py); ctx.lineTo(px + s * 0.08, py - 0.11 + Math.abs(s) * 0.03); ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      // Shade below the hedges.
      ctx.fillStyle = 'rgba(8,40,30,.16)';
      for (const [x, y] of level.spots) if (!is(x, y - 1)) ctx.fillRect(x, y, 1, 0.13);
      ctx.restore();
      puffs(0.27, theme.hedge2, -0.03);
      for (const [x, y] of hedge) {
        const [px, py] = [x + 0.25 + chance(x, y, 20) * 0.5, y + 0.2 + chance(x, y, 21) * 0.5];
        if (px < -EDGE + 0.25 || py < -EDGE + 0.25 || px > level.w + EDGE - 0.25 || py > level.h + EDGE - 0.25) continue;
        disc(px, py, 0.1, theme.hedge3);
        if (chance(x, y, 22) > 0.72) for (let i = 0; i < 5; i++) disc(px + Math.cos(i * 1.257) * 0.07, py + Math.sin(i * 1.257) * 0.07, 0.045, i ? '#fff' : '#ffd034');
      }
    }

    function drawSpot([x, y], taken) {
      const turn = reduced.matches ? 0 : clock * 0.25;
      const glow = reduced.matches ? 0 : Math.sin(clock * 2 + x + y) * 0.012;
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5);
      disc(0, 0, 0.44 + glow, theme.sun2);
      ctx.save();
      ctx.rotate(turn);
      for (let i = 0; i < 8; i++) { ctx.rotate(TURN / 8); shape(theme.sun, [0.27, -0.06], [0.4, 0], [0.27, 0.06]); }
      ctx.restore();
      if (!taken) disc(0, 0, 0.21, theme.sun);
      ctx.restore();
    }

    function drawPot([x, y], i) {
      const b = bloom[i];
      const color = PETALS[(i + level.number) % PETALS.length];
      const sway = reduced.matches ? 0 : Math.sin(clock * 2 + i * 2) * 0.03 * b;
      const hop = party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 6 + i)) * 0.1 : 0;
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5 - hop);
      oval(0, 0.36 + hop, 0.32, 0.09, 'rgba(8,40,30,.22)');
      // The plant stands behind the rim of its pot.
      ctx.strokeStyle = '#3f8f45';
      ctx.lineWidth = 0.065;
      ctx.lineCap = 'round';
      const [fx, fy] = [0.13 * (1 - b) + sway, -0.1 - 0.2 * b];
      ctx.beginPath();
      ctx.moveTo(0, 0.05);
      ctx.quadraticCurveTo(0, -0.14 - 0.06 * b, fx, fy);
      ctx.stroke();
      for (const s of [-1, 1]) oval(s * 0.13, -0.03, 0.12, 0.055, '#57ad55', s * -0.5);
      if (b > 0.02) {
        const r = 0.125 * b;
        for (let k = 0; k < 7; k++) { const a = (k * TURN) / 7 + sway * 2; disc(fx + Math.cos(a) * 0.15 * b, fy + Math.sin(a) * 0.15 * b, r, color); }
        disc(fx, fy, 0.1 * b, color === '#ff9a3c' ? '#8a5a33' : '#ffd034');
      }
      if (b < 0.98) oval(fx + 0.02, fy + 0.03, 0.075 * (1 - b), 0.1 * (1 - b), color, 2.4);
      shape('#c8623a', [-0.28, 0.03], [0.28, 0.03], [0.2, 0.4], [-0.2, 0.4]);
      shape('#a94e2c', [0.1, 0.03], [0.28, 0.03], [0.2, 0.4], [0.07, 0.4]);
      ctx.beginPath();
      ctx.roundRect(-0.33, -0.02, 0.66, 0.15, 0.05);
      ctx.fillStyle = '#dd774a';
      ctx.fill();
      // A face, asleep until the sun is on it.
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.03;
      for (const s of [-1, 1]) {
        if (b > 0.5) disc(s * 0.08, 0.215, 0.032, INK); else { ctx.beginPath(); ctx.arc(s * 0.08, 0.2, 0.035, 0.2, Math.PI - 0.2); ctx.stroke(); }
      }
      if (b > 0.5) { ctx.beginPath(); ctx.arc(0, 0.235, 0.06, 0.5, Math.PI - 0.5); ctx.stroke(); }
      if (picked === i) {
        ctx.beginPath();
        ctx.arc(0, 0.05, 0.47, 0, TURN);
        ctx.lineWidth = 0.06;
        ctx.strokeStyle = theme.ink;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawMole([x, y], pushing, bob) {
      const [u, v] = L.WAYS[facing];
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5 - bob);
      oval(0, 0.36 + bob, 0.3, 0.09, 'rgba(8,40,30,.22)');
      for (const s of [-1, 1]) oval(s * 0.14, 0.35, 0.11, 0.06, '#f0a9a0');
      oval(0, 0.05, 0.33, 0.35, '#6d5a6e');
      oval(u * 0.08, 0.14, 0.21, 0.21, '#8b768c');
      if (v === -1) { // seen from behind: only a tail
        oval(0, 0.28, 0.05, 0.1, '#f0a9a0');
      } else {
        const [ex, ey] = [u * 0.12, -0.07];
        for (const s of u ? [-0.55, 0.75] : [-1, 1]) { disc(ex + s * 0.115 * (u || 1), ey, 0.062, '#fff'); disc(ex + s * 0.115 * (u || 1) + u * 0.02, ey + 0.01, 0.034, INK); }
        oval(u * 0.25, 0.05, 0.085, 0.065, '#ff86a8');
        ctx.strokeStyle = INK;
        ctx.lineWidth = 0.025;
        ctx.beginPath();
        ctx.arc(u * 0.2, 0.12, 0.07, 0.5, Math.PI - 0.5);
        ctx.stroke();
      }
      const reach = pushing ? 0.12 : 0;
      for (const s of [-1, 1]) {
        const [px, py] = u ? [u * (0.27 + reach), 0.1 + s * 0.1] : [s * 0.27, (v < 0 ? -0.05 : 0.13) + v * (0.06 + reach)];
        oval(px, py, 0.1, 0.085, '#f0a9a0');
      }
      // A straw hat keeps the sun off.
      oval(0, -0.2, 0.33, 0.085, '#e0b04f');
      ctx.beginPath();
      ctx.ellipse(0, -0.21, 0.2, 0.18, 0, Math.PI, 0);
      ctx.fillStyle = '#efc766';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -0.21, 0.2, 0.045, 0, 0, TURN);
      ctx.fillStyle = '#e23b3f';
      ctx.fill();
      ctx.restore();
    }

    function drawArrow({ cell, way }) {
      const [x, y] = level.spots[cell];
      const slide = reduced.matches ? 0.1 : (clock * 0.9) % 1 * 0.28;
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5);
      ctx.beginPath();
      ctx.arc(0, 0.03, 0.48, 0, TURN);
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = theme.accent;
      ctx.stroke();
      ctx.rotate(Math.atan2(L.WAYS[way][1], L.WAYS[way][0]));
      ctx.translate(0.55 + slide, 0);
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = '#fff';
      ctx.lineJoin = 'round';
      shape(theme.accent, [0, -0.1], [0.2, -0.1], [0.2, -0.25], [0.5, 0], [0.2, 0.25], [0.2, 0.1], [0, 0.1]);
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      if (!level || !state) return;
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawGarden();
      level.spots.forEach((spot, c) => { if (level.sunny[c]) drawSpot(spot, state.pots.includes(c)); });
      for (const c of places) {
        const [x, y] = level.spots[c];
        disc(x + 0.5, y + 0.5, 0.13, theme.ink);
        disc(x + 0.5, y + 0.5, 0.09, '#fff');
      }
      if (cursor >= 0) {
        const [x, y] = level.spots[cursor];
        ctx.beginPath();
        ctx.roundRect(x + 0.05, y + 0.05, 0.9, 0.9, 0.2);
        ctx.lineWidth = 0.07;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      // From back to front, so that flowers cover what is behind them.
      const things = shown.pots.map((p, i) => ({ y: p[1], work: () => drawPot(p, i) }));
      const [now] = steps;
      const bob = now ? Math.abs(Math.sin((now.t / (now.pushed >= 0 ? PUSH : WALK)) * Math.PI)) * 0.05 : party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7)) * 0.16 : 0;
      things.push({ y: shown.mole[1] + 0.01, work: () => drawMole(shown.mole, now && now.pushed >= 0, bob) });
      things.sort((a, b) => a.y - b.y).forEach(({ work }) => work());
      if (arrow && !steps.length) drawArrow(arrow);
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 3);
        oval(p.x, p.y, p.r, p.r * 0.6, p.fill, p.life * 6);
      }
      ctx.globalAlpha = 1;
    }

    function burst([x, y], fill, n) {
      for (let i = 0; i < n; i++) bits.push({ x: x + 0.5, y: y + 0.3, fill, vx: (Math.random() - 0.5) * 3.4, vy: -1 - Math.random() * 2.4, r: 0.05 + Math.random() * 0.05, life: 0.5 + Math.random() * 0.4 });
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      let time = dt * (steps.length > 6 ? 1.6 : 1);
      while (steps.length && time > 0) {
        const [s] = steps;
        const long = s.pushed >= 0 ? PUSH : WALK;
        facing = s.way;
        const used = Math.min(time, long - s.t);
        s.t += used;
        time -= used;
        const k = s.t / long;
        shown.mole = [s.mole[0] + (s.to[0] - s.mole[0]) * k, s.mole[1] + (s.to[1] - s.mole[1]) * k];
        if (s.pushed >= 0) {
          const [u, v] = L.WAYS[s.way];
          shown.pots[s.pushed] = [s.to[0] + u * k, s.to[1] + v * k];
        }
        if (k < 1) break;
        if (s.potTo >= 0 && level.sunny[s.potTo]) burst(level.spots[s.potTo], PETALS[(s.pushed + level.number) % PETALS.length], 9);
        steps.shift();
      }
      if (!steps.length && shown) settle();
      let growing = false;
      bloom = bloom.map((b, i) => {
        const [x, y] = shown.pots[i];
        const c = level.spots.findIndex(([u, v]) => Math.abs(u - x) < 0.01 && Math.abs(v - y) < 0.01);
        const goal = c >= 0 && level.sunny[c] ? 1 : c < 0 && b > 0.5 ? b : 0;
        const next = goal > b ? Math.min(goal, b + dt * 3.2) : Math.max(goal, b - dt * 5);
        growing = growing || next !== b;
        return next;
      });
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 5 * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      draw();
      // The sun only turns while something else goes on too, to save the battery.
      const moving = steps.length || growing || bits.length || (party > 0 && !reduced.matches) || (arrow && !reduced.matches);
      if (moving) frame = requestAnimationFrame(tick); else last = 0;
    }

    return {
      setLevel, setState, go, layout, readTheme, cellAt, wake,
      /** Seconds until all steps have been shown. */
      busy: () => steps.reduce((sum, s) => sum + (s.pushed >= 0 ? PUSH : WALK), 0),
      cellSize: () => unit,
      setPicked(i, list = []) { picked = i; places = list; wake(); },
      setArrow(value) { arrow = value; wake(); },
      setCursor(c) { cursor = c; wake(); },
      face(way) { facing = way; wake(); },
      celebrate() { party = 3; state.pots.forEach((p, i) => { if (!reduced.matches) burst(level.spots[p], PETALS[(i + level.number) % PETALS.length], 10); }); wake(); },
    };
  };
})(window);
