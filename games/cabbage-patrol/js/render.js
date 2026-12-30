/* Canvas renderer: the garden path, the caterpillar, the mole and everything that flies. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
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
  const INK = '#12323b';

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbols = SYMBOLS.map((d) => new Path2D(d));
    let level = null;
    let state = null;
    let soil = null; // the path as one line
    let aim = null; // { angle, hint }
    let facing = 0; // where the mole looks
    let hand = 1; // 0 to 1 while the next berry moves to the front
    let bits = [];
    let texts = [];
    let butterfly = null;
    let sleeping = false; // the garden waits for the player
    let unit = 30;
    let left = 0;
    let top = 0;
    let wide = false; // garden lies on its side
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
      theme = {
        ink: v('--ink'), bg: v('--bg'), muted: v('--muted'), accent: v('--accent'), soil: v('--soil'), edge: v('--soil-edge'),
        leaf: v('--leaf'), leafDark: v('--leaf-dark'), leafLight: v('--leaf-light'), skin: v('--skin'),
      };
      wake();
    }

    function setLevel(next) {
      level = next;
      soil = new Path2D();
      level.path.spots.forEach(([x, y], i) => { if (i % 4 === 0 || i === level.path.spots.length - 1) soil.lineTo(x, y); });
    }

    function setState(next) {
      state = next;
      bits = [];
      texts = [];
      butterfly = null;
      hand = 1;
      aim = null;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const upright = Math.min(area.width / L.W, area.height / L.H);
      const lying = Math.min(area.width / L.H, area.height / L.W);
      wide = lying > upright * 1.05;
      unit = Math.min(Math.max(upright, lying), 46);
      left = area.left + (area.width - unit * (wide ? L.H : L.W)) / 2;
      top = area.top + (area.height - unit * (wide ? L.W : L.H)) / 2;
      wake();
    }

    /** Screen point to garden units. Lying on its side, the garden is turned a quarter to the left. */
    function toGarden(px, py) {
      const x = (px - left) / unit;
      const y = (py - top) / unit;
      return wide ? [L.W - y, x] : [x, y];
    }

    /** Runs a drawing at a garden point, upright on the screen whatever way the garden lies. */
    function upright(x, y, work) {
      ctx.save();
      ctx.translate(x, y);
      if (wide) ctx.rotate(Math.PI / 2);
      work();
      ctx.restore();
    }

    /* ---------- Drawing, in garden units ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function charm(kind) {
      ctx.strokeStyle = INK;
      ctx.fillStyle = INK;
      ctx.lineWidth = 0.07;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      if (kind === L.NAP) { // a moon
        ctx.arc(0, 0, 0.2, 0.6, 5.1);
        ctx.quadraticCurveTo(-0.08, 0.02, 0.165, 0.113);
        ctx.fill();
      } else if (kind === L.WIND) { // two gusts, blowing back
        ctx.moveTo(0.21, -0.06);
        ctx.lineTo(-0.04, -0.06);
        ctx.arc(-0.04, -0.13, 0.07, Math.PI / 2, Math.PI * 1.75);
        ctx.moveTo(0.21, 0.07);
        ctx.lineTo(-0.12, 0.07);
        ctx.arc(-0.12, 0.14, 0.07, -Math.PI / 2, Math.PI * 0.25, true);
        ctx.stroke();
      } else { // a star that bursts
        for (let i = 0; i < 16; i++) {
          const r = i % 2 ? 0.11 : 0.25;
          ctx.lineTo(Math.cos((i * TURN) / 16) * r, Math.sin((i * TURN) / 16) * r);
        }
        ctx.fill();
      }
    }

    function ball(x, y, c, scale = 1, kind = 0) {
      const r = 0.49 * scale;
      upright(x, y, () => {
        disc(0, 0, r, PALETTE[c].hex);
        ctx.beginPath(); // light from above, like in the other games
        ctx.arc(0, 0, r * 0.74, Math.PI * 1.12, Math.PI * 1.62);
        ctx.lineWidth = r * 0.2;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(255,255,255,.55)';
        ctx.stroke();
        // With symbols on, a charm takes turns with the symbol.
        if (kind && !(showSymbols && clock % 2.4 > 1.2)) {
          disc(0, 0, r * (0.66 + 0.04 * Math.sin(clock * 4)), '#fff');
          charm(kind);
        } else if (showSymbols) {
          ctx.scale(r * 0.42, r * 0.42);
          ctx.fillStyle = c === 2 || c === 4 ? 'rgba(255,255,255,.88)' : 'rgba(8,24,30,.72)';
          ctx.fill(symbols[c]);
        }
      });
    }

    function drawSoil() {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = theme.edge;
      ctx.lineWidth = 1.24;
      ctx.stroke(soil);
      ctx.strokeStyle = theme.soil;
      ctx.lineWidth = 1.1;
      ctx.stroke(soil);
    }

    /** The bush the caterpillar comes out of; drawn over its body. */
    function drawBush() {
      const [x, y, dx, dy] = L.at(level.path, 0);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      for (const [bx, by, r] of [[-0.35, -0.42, 0.5], [-0.35, 0.42, 0.5], [0.12, -0.15, 0.5], [0.1, 0.3, 0.42]]) disc(bx, by, r, theme.leafDark);
      for (const [bx, by, r] of [[-0.4, -0.45, 0.32], [-0.35, 0.4, 0.3], [0.1, -0.12, 0.3]]) disc(bx, by, r, theme.leaf);
      ctx.restore();
    }

    function drawCabbage() {
      const [x, y] = L.at(level.path, level.path.length);
      const near = state.lost ? 0 : Math.max(0, state.b[0].s / level.path.length - 0.75) * 4;
      const shiver = near > 0 && !sleeping && !reduced.matches && !state.won ? Math.sin(clock * 38) * 0.05 * near : 0;
      upright(x, y, () => {
        ctx.translate(shiver, 0);
        if (state.lost) { // only the stalk and a few crumbs are left
          disc(0, 0, 0.34, theme.leafDark);
          disc(0, 0, 0.2, theme.leafLight);
          for (const [a, r] of [[0.4, 0.7], [2, 0.75], [3.3, 0.65], [4.9, 0.8]]) disc(Math.cos(a) * r, Math.sin(a) * r, 0.09, theme.leaf);
          return;
        }
        for (let i = 0; i < 6; i++) disc(Math.cos((i * TURN) / 6 + 0.3) * 0.5, Math.sin((i * TURN) / 6 + 0.3) * 0.5, 0.46, theme.leafDark);
        for (let i = 0; i < 5; i++) disc(Math.cos((i * TURN) / 5 - 0.6) * 0.33, Math.sin((i * TURN) / 5 - 0.6) * 0.33, 0.42, theme.leaf);
        disc(0, 0, 0.42, theme.leafLight);
        ctx.strokeStyle = theme.leaf;
        ctx.lineWidth = 0.06;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0.36);
        ctx.quadraticCurveTo(-0.05, 0, 0.02, -0.26);
        ctx.moveTo(-0.02, 0.12);
        ctx.quadraticCurveTo(-0.16, 0.04, -0.23, -0.1);
        ctx.moveTo(-0.01, 0.02);
        ctx.quadraticCurveTo(0.14, -0.04, 0.22, -0.16);
        ctx.stroke();
      });
    }

    function place(b) {
      const [x, y, dx, dy] = L.at(level.path, b.s);
      if (b.x === undefined) return [x, y, dx, dy];
      const t = b.w * b.w * (3 - 2 * b.w);
      return [b.x + (x - b.x) * t, b.y + (y - b.y) * t, dx, dy];
    }

    function drawCaterpillar() {
      const seen = state.b.filter((b) => b.s > -0.6);
      ctx.fillStyle = INK;
      for (const b of seen) { // little feet, stepping as the body moves
        if (b.c === L.HEAD || b.w < 1) continue;
        const [x, y, dx, dy] = place(b);
        const stride = Math.sin(b.s * 7) * 0.11;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(x - dy * 0.5 * side + dx * stride * side, y + dx * 0.5 * side + dy * stride * side, 0.11, 0, TURN);
          ctx.fill();
        }
      }
      for (const b of seen) {
        if (b.c === L.HEAD) continue;
        const [x, y] = place(b);
        ball(x, y, b.c, 1, b.k);
      }
      if (!butterfly) drawHead(state.b[0]);
    }

    function drawHead(b) {
      const [x, y, dx, dy] = place(b);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      const wiggle = sleeping || reduced.matches ? 0 : Math.sin(clock * 5) * 0.07;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.08;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0.3, side * 0.25);
        ctx.quadraticCurveTo(0.62, side * 0.3, 0.76, side * (0.5 + wiggle * side));
        ctx.stroke();
        disc(0.76, side * (0.5 + wiggle * side), 0.09, theme.accent);
      }
      disc(0, 0, 0.56, theme.skin);
      const asleep = state.nap > 0 || sleeping;
      for (const side of [-1, 1]) {
        if (asleep) {
          ctx.beginPath();
          ctx.arc(0.2, side * 0.23, 0.12, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
        } else {
          disc(0.2, side * 0.23, 0.18, '#fff');
          disc(0.27, side * 0.21, 0.095, INK);
        }
      }
      ctx.restore();
      if (state.nap > 0) {
        upright(x, y, () => {
          ctx.fillStyle = theme.ink;
          ctx.font = '700 .5px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          for (let i = 0; i < 2; i++) {
            const t = (clock * 0.7 + i * 0.5) % 1;
            ctx.globalAlpha = Math.sin(t * Math.PI);
            ctx.fillText('z', 0.5 + t * 0.3, -0.5 - t * 0.7);
          }
          ctx.globalAlpha = 1;
        });
      }
    }

    function drawMole() {
      const { x, y } = level.path.mole;
      ctx.save();
      ctx.translate(x, y);
      for (let i = 0; i < 11; i++) disc(Math.cos((i * TURN) / 11) * 0.95, Math.sin((i * TURN) / 11) * 0.95, 0.34, theme.edge);
      disc(0, 0, 1.05, theme.edge);
      disc(0, 0, 0.86, '#2b2320');
      ctx.rotate(facing); // up is where the mole looks
      const slide = 1 - (1 - hand) ** 3;
      for (const side of [-1, 1]) { // paws on the edge
        ctx.beginPath();
        ctx.ellipse(side * 0.72, -0.48, 0.2, 0.27, side * 0.5, 0, TURN);
        ctx.fillStyle = '#f0a9a0';
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, 0.68, 0.76, 0, 0, TURN);
      ctx.fillStyle = '#6d5a6e';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -0.45, 0.42, 0.42, 0, 0, TURN);
      ctx.fillStyle = '#8b768c';
      ctx.fill();
      for (const side of [-1, 1]) {
        disc(side * 0.33, -0.3, 0.1, '#fff');
        disc(side * 0.33, -0.33, 0.065, INK);
      }
      ctx.restore();
      if (state.won) return;
      const reach = 0.92;
      const [nx, ny] = [x + Math.sin(facing) * reach, y - Math.cos(facing) * reach];
      if (!state.lost) {
        // The next berry waits on the mole's back and rolls to the front.
        const back = [x - Math.sin(facing) * 0.42, y + Math.cos(facing) * 0.42];
        ball(back[0], back[1], state.next, 0.62 * slide);
        ball(back[0] + (nx - back[0]) * slide, back[1] + (ny - back[1]) * slide, state.now, 0.62 + 0.32 * slide);
      }
    }

    function drawAim() {
      if (!aim || state.fly || state.won || state.lost) return;
      const { x, y } = level.path.mole;
      const end = L.trace(level, state, aim.angle);
      const length = Math.hypot(end.x - x, end.y - y);
      ctx.fillStyle = aim.hint ? theme.accent : theme.ink;
      for (let d = 1.65; d < length - 0.5; d += 0.45) {
        ctx.beginPath();
        ctx.arc(x + ((end.x - x) * d) / length, y + ((end.y - y) * d) / length, 0.08, 0, TURN);
        ctx.fill();
      }
      if (!end.hit) return;
      ctx.beginPath();
      ctx.arc(end.x, end.y, 0.45, 0, TURN);
      ctx.globalAlpha = 0.4;
      ctx.fillStyle = PALETTE[state.now].hex;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = aim.hint ? theme.accent : theme.ink;
      ctx.stroke();
    }

    function drawButterfly() {
      const { x, y, t } = butterfly;
      const flap = reduced.matches ? 0.9 : 0.35 + 0.65 * Math.abs(Math.sin(clock * 9));
      const grow = Math.min(1, t * 2.2);
      upright(x, y, () => {
        ctx.scale(1.25 * grow, 1.25 * grow);
        ctx.rotate(Math.sin(clock * 2) * 0.2);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side * flap, 1);
          ctx.beginPath();
          ctx.ellipse(0.62, -0.42, 0.62, 0.5, -0.5, 0, TURN);
          ctx.fillStyle = PALETTE[butterfly.colors[0]].hex;
          ctx.fill();
          ctx.beginPath();
          ctx.ellipse(0.45, 0.4, 0.42, 0.38, 0.5, 0, TURN);
          ctx.fillStyle = PALETTE[butterfly.colors[1]].hex;
          ctx.fill();
          disc(0.72, -0.48, 0.2, 'rgba(255,255,255,.8)');
          disc(0.5, 0.42, 0.13, 'rgba(255,255,255,.8)');
          ctx.restore();
        }
        ctx.strokeStyle = theme.ink;
        ctx.lineWidth = 0.06;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -0.4);
        ctx.quadraticCurveTo(-0.05, -0.8, -0.3, -0.95);
        ctx.moveTo(0, -0.4);
        ctx.quadraticCurveTo(0.05, -0.8, 0.3, -0.95);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0, 0.14, 0.5, 0, 0, TURN);
        ctx.fillStyle = theme.skin;
        ctx.fill();
      });
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      if (wide) { ctx.translate(0, L.W); ctx.rotate(-Math.PI / 2); }

      drawSoil();
      drawCabbage();
      drawCaterpillar();
      drawBush();
      drawAim();
      drawMole();
      if (state.fly) ball(state.fly.x, state.fly.y, state.fly.c, 0.96);
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 4);
        disc(p.x, p.y, p.r, p.fill);
      }
      ctx.globalAlpha = 1;
      if (butterfly) drawButterfly();
      for (const t of texts) {
        upright(t.x, t.y, () => {
          const k = t.t / 1.1;
          const size = 0.6 + 0.4 * Math.min(1, t.t * 6);
          ctx.globalAlpha = Math.min(1, (1 - k) * 3);
          ctx.scale(size, size);
          ctx.font = '800 1.1px "Bricolage Grotesque", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.lineWidth = 0.28;
          ctx.strokeStyle = theme.bg;
          ctx.fillStyle = theme.ink;
          ctx.strokeText(t.text, 0, -k * 1.2);
          ctx.fillText(t.text, 0, -k * 1.2);
        });
      }
      ctx.globalAlpha = 1;
    }

    function splash(x, y, fill, n, force = 5) {
      if (reduced.matches) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TURN;
        const v = force * (0.3 + Math.random());
        bits.push({ x, y, fill, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.07 + Math.random() * 0.12, life: 0.3 + Math.random() * 0.3 });
      }
    }

    function pop(event) {
      let x = 0;
      let y = 0;
      for (const b of event.balls) {
        splash(b.x, b.y, PALETTE[b.c].hex, b.k ? 14 : 7, b.k === L.BURST ? 9 : 5);
        x += b.x / event.balls.length;
        y += b.y / event.balls.length;
      }
      if (event.chain > 1) texts.push({ x: Math.max(1.5, Math.min(L.W - 1.5, x)), y: Math.max(1.5, y), t: 0, text: `×${event.chain}` });
    }

    /** The last stripe is gone: the head becomes a butterfly and flies to the middle. */
    function hatch(colors) {
      const [x, y] = L.at(level.path, state.b[0].s);
      butterfly = { x, y, fromX: x, fromY: y, t: 0, colors };
      splash(x, y, theme.leafLight, 24, 7);
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt); // the game itself
      if (moving || !sleeping) clock += dt;
      if (aim) {
        const turn = Math.atan2(Math.sin(aim.angle - facing), Math.cos(aim.angle - facing));
        facing += turn * Math.min(1, dt * 30);
      }
      hand = Math.min(1, hand + dt * 7);
      for (const p of bits) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
      }
      bits = bits.filter((p) => p.life > 0);
      for (const t of texts) t.t += dt;
      texts = texts.filter((t) => t.t < 1.1);
      if (butterfly) {
        butterfly.t += dt;
        const k = Math.min(1, butterfly.t / 1.6);
        const ease = k * k * (3 - 2 * k);
        const around = Math.sin(butterfly.t * 2.6) * 1.1;
        butterfly.x = butterfly.fromX + (L.W / 2 - butterfly.fromX) * ease + around * ease;
        butterfly.y = butterfly.fromY + (L.H * 0.3 - butterfly.fromY) * ease + Math.cos(butterfly.t * 3.3) * 0.5 * ease;
      }
      draw();
      const settling = aim && Math.abs(Math.sin((aim.angle - facing) / 2)) > 0.002;
      const busy = moving || bits.length || texts.length || hand < 1 || settling || (butterfly && butterfly.t < 14 && !(reduced.matches && butterfly.t > 1.6));
      if (busy) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      PALETTE, setLevel, layout, readTheme, toGarden, pop, hatch, wake, setState,
      /** Shows changes made outside a frame, such as a swap. */
      refill() { hand = reduced.matches ? 1 : 0; wake(); },
      setAim(value) { aim = value; wake(); },
      look(angle) { facing = angle; },
      setSleeping(on) { sleeping = on; wake(); },
      setSymbols(on) { showSymbols = on; if (state) wake(); },
    };
  };
})(window);
