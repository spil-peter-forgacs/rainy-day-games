/*
 * Canvas renderer: blocks, puddles, boxes, bubbles, ducks and presents, with the goals above them.
 * One unit is one cell. What a tap does is shown step by step from what tap() tells.
 */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const HEX = ['#e23b3f', '#ffd034', '#2b5ce0', '#2fd0bd', '#8a3fd6'];
  const INK = '#12323b';
  // One mark per colour, drawn in a 2 x 2 box centred on 0,0. Same as in Puddle Blocks.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M0 -.85L.9 .7H-.9z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
  ];
  const GOALS = 1.25; // room for the goals
  const PULL = 62; // rows per second, per second
  const FLY = 0.42; // seconds from a cell to its goal
  const EMPTY = -2; // a cell whose block has just gone

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    let state = null;
    let list = []; // goals: a colour, or 'box', 'bubble', 'duck', 'puddle'
    let cells = []; // as shown now
    let need = [];
    let floor = [];
    let script = []; // what is still to be shown: { t, events, cells, from, long }
    let falls = []; // per cell: { from, row, time, t } or null
    let swell = []; // per cell: 1 to 0 after it changed
    let flights = [];
    let bits = [];
    let flashes = [];
    let bumps = {};
    let marked = []; // cells that would go together
    let hinting = false;
    let cursor = -1;
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let side = false; // goals stand beside the field instead of above it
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

    /** `start` tells which goals this level has. */
    function setField(next, start) {
      state = next;
      const all = L.goals(start);
      list = [0, 1, 2, 3, 4].filter((c) => all.colors[c] > 0).concat(['box', 'bubble', 'duck', 'puddle'].filter((k) => all[k]));
      script = [];
      falls = new Array(L.N).fill(null);
      swell = new Array(L.N).fill(0);
      flights = [];
      bits = [];
      flashes = [];
      bumps = {};
      marked = [];
      party = 0;
      cursor = -1;
      arrive();
    }

    /** Everything has landed: show things just as they are. */
    function arrive() {
      cells = state.cells.slice();
      need = state.need.slice();
      floor = state.floor.slice();
      wake();
    }

    /* ---------- Places ---------- */

    const offset = () => (side ? [GOALS + 0.35, 0] : [0, GOALS]);
    function middle(c) {
      const [x, y] = offset();
      return [x + (c % L.COLS) + 0.5, y + Math.floor(c / L.COLS) + 0.5];
    }

    function goalAt(kind) {
      const k = Math.max(0, list.indexOf(kind)) - (list.length - 1) / 2;
      const gap = Math.min(1.6, (side ? L.ROWS : L.COLS) / list.length);
      return side ? [0.62, L.ROWS / 2 + k * gap] : [L.COLS / 2 + k * gap, 0.52];
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const [w1, h1] = [L.COLS, L.ROWS + GOALS];
      const [w2, h2] = [L.COLS + GOALS + 0.35, L.ROWS];
      const above = Math.min(area.width / w1, area.height / h1);
      const beside = Math.min(area.width / w2, area.height / h2);
      side = beside > above;
      unit = Math.min(Math.max(above, beside), 70);
      left = area.left + (area.width - unit * (side ? w2 : w1)) / 2;
      top = area.top + (area.height - unit * (side ? h2 : h1)) / 2;
      wake();
    }

    const toUnits = (px, py) => [(px - left) / unit, (py - top) / unit];

    /** The cell under a screen point, or -1. */
    function cellAt(px, py) {
      const [ox, oy] = offset();
      let [x, y] = toUnits(px, py);
      x -= ox;
      y -= oy;
      const [u, v] = [Math.floor(x), Math.floor(y)];
      if (u < 0 || v < 0 || u >= L.COLS || v >= L.ROWS) return -1;
      return v * L.COLS + u;
    }

    /* ---------- Showing a tap ---------- */

    /** Shows what a tap did. Returns the seconds until everything has landed. */
    function play(result) {
      state = result.state;
      marked = [];
      if (reduced.matches) { arrive(); return 0; }
      script = [];
      for (const step of result.steps) {
        const events = [];
        for (const g of step.gone) events.push({ ...g, type: 'gone' });
        for (const h of step.hits) events.push({ ...h, type: 'hit' });
        for (const d of step.dried) events.push({ ...d, type: 'dry' });
        for (const f of step.fires) events.push({ ...f, type: 'fire' });
        if (step.gift) events.push({ at: 0.1, cell: step.gift.cell, to: step.gift.drop, type: 'change' });
        events.sort((a, b) => a.at - b.at);
        const lastOne = events.length ? events[events.length - 1].at : 0;
        script.push({ t: 0, events, long: lastOne + 0.09, cells: step.cells, from: step.from });
      }
      if (result.blown) script.push({ t: -0.1, events: [], long: 0, cells: state.cells, from: 'wind' });
      wake();
      return script.reduce((sum, s) => {
        const drops = Array.isArray(s.from) ? Math.max(...s.from.map((f, c) => (f === undefined ? 0 : Math.floor(c / L.COLS) - f))) : s.from ? L.ROWS + 1 : 0;
        return sum + Math.max(0, -s.t) + s.long + (drops ? Math.sqrt((2 * drops) / PULL) + 0.1 : 0);
      }, 0.05);
    }

    function happen(e) {
      const [x, y] = middle(e.cell);
      if (e.type === 'change') { cells[e.cell] = e.to; swell[e.cell] = 1; splash(x, y, '#fff', 5); return; }
      if (e.type === 'fire') { flashes.push({ x, y, power: e.power, size: e.size, color: e.color >= 0 ? HEX[e.color] : '#ffb12b', t: 0 }); return; }
      if (e.type === 'dry') {
        floor[e.cell] = e.left;
        splash(x, y, '#6fb7e8', 5);
        if (!e.left) fly(x, y, 'puddle', 'puddle');
        return;
      }
      if (e.type === 'hit') {
        cells[e.cell] = L.boxOf(e.drop) ? e.drop - 1 : e.drop - 25;
        swell[e.cell] = 0.7;
        splash(x, y, L.boxOf(e.drop) ? '#b98a52' : '#d8f3ff', 7);
        if (L.bubbleOf(e.drop) === 1) fly(x, y, 'bubble', 'bubble');
        return;
      }
      if (cells[e.cell] === e.drop || e.was !== undefined) cells[e.cell] = EMPTY;
      const color = e.was ?? (L.isBlock(e.drop) ? L.colorOf(e.drop) : -1);
      if (color >= 0) {
        if (list.includes(color)) fly(x, y, color, color); else splash(x, y, HEX[color], 5);
      } else if (!L.isGift(e.drop)) {
        const kind = e.drop === L.DUCK ? 'duck' : 'box';
        splash(x, y, { duck: '#ffd034', box: '#b98a52' }[kind], 9);
        fly(x, y, kind, kind);
      }
    }

    function fly(x, y, kind, goal) {
      flights.push({ x, y, to: goalAt(goal), kind, goal, t: 0, bend: (Math.random() - 0.5) * 2 });
    }

    /** The blocks of a step fall to their places. */
    function fall(step) {
      cells = step.cells.slice();
      falls = cells.map((d, c) => {
        const row = Math.floor(c / L.COLS);
        const start = step.from === 'wind' ? (L.loose(d) >= 0 ? row - L.ROWS - 1 : row) : step.from[c];
        if (d === L.NONE || start === undefined || start === row) return null;
        return { from: start, row, time: Math.sqrt((2 * (row - start)) / PULL), t: -(c % L.COLS) * 0.012 };
      });
    }

    function splash(x, y, fill, n) {
      for (let i = 0; i < n; i++) {
        bits.push({ x, y, fill, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 4, r: 0.04 + Math.random() * 0.06, life: 0.25 + Math.random() * 0.25 });
      }
    }

    /* ---------- Drawing: things in cells ---------- */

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
    function box(x, y, w, h, r, fill) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, r);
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
    function line(width, color, ...points) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    function drawBox(hits) {
      const metal = hits > 2;
      box(-0.44, -0.44, 0.88, 0.88, 0.12, metal ? '#5d6b78' : '#a87440');
      box(-0.4, -0.4, 0.8, 0.8, 0.1, metal ? '#8796a4' : '#cf9d62');
      ctx.fillStyle = metal ? '#73828f' : '#b98a52';
      for (const y of [-0.16, 0.1]) ctx.fillRect(-0.4, y, 0.8, 0.05);
      if (hits > 1) { // iron bands hold it together
        const [dark, light] = metal ? ['#3f4b56', '#d3dde4'] : ['#6e7c88', '#dfe6ea'];
        ctx.fillStyle = dark;
        ctx.fillRect(-0.28, -0.44, 0.13, 0.88);
        ctx.fillRect(0.15, -0.44, 0.13, 0.88);
        for (const x of [-0.215, 0.215]) for (const y of [-0.3, 0.3]) disc(x, y, 0.04, light);
        if (metal) { ctx.fillStyle = dark; ctx.fillRect(-0.44, -0.07, 0.88, 0.13); disc(0, 0, 0.1, light); }
      } else line(0.045, '#8a5f33', [-0.1, -0.38], [0.02, -0.2], [-0.05, -0.05]);
    }

    function drawDuck() {
      oval(0, 0.2, 0.4, 0.22, '#ffc021');
      shape('#ffc021', [-0.38, 0.18], [-0.46, -0.05], [-0.18, 0.08]);
      disc(0.1, -0.12, 0.25, '#ffd034');
      oval(-0.06, 0.18, 0.18, 0.1, '#f0a90c', -0.2);
      oval(0.35, -0.07, 0.13, 0.07, '#f07f23');
      disc(0.17, -0.18, 0.06, INK);
      disc(0.185, -0.2, 0.02, '#fff');
    }

    /** Arrows, a burst or a sun: what a big group would leave behind. */
    function drawMark(gift, fill) {
      ctx.fillStyle = fill;
      if (gift >= L.SUN) {
        for (let i = 0; i < 8; i++) { const a = (i * TURN) / 8; line(0.05, fill, [Math.cos(a) * 0.17, Math.sin(a) * 0.17], [Math.cos(a) * 0.25, Math.sin(a) * 0.25]); }
        disc(0, 0, 0.115, fill);
      } else if (gift === L.BOMB) {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) { const r = i % 2 ? 0.12 : 0.25; ctx.lineTo(Math.cos((i * TURN) / 16) * r, Math.sin((i * TURN) / 16) * r); }
        ctx.fill();
      } else {
        ctx.save();
        if (gift === L.COLUMN) ctx.rotate(Math.PI / 2);
        shape(fill, [-0.28, 0], [-0.12, -0.15], [-0.12, 0.15]);
        shape(fill, [0.28, 0], [0.12, -0.15], [0.12, 0.15]);
        ctx.restore();
      }
    }

    function drawGift(d) {
      if (d >= L.SUN) {
        const turn = reduced.matches ? 0 : Math.sin(clock * 1.5) * 0.2;
        for (let i = 0; i < 10; i++) {
          const a = turn + (i * TURN) / 10;
          shape('#ffb12b', [Math.cos(a - 0.2) * 0.3, Math.sin(a - 0.2) * 0.3], [Math.cos(a) * 0.48, Math.sin(a) * 0.48], [Math.cos(a + 0.2) * 0.3, Math.sin(a + 0.2) * 0.3]);
        }
        disc(0, 0, 0.32, '#ffb12b');
        disc(0, 0, 0.25, HEX[L.colorOf(d)]);
        if (showSymbols) drawSymbol(L.colorOf(d)); else { disc(-0.08, -0.03, 0.035, '#fff'); disc(0.08, -0.03, 0.035, '#fff'); smile(); }
        return;
      }
      if (d === L.BOMB) {
        line(0.07, '#8a5f33', [0.16, -0.2], [0.24, -0.34], [0.36, -0.36]);
        const spark = reduced.matches ? 1 : 0.8 + 0.2 * Math.sin(clock * 9);
        disc(0.37, -0.36, 0.09 * spark, '#ffb12b');
        disc(0.37, -0.36, 0.045 * spark, '#fff');
        ctx.save();
        ctx.translate(0.15, -0.19);
        ctx.rotate(0.7);
        box(-0.12, -0.08, 0.24, 0.16, 0.04, '#5d6b78');
        ctx.restore();
        disc(-0.04, 0.07, 0.35, '#2a3a44');
        oval(-0.17, -0.06, 0.07, 0.12, 'rgba(255,255,255,.55)', 0.7);
        return;
      }
      ctx.save(); // a rocket that flies both ways
      if (d === L.COLUMN) ctx.rotate(Math.PI / 2);
      for (const s of [-1, 1]) {
        shape('#e23b3f', [s * 0.2, -0.2], [s * 0.47, 0], [s * 0.2, 0.2]);
        shape('#2b5ce0', [s * 0.1, -0.18], [s * 0.02, -0.34], [s * 0.24, -0.18]);
        shape('#2b5ce0', [s * 0.1, 0.18], [s * 0.02, 0.34], [s * 0.24, 0.18]);
      }
      box(-0.24, -0.2, 0.48, 0.4, 0.06, '#f3f6f7');
      box(-0.24, -0.2, 0.48, 0.12, 0.05, '#fff');
      ctx.fillStyle = '#ffb12b';
      ctx.fillRect(-0.05, -0.2, 0.1, 0.4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.035;
      ctx.beginPath();
      ctx.roundRect(-0.24, -0.2, 0.48, 0.4, 0.06);
      ctx.stroke();
      ctx.restore();
    }

    function smile() {
      ctx.beginPath();
      ctx.arc(0, 0.02, 0.1, 0.4, Math.PI - 0.4);
      ctx.lineWidth = 0.035;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#fff';
      ctx.stroke();
    }

    function drawSymbol(color) {
      ctx.save();
      ctx.scale(0.17, 0.17);
      ctx.fillStyle = color === 2 || color === 4 ? 'rgba(255,255,255,.8)' : 'rgba(8,24,30,.72)';
      ctx.fill(symbols[color]);
      ctx.restore();
    }

    /** A block; `to` tells on which sides it has grown together with others: left, right, up, down, up right. */
    function drawBlock(color, to = [], gift = 0) {
      const [l, r2, u, d, corner] = to;
      const [g, r] = [0.05, 0.24];
      const w = 1 - 2 * g;
      ctx.beginPath();
      ctx.roundRect(-0.5 + g, -0.5 + g, w, w, [l || u ? 0 : r, r2 || u ? 0 : r, r2 || d ? 0 : r, l || d ? 0 : r]);
      if (r2) ctx.rect(0.5 - g - 0.01, -0.5 + g, 2 * g + 0.02, w);
      if (u) ctx.rect(-0.5 + g, -0.5 - g - 0.01, w, 2 * g + 0.02);
      if (corner) ctx.rect(0.5 - g - 0.01, -0.5 - g - 0.01, 2 * g + 0.02, 2 * g + 0.02);
      ctx.fillStyle = HEX[color];
      ctx.fill();
      if (!u) {
        ctx.fillStyle = 'rgba(255,255,255,.36)';
        const [a, b] = [l ? 0 : r * 0.8, r2 ? -2 * g : r * 0.8];
        ctx.fillRect(-0.5 + g + a, -0.5 + g + 0.07, w - a - b, 0.07);
      }
      if (showSymbols) drawSymbol(color);
      else if (gift) drawMark(gift, color === 2 || color === 4 ? 'rgba(255,255,255,.5)' : 'rgba(255,255,255,.72)');
    }

    function drawBubble(seed) {
      const wobble = reduced.matches ? 0 : Math.sin(clock * 2.2 + seed) * 0.012;
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.46 + wobble, 0.46 - wobble, 0, 0, TURN);
      ctx.fillStyle = 'rgba(205,238,252,.42)';
      ctx.fill();
      ctx.lineWidth = 0.06;
      ctx.strokeStyle = '#8fcdec';
      ctx.stroke();
      oval(-0.2, -0.24, 0.12, 0.065, 'rgba(255,255,255,.95)', -0.7);
      disc(0.23, 0.22, 0.045, 'rgba(255,255,255,.85)');
    }

    function drawPuddle(layers, seed = 0) {
      box(-0.5, -0.5, 1, 1, 0, layers > 1 ? '#3f8fd0' : '#86c5ee');
      ctx.strokeStyle = layers > 1 ? '#7dbdf0' : '#c4e5fa';
      ctx.lineWidth = 0.04;
      ctx.lineCap = 'round';
      for (const y of [-0.45, 0.45]) {
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) ctx.lineTo(-0.3 + i * 0.075, y + Math.sin(i * 1.3 + seed) * 0.018);
        ctx.stroke();
      }
    }

    function drawThing(d, seed = 0, to = [], gift = 0) {
      if (d === EMPTY || d === L.NONE) return;
      if (L.boxOf(d)) drawBox(L.boxOf(d));
      else if (d === L.DUCK) drawDuck();
      else if (L.isGift(d)) drawGift(d);
      else if (L.bubbleOf(d)) {
        ctx.save();
        ctx.scale(0.64, 0.64);
        drawBlock(L.colorOf(d));
        ctx.restore();
        drawBubble(seed);
      } else drawBlock(d, to, gift);
    }

    /* ---------- Drawing: goals and the field ---------- */

    function countOf(kind) {
      if (typeof kind === 'number') return need[kind];
      const flying = flights.filter((f) => f.goal === kind).length;
      const now = L.goals({ cells: cells.map((d) => (d === EMPTY ? L.NONE : d)), floor, need });
      return now[kind] + flying;
    }

    const PICTURES = { box: L.BOX + 1, bubble: 25 + 3, duck: L.DUCK };

    function drawPicture(kind) {
      if (kind === 'puddle') { oval(0, 0.08, 0.46, 0.3, '#5aa9e0'); oval(-0.12, 0, 0.16, 0.06, '#c4e5fa', -0.2); } else drawThing(typeof kind === 'number' ? kind : PICTURES[kind]);
    }

    function drawGoal(kind) {
      const [x, y] = goalAt(kind);
      const left2 = countOf(kind);
      const bump = bumps[kind] || 0;
      const hop = Math.sin(bump * Math.PI) * 0.06 + (party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7 + x)) * 0.1 : 0);
      ctx.save();
      ctx.translate(x, y - hop);
      if (list.length > 4 && !side) ctx.scale(0.88, 0.88);
      box(-0.72, -0.43, 1.44, 0.86, 0.3, theme.panel);
      ctx.save();
      ctx.translate(-0.32, 0);
      ctx.scale(0.72 + bump * 0.1, 0.72 + bump * 0.1);
      drawPicture(kind);
      ctx.restore();
      if (left2 > 0) {
        ctx.fillStyle = theme.ink;
        ctx.font = '700 .5px "Bricolage Grotesque", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(left2, 0.33, 0.04);
      } else line(0.11, theme.ink, [0.14, 0.03], [0.28, 0.17], [0.52, -0.13]);
      ctx.restore();
    }

    function drawField() {
      const [ox, oy] = offset();
      ctx.save();
      ctx.beginPath(); // only the cells that take part
      state.cells.forEach((d, c) => {
        if (d === L.NONE) return;
        const [x, y] = middle(c);
        const free = (u, v) => {
          const [a, b] = [(c % L.COLS) + u, Math.floor(c / L.COLS) + v];
          return a < 0 || b < 0 || a >= L.COLS || b >= L.ROWS || state.cells[b * L.COLS + a] === L.NONE;
        };
        const round = (u, v) => (free(u, 0) && free(0, v) ? 0.3 : 0);
        ctx.roundRect(x - 0.505, y - 0.505, 1.01, 1.01, [round(-1, -1), round(1, -1), round(1, 1), round(-1, 1)]);
      });
      ctx.fillStyle = theme.panel;
      ctx.fill();
      ctx.clip();
      floor.forEach((layers, c) => {
        if (!layers) return;
        ctx.save();
        ctx.translate(...middle(c));
        drawPuddle(layers, c);
        ctx.restore();
      });
      const still = !script.length && !falls.some(Boolean);
      const joins = (c, u, v) => {
        const [x, y] = [(c % L.COLS) + u, Math.floor(c / L.COLS) + v];
        const e = y * L.COLS + x;
        return x >= 0 && y >= 0 && x < L.COLS && y < L.ROWS && cells[e] === cells[c] && !falls[e] && !floor[e] && !swell[e];
      };
      const gifts = still && !showSymbols ? presents() : [];
      cells.forEach((d, c) => {
        const [cx, cy] = middle(c);
        const f = falls[c];
        let dy = 0;
        let squash = 0;
        if (f) {
          const t = Math.max(0, f.t);
          if (t < f.time) dy = f.from - f.row + 0.5 * PULL * t * t;
          else squash = Math.sin(((t - f.time) / 0.16) * Math.PI) * 0.1;
        }
        const wave = party > 0 && !reduced.matches ? Math.max(0, Math.sin(clock * 6 - (c % L.COLS) * 0.7)) * 0.12 : 0;
        const size = (1 + Math.sin(swell[c] * Math.PI) * 0.22) * (floor[c] ? 0.82 : 1);
        let to = [];
        if (L.loose(d) >= 0 && !f && !floor[c] && !swell[c] && !party) {
          const [l, r, u, b] = [joins(c, -1, 0), joins(c, 1, 0), joins(c, 0, -1), joins(c, 0, 1)];
          to = [l, r, u, b, r && u && joins(c, 1, -1)];
        }
        ctx.save();
        ctx.translate(cx, cy + dy - wave + squash * 0.35);
        ctx.scale((1 + squash) * size, (1 - squash) * size);
        drawThing(d, c, to, gifts[c]);
        ctx.restore();
      });
      if (marked.length && still) outline();
      ctx.globalAlpha = 1;
      if (cursor >= 0) {
        const [cx, cy] = middle(cursor);
        ctx.beginPath();
        ctx.roundRect(cx - 0.47, cy - 0.47, 0.94, 0.94, 0.2);
        ctx.lineWidth = 0.07;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      for (const f of flashes) drawFlash(f, ox, oy);
      ctx.restore();
    }

    /** For every block in a big group what that group would leave behind. */
    function presents() {
      const found = [];
      const seen = new Set();
      cells.forEach((d, c) => {
        if (L.loose(d) < 0 || seen.has(c)) return;
        const group = L.groupAt({ cells }, c);
        const gift = L.giftOf(group, d);
        for (const e of group) { seen.add(e); found[e] = gift; }
      });
      return found;
    }

    /** Draws only the outer edges of the marked group. */
    function outline() {
      const inside = new Set(marked);
      ctx.beginPath();
      for (const c of marked) {
        const [x, y] = middle(c);
        const [u, v] = [c % L.COLS, Math.floor(c / L.COLS)];
        const edge = (dx, dy, x1, y1, x2, y2) => {
          const [a, b] = [u + dx, v + dy];
          if (a >= 0 && a < L.COLS && b >= 0 && b < L.ROWS && inside.has(b * L.COLS + a)) return;
          ctx.moveTo(x + x1, y + y1);
          ctx.lineTo(x + x2, y + y2);
        };
        edge(-1, 0, -0.47, -0.47, -0.47, 0.47);
        edge(1, 0, 0.47, -0.47, 0.47, 0.47);
        edge(0, -1, -0.47, -0.47, 0.47, -0.47);
        edge(0, 1, -0.47, 0.47, 0.47, 0.47);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = hinting ? 0.12 : 0.07;
      ctx.strokeStyle = hinting ? theme.accent : theme.ink;
      ctx.stroke();
    }

    function drawFlash({ x, y, power, size, color, t }, ox, oy) {
      const k = Math.min(1, t / 0.32);
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      if (power === L.BOMB) {
        ctx.beginPath();
        ctx.arc(x, y, 0.4 + (size ? 3 : 1.6) * k, 0, TURN);
        ctx.lineWidth = 0.5 * (1 - k) + 0.05;
        ctx.strokeStyle = color;
        ctx.stroke();
        disc(x, y, 1.2 * (1 - k), '#fff');
      } else if (power >= L.SUN) {
        for (let i = 0; i < 12; i++) {
          const a = (i * TURN) / 12 + t;
          line(0.12, i % 2 ? '#fff' : color, [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4], [x + Math.cos(a) * (0.5 + 7 * k), y + Math.sin(a) * (0.5 + 7 * k)]);
        }
      } else {
        const flat = power === L.ROW;
        const reach = 9 * k;
        const wide = size ? 3.6 : 1;
        const [a, b] = flat ? [[Math.max(ox, x - reach), y], [Math.min(ox + L.COLS, x + reach), y]] : [[x, Math.max(oy, y - reach)], [x, Math.min(oy + L.ROWS, y + reach)]];
        line((0.62 * (1 - k) + 0.08) * wide, color, a, b);
        line((0.3 * (1 - k) + 0.05) * wide, '#fff', a, b);
      }
      ctx.restore();
    }

    function drawFlight(f) {
      const t = Math.max(0, f.t / FLY);
      const e = t * t * (3 - 2 * t);
      const [gx, gy] = f.to;
      const [x, y] = [f.x + (gx - f.x) * e + Math.sin(t * Math.PI) * f.bend * 0.6, f.y + (gy - f.y) * e];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1 - e * 0.45, 1 - e * 0.45);
      drawPicture(f.kind);
      ctx.restore();
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      if (!state) return;
      drawField();
      for (const kind of list) drawGoal(kind);
      for (const f of flights) if (f.t >= 0) drawFlight(f);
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
      const [step] = script;
      const falling = falls.some((f) => f && f.t < f.time);
      if (step && !falling) {
        step.t += dt;
        while (step.events.length && step.events[0].at <= step.t) happen(step.events.shift());
        if (step.t >= step.long) {
          script.shift();
          if (step.cells) fall(step);
        }
      }
      for (const f of flights) {
        f.t += dt;
        if (f.t < FLY) continue;
        if (typeof f.goal === 'number') need[f.goal] = Math.max(state.need[f.goal], need[f.goal] - 1);
        if (f.goal !== undefined) bumps[f.goal] = 1;
      }
      flights = flights.filter((f) => f.t < FLY);
      flashes.forEach((f) => { f.t += dt; });
      flashes = flashes.filter((f) => f.t < 0.32);
      if (!script.length && !flights.length && state) need = state.need.slice();
      if (!script.length && !falling && state) { cells = state.cells.slice(); floor = state.floor.slice(); }
      for (const k of Object.keys(bumps)) bumps[k] = Math.max(0, bumps[k] - dt * 5);
      swell = swell.map((s) => Math.max(0, s - dt * 4));
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 14 * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      draw();
      const moving = script.length || flights.length || flashes.length || bits.length || falls.some(Boolean) || Object.values(bumps).some(Boolean)
        || swell.some(Boolean) || (party > 0 && !reduced.matches);
      if (moving && !document.hidden) frame = requestAnimationFrame(tick); else last = 0;
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state) wake(); });

    return {
      setField, play, layout, readTheme, cellAt,
      setMarked(group, hint = false) { marked = group; hinting = hint; wake(); },
      setCursor(c) { cursor = c; wake(); },
      setSymbols(on) { showSymbols = on; wake(); },
      celebrate() { party = 4; wake(); },
    };
  };
})(window);
