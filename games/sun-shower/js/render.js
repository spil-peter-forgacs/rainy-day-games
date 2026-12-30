/* Canvas renderer: the bubble cloud, the sun behind it and the bubble in flight. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const PALETTE = [
    { name: 'red', hex: '#e23b3f' },
    { name: 'yellow', hex: '#ffd034' },
    { name: 'blue', hex: '#2b5ce0' },
    { name: 'aqua', hex: '#2fd0bd' },
    { name: 'purple', hex: '#8a3fd6' },
    { name: 'pink', hex: '#ff86bf' },
  ];
  // One mark per colour, drawn in a 2 x 2 box centred on 0,0. Same as in Puddle Blocks.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M0 -.85L.9 .7H-.9z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
    'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z',
  ];
  const SPEED = 30; // bubbles per second
  const HEIGHT = L.SHOOTER.y + 0.75;
  const NEXT = { x: L.SHOOTER.x - 2.1, y: L.SHOOTER.y + 0.08 };
  const LINE = 0.5 + (L.ROWS - 1) * L.ROW_HEIGHT - 0.5; // bubbles must stay above it

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbolPaths = SYMBOLS.map((d) => new Path2D(d));
    let board = [];
    let hand = { now: 0, next: 0, slide: 1 };
    let flight = null; // { color, path, at, length, done }
    let pops = [];
    let falls = [];
    let drops = [];
    let pushes = new Map(); // cell -> { x, y, t }: a nudge when a bubble lands next to it
    let aim = null; // { path, cell, hint }
    let total = 1; // bubbles at the start of the level
    let sun = 0; // 0 hidden, 1 fully out
    let shine = 0; // seconds of celebration left
    let unit = 40;
    let left = 0;
    let top = 0;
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
      theme = { ink: v('--ink'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent') };
      wake();
    }

    function setSky(state, startCount) {
      board = state.board;
      hand = { now: state.now, next: state.next, slide: 1 };
      total = Math.max(1, startCount);
      flight = null;
      pops = [];
      falls = [];
      pushes.clear();
      aim = null;
      shine = 0;
      sun = 1 - L.count(board) / total;
      wake();
    }

    function setHand(state, sliding) {
      hand = { now: state.now, next: state.next, slide: sliding && !reduced.matches ? 0 : 1 };
      wake();
    }

    /** Sends the bubble in hand along its path. `done` is called when it arrives. */
    function fly(path, color, done) {
      let length = 0;
      for (let i = 1; i < path.length; i++) length += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
      aim = null;
      flight = { color, path, at: 0, length, done };
      if (reduced.matches) flight.at = length;
      wake();
    }

    /** Shows what a landing did: the new sky, what popped and what fell. */
    function land(shot, color) {
      const before = board;
      board = shot.state.board;
      const [x, y] = L.CENTRES[shot.cell];
      if (!reduced.matches) {
        const away = (cell) => Math.hypot(L.CENTRES[cell][0] - x, L.CENTRES[cell][1] - y);
        for (const cell of shot.popped) {
          pops.push({ x: L.CENTRES[cell][0], y: L.CENTRES[cell][1], c: cell === shot.cell ? color : before[cell], t: -away(cell) * 0.045 });
        }
        for (const cell of shot.fallen) {
          falls.push({
            x: L.CENTRES[cell][0], y: L.CENTRES[cell][1], c: before[cell], wait: 0.12 + away(cell) * 0.02,
            vx: (Math.random() - 0.5) * 3, vy: -1 - Math.random() * 2,
          });
        }
        for (const cell of L.NEIGHBOURS[shot.cell]) {
          if (board[cell] === L.NONE) continue;
          pushes.set(cell, { x: (L.CENTRES[cell][0] - x) * 0.16, y: (L.CENTRES[cell][1] - y) * 0.16, t: 0 });
        }
      }
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      unit = Math.min(area.width / L.COLS, (area.height - 6) / HEIGHT, 58);
      left = area.left + (area.width - unit * L.COLS) / 2;
      top = area.top + Math.min(24, (area.height - unit * HEIGHT) / 2);
      wake();
    }

    /** Screen point to sky units. */
    const toSky = (px, py) => [(px - left) / unit, (py - top) / unit];

    /* ---------- Drawing, in sky units ---------- */

    function bubble(x, y, color, scale = 1) {
      const r = 0.475 * scale;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = PALETTE[color].hex;
      ctx.fill();
      ctx.beginPath(); // light from above, like the edge on the blocks in the other games
      ctx.arc(x, y, r * 0.74, Math.PI * 1.12, Math.PI * 1.62);
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.55)';
      ctx.stroke();
      if (showSymbols) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(r * 0.42, r * 0.42);
        ctx.fillStyle = color === 2 || color === 4 ? 'rgba(255,255,255,.85)' : 'rgba(8,24,30,.72)';
        ctx.fill(symbolPaths[color]);
        ctx.restore();
      }
    }

    function drawSun() {
      if (sun <= 0.01) return;
      const x = L.COLS / 2;
      const y = 3.7;
      const r = 0.5 + sun * 1.75;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(clock * 0.25);
      ctx.fillStyle = '#ffc021';
      ctx.globalAlpha = 0.25 + 0.75 * sun;
      for (let i = 0; i < 12; i++) {
        ctx.rotate(Math.PI / 6);
        const long = r + 0.35 + sun * 1.1 + (shine > 0 ? Math.sin(clock * 5 + i * 2) * 0.16 : 0);
        ctx.beginPath();
        ctx.moveTo(-0.2 - sun * 0.14, -r - 0.16);
        ctx.lineTo(0, -long);
        ctx.lineTo(0.2 + sun * 0.14, -r - 0.16);
        ctx.closePath();
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.fill();
      ctx.restore();
      if (shine > 0) { // a smile once the sky is clear
        ctx.strokeStyle = '#12323b';
        ctx.fillStyle = '#12323b';
        ctx.lineWidth = 0.13;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(x, y + 0.2, 0.95, 0.5, Math.PI - 0.5);
        ctx.stroke();
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x + side * 0.75, y - 0.35, 0.16, 0, 7);
          ctx.fill();
        }
      }
    }

    function drawAim() {
      if (!aim) return;
      const { path } = aim;
      ctx.fillStyle = aim.hint ? theme.accent : theme.ink;
      let carry = 0.75; // starts just outside the bubble in hand
      for (let i = 1; i < path.length; i++) {
        const [ax, ay] = path[i - 1];
        const [bx, by] = path[i];
        const length = Math.hypot(bx - ax, by - ay);
        for (; carry < length - 0.2; carry += 0.42) {
          ctx.beginPath();
          ctx.arc(ax + ((bx - ax) * carry) / length, ay + ((by - ay) * carry) / length, 0.075, 0, 7);
          ctx.fill();
        }
        carry -= length;
        if (carry < 0) carry += 0.42;
      }
      const [x, y] = L.CENTRES[aim.cell];
      ctx.beginPath();
      ctx.arc(x, y, 0.44, 0, 7);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = PALETTE[hand.now].hex;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = aim.hint ? theme.accent : theme.ink;
      ctx.stroke();
    }

    function drawHand() {
      const { x, y } = L.SHOOTER;
      const slide = 1 - (1 - hand.slide) ** 3;
      ctx.beginPath(); // a small cup that holds the bubble
      ctx.arc(x, y, 0.64, 0.25, Math.PI - 0.25);
      ctx.lineWidth = 0.13;
      ctx.lineCap = 'round';
      ctx.strokeStyle = theme.ink;
      ctx.stroke();
      ctx.beginPath(); // arrows between the two: tap to swap
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = theme.muted;
      ctx.moveTo(x - 0.98, y - 0.16);
      ctx.lineTo(x - 1.42, y - 0.16);
      ctx.moveTo(x - 1.29, y - 0.29);
      ctx.lineTo(x - 1.42, y - 0.16);
      ctx.lineTo(x - 1.29, y - 0.03);
      ctx.moveTo(x - 1.42, y + 0.2);
      ctx.lineTo(x - 0.98, y + 0.2);
      ctx.moveTo(x - 1.11, y + 0.07);
      ctx.lineTo(x - 0.98, y + 0.2);
      ctx.lineTo(x - 1.11, y + 0.33);
      ctx.stroke();
      bubble(NEXT.x, NEXT.y, hand.next, 0.72 * slide);
      if (!flight) bubble(NEXT.x + (x - NEXT.x) * slide, NEXT.y + (y - NEXT.y) * slide, hand.now, 0.72 + 0.28 * slide);
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);

      drawSun();
      ctx.fillStyle = theme.ink; // the sky's edge, where the bubbles hang
      ctx.beginPath();
      ctx.roundRect(0, -0.1, L.COLS, 0.09, 0.045);
      ctx.fill();
      ctx.beginPath();
      ctx.setLineDash([0.16, 0.22]);
      ctx.lineCap = 'butt';
      ctx.moveTo(0, LINE);
      ctx.lineTo(L.COLS, LINE);
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = theme.line;
      ctx.stroke();
      ctx.setLineDash([]);

      board.forEach((color, cell) => {
        if (color === L.NONE) return;
        const push = pushes.get(cell);
        const swing = push ? Math.sin(push.t * 26) * Math.exp(-push.t * 9) : 0;
        bubble(L.CENTRES[cell][0] + (push ? push.x * swing : 0), L.CENTRES[cell][1] + (push ? push.y * swing : 0), color);
      });
      drawAim();
      drawHand();
      if (flight) {
        let rest = flight.at;
        for (let i = 1; i < flight.path.length; i++) {
          const [ax, ay] = flight.path[i - 1];
          const [bx, by] = flight.path[i];
          const length = Math.hypot(bx - ax, by - ay);
          if (rest <= length || i === flight.path.length - 1) {
            const k = length ? Math.min(1, rest / length) : 1;
            bubble(ax + (bx - ax) * k, ay + (by - ay) * k, flight.color);
            break;
          }
          rest -= length;
        }
      }
      for (const p of pops) {
        if (p.t < 0) { bubble(p.x, p.y, p.c); continue; }
        const k = p.t / 0.18;
        ctx.globalAlpha = 1 - k;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.475 * (1 + k * 0.45), 0, 7);
        ctx.lineWidth = 0.2 * (1 - k) + 0.02;
        ctx.strokeStyle = PALETTE[p.c].hex;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      for (const f of falls) bubble(f.x, f.y, f.c);
      for (const d of drops) {
        ctx.globalAlpha = Math.min(1, d.life * 4);
        ctx.fillStyle = PALETTE[d.c].hex;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function splash(x, y, c, n) {
      for (let i = 0; i < n; i++) {
        drops.push({
          x, y, c, vx: (Math.random() - 0.5) * 7, vy: -1 - Math.random() * 4,
          r: 0.05 + Math.random() * 0.07, life: 0.35 + Math.random() * 0.25,
        });
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      clock += dt;
      if (flight) {
        flight.at += SPEED * dt;
        if (flight.at >= flight.length) {
          const { done } = flight;
          flight = null;
          done();
        }
      }
      hand.slide = Math.min(1, hand.slide + dt * 7);
      for (const p of pops) {
        const before = p.t;
        p.t += dt;
        if (before < 0 && p.t >= 0) splash(p.x, p.y, p.c, 4);
      }
      pops = pops.filter((p) => p.t < 0.18);
      for (const f of falls) {
        if ((f.wait -= dt) > 0) continue;
        f.vy += 34 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }
      falls = falls.filter((f) => f.y < HEIGHT + 1);
      for (const d of drops) {
        d.vy += 16 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      drops = drops.filter((d) => d.life > 0);
      for (const [cell, push] of pushes) if ((push.t += dt) > 0.5) pushes.delete(cell);
      const goal = pops.length ? sun : 1 - L.count(board) / total;
      const before = sun;
      sun = reduced.matches ? goal : sun + (goal - sun) * Math.min(1, dt * 5);
      if (Math.abs(goal - sun) < 0.002) sun = goal;
      shine = Math.max(0, shine - dt);
      draw();
      const busy = flight || pops.length || falls.length || drops.length || pushes.size || hand.slide < 1
        || sun !== before || (shine > 0 && !reduced.matches);
      frame = busy ? requestAnimationFrame(tick) : 0;
    }

    return {
      PALETTE, setSky, setHand, fly, land, layout, readTheme, toSky, NEXT,
      isFlying: () => !!flight,
      setAim(value) { aim = value; wake(); },
      celebrate() { shine = 6; wake(); },
      setSymbols(on) { showSymbols = on; wake(); },
    };
  };
})(window);
