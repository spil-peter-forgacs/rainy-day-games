/* Canvas renderer: raindrops, the chain through them and the jars they go to. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const HEX = ['#e23b3f', '#ffd034', '#2b5ce0', '#2fd0bd', '#8a3fd6'];
  // One mark per colour, drawn in a 2 x 2 box centred on 0,0. Same as in Puddle Blocks.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M0 -.85L.9 .7H-.9z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
  ];
  const DROP = 'M0 -.46C.07 -.3 .37 -.08 .37 .13A.37 .33 0 0 1 -.37 .13C-.37 -.08 -.07 -.3 0 -.46z';
  const JAR = 1.95; // room for the jars
  const PULL = 62; // rows per second, per second
  const FLY = 0.42; // seconds from a cell to its jar

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    const drop = new Path2D(DROP);
    let state = null;
    let total = [];
    let jars = []; // colours with a jar
    let shown = []; // what the jars still need, as far as the drops have arrived
    let falls = []; // per cell: { from, t } or null
    let flights = [];
    let bits = [];
    let bumps = [0, 0, 0, 0, 0]; // jars that just caught something
    let chain = [];
    let hinting = false;
    let cursor = -1;
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let side = false; // jars stand beside the field instead of above it
    let showSymbols = false;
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
      theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent') };
      wake();
    }

    function setField(next, need) {
      state = next;
      total = need;
      jars = need.map((n, c) => (n > 0 ? c : -1)).filter((c) => c >= 0);
      shown = next.need.slice();
      falls = new Array(L.N).fill(null);
      flights = [];
      bits = [];
      chain = [];
      party = 0;
      cursor = -1;
      wake();
    }

    const middle = (c) => [(side ? JAR : 0) + (c % L.COLS) + 0.5, (side ? 0 : JAR) + Math.floor(c / L.COLS) + 0.5];

    function jarAt(color) {
      const k = jars.indexOf(color);
      const n = jars.length;
      return side ? [0.72, L.ROWS / 2 + (k - (n - 1) / 2) * Math.min(1.9, 8 / n)] : [L.COLS / 2 + (k - (n - 1) / 2) * Math.min(1.75, 7 / n), 0.86];
    }

    /** Shows what collecting a chain did. Returns the seconds until everything has landed. */
    function rain(result) {
      state = result.state;
      chain = [];
      cursor = -1;
      if (reduced.matches) {
        shown = state.need.slice();
        wake();
        return 0;
      }
      result.gone.forEach(({ cell, drop: d }, i) => {
        const [x, y] = middle(cell);
        const color = L.colorOf(d);
        const wait = Math.min(i * 0.022, 0.4);
        if (color >= 0 && jars.includes(color)) flights.push({ x, y, d: color, t: -wait, bend: (Math.random() - 0.5) * 2 });
        else splash(x, y, color < 0 ? '#8d9aa0' : HEX[color], 6);
      });
      let longest = 0;
      falls = result.from.map((from, c) => {
        const row = Math.floor(c / L.COLS);
        const start = result.blown ? row - L.ROWS - 1 : from;
        if (start === row) return null;
        const time = Math.sqrt((2 * (row - start)) / PULL);
        longest = Math.max(longest, time);
        return { from: start, row, time, t: -0.08 - (c % L.COLS) * 0.012 };
      });
      wake();
      return longest + 0.18;
    }

    function splash(x, y, fill, n) {
      for (let i = 0; i < n; i++) {
        bits.push({ x, y, fill, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4, r: 0.04 + Math.random() * 0.06, life: 0.25 + Math.random() * 0.25 });
      }
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const above = Math.min(area.width / L.COLS, area.height / (L.ROWS + JAR));
      const beside = Math.min(area.width / (L.COLS + JAR), area.height / L.ROWS);
      side = beside > above;
      unit = Math.min(Math.max(above, beside), 70);
      left = area.left + (area.width - unit * (L.COLS + (side ? JAR : 0))) / 2;
      top = area.top + (area.height - unit * (L.ROWS + (side ? 0 : JAR))) / 2;
      wake();
    }

    /** The cell under a screen point, or -1. Only near its middle, so diagonal moves are easy. */
    function cellAt(px, py, reach = 0.44) {
      const x = (px - left) / unit - (side ? JAR : 0);
      const y = (py - top) / unit - (side ? 0 : JAR);
      const [u, v] = [Math.floor(x), Math.floor(y)];
      if (u < 0 || v < 0 || u >= L.COLS || v >= L.ROWS || Math.hypot(x - u - 0.5, y - v - 0.5) > reach) return -1;
      return v * L.COLS + u;
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function drawStone(x, y) {
      ctx.beginPath();
      ctx.ellipse(x, y + 0.06, 0.4, 0.33, -0.12, 0, TURN);
      ctx.fillStyle = '#8d9aa0';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - 0.08, y - 0.06, 0.24, 0.13, -0.2, 0, TURN);
      ctx.fillStyle = '#aab5ba';
      ctx.fill();
      disc(x + 0.17, y + 0.14, 0.045, '#74838a');
      disc(x - 0.13, y + 0.2, 0.035, '#74838a');
    }

    function drawDrop(x, y, d, scale = 1) {
      if (L.isStone(d)) { drawStone(x, y); return; }
      const color = L.colorOf(d);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = HEX[color];
      ctx.fill(drop);
      ctx.beginPath(); // a glint, like in the other games
      ctx.ellipse(-0.19, 0.03, 0.055, 0.12, 0.45, 0, TURN);
      ctx.fillStyle = 'rgba(255,255,255,.6)';
      ctx.fill();
      if (L.isCloud(d)) {
        const bob = reduced.matches ? 0 : Math.sin(clock * 3 + x) * 0.02;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        for (const [cx, cy, r] of [[-0.13, 0.16, 0.11], [0.03, 0.08, 0.15], [0.17, 0.17, 0.1]]) { ctx.moveTo(cx + r, cy + bob); ctx.arc(cx, cy + bob, r, 0, TURN); }
        ctx.roundRect(-0.23, 0.14 + bob, 0.49, 0.13, 0.065);
        ctx.fill();
      } else if (showSymbols) {
        ctx.translate(0.02, 0.11);
        ctx.scale(0.17, 0.17);
        ctx.fillStyle = color === 2 || color === 4 ? 'rgba(255,255,255,.88)' : 'rgba(8,24,30,.72)';
        ctx.fill(symbols[color]);
      }
      ctx.restore();
    }

    function drawJar(color) {
      const [x, y] = jarAt(color);
      const [w, h] = [1.12, 1.3];
      const full = 1 - shown[color] / total[color];
      const hop = Math.sin(bumps[color] * Math.PI) * 0.06 + (party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7 + color)) * 0.14 : 0);
      ctx.save();
      ctx.translate(x, y - hop);
      const glass = new Path2D();
      glass.roundRect(-w / 2, -h / 2 + 0.12, w, h - 0.12, 0.24);
      ctx.fillStyle = theme.panel;
      ctx.fill(glass);
      ctx.save();
      ctx.clip(glass);
      const surface = h / 2 - (h - 0.22) * full;
      ctx.beginPath();
      ctx.moveTo(-w / 2, h / 2);
      for (let i = 0; i <= 12; i++) {
        const wave = full > 0 && full < 1 && !reduced.matches ? Math.sin(clock * 3 + i * 0.9) * (0.015 + bumps[color] * 0.05) : 0;
        ctx.lineTo(-w / 2 + (w * i) / 12, surface + wave);
      }
      ctx.lineTo(w / 2, h / 2);
      ctx.closePath();
      ctx.fillStyle = HEX[color];
      ctx.fill();
      ctx.restore();
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = theme.ink;
      ctx.stroke(glass);
      ctx.beginPath(); // the rim
      ctx.roundRect(-w / 2 + 0.08, -h / 2 - 0.02, w - 0.16, 0.16, 0.08);
      ctx.fillStyle = theme.ink;
      ctx.fill();
      // What is still needed, on a label with its own drop.
      ctx.beginPath();
      ctx.roundRect(-0.45, -0.2, 0.9, 0.56, 0.16);
      ctx.fillStyle = theme.bg;
      ctx.fill();
      if (shown[color] > 0) {
        drawDrop(-0.25, 0.07, color, 0.38);
        ctx.fillStyle = theme.ink;
        ctx.font = '700 .42px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(shown[color], 0.15, 0.1);
      } else {
        ctx.beginPath();
        ctx.moveTo(-0.17, 0.08);
        ctx.lineTo(-0.04, 0.21);
        ctx.lineTo(0.2, -0.06);
        ctx.lineWidth = 0.1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.ink;
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawChain() {
      if (!chain.length) return;
      ctx.beginPath();
      chain.forEach((c) => ctx.lineTo(...middle(c)));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.3;
      ctx.strokeStyle = hinting ? theme.accent : theme.ink;
      ctx.stroke();
    }

    function drawField() {
      const x = side ? JAR : 0;
      const y = side ? 0 : JAR;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, L.COLS, L.ROWS, 0.3);
      ctx.fillStyle = theme.panel;
      ctx.fill();
      ctx.clip();
      drawChain();
      const color = chain.length && !hinting ? L.colorOf(state.cells[chain[0]]) : -1;
      state.cells.forEach((d, c) => {
        const [cx, cy] = middle(c);
        const fall = falls[c];
        let dy = 0;
        let squash = 0;
        if (fall) {
          const t = Math.max(0, fall.t);
          if (t < fall.time) dy = fall.from - fall.row + 0.5 * PULL * t * t;
          else squash = Math.sin(((t - fall.time) / 0.16) * Math.PI) * 0.12;
        }
        const at = chain.indexOf(c);
        const wave = party > 0 && !reduced.matches ? Math.max(0, Math.sin(clock * 6 - (c % L.COLS) * 0.7)) * 0.12 : 0;
        ctx.globalAlpha = color >= 0 && L.colorOf(d) !== color ? 0.35 : 1;
        ctx.save();
        ctx.translate(cx, cy + dy - wave + squash * 0.35);
        ctx.scale(1 + squash, 1 - squash);
        drawDrop(0, 0, d, at >= 0 ? 0.86 : 1);
        ctx.restore();
        if (at >= 0 && at === chain.length - 1 && chain.length >= L.LONG) { // here a cloud will stay
          ctx.beginPath();
          ctx.arc(cx, cy, 0.46, 0, TURN);
          ctx.lineWidth = 0.06;
          ctx.strokeStyle = hinting ? theme.accent : theme.ink;
          ctx.setLineDash([0.12, 0.12]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      });
      ctx.globalAlpha = 1;
      if (cursor >= 0) {
        const [cx, cy] = middle(cursor);
        ctx.beginPath();
        ctx.roundRect(cx - 0.47, cy - 0.47, 0.94, 0.94, 0.2);
        ctx.lineWidth = 0.07;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      ctx.restore();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawField();
      for (const color of jars) drawJar(color);
      for (const f of flights) {
        const t = Math.max(0, f.t / FLY);
        const e = t * t * (3 - 2 * t);
        const [jx, jy] = jarAt(f.d);
        drawDrop(f.x + (jx - f.x) * e + Math.sin(t * Math.PI) * f.bend * 0.6, f.y + (jy - 0.6 - f.y) * e, f.d, 1 - e * 0.45);
      }
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 5);
        disc(p.x, p.y, p.r, p.fill);
      }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      falls = falls.map((f) => {
        if (!f) return null;
        f.t += dt;
        return f.t < f.time + 0.16 ? f : null;
      });
      for (const f of flights) {
        f.t += dt;
        if (f.t < FLY) continue;
        shown[f.d] = Math.max(state.need[f.d], shown[f.d] - 1);
        bumps[f.d] = 1;
        const [x, y] = jarAt(f.d);
        splash(x, y - 0.6, HEX[f.d], 2);
      }
      flights = flights.filter((f) => f.t < FLY);
      if (!flights.length && state) shown = state.need.slice();
      bumps = bumps.map((b) => Math.max(0, b - dt * 5));
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 14 * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      draw();
      const moving = flights.length || bits.length || falls.some(Boolean) || bumps.some(Boolean) || (party > 0 && !reduced.matches);
      if (moving) frame = requestAnimationFrame(tick); else last = 0;
    }

    return {
      setField, rain, layout, readTheme, cellAt,
      setChain(cells, hint = false) { chain = cells; hinting = hint; wake(); },
      setCursor(c) { cursor = c; wake(); },
      setSymbols(on) { showSymbols = on; wake(); },
      celebrate() { party = 4; wake(); },
    };
  };
})(window);
