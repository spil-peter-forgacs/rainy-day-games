/* Canvas renderer: the path of clouds, the dragon, the wizard and everything that flies. */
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
    let way = null; // the path as one line
    let aim = null; // { bead, hint }
    let hand = 1; // 0 to 1 while the swapped bead comes to the wizard
    let spell = null; // { x, y } where the wand has just struck
    let cast = null; // { bead, t, done }: two beads change places in the air
    let preview = null;
    let bits = [];
    let texts = [];
    let free = null; // the dragon without its beads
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
        ink: v('--ink'), bg: v('--bg'), accent: v('--accent'), cloud: v('--cloud'), edge: v('--cloud-edge'),
        stone: v('--stone'), stoneDark: v('--stone-dark'), roof: v('--roof'), skin: v('--skin'), skinDark: v('--skin-dark'), robe: v('--robe'), robeDark: v('--robe-dark'),
      };
      wake();
    }

    function setLevel(next) {
      level = next;
      way = new Path2D();
      level.path.spots.forEach(([x, y], i) => { if (i % 4 === 0 || i === level.path.spots.length - 1) way.lineTo(x, y); });
    }

    function setState(next) {
      state = next;
      bits = [];
      texts = [];
      free = null;
      spell = null;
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

    /** Puffs along the edges make the path a row of clouds. */
    function drawWay() {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.fillStyle = theme.edge;
      const { spots } = level.path;
      for (let i = 0; i < spots.length - 1; i += 13) {
        const [x, y] = spots[i];
        const [u, v] = spots[i + 1];
        const l = Math.hypot(u - x, v - y) || 1;
        const side = (i / 13) % 2 ? 0.43 : -0.43;
        disc(x - ((v - y) / l) * side, y + ((u - x) / l) * side, 0.27, theme.edge);
      }
      ctx.strokeStyle = theme.cloud;
      ctx.lineWidth = 1.1;
      ctx.stroke(way);
    }

    /** The cloud the dragon comes out of; drawn over its body. */
    function drawCloud() {
      const [x, y] = L.at(level.path, 0);
      upright(x, y, () => {
        for (const [bx, by, r] of [[-0.62, 0.12, 0.42], [0.62, 0.14, 0.4], [-0.2, -0.22, 0.5], [0.28, -0.12, 0.46], [0, 0.2, 0.46]]) disc(bx, by, r, theme.edge);
        for (const [bx, by, r] of [[-0.6, 0.06, 0.32], [0.6, 0.1, 0.3], [-0.2, -0.28, 0.4], [0.28, -0.16, 0.36], [0, 0.12, 0.38]]) disc(bx, by, r, theme.cloud);
      });
    }

    function shape(fill, ...points) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }

    /** The tower the wizard lives in, at the end of the path. */
    function drawTower() {
      const [x, y] = L.at(level.path, level.path.length);
      const near = state.lost ? 0 : Math.max(0, state.b[0].s / level.path.length - 0.75) * 4;
      const shiver = near > 0 && !sleeping && !reduced.matches && !state.won ? Math.sin(clock * 38) * 0.05 * near : 0;
      upright(x, y, () => {
        ctx.translate(shiver, 0);
        ctx.fillStyle = theme.stone;
        ctx.fillRect(-0.48, -0.45, 0.96, 1.25);
        ctx.fillStyle = theme.stoneDark;
        for (const [bx, by] of [[-0.4, 0.05], [0.14, -0.2], [0.16, 0.55], [-0.36, 0.5]]) ctx.fillRect(bx, by, 0.24, 0.1);
        disc(0, 0.38, 0.17, INK);
        ctx.fillRect(-0.17, 0.38, 0.34, 0.42);
        ctx.fillStyle = INK;
        ctx.fillRect(-0.17, 0.38, 0.34, 0.42);
        disc(0, -0.13, 0.14, state.lost ? INK : '#ffd034');
        if (state.lost) { // the roof has been knocked off
          ctx.translate(0.85, 0.52);
          ctx.rotate(1.9);
          ctx.translate(0, 0.75);
        }
        shape(theme.roof, [-0.68, -0.42], [0, -1.3], [0.68, -0.42]);
        if (!state.lost) shape('#ff86bf', [0, -1.62], [0.38, -1.48], [0, -1.32]);
      });
    }

    function place(b) {
      const [x, y, dx, dy] = L.at(level.path, b.s);
      if (b.x === undefined) return [x, y, dx, dy];
      const t = b.w * b.w * (3 - 2 * b.w);
      return [b.x + (x - b.x) * t, b.y + (y - b.y) * t, dx, dy];
    }

    function drawDragon() {
      const seen = state.b.filter((b) => b.s > -0.6);
      for (const b of seen) { // the comb on its back
        if (b.c === L.HEAD) continue;
        const [x, y, dx, dy] = L.at(level.path, b.s);
        const sway = Math.sin(b.s * 1.7 + clock * 3) * 0.05;
        for (const side of [-1, 1]) {
          const [u, v] = [x - dy * 0.4 * side, y + dx * 0.4 * side];
          shape(theme.skinDark, [u + dx * 0.2, v + dy * 0.2], [u - dx * 0.2, v - dy * 0.2], [u - dy * 0.24 * side - dx * (0.16 + sway), v + dx * 0.24 * side - dy * (0.16 + sway)]);
        }
      }
      for (const b of seen) {
        if (b.c === L.HEAD) continue;
        const [x, y] = L.at(level.path, b.s);
        if (cast && cast.bead === b) { ctx.beginPath(); ctx.arc(x, y, 0.4, 0, TURN); ctx.setLineDash([0.16, 0.14]); ctx.lineWidth = 0.07; ctx.strokeStyle = theme.ink; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; ctx.setLineDash([]); continue; }
        ball(x, y, b.c, 1, b.k);
      }
      if (!free) drawHead(state.b[0]);
    }

    function eyes(size, asleep) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 0.08;
      ctx.lineCap = 'round';
      for (const side of [-1, 1]) {
        if (asleep) {
          ctx.beginPath();
          ctx.arc(0.06, side * 0.27, 0.12 * size, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
        } else {
          disc(0.06, side * 0.27, 0.19 * size, '#fff');
          disc(0.13, side * 0.26, 0.1 * size, INK);
        }
      }
    }

    function snout() {
      for (const side of [-1, 1]) shape('#fff3d6', [-0.14, side * 0.3], [-0.36, side * 0.44], [-0.72, side * 0.42], [-0.4, side * 0.16]);
      disc(0, 0, 0.52, theme.skin);
      ctx.beginPath();
      ctx.ellipse(0.5, 0, 0.34, 0.33, 0, 0, TURN);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0.58, 0, 0.2, 0.25, 0, 0, TURN);
      ctx.fillStyle = theme.skinDark;
      ctx.fill();
      for (const side of [-1, 1]) disc(0.62, side * 0.12, 0.055, INK);
    }

    function drawHead(b) {
      const [x, y, dx, dy] = L.at(level.path, b.s);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(dy, dx));
      snout();
      eyes(1, state.nap > 0 || sleeping);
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

    /** Where the bead in the wizard's hand floats, in garden units. */
    function palm() {
      const { x, y } = level.path.mole;
      return wide ? [x + 0.75, y + 0.78] : [x + 0.78, y - 0.75];
    }

    function star(x, y, r, fill) {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const q = i % 2 ? r * 0.45 : r;
        ctx.lineTo(x + Math.sin((i * TURN) / 10) * q, y - Math.cos((i * TURN) / 10) * q);
      }
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function drawWizard() {
      const { x, y } = level.path.mole;
      const cheer = state.won && !reduced.matches ? Math.abs(Math.sin(clock * 6)) * 0.14 : 0;
      upright(x, y, () => {
        ctx.translate(-0.12, -cheer);
        shape(theme.robe, [-0.24, -0.1], [0.24, -0.1], [0.66, 1.05], [-0.66, 1.05]);
        shape(theme.robeDark, [-0.62, 0.92], [0.62, 0.92], [0.66, 1.05], [-0.66, 1.05]);
        ctx.lineCap = 'round';
        ctx.lineWidth = 0.24;
        ctx.strokeStyle = theme.robeDark;
        ctx.beginPath(); // one arm rests, the other one holds up the wand
        ctx.moveTo(-0.24, 0.2);
        ctx.lineTo(-0.5, 0.55);
        ctx.moveTo(0.24, 0.2);
        ctx.lineTo(0.56, 0.1);
        ctx.stroke();
        disc(-0.52, 0.6, 0.12, '#f3c9a5');
        ctx.strokeStyle = '#8a5a33';
        ctx.lineWidth = 0.09;
        ctx.beginPath();
        ctx.moveTo(0.52, 0.32);
        ctx.lineTo(0.8, -0.3);
        ctx.stroke();
        disc(0.62, 0.09, 0.12, '#f3c9a5');
        disc(0, -0.2, 0.34, '#f3c9a5');
        shape('#fff', [-0.33, -0.16], [0.33, -0.16], [0.18, 0.36], [0, 0.62], [-0.18, 0.36]); // beard
        disc(0, -0.1, 0.09, '#eeb18c');
        for (const side of [-1, 1]) disc(side * 0.13, -0.24, 0.05, INK);
        ctx.beginPath(); // hat
        ctx.moveTo(-0.38, -0.36);
        ctx.quadraticCurveTo(-0.12, -0.8, -0.3, -1.32);
        ctx.quadraticCurveTo(0.22, -0.95, 0.38, -0.36);
        ctx.fillStyle = theme.robe;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, -0.38, 0.56, 0.14, 0, 0, TURN);
        ctx.fillStyle = theme.robeDark;
        ctx.fill();
        star(0.02, -0.7, 0.15, '#ffd034');
      });
      if (state.won) return;
      const [hx, hy] = palm();
      if (state.lost) return;
      if (cast) { // each on its own bow, with sparks behind them
        const [bx, by] = L.at(level.path, cast.bead.s);
        const [dx, dy] = [bx - hx, by - hy];
        const long = Math.hypot(dx, dy) || 1;
        const bow = Math.min(1.7, 0.5 + long * 0.22);
        const at = (k, side) => { const e = k * k * (3 - 2 * k); const b = Math.sin(e * Math.PI) * bow * side; return [hx + dx * e - (dy / long) * b, hy + dy * e + (dx / long) * b]; };
        for (const [side, color, kind, there] of [[1, state.hold, 0, true], [-1, cast.bead.c, cast.bead.k, false]]) {
          for (let i = 7; i > 0; i--) { const k = Math.max(0, cast.t - i * 0.035); const [px, py] = at(there ? k : 1 - k, side); ctx.globalAlpha = 0.5 * (1 - i / 8); disc(px, py, 0.32 * (1 - i / 10), PALETTE[color].hex); star(px + Math.sin(i * 5) * 0.2, py + Math.cos(i * 5) * 0.2, 0.13, '#ffd034'); }
          ctx.globalAlpha = 1;
          const [px, py] = at(there ? cast.t : 1 - cast.t, side);
          ball(px, py, color, 1.05 + Math.sin(cast.t * Math.PI) * 0.35, kind);
        }
        return;
      }
      const bob = sleeping || reduced.matches ? 0 : Math.sin(clock * 2.4) * 0.04;
      if (spell && hand < 1) { // sparks from the wand, and the other bead on its way back
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 1 - hand;
        for (const [width, color] of [[0.26, theme.accent], [0.1, '#fff']]) {
          ctx.beginPath();
          for (let i = 0; i <= 8; i++) {
            const off = i % 8 ? Math.sin(i * 7.3 + hand * 20) * 0.18 : 0;
            ctx.lineTo(hx + ((spell.x - hx) * i) / 8 + off, hy + ((spell.y - hy) * i) / 8 - off);
          }
          ctx.lineWidth = width;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ball(hx, hy + bob, state.hold, 1.12);
    }

    function drawAim() {
      if (!aim || state.won || state.lost || !state.b.includes(aim.bead)) return;
      const [x, y] = L.at(level.path, aim.bead.s);
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 0.28;
      ctx.beginPath();
      ctx.arc(x, y, 0.62, 0, TURN);
      ctx.stroke();
      ctx.strokeStyle = aim.hint ? theme.accent : theme.ink;
      ctx.lineWidth = 0.14;
      ctx.stroke();
      if (cast) return;
      const [hx, hy] = palm();
      preview = aim.bead.c === state.hold ? null : [x, y, hx, hy];
      const length = Math.hypot(x - hx, y - hy);
      ctx.fillStyle = theme.accent;
      const run = reduced.matches ? 0 : (clock * 1.6) % 0.42; // the spell runs from the wizard to the bead
      for (let d = 0.85 + run; d < length - 0.75; d += 0.42) disc(hx + ((x - hx) * d) / length, hy + ((y - hy) * d) / length, 0.08, theme.accent);
    }

    /** Free of all its beads, the dragon can fly again. */
    function drawFree() {
      const { x, y, t } = free;
      const flap = reduced.matches ? 0.8 : 0.35 + 0.65 * Math.abs(Math.sin(clock * 7));
      const grow = Math.min(1, t * 2.2);
      upright(x, y, () => {
        ctx.scale(1.35 * grow, 1.35 * grow);
        ctx.rotate(Math.sin(clock * 2) * 0.16);
        for (const side of [-1, 1]) {
          ctx.save();
          ctx.scale(side * flap, 1);
          ctx.beginPath();
          ctx.moveTo(0.1, -0.1);
          ctx.quadraticCurveTo(0.7, -1.15, 1.75, -0.75);
          ctx.quadraticCurveTo(1.5, -0.3, 1.42, 0.12);
          ctx.quadraticCurveTo(1.1, -0.12, 0.9, 0.32);
          ctx.quadraticCurveTo(0.6, 0.05, 0.1, 0.4);
          ctx.fillStyle = PALETTE[free.colors[side < 0 ? 0 : 1] ?? free.colors[0]].hex;
          ctx.fill();
          ctx.restore();
        }
        ctx.lineCap = 'round';
        ctx.strokeStyle = theme.skin;
        ctx.lineWidth = 0.22;
        ctx.beginPath(); // tail
        ctx.moveTo(0, 0.5);
        ctx.quadraticCurveTo(0.1, 1.1, 0.55 + Math.sin(clock * 5) * 0.12, 1.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, 0.12, 0.36, 0.56, 0, 0, TURN);
        ctx.fillStyle = theme.skin;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 0.2, 0.2, 0.38, 0, 0, TURN);
        ctx.fillStyle = '#fff3d6';
        ctx.fill();
        ctx.translate(0, -0.55);
        ctx.rotate(-Math.PI / 2);
        ctx.scale(0.8, 0.8);
        snout();
        eyes(1.1, false);
      });
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      if (wide) { ctx.translate(0, L.W); ctx.rotate(-Math.PI / 2); }

      drawWay();
      drawTower();
      drawDragon();
      drawCloud();
      preview = null;
      drawAim();
      drawWizard();
      if (preview) { // the bead in hand waits beside the one it will replace
        const [x, y, hx, hy] = preview;
        const long = Math.hypot(hx - x, hy - y) || 1;
        const off = 1.02 + (reduced.matches ? 0 : Math.sin(clock * 5) * 0.08);
        const [px, py] = [x + ((hx - x) / long) * off, y + ((hy - y) / long) * off];
        disc(px, py, 0.47, theme.bg);
        ball(px, py, state.hold, 0.8);
      }
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 4);
        disc(p.x, p.y, p.r, p.fill);
      }
      ctx.globalAlpha = 1;
      if (free) drawFree();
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

    /** The last bead is gone: the dragon spreads its wings and flies to the middle. */
    function release(colors) {
      const [x, y] = L.at(level.path, state.b[0].s);
      free = { x, y, fromX: x, fromY: y, t: 0, colors };
      splash(x, y, theme.skin, 24, 7);
      wake();
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt); // the game itself
      if (moving || !sleeping) clock += dt;
      hand = Math.min(1, hand + dt * 3.6);
      if (cast) {
        cast.t += dt / 0.46;
        if (cast.t >= 1 || reduced.matches) { const { done } = cast; cast = null; done(); }
      }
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
      if (free) {
        free.t += dt;
        const k = Math.min(1, free.t / 1.6);
        const ease = k * k * (3 - 2 * k);
        const around = Math.sin(free.t * 2.6) * 1.1;
        free.x = free.fromX + (L.W / 2 - free.fromX) * ease + around * ease;
        free.y = free.fromY + (L.H * 0.3 - free.fromY) * ease + Math.cos(free.t * 3.3) * 0.5 * ease;
      }
      draw();
      const busy = cast || aim || moving || bits.length || texts.length || hand < 1 || (free && free.t < 14 && !(reduced.matches && free.t > 1.6));
      if (busy) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      PALETTE, setLevel, layout, readTheme, toGarden, pop, release, wake, setState,
      /** The wand strikes a point and the bead there comes to the wizard. */
      strike(x, y) { spell = { x, y }; hand = reduced.matches ? 1 : 0; splash(x, y, '#ffd034', 6, 4); wake(); },
      /** The bead in hand and this one fly past each other; then `done` is called. */
      cast(bead, done) { if (cast) { const old = cast; cast = null; old.done(); } cast = { bead, t: 0, done }; wake(); },
      get casting() { return !!cast; },
      stopCast() { cast = null; },
      /** Beads at these places have changed colour. */
      glitter(places) { for (const s of places) if (s > 0) { const [x, y] = L.at(level.path, s); splash(x, y, theme.accent, 6, 3); } wake(); },
      setAim(value) { aim = value; wake(); },
      setSleeping(on) { sleeping = on; wake(); },
      setSymbols(on) { showSymbols = on; if (state) wake(); },
    };
  };
})(window);
