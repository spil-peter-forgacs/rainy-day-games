/* Canvas renderer: the land at night, rails, towns and trains. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const TOP = 1.05; // strip above the land with the tunnel and the next trains
  const PALETTE = [
    { name: 'red', hex: '#ee4a4e' },
    { name: 'yellow', hex: '#ffd034' },
    { name: 'blue', hex: '#4f86ff' },
    { name: 'aqua', hex: '#2fd0bd' },
    { name: 'purple', hex: '#a866ee' },
    { name: 'pink', hex: '#ff94c6' },
    { name: 'white', hex: '#f2f5f4' },
    { name: 'green', hex: '#8fd14f' },
  ];
  // One mark per colour, drawn in a 2 x 2 box centred on 0,0.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M0 -.85L.9 .7H-.9z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
    'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z',
    'M.35 -.85A.9 .9 0 1 0 .8 .55A.75 .75 0 0 1 .35 -.85z',
    'M0 -.95L.26 -.3L.95 -.28L.4 .15L.6 .82L0 .42L-.6 .82L-.4 .15L-.95 -.28L-.26 -.3z',
  ];
  const NIGHT = '#16263f';
  const HILL = '#1d3150';
  const RAIL = '#8fa3bd';
  const DIM = '#3b4f70';
  const SLEEPER = '#54452f';
  const LAMP = '#ffd98a';
  const INK = '#0d1829';

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    let level = null;
    let state = null;
    let scenery = [];
    let bits = [];
    let glows = new Map(); // town cell -> { t, right }
    let turns = new Map(); // points -> how far the last turn has come, 0 to 1
    let marked = -1;
    let cursor = -1;
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let wide = false;
    let showSymbols = false;
    let accent = '#d6336c';
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      wake();
    }

    function setLevel(next, nextState) {
      level = next;
      state = nextState;
      bits = [];
      glows = new Map();
      turns = new Map();
      marked = -1;
      cursor = -1;
      party = 0;
      // Trees, a lake and hills where there are no rails, the same every time.
      scenery = level.track.map((piece, cell) => {
        const v = Math.abs(Math.sin(cell * 91.7 + level.number * 13.3) * 1000) % 1;
        return piece || v < 0.35 ? null : { cell, kind: v < 0.72 ? 'trees' : v < 0.88 ? 'hill' : 'lake', v };
      }).filter(Boolean);
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const [w, h] = [L.COLS, L.ROWS + TOP];
      const upright = Math.min(area.width / w, area.height / h);
      const lying = Math.min(area.width / h, area.height / w);
      wide = lying > upright * 1.05;
      unit = Math.min(Math.max(upright, lying), 80);
      left = area.left + (area.width - unit * (wide ? h : w)) / 2;
      top = area.top + (area.height - unit * (wide ? w : h)) / 2;
      wake();
    }

    /** Screen point to land units. Lying on its side, the land is turned a quarter to the left. */
    function toLand(px, py) {
      const x = (px - left) / unit;
      const y = (py - top) / unit;
      return wide ? [L.COLS - y, x - TOP] : [x, y - TOP];
    }

    function upright(x, y, work) {
      ctx.save();
      ctx.translate(x, y);
      if (wide) ctx.rotate(Math.PI / 2);
      work();
      ctx.restore();
    }

    /** Point and direction on the rails of a cell: from side `a` to side `b`, t from 0 to 1. */
    function onRail(cell, a, b, t) {
      const x = (cell % L.COLS) + 0.5;
      const y = Math.floor(cell / L.COLS) + 0.5;
      const [ax, ay] = [L.DX[a] / 2, L.DY[a] / 2];
      if (b < 0) return [x + ax * (1 - t), y + ay * (1 - t), Math.atan2(-ay, -ax)];
      const [bx, by] = [L.DX[b] / 2, L.DY[b] / 2];
      if ((a + b) % 2 === 0) return [x + ax + (bx - ax) * t, y + ay + (by - ay) * t, Math.atan2(by - ay, bx - ax)];
      const k = (t * Math.PI) / 2; // a quarter circle around the corner they share
      const [cx, cy] = [ax + bx, ay + by];
      return [x + cx - bx * Math.cos(k) - ax * Math.sin(k), y + cy - by * Math.cos(k) - ay * Math.sin(k), Math.atan2(by * Math.sin(k) - ay * Math.cos(k), bx * Math.sin(k) - ax * Math.cos(k))];
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function box(x, y, w, h, r, fill) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function mark(color, size, fill = INK) {
      ctx.save();
      ctx.scale(size, size);
      ctx.fillStyle = fill;
      ctx.fill(symbols[color]);
      ctx.restore();
    }

    function rails(cell, a, b, color, width = 0.055, sleepers = true) {
      const n = 8;
      if (sleepers) {
        ctx.strokeStyle = SLEEPER;
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          const [x, y, d] = onRail(cell, a, b, (i + 0.5) / 4);
          ctx.moveTo(x - Math.sin(d) * 0.24, y + Math.cos(d) * 0.24);
          ctx.lineTo(x + Math.sin(d) * 0.24, y - Math.cos(d) * 0.24);
        }
        ctx.stroke();
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      for (const side of [-0.14, 0.14]) {
        ctx.beginPath();
        for (let i = 0; i <= n; i++) {
          const [x, y, d] = onRail(cell, a, b, i / n);
          ctx.lineTo(x - Math.sin(d) * side, y + Math.cos(d) * side);
        }
        ctx.stroke();
      }
    }

    function drawScenery() {
      for (const { cell, kind, v } of scenery) {
        const x = (cell % L.COLS) + 0.5;
        const y = Math.floor(cell / L.COLS) + 0.5;
        upright(x, y, () => {
          if (kind === 'trees') {
            for (const [dx, dy, s] of [[-0.2, 0.05, 0.9], [0.17, 0.14, 0.75 + v * 0.4]]) {
              ctx.beginPath();
              ctx.moveTo(dx, dy - 0.36 * s);
              ctx.lineTo(dx + 0.19 * s, dy + 0.16 * s);
              ctx.lineTo(dx - 0.19 * s, dy + 0.16 * s);
              ctx.closePath();
              ctx.fillStyle = '#24504a';
              ctx.fill();
              box(dx - 0.03, dy + 0.16 * s, 0.06, 0.1, 0.02, SLEEPER);
            }
          } else if (kind === 'hill') {
            ctx.beginPath();
            ctx.ellipse(0, 0.24, 0.42, 0.3, 0, Math.PI, TURN);
            ctx.fillStyle = '#29436b';
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.ellipse(0, 0.05, 0.38, 0.24, 0, 0, TURN);
            ctx.fillStyle = '#28588a';
            ctx.fill();
            ctx.strokeStyle = '#5a93c9';
            ctx.lineWidth = 0.03;
            ctx.beginPath();
            ctx.moveTo(-0.18, 0.02);
            ctx.lineTo(0.02, 0.02);
            ctx.moveTo(-0.02, 0.12);
            ctx.lineTo(0.16, 0.12);
            ctx.stroke();
          }
        });
      }
    }

    function drawSplit(cell) {
      const { from, to } = level.track[cell];
      const x = (cell % L.COLS) + 0.5;
      const y = Math.floor(cell / L.COLS) + 0.5;
      const busy = L.isBusy(state, cell);
      const pop = turns.has(cell) ? Math.sin(turns.get(cell) * Math.PI) * 0.06 : 0;
      disc(x, y, 0.47 + pop, INK);
      ctx.beginPath();
      ctx.arc(x, y, 0.47 + pop, 0, TURN);
      ctx.lineWidth = marked === cell || cursor === cell ? 0.12 : 0.055;
      ctx.strokeStyle = marked === cell || cursor === cell ? accent : busy ? DIM : LAMP;
      ctx.stroke();
      const set = to[state.points[cell]];
      rails(cell, from, to[1 - state.points[cell]], DIM, 0.05, false);
      rails(cell, from, set, busy ? RAIL : LAMP, 0.075, false);
      if (busy) return;
      // An arrow head shows where the next train will go.
      const [ax, ay, d] = onRail(cell, from, set, 0.8);
      ctx.save();
      ctx.translate(ax, ay);
      ctx.rotate(d);
      ctx.beginPath();
      ctx.moveTo(-0.1, -0.24);
      ctx.lineTo(0.17, 0);
      ctx.lineTo(-0.1, 0.24);
      ctx.closePath();
      ctx.fillStyle = LAMP;
      ctx.fill();
      ctx.restore();
    }

    function drawTown(cell, color) {
      const x = (cell % L.COLS) + 0.5;
      const y = Math.floor(cell / L.COLS) + 0.5;
      const glow = glows.get(cell);
      const k = glow ? 1 - glow.t : 0;
      const { hex } = PALETTE[color];
      upright(x, y, () => {
        const jump = glow && glow.right ? Math.abs(Math.sin(glow.t * 9)) * 0.1 * k : 0;
        const shake = glow && !glow.right ? Math.sin(glow.t * 40) * 0.05 * k : 0;
        ctx.translate(shake, -jump - (party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 6 + cell)) * 0.1 : 0));
        if (k && glow.right) { ctx.globalAlpha = k * 0.5; disc(0, 0, 0.62, hex); ctx.globalAlpha = 1; }
        box(-0.36, -0.08, 0.72, 0.46, 0.05, '#e9dfc8');
        ctx.beginPath();
        ctx.moveTo(-0.48, -0.04);
        ctx.lineTo(-0.02, -0.46);
        ctx.lineTo(0.02, -0.46);
        ctx.lineTo(0.48, -0.04);
        ctx.closePath();
        ctx.fillStyle = hex;
        ctx.fill();
        ctx.lineWidth = 0.05;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = hex;
        ctx.stroke();
        box(-0.28, 0.05, 0.16, 0.16, 0.03, '#ffc64a');
        box(0.12, 0.05, 0.16, 0.16, 0.03, '#ffc64a');
        box(-0.08, 0.08, 0.16, 0.3, 0.03, hex);
        if (showSymbols) { ctx.translate(0, -0.2); mark(color, 0.13); }
      });
    }

    /** Point on the road of a train, `d` cells from the tunnel; null inside the tunnel. */
    function spot(train, d) {
      if (d < 0) return null;
      const i = Math.min(Math.floor(d), train.route.length - 1);
      const [cell, a, b] = train.route[i];
      if (b < 0 && d - i > 0.75) return null; // inside the town
      return onRail(cell, a, b, Math.min(1, d - i));
    }

    function drawTrain(train) {
      const { hex } = PALETTE[train.c];
      for (const [back, kind] of [[1.36, 'car'], [0.8, 'car'], [0.24, 'engine']]) {
        const at = spot(train, train.d - back);
        if (!at) continue;
        const [x, y, d] = at;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(d);
        if (kind === 'engine') {
          const beam = ctx.createLinearGradient(0.25, 0, 1.35, 0);
          beam.addColorStop(0, 'rgba(255,230,160,.6)');
          beam.addColorStop(1, 'rgba(255,230,160,0)');
          ctx.beginPath();
          ctx.moveTo(0.25, -0.07);
          ctx.lineTo(1.35, -0.38);
          ctx.lineTo(1.35, 0.38);
          ctx.lineTo(0.25, 0.07);
          ctx.fillStyle = beam;
          ctx.fill();
          box(-0.27, -0.2, 0.52, 0.4, 0.07, hex);
          box(0.05, -0.15, 0.26, 0.3, 0.13, hex);
          box(-0.23, -0.16, 0.2, 0.32, 0.05, INK);
          disc(0.12, 0, 0.075, INK);
          disc(0.29, 0, 0.05, '#fff3cf');
        } else {
          box(-0.24, -0.18, 0.48, 0.36, 0.06, hex);
          if (showSymbols) { ctx.rotate(-d + (wide ? Math.PI / 2 : 0)); mark(train.c, 0.12); } else box(-0.16, -0.045, 0.32, 0.09, 0.03, 'rgba(13,24,41,.5)');
        }
        ctx.restore();
      }
    }

    /** The tunnel, and the trains waiting in it. */
    function drawTunnel() {
      const x = level.start + 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -TOP, L.COLS, TOP + 0.24);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(x, 0.16, 0.72, Math.PI, TURN);
      ctx.fillStyle = '#5d6f8c';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, 0.16, 0.44, Math.PI, TURN);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.restore();
      const next = level.order.slice(state.sent, state.sent + 4);
      const dir = x < L.COLS / 2 ? 1 : -1;
      next.forEach((c, i) => {
        const nx = x + dir * (1.12 + i * 0.62 + (i ? 0.1 : 0));
        const r = i ? 0.2 : 0.29;
        const left_ = i ? 0 : Math.max(0, Math.min(1, (1 + state.sent * level.wait - state.clock) / level.wait));
        if (!i) { // a ring runs out until it leaves
          ctx.beginPath();
          ctx.arc(nx, -0.45, r + 0.09, -Math.PI / 2, -Math.PI / 2 + TURN * left_);
          ctx.lineWidth = 0.06;
          ctx.strokeStyle = LAMP;
          ctx.stroke();
        }
        disc(nx, -0.45, r, PALETTE[c].hex);
        if (showSymbols) upright(nx, -0.45, () => mark(c, r * 0.5));
      });
      const more = level.order.length - state.sent - next.length;
      if (more > 0) {
        upright(x + dir * (1.12 + 4 * 0.62 + 0.12), -0.45, () => {
          ctx.fillStyle = RAIL;
          ctx.font = '700 .36px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`+${more}`, 0, 0.02);
        });
      }
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      if (wide) { ctx.translate(0, L.COLS); ctx.rotate(-Math.PI / 2); }
      ctx.translate(0, TOP);
      ctx.beginPath();
      ctx.roundRect(0, -TOP, L.COLS, L.ROWS + TOP, 0.35);
      ctx.fillStyle = NIGHT;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = HILL;
      for (let i = 0; i < 6; i++) disc(((i * 2.7 + level.number) % 8) - 0.5, (i * 3.1) % 9, 1.1 + (i % 3) * 0.4, HILL);
      drawScenery();
      ctx.lineCap = 'butt';
      level.track.forEach((piece, cell) => {
        if (!piece) return;
        if (L.isSplit(piece)) return;
        rails(cell, piece.from, piece.to.length ? piece.to[0] : -1, RAIL);
      });
      level.splits.forEach(drawSplit);
      for (const t of state.trains) drawTrain(t);
      for (const [cell, color] of level.town) drawTown(cell, color);
      drawTunnel();
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 3);
        disc(p.x, p.y, p.r, p.fill);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function burst(cell, fill, n, r = 0.07) {
      const x = (cell % L.COLS) + 0.5;
      const y = Math.floor(cell / L.COLS) + 0.5;
      for (let i = 0; i < (reduced.matches ? 3 : n); i++) {
        const a = Math.random() * TURN;
        const v = 1 + Math.random() * 2.4;
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: r * (0.5 + Math.random()), fill, life: 0.4 + Math.random() * 0.4 });
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      party = Math.max(0, party - dt);
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      for (const [cell, g] of glows) if ((g.t += dt) > 1) glows.delete(cell);
      for (const [cell, t] of turns) if (t + dt * 6 > 1) turns.delete(cell); else turns.set(cell, t + dt * 6);
      draw();
      if (moving || bits.length || glows.size || turns.size || (party > 0 && !reduced.matches)) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      PALETTE, setLevel, layout, readTheme, toLand, wake,
      arrive(cell, color, right) {
        glows.set(cell, { t: 0, right });
        burst(cell, right ? PALETTE[color].hex : '#7d8aa0', right ? 14 : 18, right ? 0.07 : 0.12);
        wake();
      },
      turn(cell) { turns.set(cell, 0); wake(); },
      setMarked(cell) { marked = cell; wake(); },
      setCursor(cell) { cursor = cell; wake(); },
      setSymbols(on) { showSymbols = on; if (level) wake(); },
      celebrate() { party = 3; wake(); },
    };
  };
})(window);
