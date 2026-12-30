/* Canvas renderer: the barrel, the pile and the falling piece. One unit is one block. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const SIDE = 0.45; // thickness of the barrel
  const PANEL = 2.5; // next pieces and the cloud
  const COLORS = ['#ff9f43', '#ff86bf', '#2fd0bd', '#ffd034', '#a866ee', '#4f86ff', '#ee7a2f', '#8fd14f', '#e23b3f', '#58c7f0', '#f2f5f4'];
  const [WOOD, HOOP, INSIDE, WATER] = ['#a0714a', '#6e4d31', '#123039', '#58b7e6'];

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let state = null;
    let shown = null; // smooth place of the piece: { x, y, ref }
    let sinking = null; // how far every row still has to sink, { rows, t }
    let gone = []; // rows that drain away: { y, cells, t }
    let texts = [];
    let bits = [];
    let showers = 0;
    let thud = 0;
    let ghost = true;
    let theme = {};
    let unit = 30;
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
      theme = { ink: v('--ink'), panel: v('--panel'), line: v('--line'), muted: v('--muted') };
      wake();
    }

    function setState(next) {
      state = next;
      shown = null;
      sinking = null;
      gone = [];
      texts = [];
      bits = [];
      showers = 0;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const [w, h] = [L.COLS + 2 * SIDE + PANEL, L.ROWS + SIDE];
      unit = Math.min(area.width / w, area.height / h);
      left = area.left + (area.width - unit * w) / 2 + SIDE * unit;
      top = area.top + (area.height - unit * h) / 2;
      wake();
    }

    /* ---------- Drawing ---------- */

    function box(x, y, w, h, r, fill) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function block(x, y, c, scale = 1) {
      const s = 0.94 * scale;
      const o = (1 - s) / 2;
      if (c === L.WATER) {
        box(x, y, 1, 1, 0, WATER);
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        ctx.fillRect(x, y + 0.08 + Math.sin(clock * 4 + x) * 0.03, 1, 0.08);
        return;
      }
      box(x + o, y + o, s, s, 0.2 * s, COLORS[c - 1]);
      box(x + o + 0.12 * s, y + o + 0.1 * s, 0.5 * s, 0.13 * s, 0.06, 'rgba(255,255,255,.5)');
    }

    function drawBarrel() {
      const [w, h] = [L.COLS, L.ROWS];
      box(-SIDE, -0.1, w + 2 * SIDE, h + SIDE + 0.1, 0.4, WOOD);
      ctx.fillStyle = HOOP;
      for (const y of [1.2, h * 0.52, h - 1.4]) { ctx.fillRect(-SIDE, y, SIDE, 0.38); ctx.fillRect(w, y, SIDE, 0.38); }
      ctx.fillStyle = INSIDE;
      ctx.fillRect(0, -0.12, w, h + 0.12);
      ctx.fillStyle = 'rgba(255,255,255,.035)';
      for (let x = 0; x < w; x += 2) ctx.fillRect(x, 0, 1, h);
    }

    function drawPile() {
      state.cells.forEach((c, i) => {
        if (!c) return;
        const y = Math.floor(i / L.COLS);
        const off = sinking ? sinking.rows[y] * (1 - sinking.t) ** 2 : 0;
        block(i % L.COLS, y - off, c);
      });
      for (const row of gone) { // turns to water and runs out of the barrel
        const k = row.t;
        row.cells.forEach((c, x) => { ctx.globalAlpha = 1 - k; block(x, row.y, k > 0.25 ? L.WATER : c, 1); });
      }
      ctx.globalAlpha = 1;
    }

    function drawPiece() {
      const { piece } = state;
      if (!piece) return;
      if (ghost) {
        const goal = L.landing(state);
        ctx.lineWidth = 0.07;
        ctx.strokeStyle = COLORS[piece.kind];
        for (const [x, y] of L.blocks(goal)) {
          if (y < 0) continue;
          ctx.globalAlpha = 0.13;
          box(x + 0.05, y + 0.05, 0.9, 0.9, 0.18, COLORS[piece.kind]);
          ctx.globalAlpha = 0.75;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      const target = { x: piece.x, y: piece.y };
      if (!shown || shown.kind !== piece.kind || piece.y < shown.y - 1.5 || reduced.matches) shown = { ...target };
      shown.kind = piece.kind;
      shown.x += (target.x - shown.x) * 0.5;
      shown.y += (target.y - shown.y) * 0.5;
      for (const [a, b] of L.SHAPES[piece.kind][piece.turn]) block(shown.x + a, shown.y + b, piece.kind + 1);
    }

    function drawPanel() {
      const x = L.COLS + SIDE + 0.25;
      const w = PANEL - 0.25;
      state.next.forEach((kind, i) => {
        const h = i ? 1.7 : 2.3;
        const y = i ? 2.5 + (i - 1) * 1.9 : 0;
        box(x, y, w, h, 0.35, theme.panel);
        const shape = L.SHAPES[kind][0];
        const xs = shape.map((p) => p[0]);
        const ys = shape.map((p) => p[1]);
        const s = i ? 0.42 : 0.52;
        const [mx, my] = [(Math.min(...xs) + Math.max(...xs) + 1) / 2, (Math.min(...ys) + Math.max(...ys) + 1) / 2];
        ctx.save();
        ctx.translate(x + w / 2, y + h / 2);
        ctx.scale(s, s);
        for (const [a, b] of shape) block(a - mx, b - my, kind + 1);
        ctx.restore();
      });

      // The cloud fills up with every row.
      const full = state.cloud / L.FULL;
      const cy = 7.6;
      const ready = full >= 1;
      const bob = ready && !reduced.matches ? Math.sin(clock * 5) * 0.08 : 0;
      ctx.save();
      ctx.translate(x + w / 2, cy + bob);
      const cloud = new Path2D();
      for (const [a, b, r] of [[-0.55, 0.15, 0.42], [0.02, -0.18, 0.58], [0.6, 0.18, 0.38]]) { cloud.moveTo(a + r, b); cloud.arc(a, b, r, 0, 7); }
      cloud.roundRect(-0.9, 0.12, 1.85, 0.45, 0.22);
      ctx.fillStyle = theme.line;
      ctx.fill(cloud);
      ctx.save();
      ctx.clip(cloud);
      ctx.fillStyle = ready ? '#2f95ea' : WATER;
      ctx.fillRect(-1.1, 0.6 - 1.4 * full, 2.2, 1.5);
      ctx.restore();
      ctx.restore();
      ctx.font = '700 .62px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = theme.ink;
      ctx.fillText(ready ? 'Rain!' : `${state.cloud}/${L.FULL}`, x + w / 2, cy + 1.15);
      ctx.fillStyle = theme.muted;
      ctx.font = '600 .5px "Bricolage Grotesque", sans-serif';
      ctx.fillText('Speed', x + w / 2, 10.9);
      ctx.fillText('Rows', x + w / 2, 12.9);
      ctx.fillStyle = theme.ink;
      ctx.font = '800 .95px "Bricolage Grotesque", sans-serif';
      ctx.fillText(L.speedOf(state), x + w / 2, 11.65);
      ctx.fillText(state.rows, x + w / 2, 13.65);
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      const bump = reduced.matches ? 0 : Math.sin(thud * Math.PI) * 0.1;
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * (top + bump * unit));
      drawBarrel();
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, -0.12, L.COLS, L.ROWS + 0.12);
      ctx.clip();
      drawPile();
      drawPiece();
      if (showers > 0) {
        ctx.strokeStyle = WATER;
        ctx.lineWidth = 0.07;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < 26; i++) {
          const x = (i * 3.7) % L.COLS;
          const y = ((i * 5.3 + clock * 26) % (L.ROWS + 2)) - 1;
          ctx.moveTo(x, y);
          ctx.lineTo(x - 0.12, y + 0.7);
        }
        ctx.stroke();
      }
      ctx.restore();
      drawPanel();
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 4);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, 7);
        ctx.fillStyle = p.fill;
        ctx.fill();
      }
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 2.5);
        ctx.font = `800 ${t.size}px "Bricolage Grotesque", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.25;
        ctx.strokeStyle = INSIDE;
        ctx.strokeText(t.words, L.COLS / 2, t.y);
        ctx.fillStyle = '#fff';
        ctx.fillText(t.words, L.COLS / 2, t.y);
      }
      ctx.globalAlpha = 1;
    }

    function show(event) {
      if (event.type === 'settle') {
        shown = null;
        if (event.hard) thud = 1;
      } else if (event.type === 'rows') {
        const { gone: rows } = event;
        gone = gone.concat(rows.map((r) => ({ ...r, t: 0 })));
        // A row sinks by the number of full rows that were below it.
        const from = [];
        for (let y = L.ROWS - 1; y >= 0; y--) if (!rows.some((r) => r.y === y)) from.push(y);
        const fall = new Array(L.ROWS).fill(0);
        from.forEach((y, i) => { fall[L.ROWS - 1 - i] = L.ROWS - 1 - i - y; });
        sinking = reduced.matches ? null : { rows: fall, t: 0 };
        const words = ['', '', 'Double!', 'Triple!', 'Four!', 'Five!'][rows.length] || (event.streak > 1 ? `${event.streak} in a row` : '');
        if (words && !event.byRain) texts.push({ words, y: Math.max(2, rows[0].y - 1.2), life: 1, size: 1.15 });
        for (const r of rows) {
          for (let i = 0; i < (reduced.matches ? 2 : 12); i++) bits.push({ x: Math.random() * L.COLS, y: r.y + 0.5, vx: (Math.random() - 0.5) * 6, vy: -Math.random() * 5, r: 0.05 + Math.random() * 0.1, fill: WATER, life: 0.4 + Math.random() * 0.4 });
        }
      } else if (event.type === 'rain') showers = 0.9;
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      thud = Math.max(0, thud - dt * 7);
      showers = Math.max(0, showers - dt);
      if (sinking && (sinking.t += dt * 4.5) >= 1) sinking = null;
      for (const r of gone) r.t += dt * 3.6;
      gone = gone.filter((r) => r.t < 1);
      for (const t of texts) { t.life -= dt; t.y -= dt; }
      texts = texts.filter((t) => t.life > 0);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 16 * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      draw();
      if (moving || thud || showers || sinking || gone.length || texts.length || bits.length) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      setState, layout, readTheme, show, wake,
      unit: () => unit,
      setGhost(on) { ghost = on; if (state) wake(); },
    };
  };
})(window);
