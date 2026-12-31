/* Draws the land, the loops, platforms and trains on a canvas. One unit is one cell; lying down, the land is turned. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  // Places have colours and marks; trains have their own quiet colours, so nobody mixes them up.
  const PLACES = [['red', '#e23b3f'], ['yellow', '#ffd034'], ['blue', '#3f77e8'], ['purple', '#8a3fd6'], ['orange', '#ff8a1f'], ['aqua', '#25c4b2'], ['pink', '#ff86bf']].map(([name, hex]) => ({ name, hex }));
  const MARKS = ['M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z', 'M0 -.85L.9 .7H-.9z', 'M-.7 -.7h1.4v1.4h-1.4z', 'M0 -.95L.75 0L0 .95L-.75 0z', 'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z', 'M0 -.95L.26 -.3L.95 -.28L.4 .15L.6 .82L0 .42L-.6 .82L-.4 .15L-.95 -.28L-.26 -.3z', 'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z'];
  const TRAINS = [{ name: 'dark', hex: '#34495a', bed: '#aebcc4', text: '#fff' }, { name: 'white', hex: '#fbf5e6', bed: '#f1e6c8', text: INK }, { name: 'brown', hex: '#a5602f', bed: '#d9b48f', text: '#fff' }];
  const LOOKS = { p: ['mouse', 'frog', 'duck', 'hedgehog', 'cat', 'owl'], g: ['apple', 'pumpkin', 'present', 'carrot', 'can', 'ball'] };

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    const marks = MARKS.map((d) => new Path2D(d));
    let land = null;
    let state = null;
    let trees = [];
    let box = { unit: 40, left: 0, top: 0, wide: false, dpr: 1 };
    let fliers = []; // on their way between platform and train
    let bits = [];
    let chosen = -1; // train the keyboard is at
    let party = 0;
    let clock = 0;
    let [last, frame] = [0, 0];

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }

    function setLand(next, nextState) {
      land = next;
      state = nextState;
      fliers = [];
      bits = [];
      party = 0;
      const taken = new Set(land.loops.flat().map((p) => p.cell).concat(land.stations.map((e) => e.cell), land.shed ? [land.shed.cell] : []));
      const random = S.rng(land.level * 71 + 5);
      trees = [];
      for (let c = 0; c < L.COLS * L.ROWS; c++) if (!taken.has(c) && random() < 0.62) trees.push({ x: (c % L.COLS) + 0.5, y: Math.floor(c / L.COLS) + 0.55, kind: random() < 0.16 ? 'pond' : random() < 0.5 ? 'round' : random() < 0.6 ? 'fir' : 'bush', s: 0.85 + random() * 0.3 });
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(area.width * dpr);
      canvas.height = Math.round(area.height * dpr);
      const [w, h] = [L.COLS + 0.1, L.ROWS + 0.1];
      const [up, side] = [Math.min(area.width / w, area.height / h), Math.min(area.width / h, area.height / w)];
      const wide = side > up * 1.05;
      const unit = Math.min(Math.max(up, side), 84);
      box = { unit, dpr, wide, left: (area.width - unit * (wide ? L.ROWS : L.COLS)) / 2, top: (area.height - unit * (wide ? L.COLS : L.ROWS)) / 2 };
      wake();
    }
    function toLand(px, py) { const [x, y] = [(px - box.left) / box.unit, (py - box.top) / box.unit]; return box.wide ? [L.COLS - y, x] : [x, y]; }

    /** Draws something that has to stand upright, also when the land lies on its side. */
    function upright(x, y, work) { ctx.save(); ctx.translate(x, y); if (box.wide) ctx.rotate(Math.PI / 2); work(); ctx.restore(); }

    /** Point and direction on a loop, d cells from its start. */
    function onLoop(l, d) {
      const loop = land.loops[l];
      const n = loop.length;
      const v = ((d % n) + n) % n;
      const i = Math.min(n - 1, Math.floor(v));
      const { cell, a, b } = loop[i];
      const t = v - i;
      const [x, y] = [(cell % L.COLS) + 0.5, Math.floor(cell / L.COLS) + 0.5];
      const [ax, ay, bx, by] = [L.DX[a] / 2, L.DY[a] / 2, L.DX[b] / 2, L.DY[b] / 2];
      if ((a + b) % 2 === 0) return [x + ax + (bx - ax) * t, y + ay + (by - ay) * t, Math.atan2(by - ay, bx - ax)];
      const k = (t * Math.PI) / 2;
      const [cx, cy] = [ax + bx, ay + by];
      return [x + cx - bx * Math.cos(k) - ax * Math.sin(k), y + cy - by * Math.cos(k) - ay * Math.sin(k), Math.atan2(by * Math.sin(k) - ay * Math.cos(k), bx * Math.sin(k) - ax * Math.cos(k))];
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); }
    function slab(x, y, w, h, r, fill, line) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (line) { ctx.strokeStyle = line; ctx.stroke(); } }
    function sign(place, size, x = 0, y = 0) { ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.fillStyle = [1, 5, 6].includes(place) ? 'rgba(18,50,59,.8)' : '#fff'; ctx.fill(marks[place]); ctx.restore(); }

    /** One passenger or piece of goods on a disc in the colour of where it wants to go. */
    function token(id, r) {
      const item = land.items[id];
      disc(0, 0, r * 1.06, '#fff');
      disc(0, 0, r, PLACES[item.to].hex);
      S.draw(ctx, LOOKS[item.kind][item.look], 0, r * 0.62, r * 1.3);
      disc(r * 0.7, -r * 0.7, r * 0.42, '#fff');
      disc(r * 0.7, -r * 0.7, r * 0.36, PLACES[item.to].hex);
      sign(item.to, r * 0.21, r * 0.7, -r * 0.7);
    }

    function drawTree({ x, y, kind, s }) {
      upright(x, y, () => {
        ctx.scale(s, s);
        const dark = night.matches;
        if (kind === 'pond') { ctx.beginPath(); ctx.ellipse(0, 0, 0.4, 0.26, 0, 0, TURN); ctx.fillStyle = dark ? '#2c6486' : '#7cc6ea'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 0.03; ctx.beginPath(); ctx.moveTo(-0.18, -0.03); ctx.lineTo(0.03, -0.03); ctx.moveTo(-0.02, 0.09); ctx.lineTo(0.18, 0.09); ctx.stroke(); return; }
        ctx.fillStyle = 'rgba(18,50,59,.14)';
        ctx.beginPath();
        ctx.ellipse(0.04, 0.33, 0.27, 0.08, 0, 0, TURN);
        ctx.fill();
        if (kind === 'bush') { for (const [a, b, r, c] of [[-0.14, 0.18, 0.17, '#5fa552'], [0.14, 0.2, 0.15, '#5fa552'], [0, 0.1, 0.2, '#78bd62']]) disc(a, b, r, c); for (const [a, b] of [[-0.12, 0.1], [0.08, 0.02], [0.16, 0.18]]) disc(a, b, 0.035, '#ff9ec4'); return; }
        slab(-0.05, 0.08, 0.1, 0.26, 0.03, '#8a5f3c');
        if (kind === 'round') { disc(0, -0.1, 0.29, '#4f9d58'); disc(-0.07, -0.17, 0.17, '#6fb866'); } else for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, -0.46 + i * 0.16); ctx.lineTo(0.18 + i * 0.05, -0.12 + i * 0.16); ctx.lineTo(-0.18 - i * 0.05, -0.12 + i * 0.16); ctx.fillStyle = ['#5cab74', '#479a63', '#388554'][i]; ctx.fill(); }
      });
    }

    function drawTracks() {
      land.loops.forEach((loop, l) => {
        const n = loop.length * 6;
        const line = (width, color, off = 0) => { ctx.beginPath(); for (let i = 0; i <= n; i++) { const [x, y, d] = onLoop(l, i / 6); ctx.lineTo(x - Math.sin(d) * off, y + Math.cos(d) * off); } ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(); };
        ctx.lineJoin = 'round';
        line(0.62, night.matches ? '#4b5d63' : TRAINS[l].bed);
      });
      land.loops.forEach((loop, l) => {
        ctx.strokeStyle = '#8a6a4a';
        ctx.lineWidth = 0.09;
        ctx.beginPath();
        for (let i = 0; i < loop.length * 4; i++) { const [x, y, d] = onLoop(l, (i + 0.5) / 4); ctx.moveTo(x - Math.sin(d) * 0.23, y + Math.cos(d) * 0.23); ctx.lineTo(x + Math.sin(d) * 0.23, y - Math.cos(d) * 0.23); }
        ctx.stroke();
      });
      for (const cell of land.crossings) { // a yellow box, like on a road: keep it free
        const [x, y] = [(cell % L.COLS) + 0.5, Math.floor(cell / L.COLS) + 0.5];
        slab(x - 0.42, y - 0.42, 0.84, 0.84, 0.1, '#ffd034');
        ctx.save();
        ctx.clip();
        ctx.strokeStyle = 'rgba(18,50,59,.28)';
        ctx.lineWidth = 0.1;
        ctx.beginPath();
        for (let i = -4; i < 5; i++) { ctx.moveTo(x + i * 0.26 - 0.5, y - 0.5); ctx.lineTo(x + i * 0.26 + 0.5, y + 0.5); }
        ctx.stroke();
        ctx.restore();
      }
      land.loops.forEach((loop, l) => {
        const n = loop.length * 6;
        for (const off of [-0.14, 0.14]) { ctx.beginPath(); for (let i = 0; i <= n; i++) { const [x, y, d] = onLoop(l, i / 6); ctx.lineTo(x - Math.sin(d) * off, y + Math.cos(d) * off); } ctx.lineWidth = 0.055; ctx.strokeStyle = '#5d6d76'; ctx.stroke(); }
        // Small arrows show which way it goes.
        for (let d = 1.5; d < loop.length; d += 4) { if (land.crossings.includes(loop[Math.floor(d)].cell)) continue; const [x, y, a] = onLoop(l, d); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.beginPath(); ctx.moveTo(-0.05, -0.075); ctx.lineTo(0.08, 0); ctx.lineTo(-0.05, 0.075); ctx.fillStyle = 'rgba(18,50,59,.55)'; ctx.fill(); ctx.restore(); }
      });
    }

    const middle = (cell) => [(cell % L.COLS) + 0.5, Math.floor(cell / L.COLS) + 0.5];
    function drawStation(e, i) {
      const [x, y] = middle(e.cell);
      // Planks that reach to the rails.
      for (const { side } of e.by) { ctx.save(); ctx.translate(x, y); ctx.rotate((side * Math.PI) / 2); slab(-0.38, -0.74, 0.76, 0.42, 0.05, '#c9a06d'); ctx.strokeStyle = 'rgba(90,60,30,.4)'; ctx.lineWidth = 0.025; ctx.beginPath(); for (let k = -2; k < 3; k++) { ctx.moveTo(k * 0.14, -0.72); ctx.lineTo(k * 0.14, -0.4); } ctx.stroke(); ctx.restore(); }
      upright(x, y, () => {
        const { hex } = PLACES[i];
        ctx.lineWidth = 0.05;
        slab(-0.46, -0.46, 0.92, 0.92, 0.17, hex, '#fff');
        const list = state.waiting[i];
        if (!list.length) { sign(i, 0.25); return; }
        slab(-0.4, -0.4, 0.8, 0.8, 0.13, 'rgba(255,255,255,.86)');
        const show = list.length > 4 ? 3 : list.length;
        const spots = list.length === 1 ? [[0, 0.02]] : list.length === 2 ? [[-0.19, 0.02], [0.19, 0.02]] : [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.2], [0.19, 0.2]];
        const r = list.length === 1 ? 0.27 : 0.175;
        for (let k = 0; k < show; k++) { ctx.save(); ctx.translate(...spots[k]); token(list[k], r); ctx.restore(); }
        if (list.length > 4) { ctx.fillStyle = INK; ctx.font = '700 .27px "Bricolage Grotesque", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(`+${list.length - 3}`, 0.19, 0.22); }
        disc(-0.42, -0.42, 0.15, '#fff');
        disc(-0.42, -0.42, 0.13, hex);
        sign(i, 0.075, -0.42, -0.42);
      });
    }
    function drawShed() {
      const [x, y] = middle(land.shed.cell);
      for (const { side } of land.shed.by) { ctx.save(); ctx.translate(x, y); ctx.rotate((side * Math.PI) / 2); slab(-0.3, -0.76, 0.6, 0.44, 0.04, '#8d8478'); ctx.restore(); }
      upright(x, y, () => {
        slab(-0.42, -0.14, 0.84, 0.56, 0.05, '#c9543f');
        ctx.beginPath(); ctx.moveTo(-0.5, -0.12); ctx.lineTo(-0.3, -0.46); ctx.lineTo(0.3, -0.46); ctx.lineTo(0.5, -0.12); ctx.closePath(); ctx.fillStyle = '#6f4a3a'; ctx.fill();
        slab(-0.31, -0.02, 0.62, 0.44, 0.04, '#3b2a24');
        state.stock.slice(0, 3).forEach((kind, i) => { ctx.save(); ctx.translate((i - (Math.min(3, state.stock.length) - 1) / 2) * 0.2, 0.24); wagonIcon(kind, 0.26); ctx.restore(); });
      });
    }
    /** A wagon from the side, `z` wide. */
    function wagonIcon(kind, z) {
      ctx.save();
      ctx.scale(z, z);
      if (kind === 'p') { slab(-0.36, -0.3, 0.72, 0.5, 0.1, '#ffe9b0'); slab(-0.27, -0.2, 0.22, 0.2, 0.03, '#4f86a8'); slab(0.05, -0.2, 0.22, 0.2, 0.03, '#4f86a8'); } else { slab(-0.36, -0.18, 0.72, 0.38, 0.04, '#b98450'); ctx.fillStyle = '#7d5530'; ctx.fillRect(-0.36, -0.03, 0.72, 0.05); }
      disc(-0.2, 0.26, 0.1, '#222'); disc(0.2, 0.26, 0.1, '#222');
      ctx.restore();
    }

    function drawTrain(t, i) {
      const look = TRAINS[t.loop];
      const shake = t.wreck > 0 && !reduced.matches ? Math.sin(clock * 50) * 0.04 : 0;
      const places = [];
      for (let k = t.cars.length - 1; k >= 0; k--) places.push([onLoop(t.loop, t.d - L.HEAD - L.CAR * (k + 0.5)), t.cars[k]]);
      ctx.strokeStyle = '#2b2b2b';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      for (let d = 0.3; d < L.long(t) - 0.3; d += 0.1) ctx.lineTo(...onLoop(t.loop, t.d - d).slice(0, 2));
      ctx.stroke();
      for (const [[x, y, a], car] of places) {
        ctx.save();
        ctx.translate(x + shake, y);
        ctx.rotate(a);
        ctx.lineWidth = 0.045;
        if (car.kind === 'p') slab(-0.35, -0.22, 0.7, 0.44, 0.12, '#ffe9b0', look.hex === '#fbf5e6' ? '#b08a3c' : look.hex);
        else { slab(-0.35, -0.22, 0.7, 0.44, 0.04, '#b98450', look.hex === '#fbf5e6' ? '#b08a3c' : look.hex); ctx.fillStyle = 'rgba(80,45,20,.35)'; for (const q of [-0.13, 0.02, 0.17]) ctx.fillRect(-0.33, q - 0.02, 0.66, 0.03); }
        for (let s = 0; s < L.SEATS; s++) {
          ctx.save();
          ctx.translate((s - 1) * 0.215, 0);
          if (car.load[s] === undefined) disc(0, 0, 0.075, 'rgba(18,50,59,.2)');
          else { const { to } = land.items[car.load[s]]; disc(0, 0, 0.125, '#fff'); disc(0, 0, 0.105, PLACES[to].hex); ctx.rotate(-a + (box.wide ? Math.PI / 2 : 0)); sign(to, 0.055); }
          ctx.restore();
        }
        ctx.restore();
      }
      const [x, y, a] = onLoop(t.loop, t.d - L.HEAD / 2);
      ctx.save();
      ctx.translate(x + shake, y);
      if (chosen === i) { ctx.beginPath(); ctx.arc(0, 0, 0.56, 0, TURN); ctx.lineWidth = 0.08; ctx.strokeStyle = '#d6336c'; ctx.stroke(); }
      ctx.save();
      ctx.rotate(a);
      ctx.lineWidth = 0.045;
      slab(-0.36, -0.25, 0.72, 0.5, 0.08, look.hex, INK);
      slab(0.02, -0.17, 0.42, 0.34, 0.16, look.hex, INK);
      disc(0.3, 0, 0.09, INK);
      ctx.fillStyle = '#ffd98a';
      for (const q of [-0.13, 0.13]) disc(0.4, q, 0.045, '#ffe9a8');
      ctx.restore();
      // A sign on the roof: standing still, or running.
      if (box.wide) ctx.rotate(Math.PI / 2);
      ctx.translate(-Math.cos(box.wide ? a - Math.PI / 2 : a) * 0.13, -Math.sin(box.wide ? a - Math.PI / 2 : a) * 0.13);
      disc(0, 0, 0.19, t.go ? '#2f9e58' : '#e23b3f');
      ctx.fillStyle = '#fff';
      if (t.go) { ctx.beginPath(); ctx.moveTo(-0.055, -0.095); ctx.lineTo(0.105, 0); ctx.lineTo(-0.055, 0.095); ctx.fill(); } else for (const q of [-0.075, 0.025]) ctx.fillRect(q, -0.085, 0.05, 0.17);
      ctx.restore();
      if (t.v > 0.2 && !reduced.matches && Math.random() < 0.16) { const [sx, sy] = onLoop(t.loop, t.d - 0.1); bits.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 0.3, vy: -0.5, r: 0.07, grow: 0.16, life: 0.8, fill: 'rgba(255,255,255,.75)' }); }
      if (t.wreck > 0 && !reduced.matches && Math.random() < 0.35) bits.push({ x: x + (Math.random() - 0.5) * 0.5, y, vx: (Math.random() - 0.5) * 0.6, vy: -0.8, r: 0.1, grow: 0.25, life: 0.9, fill: 'rgba(70,80,88,.6)' });
    }

    function draw() {
      const { unit, dpr, left, top, wide } = box;
      const dark = night.matches;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = dark ? '#2c4b42' : '#b9dc98';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(left, top);
      ctx.scale(unit, unit);
      if (wide) { ctx.translate(0, L.COLS); ctx.rotate(-Math.PI / 2); }
      for (let i = 0; i < 12; i++) disc(((i * 2.7 + land.level) % 9) - 1, ((i * 3.1 + land.level * 0.7) % 12) - 1, 0.9 + (i % 3) * 0.5, dark ? '#30534a' : '#afd58c');
      for (const t of trees) if (t.kind === 'pond') drawTree(t);
      drawTracks();
      for (const t of trees) if (t.kind !== 'pond') drawTree(t);
      land.stations.forEach(drawStation);
      if (land.shed) drawShed();
      state.trains.forEach(drawTrain);
      for (const f of fliers) {
        const t = state.trains[f.train];
        const [a, b] = onLoop(t.loop, t.d - L.HEAD - L.CAR * 0.5 * t.cars.length);
        const [c, d] = middle(land.stations[f.place].cell);
        const k = f.type === 'on' ? f.t : 1 - f.t;
        const e = k * k * (3 - 2 * k);
        upright(c + (a - c) * e, d + (b - d) * e, () => { ctx.translate(0, -Math.sin(k * Math.PI) * 0.35 - (f.type === 'home' ? (1 - k) * 0.2 : 0)); if (f.type === 'home') ctx.globalAlpha = Math.min(1, (1 - f.t) * 3 + 0.2); token(f.id, 0.22); });
      }
      for (const p of bits) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2)); disc(p.x, p.y, p.r, p.fill); }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      party = Math.max(0, party - dt);
      if (party > 0 && Math.random() < 0.5 && !reduced.matches) confetti(Math.random() * L.COLS, Math.random() * L.ROWS, 4);
      for (const f of fliers) f.t += dt / 0.42;
      fliers = fliers.filter((f) => f.t < 1);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.r += (p.grow || 0) * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      draw();
      if (moving || fliers.length || bits.length || party > 0) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }
    function confetti(x, y, n, colour) { for (let i = 0; i < (reduced.matches ? 2 : n); i++) { const a = Math.random() * TURN; const v = 0.6 + Math.random() * 1.8; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.04 + Math.random() * 0.05, life: 0.4 + Math.random() * 0.4, fill: colour || PLACES[i % PLACES.length].hex }); } }

    return {
      PLACES, TRAINS, setLand, layout, toLand, wake,
      item(event) { if (!reduced.matches) fliers.push({ ...event, t: 0 }); if (event.type === 'home') { const [x, y] = middle(land.stations[event.place].cell); confetti(x, y, 9, PLACES[event.place].hex); } wake(); },
      crash(cell) { const [x, y] = middle(cell); confetti(x, y, 26, '#ffb347'); wake(); },
      setChosen(i) { chosen = i; wake(); },
      celebrate() { party = 2; wake(); },
      /** The train at a point of the screen, or -1. */
      trainAt(px, py) {
        const [x, y] = toLand(px, py);
        let best = -1;
        let near = 0.75;
        state.trains.forEach((t, i) => { for (let d = 0.3; d < L.long(t); d += 0.3) { const [a, b] = onLoop(t.loop, t.d - d); const far = Math.hypot(a - x, b - y); if (far < near) { near = far; best = i; } } });
        return best;
      },
      wagonPicture(kind) { const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.scale(96, 96); g.translate(0.5, 0.45); g.scale(1.25, 1.25); const put = (x, y, w, h, r, f) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = f; g.fill(); }; if (kind === 'p') { put(-0.36, -0.3, 0.72, 0.5, 0.1, '#ffe9b0'); put(-0.27, -0.2, 0.22, 0.2, 0.03, '#4f86a8'); put(0.05, -0.2, 0.22, 0.2, 0.03, '#4f86a8'); } else { put(-0.36, -0.18, 0.72, 0.38, 0.04, '#b98450'); put(-0.36, -0.03, 0.72, 0.05, 0, '#7d5530'); } for (const x of [-0.2, 0.2]) { g.beginPath(); g.arc(x, 0.26, 0.1, 0, 7); g.fillStyle = '#222'; g.fill(); } return c.toDataURL(); },
    };
  };
  root.LOOKS = LOOKS;
})(window);
