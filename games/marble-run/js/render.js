/* Canvas renderer: the board, ramps, buckets and rolling marbles. One unit is one place. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const [TOP, ROW, BOTTOM] = [1.95, 1.12, 1.15];
  const PACE = 0.27; // seconds for one row
  const GAP = 0.62; // seconds between two marbles
  const TILT = 0.46;
  const PALETTE = [['blue', '#2b5ce0'], ['red', '#e23b3f'], ['yellow', '#ffc021'], ['aqua', '#1fb8a6']];
  const SYMBOLS = ['M-.7 -.7h1.4v1.4h-1.4z', 'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z', 'M0 -.85L.9 .7H-.9z', 'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z'];

  root.createRenderer = function (canvas, onDone, onStep) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    let level = null;
    let setting = []; // as the player set it
    let tilt = []; // smooth angle of every ramp, -1 to 1
    let show = null; // a run going on: { roads, right, t, now, passed, landed, fast, over }
    let marked = -1;
    let cursor = -1;
    let party = 0;
    let showSymbols = false;
    let theme = {};
    let unit = 40;
    let left = 0;
    let top = 0;
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      const dark = root.matchMedia('(prefers-color-scheme: dark)').matches;
      theme = { ink: v('--ink'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent'), wood: dark ? '#d59a5c' : '#b97a3e', nail: dark ? '#7f949b' : '#94a3a9', saw: dark ? '#b583ef' : '#8a3fd6' };
      wake();
    }

    function setLevel(next, now) {
      level = next;
      setting = now;
      tilt = now.slice();
      show = null;
      marked = -1;
      cursor = -1;
      party = 0;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const h = TOP + level.rows * ROW + BOTTOM;
      unit = Math.min(area.width / L.COLS, area.height / h, 78);
      left = area.left + (area.width - unit * L.COLS) / 2;
      top = area.top + (area.height - unit * h) / 2;
      wake();
    }

    const place = (x, y) => [x + 0.5, TOP + y * ROW + 0.35];

    /** The ramp under a screen point, or -1. */
    function rampAt(px, py) {
      const x = (px - left) / unit;
      const y = (py - top) / unit;
      let best = -1;
      let near = 0.72;
      level.kinds.forEach((kind, at) => {
        if (kind === L.NONE) return;
        const [u, v] = place(at % L.COLS, Math.floor(at / L.COLS));
        const d = Math.hypot(x - u, y - v);
        if (d < near) { near = d; best = at; }
      });
      return best;
    }

    /* ---------- Rolling ---------- */

    function play(result) {
      const now = setting.slice();
      show = { ...result, t: 0, now, passed: result.roads.map(() => 0), landed: result.roads.map(() => false), over: 0 };
      if (reduced.matches) show.t = 0;
      wake();
    }

    /** Where marble i is: [x, y], or null while it waits or lies in a bucket. */
    function whereIs(i) {
      const road = show.roads[i];
      const t = (show.t - i * GAP) / PACE;
      if (t < 0) return null;
      if (t < 1) { // from the queue through the funnel to the first ramp
        const [x, y] = place(road[0][0], 0);
        return [x, y - 0.95 + 0.62 * t * t];
      }
      const k = Math.floor(t - 1);
      if (k >= road.length - 1) return null;
      const [[x, y], [u, v]] = [road[k], road[k + 1]];
      const f = t - 1 - k;
      const [ax, ay] = place(x, y);
      const [bx, by] = place(u, v);
      if (u === x) return [ax, ay - 0.33 + (by - ay) * f * f];
      // Along the ramp first, then down to the next one.
      const edge = 0.55;
      if (f < edge) { const s = f / edge; return [ax + (u - x) * 0.55 * s, ay - 0.33 + 0.3 * s]; }
      const s = (f - edge) / (1 - edge);
      return [ax + (u - x) * (0.55 + 0.45 * s), ay - 0.03 + (by - ay - 0.3) * s * s];
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function mark(c, x, y, size) {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);
      ctx.fillStyle = c === 2 ? 'rgba(8,24,30,.75)' : 'rgba(255,255,255,.92)';
      ctx.fill(symbols[c]);
      ctx.restore();
    }

    function marble(x, y, c, r = 0.22) {
      disc(x, y, r, PALETTE[c][1]);
      if (showSymbols) mark(c, x, y, r * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r * 0.72, Math.PI * 1.12, Math.PI * 1.62);
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.7)';
      ctx.stroke();
    }

    function drawRamp(at) {
      const kind = level.kinds[at];
      const [x, y] = place(at % L.COLS, Math.floor(at / L.COLS));
      const lit = marked === at || cursor === at;
      ctx.save();
      ctx.translate(x, y);
      if (lit) {
        ctx.beginPath();
        ctx.arc(0, 0, 0.6 + (marked === at && !reduced.matches ? Math.sin(clock * 6) * 0.03 : 0), 0, TURN);
        ctx.lineWidth = 0.08;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      if (kind === L.SEESAW) { // a foot under the plank
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0.2, 0.4);
        ctx.lineTo(-0.2, 0.4);
        ctx.closePath();
        ctx.fillStyle = theme.saw;
        ctx.globalAlpha = 0.45;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.rotate(tilt[at] * TILT);
      ctx.beginPath();
      ctx.moveTo(-0.52, 0);
      ctx.lineTo(0.52, 0);
      ctx.lineWidth = 0.17;
      ctx.lineCap = 'round';
      ctx.strokeStyle = kind === L.SEESAW ? theme.saw : kind === L.FIXED ? theme.nail : theme.wood;
      ctx.stroke();
      if (kind === L.FIXED) for (const s of [-0.3, 0.3]) disc(s, 0, 0.045, theme.panel); else disc(0, 0, 0.06, theme.panel);
      ctx.restore();
    }

    function drawBuckets() {
      for (let x = level.rows % 2 ? 0 : 1; x < L.COLS; x += 2) {
        const c = level.cups[x];
        const [px, py] = [x + 0.5, TOP + level.rows * ROW + 0.2];
        const inside = show ? show.roads.map((road, i) => i).filter((i) => show.landed[i] && show.roads[i][show.roads[i].length - 1][0] === x) : [];
        if (c < 0) { // nothing here but a puddle
          ctx.beginPath();
          ctx.ellipse(px, py + 0.62, 0.42, 0.1, 0, 0, TURN);
          ctx.fillStyle = '#58b7e6';
          ctx.globalAlpha = 0.7;
          ctx.fill();
          ctx.globalAlpha = 1;
          inside.forEach((i, k) => marble(px + (k - (inside.length - 1) / 2) * 0.22, py + 0.48, level.marbles[i].c, 0.17));
          continue;
        }
        const hop = party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7 + x)) * 0.12 : 0;
        ctx.save();
        ctx.translate(px, py - hop);
        inside.forEach((i, k) => marble(((k % 3) - 1) * 0.24 * (inside.length > 1 ? 1 : 0), 0.06 - Math.floor(k / 3) * 0.2, level.marbles[i].c, 0.17));
        ctx.beginPath();
        ctx.moveTo(-0.46, 0.1);
        ctx.lineTo(0.46, 0.1);
        ctx.lineTo(0.34, 0.78);
        ctx.lineTo(-0.34, 0.78);
        ctx.closePath();
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.08;
        ctx.fillStyle = PALETTE[c][1];
        ctx.strokeStyle = PALETTE[c][1];
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.3)';
        ctx.fillRect(-0.48, 0.07, 0.96, 0.1);
        if (showSymbols) mark(c, 0, 0.47, 0.15);
        ctx.restore();
      }
    }

    function drawQueue() {
      const drops = [...new Set(level.marbles.map((m) => m.from))];
      for (const from of drops) {
        const [x, y] = place(from, 0);
        ctx.beginPath(); // the funnel
        ctx.moveTo(x - 0.42, y - 1.12);
        ctx.lineTo(x - 0.17, y - 0.78);
        ctx.lineTo(x - 0.17, y - 0.62);
        ctx.moveTo(x + 0.42, y - 1.12);
        ctx.lineTo(x + 0.17, y - 0.78);
        ctx.lineTo(x + 0.17, y - 0.62);
        ctx.lineWidth = 0.09;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = theme.muted;
        ctx.stroke();
        const mine = level.marbles.map((m, i) => i).filter((i) => level.marbles[i].from === from);
        const step = Math.min(0.56, (drops.length > 1 ? 1.9 : 6.4) / mine.length);
        mine.forEach((i, k) => {
          if (show && show.t >= i * GAP) return;
          const mx = x + (k - (mine.length - 1) / 2) * step;
          marble(mx, 0.75, level.marbles[i].c, 0.21);
          ctx.fillStyle = theme.muted;
          ctx.font = '700 .3px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(i + 1, mx, 0.34);
        });
      }
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      ctx.beginPath();
      ctx.roundRect(0, TOP - 0.35, L.COLS, level.rows * ROW + 0.35, 0.3);
      ctx.fillStyle = theme.panel;
      ctx.fill();
      ctx.fillStyle = theme.line;
      for (let y = 0; y < level.rows; y++) for (let x = (y + 1) % 2; x < L.COLS; x += 2) if (level.kinds[y * L.COLS + x] === L.NONE) { const [px, py] = place(x, y); disc(px, py, 0.05, theme.line); }
      drawQueue();
      level.kinds.forEach((kind, at) => { if (kind !== L.NONE) drawRamp(at); });
      drawBuckets();
      if (!show) return;
      show.roads.forEach((road, i) => { const at = whereIs(i); if (at) marble(at[0], at[1], level.marbles[i].c); });
      if (show.over) {
        show.right.forEach((ok, i) => { // crosses where a marble does not belong
          if (ok) return;
          const x = show.roads[i][show.roads[i].length - 1][0] + 0.5;
          const y = TOP + level.rows * ROW + 0.62;
          ctx.beginPath();
          ctx.moveTo(x - 0.22, y - 0.22); ctx.lineTo(x + 0.22, y + 0.22);
          ctx.moveTo(x + 0.22, y - 0.22); ctx.lineTo(x - 0.22, y + 0.22);
          ctx.lineCap = 'round';
          ctx.lineWidth = 0.2;
          ctx.strokeStyle = theme.panel;
          ctx.stroke();
          ctx.lineWidth = 0.11;
          ctx.strokeStyle = '#d02f3c';
          ctx.stroke();
        });
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      if (show && !show.over) {
        show.t += dt * (show.fast ? 3 : 1);
        show.roads.forEach((road, i) => {
          const done = Math.floor((show.t - i * GAP) / PACE - 1 + 0.4); // places left behind
          while (show.passed[i] < Math.min(done, road.length - 1)) {
            const [x, y] = road[show.passed[i]++];
            const at = y * L.COLS + x;
            if (level.kinds[at] === L.SEESAW) show.now[at] = -show.now[at];
            onStep(level.kinds[at]);
          }
          if (!show.landed[i] && (show.t - i * GAP) / PACE - 1 >= road.length - 1) { show.landed[i] = true; onStep('cup', show.right[i]); }
        });
        if (show.landed.every(Boolean)) { show.over = 1; onDone(show.right); }
      }
      const goal = show ? show.now : setting;
      let turning = false;
      tilt = tilt.map((a, i) => {
        const b = goal[i];
        if (a === b) return a;
        const next = reduced.matches ? b : a + (b - a) * Math.min(1, dt * 16);
        if (Math.abs(next - b) < 0.02) return b;
        turning = true;
        return next;
      });
      draw();
      if ((show && !show.over) || turning || (party > 0 && !reduced.matches) || (marked >= 0 && !reduced.matches)) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      PALETTE, setLevel, layout, readTheme, rampAt, play, wake,
      set(now) { setting = now; wake(); },
      /** Puts the marbles back in the queue and the seesaws as they were. */
      reset() { show = null; wake(); },
      hurry() { if (show) show.fast = true; },
      setMarked(at) { marked = at; wake(); },
      setCursor(at) { cursor = at; wake(); },
      setSymbols(on) { showSymbols = on; if (level) wake(); },
      celebrate() { party = 3; wake(); },
    };
  };
})(window);
