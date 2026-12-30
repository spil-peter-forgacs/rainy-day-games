/* Canvas renderer: garden, path, animals and snails. One unit is one cell. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const [WATER, LETTUCE, LEAF] = ['#58b7e6', '#7cc64f', '#a9e07a'];

  /** Draws an animal at 0,0, about one cell big. Also used for the buttons. */
  function drawAnimal(ctx, kind, clock = 0, busy = 0) {
    const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const line = (points, width, color) => {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color; ctx.stroke();
    };
    if (kind === 0) {
      disc(-0.24, 0.24, 0.13, '#6fae38'); disc(0.24, 0.24, 0.13, '#6fae38');
      ctx.beginPath(); ctx.ellipse(0, 0.07, 0.33, 0.29, 0, 0, TURN); ctx.fillStyle = '#8fd14f'; ctx.fill();
      for (const s of [-1, 1]) { disc(s * 0.16, -0.2, 0.14, '#8fd14f'); disc(s * 0.16, -0.22, 0.09, '#fff'); disc(s * 0.16, -0.2, 0.05, INK); }
      if (busy > 0) disc(0, 0.08, 0.1, '#e23b3f'); else { ctx.beginPath(); ctx.arc(0, 0.02, 0.17, 0.5, Math.PI - 0.5); ctx.lineWidth = 0.045; ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.stroke(); }
    } else if (kind === 1) {
      disc(0, 0, 0.2, '#8d9aa0');
      const a = clock * 4;
      for (let i = 0; i < 3; i++) {
        const [x, y] = [Math.cos(a + (i * TURN) / 3), Math.sin(a + (i * TURN) / 3)];
        line([[0, 0], [x * 0.32, y * 0.32]], 0.09, '#5b6b72');
        disc(x * 0.34, y * 0.34, 0.08, WATER);
      }
      disc(0, 0, 0.11, '#e23b3f');
    } else if (kind === 2) {
      const n = 14;
      for (let i = 0; i < n; i++) {
        const a = (i * TURN) / n;
        const r = 0.36 + (busy > 0 ? 0.12 * busy : 0);
        line([[Math.cos(a) * 0.2, Math.sin(a) * 0.2 - 0.02], [Math.cos(a) * r, Math.sin(a) * r - 0.02]], 0.07, i % 2 ? '#5b4331' : '#775a43');
      }
      disc(0, -0.02, 0.26, '#8d6748');
      ctx.beginPath(); ctx.ellipse(0, 0.12, 0.17, 0.14, 0, 0, TURN); ctx.fillStyle = '#ecd3b4'; ctx.fill();
      disc(0, 0.2, 0.045, INK); disc(-0.08, 0.08, 0.03, INK); disc(0.08, 0.08, 0.03, INK);
    } else {
      ctx.beginPath(); ctx.ellipse(0, 0.04, 0.27, 0.31, 0, 0, TURN); ctx.fillStyle = '#94653f'; ctx.fill();
      ctx.beginPath(); ctx.ellipse(0, 0.12, 0.18, 0.21, 0, 0, TURN); ctx.fillStyle = '#f3e3c6'; ctx.fill();
      for (const [x, y] of [[-0.07, 0.06], [0.07, 0.08], [0, 0.17], [-0.08, 0.22], [0.09, 0.22]]) disc(x, y, 0.025, '#6e4a2d');
      const flap = busy > 0 ? Math.sin(clock * 40) * 0.18 : 0;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(s * (0.27 + Math.abs(flap) * 0.5), 0.06 - flap, 0.09 + Math.abs(flap) * 0.6, 0.2, s * -0.2, 0, TURN); ctx.fillStyle = '#7a5030'; ctx.fill(); }
      disc(0, -0.2, 0.17, '#94653f'); disc(-0.07, -0.23, 0.035, INK); disc(0.07, -0.23, 0.035, INK);
      ctx.beginPath(); ctx.moveTo(-0.06, -0.17); ctx.lineTo(0.06, -0.17); ctx.lineTo(0, -0.05); ctx.closePath(); ctx.fillStyle = '#f0a800'; ctx.fill();
    }
  }

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let state = null;
    let acts = []; // { kind, id, x, y, targets, t }
    let bits = [];
    let texts = [];
    let chosen = -1; // kind of animal to place
    let hover = -1;
    let picked = null; // animal
    let tip = null; // { cell, kind } from a hint
    let party = 0;
    let hurt = 0;
    let theme = {};
    let unit = 40;
    let left = 0;
    let top = 0;
    let wide = false;
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function readTheme() {
      const dark = root.matchMedia('(prefers-color-scheme: dark)').matches;
      theme = dark ? { grass: '#3f6b45', grass2: '#3a6440', soil: '#8a7452', edge: '#6f5c40' } : { grass: '#8cc07a', grass2: '#84b872', soil: '#dcc79c', edge: '#c0a878' };
      theme.accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      wake();
    }

    function setLevel(next, nextState) {
      level = next;
      state = nextState;
      acts = [];
      bits = [];
      texts = [];
      picked = null;
      tip = null;
      chosen = -1;
      hover = -1;
      party = 0;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const upright = Math.min(area.width / L.COLS, area.height / L.ROWS);
      const lying = Math.min(area.width / L.ROWS, area.height / L.COLS);
      wide = lying > upright * 1.05;
      unit = Math.min(Math.max(upright, lying), 74);
      left = area.left + (area.width - unit * (wide ? L.ROWS : L.COLS)) / 2;
      top = area.top + (area.height - unit * (wide ? L.COLS : L.ROWS)) / 2;
      wake();
    }

    /** The cell under a screen point, or -1. Lying on its side, the garden is turned a quarter to the left. */
    function cellAt(px, py) {
      const a = (px - left) / unit;
      const b = (py - top) / unit;
      const [x, y] = wide ? [Math.floor(L.COLS - b), Math.floor(a)] : [Math.floor(a), Math.floor(b)];
      return x < 0 || y < 0 || x >= L.COLS || y >= L.ROWS ? -1 : y * L.COLS + x;
    }

    function upright(x, y, work) {
      ctx.save();
      ctx.translate(x, y);
      if (wide) ctx.rotate(Math.PI / 2);
      work();
      ctx.restore();
    }

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    /* ---------- Drawing: cell c has its middle at x + .5, y + .5 ---------- */

    function drawGarden() {
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, 0, L.COLS, L.ROWS);
      ctx.fillStyle = theme.grass2;
      for (let y = 0; y < L.ROWS; y++) for (let x = y % 2; x < L.COLS; x += 2) ctx.fillRect(x, y, 1, 1);
      for (const [width, color] of [[0.86, theme.edge], [0.74, theme.soil]]) {
        ctx.beginPath();
        for (const [x, y] of level.path) ctx.lineTo(x + 0.5, y + 0.5);
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.stroke();
      }
      for (const c of level.blocked) {
        const x = (c % L.COLS) + 0.5;
        const y = Math.floor(c / L.COLS) + 0.5;
        if (c % 3) {
          for (const [dx, dy, r] of [[-0.16, 0.06, 0.2], [0.14, 0.08, 0.22], [0, -0.12, 0.22]]) disc(x + dx, y + dy, r, '#4b8f45');
          disc(x + 0.05, y - 0.12, 0.05, '#ff86bf'); disc(x - 0.16, y + 0.05, 0.05, '#ff86bf');
        } else { disc(x, y + 0.04, 0.3, '#7f8d93'); disc(x - 0.06, y - 0.04, 0.2, '#a7b3b8'); }
      }
    }

    function drawPlaces() {
      if (chosen < 0) return;
      ctx.fillStyle = 'rgba(255,255,255,.28)';
      for (let c = 0; c < L.COLS * L.ROWS; c++) {
        if (!L.canStand(level, state, c)) continue;
        ctx.beginPath();
        ctx.roundRect((c % L.COLS) + 0.12, Math.floor(c / L.COLS) + 0.12, 0.76, 0.76, 0.2);
        ctx.fill();
      }
    }

    function ring(cell, reach, color) {
      const x = (cell % L.COLS) + 0.5;
      const y = Math.floor(cell / L.COLS) + 0.5;
      disc(x, y, reach, 'rgba(255,255,255,.2)');
      ctx.lineWidth = 0.06;
      ctx.strokeStyle = color;
      ctx.setLineDash([0.16, 0.14]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawLettuces() {
      const [x, y] = level.path[level.path.length - 1];
      const shake = hurt > 0 && !reduced.matches ? Math.sin(hurt * 50) * 0.05 : 0;
      upright(x + 0.5 + shake, y + 0.5, () => {
        disc(0, 0, 0.62, theme.edge);
        disc(0, 0, 0.55, '#7a5b3c');
        const n = state.lettuces;
        const spots = [[0, 0], [0.33, 0], [-0.33, 0], [0.17, 0.3], [-0.17, 0.3], [0.17, -0.3], [-0.17, -0.3], [0.45, 0.28], [-0.45, 0.28], [0, 0.5]];
        const hop = party > 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7)) * 0.12 : 0;
        for (const [dx, dy] of spots.slice(0, n)) {
          for (let i = 0; i < 5; i++) disc(dx + Math.cos((i * TURN) / 5) * 0.1, dy + Math.sin((i * TURN) / 5) * 0.1 - hop, 0.1, LETTUCE);
          disc(dx, dy - hop, 0.09, LEAF);
        }
      });
    }

    function drawPest(p) {
      const [x, y, dx, dy] = L.spot(level, p.d);
      const { size } = L.PESTS[p.type];
      const s = 0.4 * size;
      ctx.save();
      ctx.translate(x + 0.5, y + 0.5);
      ctx.save();
      ctx.rotate(Math.atan2(dy, dx));
      const wave = reduced.matches ? 0 : Math.sin(clock * 6 + p.id) * 0.05;
      const body = p.type === 'slug' ? '#c98a5b' : '#e8a5c0';
      ctx.beginPath(); // seen from above
      ctx.ellipse(0.05 * s, 0, s * (1.05 + wave), s * 0.42, 0, 0, TURN);
      ctx.fillStyle = p.cold > 0 ? '#9fcbe6' : body;
      ctx.fill();
      ctx.strokeStyle = p.cold > 0 ? '#9fcbe6' : body;
      ctx.lineWidth = 0.05 * size;
      ctx.lineCap = 'round';
      for (const k of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 0.95, k * s * 0.15); ctx.lineTo(s * 1.4, k * s * 0.38); ctx.stroke();
        disc(s * 1.4, k * s * 0.38, 0.045 * size, INK);
      }
      if (p.type !== 'slug') {
        const shell = { snail: '#b5651d', armour: '#6d7f88', king: '#a866ee' }[p.type];
        disc(-s * 0.18, 0, s * 0.62, shell);
        ctx.beginPath();
        for (let a = 0; a < 9; a += 0.4) ctx.lineTo(-s * 0.18 + Math.cos(a) * s * 0.055 * a, Math.sin(a) * s * 0.055 * a);
        ctx.lineWidth = 0.05 * size;
        ctx.strokeStyle = 'rgba(255,255,255,.65)';
        ctx.stroke();
      }
      ctx.restore();
      if (wide) ctx.rotate(Math.PI / 2);
      if (p.type === 'king') { // a crown
        ctx.beginPath();
        for (const [a, b] of [[-0.22, -0.2], [-0.27, -0.5], [-0.1, -0.35], [0, -0.55], [0.1, -0.35], [0.27, -0.5], [0.22, -0.2]]) ctx.lineTo(a, b);
        ctx.closePath();
        ctx.fillStyle = '#ffd034';
        ctx.fill();
      }
      if (p.hp < p.full) {
        const w = 0.6 * Math.min(1.3, size);
        ctx.fillStyle = 'rgba(0,0,0,.35)';
        ctx.fillRect(-w / 2, -0.44 * size, w, 0.09);
        ctx.fillStyle = p.hp > p.full * 0.4 ? '#8fd14f' : '#ff6b6b';
        ctx.fillRect(-w / 2, -0.44 * size, (w * Math.max(0, p.hp)) / p.full, 0.09);
      }
      ctx.restore();
    }

    function drawActs() {
      for (const act of acts) {
        const x = act.x + 0.5;
        const y = act.y + 0.5;
        if (act.kind === 0) { // tongue
          const k = Math.sin(Math.min(1, act.t / 0.22) * Math.PI);
          const [u, v] = act.targets[0];
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + (u - act.x) * k, y + (v - act.y) * k);
          ctx.lineWidth = 0.1;
          ctx.lineCap = 'round';
          ctx.strokeStyle = '#e2566a';
          ctx.stroke();
          disc(x + (u - act.x) * k, y + (v - act.y) * k, 0.09, '#e2566a');
        } else if (act.kind < 3) { // rings of water or prickles
          const k = act.t / 0.4;
          ctx.globalAlpha = Math.max(0, 1 - k) * 0.7;
          ctx.beginPath();
          ctx.arc(x, y, 0.3 + (act.reach - 0.3) * Math.min(1, k), 0, TURN);
          ctx.lineWidth = act.kind === 1 ? 0.14 : 0.2;
          ctx.strokeStyle = act.kind === 1 ? WATER : '#775a43';
          ctx.setLineDash(act.kind === 1 ? [] : [0.05, 0.25]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
      }
    }

    function drawAnimals() {
      for (const a of state.animals) {
        const x = (a.cell % L.COLS) + 0.5;
        const y = Math.floor(a.cell / L.COLS) + 0.5;
        const act = acts.find((e) => e.id === a.id);
        let [ox, oy] = [0, 0];
        if (act && a.kind === 3) { // the thrush flies there and back
          const k = Math.sin(Math.min(1, act.t / 0.45) * Math.PI);
          [ox, oy] = [(act.targets[0][0] - act.x) * k, (act.targets[0][1] - act.y) * k];
          disc(x, y, 0.33, '#8a6a44'); // its nest
          disc(x, y, 0.22, '#6b5034');
        } else disc(x, y + 0.02, 0.4, 'rgba(0,0,0,.13)');
        upright(x + ox, y + oy, () => {
          const s = 0.96 + a.rank * 0.12;
          ctx.scale(s, s);
          drawAnimal(ctx, a.kind, clock, act ? Math.max(0, 1 - act.t * 3) : 0);
        });
        upright(x, y, () => {
          for (let i = 0; i < a.rank; i++) {
            ctx.beginPath();
            for (let k = 0; k < 10; k++) {
              const r = k % 2 ? 0.05 : 0.11;
              ctx.lineTo((i - (a.rank - 1) / 2) * 0.24 + Math.sin((k * TURN) / 10) * r, 0.41 - Math.cos((k * TURN) / 10) * r);
            }
            ctx.closePath();
            ctx.fillStyle = '#ffd034';
            ctx.fill();
            ctx.lineWidth = 0.025;
            ctx.strokeStyle = INK;
            ctx.stroke();
          }
        });
      }
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      if (wide) { ctx.translate(0, L.COLS); ctx.rotate(-Math.PI / 2); }
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, L.COLS, L.ROWS, 0.35);
      ctx.clip();
      drawGarden();
      drawPlaces();
      if (picked) ring(picked.cell, L.ANIMALS[picked.kind].reach[picked.rank], '#fff');
      if (tip) ring(tip.cell, L.ANIMALS[tip.kind].reach[tip.rank || 0], theme.accent);
      if (chosen >= 0 && hover >= 0 && L.canStand(level, state, hover)) ring(hover, L.ANIMALS[chosen].reach[0], '#fff');
      drawLettuces();
      for (const p of state.pests) drawPest(p);
      drawActs();
      drawAnimals();
      const preview = tip && !tip.rank ? tip : chosen >= 0 && hover >= 0 && L.canStand(level, state, hover) ? { cell: hover, kind: chosen } : null;
      if (preview && !state.animals.some((a) => a.cell === preview.cell)) {
        ctx.globalAlpha = 0.65;
        upright((preview.cell % L.COLS) + 0.5, Math.floor(preview.cell / L.COLS) + 0.5, () => drawAnimal(ctx, preview.kind));
        ctx.globalAlpha = 1;
      }
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 4);
        disc(p.x, p.y, p.r, p.fill);
      }
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 2.5);
        upright(t.x, t.y, () => {
          ctx.font = `800 ${t.size}px "Bricolage Grotesque", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 0.12;
          ctx.strokeStyle = INK;
          ctx.strokeText(t.words, 0, -(1 - t.life) * 0.6);
          ctx.fillStyle = '#fff';
          ctx.fillText(t.words, 0, -(1 - t.life) * 0.6);
        });
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function show(event) {
      if (event.type === 'act') {
        const a = state.animals.find((e) => e.id === event.id);
        acts = acts.filter((e) => e.id !== event.id).concat({ ...event, t: 0, reach: a ? L.ANIMALS[a.kind].reach[a.rank] : 1 });
      } else if (event.type === 'gone') {
        texts.push({ words: `+${event.coins}`, x: event.x + 0.5, y: event.y + 0.3, life: 1, size: 0.36 });
        for (let i = 0; i < (reduced.matches ? 2 : 8); i++) {
          const a = Math.random() * TURN;
          bits.push({ x: event.x + 0.5, y: event.y + 0.5, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2, r: 0.04 + Math.random() * 0.06, fill: '#e8a5c0', life: 0.3 + Math.random() * 0.25 });
        }
      } else if (event.type === 'eaten') hurt = 0.5;
      else if (event.type === 'wave') texts.push({ words: `Wave done, +${event.bonus}`, x: L.COLS / 2, y: L.ROWS / 2, life: 1.6, size: 0.6 });
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      party = Math.max(0, party - dt);
      hurt = Math.max(0, hurt - dt);
      for (const a of acts) a.t += dt;
      acts = acts.filter((a) => a.t < 0.46);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      for (const t of texts) t.life -= dt;
      texts = texts.filter((t) => t.life > 0);
      draw();
      if (moving || acts.length || bits.length || texts.length || hurt || (party > 0 && !reduced.matches)) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    /** Picture of an animal for a button. */
    function portrait(kind) {
      const small = document.createElement('canvas');
      small.width = 132;
      small.height = 132;
      small.style.width = '44px';
      small.style.height = '44px';
      const pen = small.getContext('2d');
      pen.translate(66, 68);
      pen.scale(132, 132);
      drawAnimal(pen, kind, 0.3);
      return small;
    }

    return {
      setLevel, layout, readTheme, cellAt, show, wake, portrait,
      choose(kind) { chosen = kind; hover = -1; wake(); },
      setHover(cell) { hover = cell; wake(); },
      pick(animal) { picked = animal; wake(); },
      setTip(value) { tip = value; wake(); },
      celebrate() { party = 3; wake(); },
    };
  };
})(window);
