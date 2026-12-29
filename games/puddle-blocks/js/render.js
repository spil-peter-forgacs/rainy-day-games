/* Canvas renderer. Neighbouring blocks of one colour melt together, so groups are easy to see. */
(function (root) {
  'use strict';

  const PALETTE = [
    { name: 'red', hex: '#e23b3f' },
    { name: 'yellow', hex: '#ffd034' },
    { name: 'blue', hex: '#2b5ce0' },
    { name: 'aqua', hex: '#2fd0bd' },
    { name: 'purple', hex: '#8a3fd6' },
    { name: 'pink', hex: '#ff86bf' },
  ];
  // One mark per colour, drawn in a 2 x 2 box centred on 0,0.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M0 -.85L.9 .7H-.9z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
    'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z',
  ];
  const GAP = 0.05;
  const RADIUS = 0.26;
  const POP = 0.16; // seconds
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
  // Falls like a dropped block, with one small bounce.
  const fall = (t) => (t < 0.75 ? (t / 0.75) ** 2 : 1 - 0.07 * Math.sin(((t - 0.75) / 0.25) * Math.PI));

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbolPaths = SYMBOLS.map((d) => new Path2D(d));
    let columns = []; // same shape as the board, holding blocks { c, x, y, ... }
    let popping = [];
    let drops = [];
    let size = 40;
    let left = 0; // x of the first column
    let base = 0; // y of the floor
    let slots = 1; // columns the level started with
    let marked = [];
    let hinted = [];
    let showSymbols = false;
    let ink = '#000';
    let shelf = '#000';
    let accent = '#000';
    let frame = 0;
    let last = 0;
    let clock = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      [ink, shelf, accent] = ['--ink', '--shelf', '--accent'].map((v) => css.getPropertyValue(v).trim());
      wake();
    }

    function setBoard(board, intro) {
      popping = [];
      marked = [];
      hinted = [];
      columns = board.map((col, x) => col.map((c, y) => {
        const drop = intro && !reduced.matches;
        return { c, x, y, fromX: x, fromY: drop ? y + 14 : y, t: drop ? -x * 0.03 - y * 0.02 : 1, time: 0.45 };
      }));
      wake();
    }

    /** Fits the board into `area` and returns the rectangle it covers. */
    function layout(area, cols, rows) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      slots = cols;
      size = Math.min(area.width / cols, (area.height - 28) / rows, 58);
      left = area.left + (area.width - cols * size) / 2;
      base = area.top + 14 + (area.height - 28 + rows * size) / 2;
      wake();
      return { left, top: base - rows * size, width: cols * size, height: rows * size };
    }

    const position = (b) => {
      if (b.t >= 1) return [b.x, b.y];
      const t = Math.max(0, b.t);
      // Drop first, then slide sideways.
      const down = b.fromY === b.y ? 0 : 0.6;
      return [
        b.fromX + (b.x - b.fromX) * ease(Math.max(0, (t - down) / (1 - down || 1))),
        b.fromY + (b.y - b.fromY) * fall(b.fromX === b.x ? t : Math.min(1, t / 0.6)),
      ];
    };

    /** Which block is drawn at this point right now, also while blocks are moving. */
    function blockAt(px, py) {
      for (let x = 0; x < columns.length; x++) {
        for (let y = 0; y < columns[x].length; y++) {
          const [bx, by] = position(columns[x][y]);
          const dx = px - (left + bx * size);
          const dy = base - by * size - py;
          if (dx >= 0 && dx < size && dy >= 0 && dy < size) return [x, y];
        }
      }
      return null;
    }

    function remove(cells) {
      marked = [];
      hinted = [];
      const gone = new Set(cells.map(([x, y]) => columns[x][y]));
      if (!reduced.matches) {
        for (const b of gone) {
          const [bx, by] = position(b);
          popping.push({ c: b.c, x: bx, y: by, t: 0 });
          for (let i = 0; i < 3; i++) {
            drops.push({
              c: b.c, x: left + (bx + 0.5) * size, y: base - (by + 0.5) * size,
              vx: (Math.random() - 0.5) * 260, vy: -60 - Math.random() * 200,
              r: size * (0.05 + Math.random() * 0.07), life: 0.35 + Math.random() * 0.25,
            });
          }
        }
      }
      columns = columns.map((col) => col.filter((b) => !gone.has(b))).filter((col) => col.length);
      columns.forEach((col, x) => col.forEach((b, y) => {
        if (b.x === x && b.y === y) return;
        const [fromX, fromY] = position(b);
        const far = Math.max(fromY - y, 1);
        Object.assign(b, { fromX, fromY, x, y, time: 0.13 + 0.07 * Math.sqrt(far) + (fromX !== x ? 0.12 : 0) });
        b.t = reduced.matches ? 1 : -0.06 / b.time;
      }));
      wake();
    }

    function celebrate() {
      if (reduced.matches) return;
      for (let i = 0; i < 70; i++) {
        drops.push({
          c: i % PALETTE.length, x: left + Math.random() * slots * size, y: base,
          vx: (Math.random() - 0.5) * 260, vy: -420 - Math.random() * 520,
          r: size * (0.08 + Math.random() * 0.12), life: 0.9 + Math.random() * 0.7,
        });
      }
      wake();
    }

    /* ---------- Drawing ---------- */

    function drawBlocks() {
      const at = new Map();
      const placed = [];
      columns.forEach((col, x) => col.forEach((b, y) => {
        const [bx, by] = position(b);
        const item = { c: b.c, bx, by, x, y };
        at.set(x * 64 + y, item);
        placed.push(item);
      }));
      const joined = (a, dx, dy) => {
        const o = at.get((a.x + dx) * 64 + a.y + dy);
        return !!o && o.c === a.c && Math.abs(o.bx - a.bx - dx) < 0.01 && Math.abs(o.by - a.by - dy) < 0.01;
      };
      for (const b of placed) {
        const px = left + b.bx * size;
        const py = base - (b.by + 1) * size;
        const g = GAP * size;
        const r = RADIUS * size;
        const [L, R, U, D] = [joined(b, -1, 0), joined(b, 1, 0), joined(b, 0, 1), joined(b, 0, -1)];
        const x0 = px + g;
        const y0 = py + g;
        const w = size - 2 * g;
        ctx.fillStyle = PALETTE[b.c].hex;
        ctx.beginPath();
        ctx.roundRect(x0, y0, w, w, [L || U ? 0 : r, R || U ? 0 : r, R || D ? 0 : r, L || D ? 0 : r]);
        if (R) ctx.rect(x0 + w - 0.5, y0, 2 * g + 1, w);
        if (U) ctx.rect(x0, y0 - 2 * g - 0.5, w, 2 * g + 1);
        if (R && U && joined(b, 1, 1)) ctx.rect(x0 + w - 0.5, y0 - 2 * g - 0.5, 2 * g + 1, 2 * g + 1);
        ctx.fill();
        if (!U) {
          ctx.fillStyle = 'rgba(255,255,255,.34)';
          const inL = L ? 0 : r * 0.8;
          const inR = R ? -2 * g : r * 0.8;
          ctx.fillRect(x0 + inL, y0 + size * 0.07, w - inL - inR, Math.max(2, size * 0.07));
        }
        if (showSymbols) {
          ctx.save();
          ctx.translate(px + size / 2, py + size / 2);
          ctx.scale(size * 0.17, size * 0.17);
          ctx.fillStyle = b.c === 2 || b.c === 4 ? 'rgba(255,255,255,.8)' : 'rgba(8,24,30,.72)';
          ctx.fill(symbolPaths[b.c]);
          ctx.restore();
        }
      }
      outline(at, marked, ink, 0.07);
      if (!placed.some((b) => b.bx !== b.x || b.by !== b.y)) {
        outline(at, hinted, accent, 0.11 + (reduced.matches ? 0 : 0.03 * Math.sin(clock * 6)));
      }
    }

    /** Draws only the outer edges of a group. */
    function outline(at, cells, color, width) {
      if (!cells.length) return;
      const inside = new Set(cells.map(([x, y]) => x * 64 + y));
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2.5, width * size);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [x, y] of cells) {
        const b = at.get(x * 64 + y);
        if (!b) continue;
        const x0 = left + b.bx * size;
        const y0 = base - (b.by + 1) * size;
        const edge = (dx, dy, ax, ay, bx, by) => {
          if (inside.has((x + dx) * 64 + y + dy)) return;
          ctx.moveTo(x0 + ax * size, y0 + ay * size);
          ctx.lineTo(x0 + bx * size, y0 + by * size);
        };
        edge(-1, 0, 0, 0, 0, 1);
        edge(1, 0, 1, 0, 1, 1);
        edge(0, 1, 0, 0, 1, 0);
        edge(0, -1, 0, 1, 1, 1);
      }
      ctx.stroke();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.fillStyle = shelf;
      ctx.fillRect(left - 6, base + 3, slots * size + 12, 4);
      drawBlocks();
      for (const p of popping) {
        const s = size * (1 - 2 * GAP) * (1 - p.t) * (1 + p.t * 0.6);
        ctx.fillStyle = PALETTE[p.c].hex;
        ctx.beginPath();
        ctx.roundRect(left + (p.x + 0.5) * size - s / 2, base - (p.y + 0.5) * size - s / 2, s, s, s * 0.35);
        ctx.fill();
      }
      for (const d of drops) {
        ctx.globalAlpha = Math.min(1, d.life * 4);
        ctx.fillStyle = PALETTE[d.c].hex;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      clock += dt;
      let busy = hinted.length > 0 && !reduced.matches;
      for (const col of columns) for (const b of col) if (b.t < 1) { b.t += dt / b.time; busy = true; }
      for (const p of popping) p.t += dt / POP;
      popping = popping.filter((p) => p.t < 1);
      for (const d of drops) {
        d.vy += 1000 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      drops = drops.filter((d) => d.life > 0);
      draw();
      frame = 0;
      if (busy || popping.length || drops.length) frame = requestAnimationFrame(tick);
    }

    return {
      PALETTE, setBoard, layout, blockAt, remove, celebrate, readTheme,
      mark(cells) { marked = cells; wake(); },
      hint(cells) { hinted = cells; wake(); },
      setSymbols(on) { showSymbols = on; wake(); },
    };
  };
})(window);
