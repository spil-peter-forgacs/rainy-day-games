/* Canvas renderer: pipes that turn, water that runs through them and flowers that open. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const VECTOR = { 1: [0, -1], 2: [1, 0], 4: [0, 1], 8: [-1, 0] };
  const PETALS = ['#ff86bf', '#ffd034', '#e23b3f', '#8a3fd6', '#ff8a1f'];
  const PIPE = 0.34; // widths, as part of a tile
  const TURN = 0.13; // seconds
  const FILL = 0.12;
  const STEP = 0.045; // extra delay per pipe further from the source

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const towards = (v, goal, step) => (v < goal ? Math.min(goal, v + step) : Math.max(goal, v - step));

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let garden = null;
    let tiles = []; // { pipe, angle, wet, goal, delay, from, distance, bloom, petal }
    let size = 40;
    let left = 0;
    let top = 0;
    let sideways = false; // the garden lies on its side on wide screens
    let cursor = -1;
    let hint = null; // { at, taps }
    let drops = [];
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
      theme = { ink: v('--ink'), tile: v('--panel'), line: v('--line'), bg: v('--bg'), muted: v('--muted'), accent: v('--accent') };
      theme.dark = root.matchMedia('(prefers-color-scheme: dark)').matches;
      wake();
    }

    /** Shows a garden at once, without turning anything. */
    function setGarden(level, pipes) {
      garden = level;
      let flower = 0;
      tiles = pipes.map((pipe) => ({
        pipe, angle: 0, wet: 0, goal: 0, delay: 0, from: 0, distance: 0, bloom: 0,
        petal: L.openings(pipe) === 1 ? PETALS[flower++ % PETALS.length] : null,
      }));
      hint = null;
      drops = [];
      runWater(0);
    }

    function turn(at) {
      tiles[at].pipe = L.turn(tiles[at].pipe);
      // The pipe already has its new shape; the angle makes it swing into place.
      tiles[at].angle = reduced.matches ? 0 : tiles[at].angle - 90;
      runWater(reduced.matches ? 0 : TURN);
    }

    function runWater(wait) {
      const water = L.flow(garden, tiles.map((t) => t.pipe));
      const fresh = water.map((w, i) => (w && !tiles[i].goal ? w.distance : Infinity));
      const first = Math.min(...fresh);
      tiles.forEach((t, i) => {
        const w = water[i];
        if (w) {
          if (!t.goal) t.delay = wait + (w.distance - first) * STEP;
          t.from = w.from;
          t.distance = w.distance;
        } else t.delay = 0;
        t.goal = w ? 1 : 0;
        if (reduced.matches) { t.wet = t.bloom = t.goal; t.delay = 0; }
      });
      wake();
    }

    /** Fits the garden into `area` and returns the rectangle it covers. */
    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const fit = (cols, rows) => Math.min(area.width / cols, (area.height - 16) / rows, 84);
      const { cols, rows } = garden;
      sideways = fit(rows, cols) > fit(cols, rows) * 1.05;
      size = sideways ? fit(rows, cols) : fit(cols, rows);
      const width = size * (sideways ? rows : cols);
      const height = size * (sideways ? cols : rows);
      left = area.left + (area.width - width) / 2;
      top = area.top + (area.height - height) / 2;
      wake();
      return { left, top, width, height };
    }

    // On its side, the garden is turned a quarter clockwise, pipes included.
    const spot = (at) => {
      const x = at % garden.cols;
      const y = Math.floor(at / garden.cols);
      return sideways ? [garden.rows - 1 - y, x] : [x, y];
    };

    function cellAt(px, py) {
      const x = Math.floor((px - left) / size);
      const y = Math.floor((py - top) / size);
      if (x < 0 || y < 0 || x >= (sideways ? garden.rows : garden.cols) || y >= (sideways ? garden.cols : garden.rows)) return -1;
      return sideways ? (garden.rows - 1 - x) * garden.cols + y : y * garden.cols + x;
    }

    /** The cell one step away on the screen, whichever way the garden lies. */
    function step(at, dx, dy) {
      const [x, y] = spot(at);
      const next = cellAt(left + (x + dx + 0.5) * size, top + (y + dy + 0.5) * size);
      return next < 0 ? at : next;
    }

    /* ---------- Drawing ---------- */

    function arms(pipe, width, color, reach = 0.5) {
      ctx.beginPath();
      for (const side of L.SIDES) {
        if (!(pipe & side)) continue;
        ctx.moveTo(0, 0);
        ctx.lineTo(VECTOR[side][0] * reach, VECTOR[side][1] * reach);
      }
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, width / 2, 0, 7);
      ctx.fillStyle = color;
      ctx.fill();
    }

    /** Water fills the pipe from the side it comes in, then runs on through the others. */
    function drawWater(t) {
      const width = PIPE - 0.14;
      const color = '#2f95ea';
      const entering = t.from ? clamp01(t.wet * 2) : 1;
      const leaving = t.from ? clamp01(t.wet * 2 - 1) : t.wet;
      const draining = !t.goal;
      ctx.globalAlpha = draining ? t.wet : 1;
      ctx.lineCap = 'butt';
      const part = (side, a, b, style, w, dash) => {
        const [vx, vy] = VECTOR[side];
        ctx.beginPath();
        ctx.moveTo(vx * a, vy * a);
        ctx.lineTo(vx * b, vy * b);
        ctx.strokeStyle = style;
        ctx.lineWidth = w;
        if (dash !== undefined) { ctx.lineCap = 'round'; ctx.setLineDash([0.05, 0.2]); ctx.lineDashOffset = dash; }
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineCap = 'butt';
      };
      const each = (style, w, moving) => {
        const time = moving && !reduced.matches ? -clock * 0.8 : 0;
        for (const side of L.SIDES) {
          if (!(t.pipe & side)) continue;
          if (side === t.from) {
            const reach = draining ? 0 : 0.5 * (1 - entering);
            part(side, 0.515, reach, style, w, moving ? time : undefined);
          } else if (leaving > 0 || draining) {
            part(side, 0, draining ? 0.515 : 0.515 * leaving, style, w, moving ? time + (t.from ? 0.5 : 0) : undefined);
          }
        }
      };
      each(color, width, false);
      if (entering === 1) {
        ctx.beginPath();
        ctx.arc(0, 0, width / 2, 0, 7);
        ctx.fillStyle = color;
        ctx.fill();
      }
      if (t.wet === 1 && !draining) each('rgba(255,255,255,.55)', width * 0.3, true);
      ctx.globalAlpha = 1;
    }

    function drawFlower(t) {
      const open = t.bloom < 1 ? 1 - (1 - t.bloom) ** 3 * Math.cos(t.bloom * 7) : 1; // opens with a little spring
      ctx.lineWidth = 0.035;
      ctx.strokeStyle = theme.ink;
      ctx.beginPath();
      ctx.arc(0, 0, 0.25, 0, 7);
      ctx.fillStyle = theme.dark ? '#2c6b4f' : '#7cc08f';
      ctx.fill();
      ctx.stroke();
      const r = 0.075 + 0.07 * open;
      const out = 0.05 + 0.13 * open;
      ctx.fillStyle = t.bloom > 0 ? t.petal : theme.line;
      ctx.globalAlpha = t.bloom > 0 ? 1 : 0.9;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + (1 - open) * 0.8;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * out, Math.sin(a) * out, r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 0.05 + 0.03 * open, 0, 7);
      ctx.fillStyle = t.bloom > 0.3 ? (t.petal === '#ffd034' ? '#b0601a' : '#ffb01f') : theme.muted;
      ctx.fill();
    }

    function drawSource() {
      ctx.beginPath();
      ctx.arc(0, 0, 0.29, 0, 7);
      ctx.fillStyle = '#2f95ea';
      ctx.fill();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = theme.ink;
      ctx.stroke();
      ctx.beginPath(); // a rain drop
      ctx.moveTo(0, -0.17);
      ctx.bezierCurveTo(0.05, -0.07, 0.12, -0.01, 0.12, 0.06);
      ctx.arc(0, 0.06, 0.12, 0, Math.PI);
      ctx.bezierCurveTo(-0.12, -0.01, -0.05, -0.07, 0, -0.17);
      ctx.fillStyle = '#fff';
      ctx.fill();
    }

    function drawTile(t, at) {
      const [x, y] = spot(at);
      const px = left + (x + 0.5) * size;
      const py = top + (y + 0.5) * size;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(size, size);
      ctx.beginPath();
      ctx.roundRect(-0.47, -0.47, 0.94, 0.94, 0.13);
      ctx.fillStyle = theme.tile;
      ctx.fill();
      ctx.save();
      ctx.rotate(((sideways ? 90 : 0) + t.angle) * Math.PI / 180);
      ctx.lineCap = 'butt';
      arms(t.pipe, PIPE, theme.ink);
      for (const side of L.SIDES) { // collars where pipes meet
        if (!(t.pipe & side)) continue;
        const [vx, vy] = VECTOR[side];
        const w = vx ? 0.09 : PIPE + 0.1;
        const h = vx ? PIPE + 0.1 : 0.09;
        ctx.fillRect(vx * 0.445 - w / 2, vy * 0.445 - h / 2, w, h);
      }
      arms(t.pipe, PIPE - 0.1, theme.dark ? '#0b1b20' : '#dfe9ea', 0.515); // overlaps a little to hide the seam
      if (t.wet > 0) drawWater(t);
      ctx.restore();
      if (at === garden.source) drawSource();
      else if (t.petal) drawFlower(t);
      ctx.restore();
    }

    /** Frames a tile. Drawn after all tiles, so no neighbour covers it. */
    function drawFrame(at, color, width, taps) {
      const [x, y] = spot(at);
      ctx.save();
      ctx.translate(left + (x + 0.5) * size, top + (y + 0.5) * size);
      ctx.scale(size, size);
      ctx.beginPath();
      ctx.roundRect(-0.5, -0.5, 1, 1, 0.15);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
      if (taps) drawTaps(taps);
      ctx.restore();
    }

    function drawTaps(taps) {
      ctx.beginPath();
      ctx.arc(0.4, -0.4, 0.24, 0, 7);
      ctx.fillStyle = theme.accent;
      ctx.fill();
      ctx.fillStyle = theme.dark ? '#12323b' : '#fff';
      ctx.font = "800 0.32px 'Bricolage Grotesque', system-ui, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${taps}×`, 0.4, -0.38);
    }

    /** Water sprays from open ends that lead nowhere. */
    function leak(dt) {
      if (reduced.matches) return;
      tiles.forEach((t, at) => {
        if (t.wet < 1 || !t.goal || t.angle) return;
        for (const side of L.SIDES) {
          if (!(t.pipe & side) || Math.random() > dt * 7) continue;
          const next = L.neighbour(garden.cols, garden.rows, at, side);
          if (next >= 0 && tiles[next].pipe & L.opposite(side)) continue;
          const [vx, vy] = VECTOR[sideways ? L.turn(side) : side];
          const [x, y] = spot(at);
          drops.push({
            x: left + (x + 0.5 + vx * 0.5) * size, y: top + (y + 0.5 + vy * 0.5) * size,
            vx: vx * 50 + (Math.random() - 0.5) * 60, vy: vy * 50 - 20 + (Math.random() - 0.5) * 50,
            r: size * (0.03 + Math.random() * 0.035), life: 0.4 + Math.random() * 0.2, color: '#2f95ea',
          });
        }
      });
    }

    function celebrate() {
      if (reduced.matches) return;
      tiles.forEach((t, at) => {
        if (!t.petal) return;
        const [x, y] = spot(at);
        for (let i = 0; i < 9; i++) {
          drops.push({
            x: left + (x + 0.5) * size, y: top + (y + 0.5) * size,
            vx: (Math.random() - 0.5) * 320, vy: -120 - Math.random() * 320,
            r: size * (0.04 + Math.random() * 0.06), life: 0.8 + Math.random() * 0.6, color: t.petal,
          });
        }
      });
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      clock += dt;
      let busy = false;
      for (const t of tiles) {
        if (t.angle) t.angle = towards(t.angle, 0, Math.max(90, Math.abs(t.angle)) * dt / TURN);
        if (t.delay > 0) t.delay -= dt;
        else t.wet = towards(t.wet, t.goal, dt / FILL);
        t.bloom = t.wet === 1 ? towards(t.bloom, 1, dt * 2.2) : towards(t.bloom, 0, dt * 6);
        if (t.angle || t.wet !== t.goal) busy = true;
      }
      leak(dt);
      for (const d of drops) {
        d.vy += 600 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      drops = drops.filter((d) => d.life > 0);

      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      tiles.forEach(drawTile);
      if (cursor >= 0) drawFrame(cursor, theme.ink, 0.06);
      if (hint) drawFrame(hint.at, theme.accent, 0.08 + (reduced.matches ? 0 : 0.02 * Math.sin(clock * 6)), hint.taps);
      for (const d of drops) {
        ctx.globalAlpha = Math.min(1, d.life * 4);
        ctx.fillStyle = d.color;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // The water keeps running, so the picture never stands still unless motion is unwanted.
      frame = !reduced.matches || busy ? requestAnimationFrame(tick) : 0;
    }

    return {
      setGarden, turn, layout, cellAt, step, celebrate, readTheme,
      setCursor(at) { cursor = at; wake(); },
      setHint(value) { hint = value; wake(); },
    };
  };
})(window);
