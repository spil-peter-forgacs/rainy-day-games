/*
 * Canvas renderer: drops, boxes, ice, nuts and moss, the goals above them and the helpers below.
 * One unit is one cell. What a move does is shown step by step from what collect() and help() tell.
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
  const DROP = 'M0 -.46C.07 -.3 .37 -.08 .37 .13A.37 .33 0 0 1 -.37 .13C-.37 -.08 -.07 -.3 0 -.46z';
  const GOALS = 1.25; // room for the goals
  const HELP = 1.65; // room for the helpers
  const PULL = 62; // rows per second, per second
  const FLY = 0.42; // seconds from a cell to its goal
  const EMPTY = -2; // a cell whose drop has just gone

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    const drop = new Path2D(DROP);
    let state = null;
    let list = []; // goals: a colour, or 'box', 'ice', 'nut', 'moss'
    let cells = []; // as shown now
    let need = [];
    let charge = [];
    let script = []; // what is still to be shown: { t, events, cells, from, long }
    let falls = []; // per cell: { from, row, time, t } or null
    let swell = []; // per cell: 1 to 0 after it changed
    let flights = [];
    let bits = [];
    let flashes = [];
    let bumps = {};
    let chain = [];
    let hinting = false;
    let picked = -1; // the helper a hint points at
    let cursor = -1;
    let party = 0;
    let hops = []; // helpers doing their trick
    let unit = 40;
    let left = 0;
    let top = 0;
    let side = false; // goals and helpers stand beside the field instead of above and below it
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
      list = [0, 1, 2, 3, 4].filter((c) => all.colors[c] > 0).concat(['box', 'ice', 'nut', 'moss'].filter((k) => all[k]));
      script = [];
      falls = new Array(L.N).fill(null);
      swell = new Array(L.N).fill(0);
      flights = [];
      bits = [];
      flashes = [];
      bumps = {};
      chain = [];
      party = 0;
      cursor = -1;
      picked = -1;
      hops = next.help.map(() => 0);
      arrive();
    }

    /** Everything has landed: show things just as they are. */
    function arrive() {
      cells = state.cells.slice();
      need = state.need.slice();
      charge = state.help.map((h) => h.n);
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
      const gap = Math.min(1.6, (side ? 8 : 7) / list.length);
      return side ? [0.62, L.ROWS / 2 + k * gap] : [L.COLS / 2 + k * gap, 0.52];
    }

    function helperPlace(i) {
      const n = state.help.length;
      const k = i - (n - 1) / 2;
      return side ? [GOALS + 0.35 + L.COLS + 1.1, L.ROWS / 2 + k * 2.2] : [L.COLS / 2 + k * 2.1, GOALS + L.ROWS + 0.92];
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const [w1, h1] = [L.COLS, L.ROWS + GOALS + HELP];
      const [w2, h2] = [L.COLS + GOALS + 0.35 + 2, L.ROWS];
      const above = Math.min(area.width / w1, area.height / h1);
      const beside = Math.min(area.width / w2, area.height / h2);
      side = beside > above;
      unit = Math.min(Math.max(above, beside), 70);
      left = area.left + (area.width - unit * (side ? w2 : w1)) / 2;
      top = area.top + (area.height - unit * (side ? h2 : h1)) / 2;
      wake();
    }

    const toUnits = (px, py) => [(px - left) / unit, (py - top) / unit];

    /** The cell under a screen point, or -1. Only near its middle, so diagonal moves are easy. */
    function cellAt(px, py, reach = 0.44) {
      const [ox, oy] = offset();
      let [x, y] = toUnits(px, py);
      x -= ox;
      y -= oy;
      const [u, v] = [Math.floor(x), Math.floor(y)];
      if (u < 0 || v < 0 || u >= L.COLS || v >= L.ROWS || Math.hypot(x - u - 0.5, y - v - 0.5) > reach) return -1;
      return v * L.COLS + u;
    }

    function helperAt(px, py) {
      const [x, y] = toUnits(px, py);
      return state.help.findIndex((_, i) => { const [u, v] = helperPlace(i); return Math.hypot(x - u, y - v) < 0.95; });
    }

    /* ---------- Showing a move ---------- */

    /** Shows what a move did. Returns the seconds until everything has landed. */
    function play(result, helper = -1) {
      state = result.state;
      chain = [];
      cursor = -1;
      picked = -1;
      if (reduced.matches) { arrive(); return 0; }
      script = [];
      let start = 0;
      if (helper >= 0) {
        hops[helper] = 1;
        charge[helper] = 0;
        const [x, y] = helperPlace(helper);
        const color = HEX[result.kind];
        result.touched.forEach((c, i) => flights.push({ x, y, to: middle(c), color, shot: result.kind, t: -0.02 * i - 0.12, bend: result.kind === 0 ? 0 : 0.7 }));
        start = 0.42;
      }
      if (result.changed) {
        script.push({ t: -start, events: result.touched.map((cell, i) => ({ at: i * 0.02, cell, to: state.cells[cell], type: 'change' })), long: 0.3 });
        start = 0;
      }
      for (const step of result.steps) {
        const events = [];
        for (const g of step.gone) events.push({ ...g, type: 'gone' });
        for (const h of step.hits) events.push({ ...h, type: 'hit' });
        for (const f of step.fires) events.push({ ...f, type: 'fire' });
        if (step.gift) events.push({ at: 0.16, cell: step.gift.cell, to: step.gift.drop, type: 'change' });
        events.sort((a, b) => a.at - b.at);
        const lastOne = events.length ? events[events.length - 1].at : 0;
        script.push({ t: -start, events, long: lastOne + 0.09, cells: step.cells, from: step.from });
        start = 0;
      }
      if (result.grown >= 0) script.push({ t: 0, events: [{ at: 0, cell: result.grown, to: L.MOSS, type: 'change' }], long: 0.2 });
      if (result.blown) script.push({ t: -0.1, events: [], long: 0, cells: state.cells, from: 'wind' });
      wake();
      return script.reduce((sum, s) => {
        const drops = Array.isArray(s.from) ? Math.max(...s.from.map((f, c) => (f === undefined ? 0 : Math.floor(c / L.COLS) - f))) : s.from ? L.ROWS + 1 : 0;
        return sum + Math.max(0, -s.t) + s.long + (drops ? Math.sqrt((2 * drops) / PULL) + 0.1 : 0);
      }, 0.05);
    }

    function happen(e) {
      const [x, y] = middle(e.cell);
      if (e.type === 'change') { cells[e.cell] = e.to; swell[e.cell] = 1; splash(x, y, e.to === L.MOSS ? '#6fae4a' : HEX[L.colorOf(e.to)], 5); return; }
      if (e.type === 'fire') { flashes.push({ x, y, power: e.power, color: HEX[e.color], t: 0 }); return; }
      if (e.type === 'hit') {
        cells[e.cell] = L.boxOf(e.drop) ? e.drop - 1 : e.drop - 25;
        swell[e.cell] = 0.7;
        splash(x, y, L.boxOf(e.drop) ? '#b98a52' : '#d8f3ff', 7);
        if (L.iceOf(e.drop) === 1) fly(x, y, 'ice', 'ice');
        return;
      }
      if (cells[e.cell] === e.drop) cells[e.cell] = EMPTY;
      const color = L.colorOf(e.drop);
      if (color >= 0) {
        if (list.includes(color)) fly(x, y, color, color); else splash(x, y, HEX[color], 6);
        const i = state.help.findIndex((h) => h.kind === color);
        if (i >= 0 && charge[i] < state.help[i].n) flights.push({ x, y, to: helperPlace(i), color: HEX[color], helper: i, t: -0.05, bend: 0.8 });
      } else {
        const kind = e.drop === L.NUT ? 'nut' : e.drop === L.MOSS ? 'moss' : 'box';
        splash(x, y, { nut: '#c98b45', moss: '#6fae4a', box: '#b98a52' }[kind], 9);
        fly(x, y, kind, kind);
      }
    }

    function fly(x, y, kind, goal) {
      flights.push({ x, y, to: goalAt(goal), kind, goal, t: 0, bend: (Math.random() - 0.5) * 2 });
    }

    /** The drops of a step fall to their places. */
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

    function drawNut() {
      oval(0, 0.1, 0.25, 0.32, '#c98b45');
      oval(-0.09, 0.1, 0.05, 0.13, 'rgba(255,255,255,.5)', 0.2);
      shape('#c98b45', [-0.07, 0.36], [0.07, 0.36], [0, 0.46]);
      ctx.beginPath();
      ctx.arc(0, -0.05, 0.31, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = '#7b5330';
      ctx.fill();
      box(-0.33, -0.1, 0.66, 0.1, 0.05, '#7b5330');
      line(0.08, '#7b5330', [0, -0.33], [0.05, -0.44]);
    }

    function drawMoss(seed) {
      const puff = reduced.matches ? 0 : Math.sin(clock * 2 + seed) * 0.015;
      for (let i = 0; i < 9; i++) disc(Math.cos((i * TURN) / 9) * 0.27, Math.sin((i * TURN) / 9) * 0.25 + 0.03, 0.17 + puff, i % 2 ? '#4d8a37' : '#5a9a40');
      disc(0, 0.02, 0.32 + puff, '#6fae4a');
      for (const [x, y] of [[-0.2, -0.14], [0.05, -0.23], [0.22, 0.17], [-0.16, 0.24]]) disc(x, y, 0.04, '#94cc6b');
      for (const x of [-0.12, 0.12]) { disc(x, -0.02, 0.09, '#fff'); disc(x + 0.02, 0, 0.045, INK); }
      line(0.04, INK, [-0.07, 0.15], [0, 0.12], [0.07, 0.15]);
    }

    function drawPower(power) {
      ctx.fillStyle = '#fff';
      if (power === L.BOMB) {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) { const r = i % 2 ? 0.11 : 0.23; ctx.lineTo(Math.cos((i * TURN) / 16) * r, 0.11 + Math.sin((i * TURN) / 16) * r); }
        ctx.fill();
      } else if (power === L.SUN) {
        const turn = reduced.matches ? 0 : clock * 0.8;
        for (let i = 0; i < 8; i++) {
          const a = turn + (i * TURN) / 8;
          line(0.05, '#fff', [Math.cos(a) * 0.17, 0.11 + Math.sin(a) * 0.17], [Math.cos(a) * 0.25, 0.11 + Math.sin(a) * 0.25]);
        }
        disc(0, 0.11, 0.115, '#fff');
      } else {
        ctx.save();
        ctx.translate(0, 0.11);
        if (power === L.COLUMN) ctx.rotate(Math.PI / 2);
        shape('#fff', [-0.29, 0], [-0.13, -0.15], [-0.13, 0.15]);
        shape('#fff', [0.29, 0], [0.13, -0.15], [0.13, 0.15]);
        ctx.fillRect(-0.15, -0.05, 0.3, 0.1);
        ctx.restore();
      }
    }

    function drawDrop(d) {
      const color = L.colorOf(d);
      const power = L.powerOf(d);
      const ice = L.iceOf(d);
      ctx.save();
      if (ice) ctx.scale(0.86, 0.86);
      if (power) { ctx.fillStyle = theme.ink; ctx.save(); ctx.translate(0, -0.005); ctx.scale(1.13, 1.12); ctx.fill(drop); ctx.restore(); }
      ctx.fillStyle = HEX[color];
      ctx.fill(drop);
      if (!power) oval(-0.19, 0.03, 0.055, 0.12, 'rgba(255,255,255,.6)', 0.45);
      // With symbols on, a power takes turns with the symbol.
      if (power && !(showSymbols && clock % 2.4 > 1.2)) drawPower(power);
      else if (showSymbols) {
        ctx.save();
        ctx.translate(0.02, 0.11);
        ctx.scale(0.17, 0.17);
        ctx.fillStyle = color === 2 || color === 4 ? 'rgba(255,255,255,.88)' : 'rgba(8,24,30,.72)';
        ctx.fill(symbols[color]);
        ctx.restore();
      }
      ctx.restore();
      if (!ice) return;
      box(-0.45, -0.45, 0.9, 0.9, 0.16, ice > 1 ? 'rgba(150,205,235,.62)' : 'rgba(190,230,250,.5)');
      ctx.lineWidth = ice > 1 ? 0.1 : 0.06;
      ctx.strokeStyle = ice > 1 ? '#6fb2d6' : '#9fd3ec';
      ctx.beginPath();
      ctx.roundRect(-0.41, -0.41, 0.82, 0.82, 0.14);
      ctx.stroke();
      line(0.06, 'rgba(255,255,255,.95)', [-0.28, -0.12], [-0.28, -0.28], [-0.1, -0.28]);
      if (ice > 1) line(0.05, 'rgba(255,255,255,.9)', [0.27, 0.08], [0.27, 0.27], [0.08, 0.27]);
      else line(0.035, '#fff', [0.36, 0.05], [0.2, 0.12], [0.24, 0.24], [0.1, 0.36]);
    }

    function drawThing(d, seed = 0) {
      if (d === EMPTY || d === L.NONE) return;
      if (L.boxOf(d)) drawBox(L.boxOf(d));
      else if (d === L.NUT) drawNut();
      else if (d === L.MOSS) drawMoss(seed);
      else drawDrop(d);
    }

    /* ---------- Drawing: the helpers ---------- */

    function eyes(x, y, r, open, color = INK) {
      for (const s of [-1, 1]) {
        if (open) { disc(s * x, y, r, '#fff'); disc(s * x + r * 0.15, y, r * 0.55, color); } else {
          ctx.beginPath();
          ctx.arc(s * x, y - r * 0.2, r * 0.8, 0.25, Math.PI - 0.25);
          ctx.lineWidth = 0.045;
          ctx.lineCap = 'round';
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
    }
    function smile(y, w, color = INK) {
      ctx.beginPath();
      ctx.arc(0, y - w * 0.7, w, 0.6, Math.PI - 0.6);
      ctx.lineWidth = 0.045;
      ctx.lineCap = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    const FACES = [
      function hedgehog(open) {
        ctx.beginPath();
        for (let i = 0; i <= 26; i++) {
          const a = Math.PI * 0.92 + (i / 26) * Math.PI * 1.16;
          const r = i % 2 ? 0.42 : 0.6;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r + 0.08);
        }
        ctx.closePath();
        ctx.fillStyle = '#6b4630';
        ctx.fill();
        oval(0, 0.16, 0.37, 0.32, '#f0c99b');
        for (const s of [-1, 1]) disc(s * 0.32, -0.08, 0.09, '#d9a878');
        eyes(0.15, 0.08, 0.1, open);
        disc(0, 0.24, 0.065, INK);
        smile(0.36, 0.1);
      },
      function butterfly(open) {
        const flap = open && !reduced.matches ? 0.75 + 0.25 * Math.sin(clock * 9) : 0.8;
        for (const s of [-1, 1]) {
          ctx.save();
          ctx.scale(s * flap, 1);
          oval(0.36, -0.15, 0.3, 0.27, '#ff86bf', -0.5);
          oval(0.28, 0.25, 0.22, 0.2, '#8a3fd6', 0.5);
          disc(0.42, -0.18, 0.1, '#fff');
          disc(0.3, 0.27, 0.07, '#fff');
          ctx.restore();
          line(0.04, INK, [s * 0.05, -0.3], [s * 0.16, -0.52]);
          disc(s * 0.16, -0.52, 0.045, INK);
        }
        oval(0, 0.16, 0.12, 0.35, '#4a3a6b');
        disc(0, -0.17, 0.19, '#4a3a6b');
        eyes(0.08, -0.18, 0.07, open, open ? INK : '#fff');
      },
      function duck(open) {
        oval(0, 0.42, 0.42, 0.24, '#ffc021');
        disc(0, -0.03, 0.4, '#ffd034');
        line(0.07, '#ffd034', [-0.04, -0.4], [0.05, -0.53], [0.12, -0.46]);
        eyes(0.17, -0.1, 0.1, open);
        oval(0, 0.13, 0.19, 0.1, '#f07f23');
        line(0.03, '#b55a10', [-0.15, 0.13], [0.15, 0.13]);
      },
      function frog(open) {
        for (const s of [-1, 1]) disc(s * 0.27, -0.24, 0.18, '#5aa83a');
        oval(0, 0.1, 0.5, 0.38, '#5aa83a');
        oval(0, 0.24, 0.36, 0.2, '#b4e08b');
        eyes(0.27, -0.25, 0.12, open);
        ctx.beginPath();
        ctx.arc(0, -0.12, 0.36, 0.7, Math.PI - 0.7);
        ctx.lineWidth = 0.05;
        ctx.strokeStyle = INK;
        ctx.stroke();
        for (const s of [-1, 1]) disc(s * 0.37, 0.1, 0.06, '#ff9db0');
      },
      function mole(open) {
        disc(0, 0.02, 0.46, '#7d6880');
        oval(0, 0.2, 0.3, 0.24, '#c9b3c4');
        eyes(0.17, -0.1, 0.09, open);
        oval(0, 0.1, 0.12, 0.09, '#ff86a8');
        box(-0.07, 0.27, 0.14, 0.1, 0.03, '#fff');
        for (const s of [-1, 1]) oval(s * 0.38, 0.4, 0.13, 0.1, '#f0a9a0', s * 0.4);
      },
    ];

    function drawHelper(i) {
      const { kind } = state.help[i];
      const [x, y] = helperPlace(i);
      const ready = charge[i] >= L.FULL;
      const still = reduced.matches;
      const jump = still ? 0 : hops[i] > 0 ? Math.sin(hops[i] * Math.PI) * 0.5 : ready ? Math.abs(Math.sin(clock * 3.4 + i)) * 0.09 : party > 0 ? Math.abs(Math.sin(clock * 7 + i)) * 0.16 : 0;
      ctx.save();
      ctx.translate(x, y);
      if (ready && !still) { // rays, so it can't be missed
        ctx.save();
        ctx.rotate(clock * 0.5);
        for (let k = 0; k < 10; k++) { ctx.rotate(TURN / 10); shape(HEX[kind], [0.72, -0.12], [0.93, 0], [0.72, 0.12]); }
        ctx.restore();
      }
      disc(0, 0, 0.75, picked === i ? theme.accent : ready ? HEX[kind] : theme.line);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, 0.68, 0, TURN);
      ctx.fillStyle = theme.panel;
      ctx.fill();
      ctx.clip();
      const level = 0.68 - 1.36 * Math.min(1, charge[i] / L.FULL);
      ctx.beginPath();
      ctx.moveTo(-0.7, 0.7);
      for (let k = 0; k <= 10; k++) ctx.lineTo(-0.7 + 0.14 * k, level + (still || !charge[i] ? 0 : Math.sin(clock * 3 + k * 0.8) * (0.01 + (bumps[`h${i}`] || 0) * 0.05)));
      ctx.lineTo(0.7, 0.7);
      ctx.fillStyle = HEX[kind];
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(0, 0.02 - jump);
      const size = 0.92 + (bumps[`h${i}`] || 0) * 0.08;
      ctx.scale(size, size);
      FACES[kind](ready || party > 0 || hops[i] > 0);
      ctx.restore();
      if (!ready) { // whose drops it wants
        ctx.translate(0.52, 0.52);
        disc(0, 0, 0.27, theme.bg);
        ctx.scale(0.46, 0.46);
        drawDrop(kind);
      }
      ctx.restore();
    }

    /* ---------- Drawing: goals and the field ---------- */

    function countOf(kind) {
      if (typeof kind === 'number') return need[kind];
      const flying = flights.filter((f) => f.goal === kind).length;
      const now = L.goals({ cells: cells.map((d) => (d === EMPTY ? L.NONE : d)), need });
      return now[kind] + flying;
    }

    const PICTURES = { box: L.BOX + 1, ice: 25 + 2, nut: L.NUT, moss: L.MOSS };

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
      drawThing(typeof kind === 'number' ? kind : PICTURES[kind]);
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
      if (chain.length) line(0.3, hinting ? theme.accent : theme.ink, ...chain.map(middle));
      const color = chain.length && !hinting ? L.loose(cells[chain[0]]) : -1;
      const gift = chain.length ? L.giftOf(chain) : 0;
      cells.forEach((d, c) => {
        const [cx, cy] = middle(c);
        const f = falls[c];
        let dy = 0;
        let squash = 0;
        if (f) {
          const t = Math.max(0, f.t);
          if (t < f.time) dy = f.from - f.row + 0.5 * PULL * t * t;
          else squash = Math.sin(((t - f.time) / 0.16) * Math.PI) * 0.12;
        }
        const at = chain.indexOf(c);
        const wave = party > 0 && !reduced.matches ? Math.max(0, Math.sin(clock * 6 - (c % L.COLS) * 0.7)) * 0.12 : 0;
        const size = (at >= 0 ? 0.86 : 1) * (1 + Math.sin(swell[c] * Math.PI) * 0.22);
        ctx.globalAlpha = color >= 0 && L.loose(d) !== color ? 0.35 : 1;
        ctx.save();
        ctx.translate(cx, cy + dy - wave + squash * 0.35);
        ctx.scale((1 + squash) * size, (1 - squash) * size);
        drawThing(d, c);
        ctx.restore();
        if (gift && at >= 0 && at === chain.length - 1) { // here a present will stay
          disc(cx, cy, 0.5, INK);
          ctx.save();
          ctx.translate(cx, cy - 0.17);
          ctx.scale(1.5, 1.5);
          drawPower(gift);
          ctx.restore();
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
      for (const f of flashes) drawFlash(f, ox, oy);
      ctx.restore();
    }

    function drawFlash({ x, y, power, color, t }, ox, oy) {
      const k = Math.min(1, t / 0.32);
      ctx.save();
      ctx.globalAlpha = 1 - k * k;
      if (power === L.BOMB) {
        ctx.beginPath();
        ctx.arc(x, y, 0.4 + 1.9 * k, 0, TURN);
        ctx.lineWidth = 0.5 * (1 - k) + 0.05;
        ctx.strokeStyle = color;
        ctx.stroke();
        disc(x, y, 1.2 * (1 - k), '#fff');
      } else if (power === L.SUN) {
        for (let i = 0; i < 12; i++) {
          const a = (i * TURN) / 12 + t;
          line(0.12, i % 2 ? '#fff' : color, [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4], [x + Math.cos(a) * (0.5 + 7 * k), y + Math.sin(a) * (0.5 + 7 * k)]);
        }
      } else {
        const flat = power === L.ROW;
        const reach = 7.5 * k;
        const [a, b] = flat ? [[Math.max(ox, x - reach), y], [Math.min(ox + L.COLS, x + reach), y]] : [[x, Math.max(oy, y - reach)], [x, Math.min(oy + L.ROWS, y + reach)]];
        line(0.62 * (1 - k) + 0.08, color, a, b);
        line(0.3 * (1 - k) + 0.05, '#fff', a, b);
      }
      ctx.restore();
    }

    function drawFlight(f) {
      const t = Math.max(0, f.t / FLY);
      const e = t * t * (3 - 2 * t);
      const [gx, gy] = f.to;
      const [x, y] = [f.x + (gx - f.x) * e + Math.sin(t * Math.PI) * f.bend * 0.6, f.y + (gy - f.y) * e];
      if (f.shot === 0 && f.t >= 0) { // a spine
        const a = Math.atan2(gy - f.y, gx - f.x);
        line(0.09, '#6b4630', [x - Math.cos(a) * 0.3, y - Math.sin(a) * 0.3], [x, y]);
        return;
      }
      if (f.kind === undefined) { disc(x, y, 0.13, f.color); return; }
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1 - e * 0.45, 1 - e * 0.45);
      drawThing(typeof f.kind === 'number' ? f.kind : PICTURES[f.kind]);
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
      state.help.forEach((_, i) => drawHelper(i));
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
        if (f.helper !== undefined) { charge[f.helper] = Math.min(state.help[f.helper].n, charge[f.helper] + 1); bumps[`h${f.helper}`] = 1; }
        if (f.color) splash(f.to[0], f.to[1], f.color, 2);
      }
      flights = flights.filter((f) => f.t < FLY);
      flashes.forEach((f) => { f.t += dt; });
      flashes = flashes.filter((f) => f.t < 0.32);
      if (!script.length && !flights.length && state) { need = state.need.slice(); charge = state.help.map((h) => h.n); }
      if (!script.length && !falling && state) cells = state.cells.slice();
      for (const k of Object.keys(bumps)) bumps[k] = Math.max(0, bumps[k] - dt * 5);
      swell = swell.map((s) => Math.max(0, s - dt * 4));
      hops = hops.map((h) => Math.max(0, h - dt * 1.8));
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 14 * dt;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      draw();
      const waiting = charge.some((n) => n >= L.FULL) || (showSymbols && cells.some((d) => L.powerOf(d) > 0));
      const moving = script.length || flights.length || flashes.length || bits.length || falls.some(Boolean) || Object.values(bumps).some(Boolean)
        || swell.some(Boolean) || hops.some(Boolean) || ((party > 0 || waiting) && !reduced.matches);
      if (moving && !document.hidden) frame = requestAnimationFrame(tick); else last = 0;
    }
    document.addEventListener('visibilitychange', () => { if (!document.hidden && state) wake(); });

    return {
      setField, play, layout, readTheme, cellAt, helperAt,
      setChain(list2, hint = false) { chain = list2; hinting = hint; wake(); },
      setPicked(i) { picked = i; wake(); },
      setCursor(c) { cursor = c; wake(); },
      setSymbols(on) { showSymbols = on; wake(); },
      celebrate() { party = 4; wake(); },
    };
  };
})(window);
