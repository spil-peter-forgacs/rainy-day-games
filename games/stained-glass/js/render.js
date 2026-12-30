/* Canvas renderer: the window, its panes and the rack below it. One unit is one pane. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const PALETTE = [['red', '#d9343c'], ['yellow', '#f2b91d'], ['blue', '#2f62d9'], ['green', '#1f9d78'], ['purple', '#8a3fd6'], ['orange', '#ee7a2f']];
  const PICTURES = ['sun', 'leaf', 'moon', 'drop', 'star', 'bird'];
  const MARKS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z', 'M0 -.85L.9 .7H-.9z', 'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z', 'M0 -.95L.75 0L0 .95L-.75 0z', 'M-.8 -.3h1.6v.6h-1.6z',
  ];
  const LEAD = '#1b2f38';
  const [GLASS, STONE] = ['#e6eff2', '#87949a'];
  const RACK = 1.55; // height of the rack

  /** The six pictures, white on coloured glass, in a box of 1 x 1 around 0,0. */
  const DRAWINGS = [
    (c) => { for (let i = 0; i < 8; i++) { c.save(); c.rotate((i * TURN) / 8); c.beginPath(); c.moveTo(-0.055, -0.215); c.lineTo(0, -0.345); c.lineTo(0.055, -0.215); c.fill(); c.restore(); } c.beginPath(); c.arc(0, 0, 0.165, 0, TURN); c.fill(); },
    (c) => { c.beginPath(); c.moveTo(-0.24, 0.25); c.bezierCurveTo(-0.32, -0.12, -0.02, -0.3, 0.29, -0.28); c.bezierCurveTo(0.31, 0.04, 0.12, 0.3, -0.24, 0.25); c.fill(); },
    (c) => { c.beginPath(); c.arc(0, 0, 0.28, -0.9, 2.5, false); c.bezierCurveTo(0.1, 0.2, 0.22, -0.02, 0.174, -0.219); c.fill(); },
    (c) => { c.beginPath(); c.moveTo(0, -0.33); c.bezierCurveTo(0.06, -0.18, 0.25, -0.02, 0.25, 0.11); c.arc(0, 0.09, 0.25, 0.08, Math.PI - 0.08); c.bezierCurveTo(-0.25, -0.02, -0.06, -0.18, 0, -0.33); c.fill(); },
    (c) => { c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.135 : 0.32; c.lineTo(Math.sin((i * TURN) / 10) * r, -Math.cos((i * TURN) / 10) * r); } c.closePath(); c.fill(); },
    (c) => { c.beginPath(); c.moveTo(-0.33, -0.02); c.quadraticCurveTo(-0.12, 0.02, -0.02, -0.02); c.quadraticCurveTo(0, -0.24, 0.16, -0.24); c.quadraticCurveTo(0.25, -0.22, 0.34, -0.14); c.lineTo(0.24, -0.1); c.quadraticCurveTo(0.24, 0.2, -0.02, 0.22); c.quadraticCurveTo(-0.24, 0.22, -0.33, -0.02); c.fill(); },
  ];

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const marks = MARKS.map((d) => new Path2D(d));
    let level = null;
    let state = null;
    let chosen = 0; // place in the rack
    let open = []; // where it fits
    let held = null; // { k, x, y, cell, ok } while dragging
    let tip = null; // { at } from a hint
    let cursor = -1;
    let falling = []; // panes on their way out: { pane, x, y, vx, vy, turn, t }
    let landed = null; // { at, t }
    let shine = 0;
    let slide = 1; // the rack moves up
    let showMarks = false;
    let theme = {};
    let unit = 40;
    let left = 0;
    let top = 0;
    let wide = false; // the window lies on its side
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      theme = { ink: v('--ink'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent') };
      wake();
    }

    const width = () => (wide ? level.rows : level.cols);
    const height = () => (wide ? level.cols : level.rows);

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const upright = Math.min(area.width / (level.cols + 0.3), area.height / (level.rows + 0.3 + RACK));
      const lying = Math.min(area.width / (level.rows + 0.3 + RACK), area.height / (level.cols + 0.3));
      wide = lying > upright * 1.05;
      unit = Math.min(Math.max(upright, lying), 76);
      const [w, h] = wide ? [level.rows + 0.3 + RACK, level.cols + 0.3] : [level.cols + 0.3, level.rows + 0.3 + RACK];
      left = area.left + (area.width - unit * w) / 2 + unit * 0.15;
      top = area.top + (area.height - unit * h) / 2 + unit * 0.15;
      wake();
    }

    /** Middle of a cell in units. Lying down, columns become rows; sides turn along with it. */
    const spot = (at) => { const [x, y] = [at % level.cols, Math.floor(at / level.cols)]; return wide ? [y + 0.5, x + 0.5] : [x + 0.5, y + 0.5]; };
    const rackSpot = (k) => (wide ? [level.rows + 0.15 + RACK / 2, level.cols / 2 + (k - 1) * 1.5] : [level.cols / 2 + (k - 1) * 1.6, level.rows + 0.15 + RACK / 2]);

    function toUnits(px, py) { return [(px - left) / unit, (py - top) / unit]; }
    function cellAt(px, py) {
      const [x, y] = toUnits(px, py).map(Math.floor);
      if (x < 0 || y < 0 || x >= width() || y >= height()) return -1;
      return wide ? x * level.cols + y : y * level.cols + x;
    }
    function rackAt(px, py) {
      const [x, y] = toUnits(px, py);
      return [0, 1, 2].find((k) => { const [u, v] = rackSpot(k); return Math.abs(x - u) < 0.76 && Math.abs(y - v) < 0.76; });
    }

    /* ---------- Drawing ---------- */

    function mark(c, x, y, size) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.fillStyle = c === 1 || c === 5 ? '#12323b' : '#fff';
      ctx.fill(marks[c]);
      ctx.restore();
    }

    function drawPane(pane, x, y, scale = 1, turn = 0) {
      ctx.save();
      ctx.translate(x, y);
      if (turn) ctx.rotate(turn);
      ctx.scale(scale, scale);
      const e = 0.47;
      ctx.beginPath();
      ctx.roundRect(-e, -e, e * 2, e * 2, 0.09);
      ctx.fillStyle = LEAD;
      ctx.fill();
      const g = 0.415;
      if (pane.sides) {
        const corners = [[-g, -g], [g, -g], [g, g], [-g, g]];
        for (let i = 0; i < 4; i++) {
          // On its side the window is mirrored over the diagonal: up becomes left.
          const c = pane.sides[wide ? [3, 2, 1, 0][i] : i];
          ctx.beginPath();
          ctx.moveTo(...corners[i]);
          ctx.lineTo(...corners[(i + 1) % 4]);
          ctx.lineTo(0, 0);
          ctx.closePath();
          ctx.fillStyle = c < 0 ? GLASS : PALETTE[c][1];
          ctx.fill();
          ctx.lineWidth = 0.05;
          ctx.strokeStyle = LEAD;
          ctx.stroke();
          if (showMarks && c >= 0) mark(c, [0, 0.27, 0, -0.27][i], [-0.27, 0, 0.27, 0][i], 0.07);
        }
      } else {
        ctx.beginPath();
        ctx.roundRect(-g, -g, g * 2, g * 2, 0.05);
        ctx.fillStyle = PALETTE[pane.c][1];
        ctx.fill();
        ctx.fillStyle = '#fff';
        DRAWINGS[pane.s](ctx);
        if (showMarks) mark(pane.c, 0.29, 0.29, 0.075);
      }
      ctx.beginPath(); // light on the glass
      ctx.moveTo(-g + 0.05, g * 0.35);
      ctx.lineTo(-g + 0.05, -g + 0.05);
      ctx.lineTo(g * 0.35, -g + 0.05);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fill();
      if (pane.old) {
        ctx.fillStyle = '#ffd98a';
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          ctx.beginPath(); ctx.moveTo(a * g, b * g); ctx.lineTo(a * (g - 0.2), b * g); ctx.lineTo(a * g, b * (g - 0.2)); ctx.closePath(); ctx.fill();
        }
        ctx.beginPath(); // cracks stay in two corners, so the picture can be seen
        for (const [a, b] of [[g, -0.3], [0.27, -0.24], [0.3, -0.34], [0.16, g * -1]]) ctx.lineTo(a, b);
        ctx.moveTo(-g, 0.22); ctx.lineTo(-0.3, 0.27); ctx.lineTo(-0.27, 0.36); ctx.lineTo(-0.14, g);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.08;
        ctx.strokeStyle = LEAD;
        ctx.stroke();
        ctx.lineWidth = 0.03;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawStone(x, y) {
      ctx.fillStyle = STONE;
      ctx.beginPath();
      ctx.roundRect(x - 0.47, y - 0.47, 0.94, 0.94, 0.08);
      ctx.fill();
      ctx.strokeStyle = '#647279';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      for (const v of [-0.16, 0.16]) { ctx.moveTo(x - 0.47, y + v); ctx.lineTo(x + 0.47, y + v); }
      for (const [u, v] of [[0.05, -0.47], [-0.2, -0.16], [0.24, -0.16], [0.05, 0.16]]) { ctx.moveTo(x + u, y + v); ctx.lineTo(x + u, y + v + 0.32); }
      ctx.stroke();
    }

    function drawWindow() {
      const [w, h] = [width(), height()];
      ctx.beginPath();
      ctx.roundRect(-0.15, -0.15, w + 0.3, h + 0.3, 0.2);
      ctx.fillStyle = '#8a6440'; // the frame
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      ctx.clip();
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#54788c');
      sky.addColorStop(1, '#8fb0bd');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(39,73,78,.4)'; // hills outside
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(0, h * 0.8);
      ctx.quadraticCurveTo(w * 0.25, h * 0.66, w * 0.55, h * 0.82);
      ctx.quadraticCurveTo(w * 0.8, h * 0.72, w, h * 0.78);
      ctx.lineTo(w, h);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.17)'; // rain
      ctx.lineWidth = 0.03;
      ctx.beginPath();
      for (let i = 0; i < 40; i++) { const [x, y] = [(i * 3.71) % w, (i * 5.13) % h]; ctx.moveTo(x, y); ctx.lineTo(x - 0.08, y + 0.4); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(27,47,56,.55)';
      ctx.lineWidth = 0.05;
      ctx.beginPath();
      for (let x = 1; x < w; x++) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
      for (let y = 1; y < h; y++) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawWindow();
      state.cells.forEach((cell, at) => {
        if (!cell) return;
        const [x, y] = spot(at);
        if (cell.wall) { drawStone(x, y); return; }
        const wave = shine > 0 && !reduced.matches ? Math.max(0, Math.sin(clock * 7 - x - y)) * 0.08 : 0;
        const pop = landed && landed.at === at ? Math.sin(landed.t * Math.PI) * 0.14 : 0;
        drawPane(cell, x, y, 1 + pop + wave);
      });
      for (const at of open) { // where the chosen pane fits
        const [x, y] = spot(at);
        ctx.beginPath();
        ctx.arc(x, y, 0.13, 0, TURN);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = 0.05;
        ctx.strokeStyle = LEAD;
        ctx.stroke();
      }
      for (const [at, color] of [[tip ? tip.at : -1, theme.accent], [cursor, '#fff'], [held && held.ok ? held.cell : -1, '#fff']]) {
        if (at < 0) continue;
        const [x, y] = spot(at);
        ctx.beginPath();
        ctx.roundRect(x - 0.48, y - 0.48, 0.96, 0.96, 0.1);
        ctx.lineWidth = 0.1;
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      state.rack.forEach((n, k) => {
        const [x, y] = rackSpot(k);
        const on = k === chosen;
        ctx.beginPath();
        ctx.roundRect(x - 0.7, y - 0.7, 1.4, 1.4, 0.26);
        ctx.fillStyle = on ? theme.ink : theme.panel;
        ctx.fill();
        if (held && held.k === k) return;
        const step = k === 2 ? 1 - (1 - slide) ** 3 : 1; // the newest pane pops up
        drawPane(L.paneAt(level, n), x, y, (on ? 1.16 : 1) * (0.4 + 0.6 * step));
      });
      for (const f of falling) {
        ctx.globalAlpha = Math.max(0, 1 - f.t / 0.9);
        drawPane(f.pane, f.x, f.y, 1 - f.t * 0.3, f.turn);
      }
      ctx.globalAlpha = 1;
      if (held) drawPane(L.paneAt(level, state.rack[held.k]), held.x, held.y, 1.2);
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      shine = Math.max(0, shine - dt);
      slide = Math.min(1, slide + dt * 5);
      if (landed && (landed.t += dt * 5) >= 1) landed = null;
      for (const f of falling) {
        f.t += dt;
        if (f.t < 0) continue;
        f.vy += 26 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.turn += f.vx * dt * 1.4;
      }
      falling = falling.filter((f) => f.t < 0.9);
      draw();
      if (falling.length || landed || slide < 1 || (shine > 0 && !reduced.matches)) frame = requestAnimationFrame(tick); else last = 0;
    }

    return {
      PALETTE, PICTURES, layout, readTheme, cellAt, rackAt, toUnits, wake,
      set(nextLevel, nextState, k, places) { level = nextLevel; state = nextState; chosen = k; open = places; held = null; wake(); },
      fresh() { falling = []; landed = null; shine = 0; tip = null; cursor = -1; },
      land(at) { landed = reduced.matches ? null : { at, t: 0 }; slide = reduced.matches ? 1 : 0; wake(); },
      /** Lets panes fall out of the window. */
      fall(list, from) {
        if (reduced.matches) return;
        const [fx, fy] = spot(from);
        for (const { at, pane } of list) { const [x, y] = spot(at); falling.push({ pane, x, y, vx: (Math.random() - 0.5) * 3, vy: -2 - Math.random() * 2, turn: 0, t: -Math.hypot(x - fx, y - fy) * 0.045 }); }
        wake();
      },
      hold(value) { held = value; wake(); },
      setTip(value) { tip = value; wake(); },
      setCursor(at) { cursor = at; wake(); },
      setMarks(on) { showMarks = on; if (state) wake(); },
      celebrate() { shine = 3; wake(); },
      step: (dx, dy) => (wide ? [dy, dx] : [dx, dy]),
    };
  };
})(window);
