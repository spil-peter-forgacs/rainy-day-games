/* Draws the garden, the cub and the ones that sting. One unit is one cell; lying down, the garden is turned. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const PETALS = ['#ff86bf', '#ffffff', '#b56cf0', '#ff6b5e', '#6fb8ff'];

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let garden = null;
    let state = null;
    let box = { unit: 40, left: 0, top: 0, wide: false, dpr: 1 };
    let bits = [];
    let words = [];
    let clock = 0;
    let party = 0;
    let way = null; // cells of a path one tapped
    let [last, frame] = [0, 0];

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
    function setGarden(next, nextState) { garden = next; state = nextState; bits = []; words = []; party = 0; way = null; wake(); }
    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(area.width * dpr);
      canvas.height = Math.round(area.height * dpr);
      const [w, h] = [L.COLS + 0.2, L.ROWS + 0.35];
      const [up, side] = [Math.min(area.width / w, area.height / h), Math.min(area.width / h, area.height / w)];
      const wide = side > up * 1.05;
      const unit = Math.min(Math.max(up, side), 78);
      box = { unit, dpr, wide, left: (area.width - unit * (wide ? L.ROWS : L.COLS)) / 2, top: (area.height - unit * (wide ? L.COLS : L.ROWS)) / 2 };
      wake();
    }
    function toGarden(px, py) { const [x, y] = [(px - box.left) / box.unit, (py - box.top) / box.unit]; return box.wide ? [L.COLS - y, x] : [x, y]; }
    /** A direction on the screen as one in the garden. */
    const turned = (d) => (box.wide ? (d + 1) % 4 : d);
    function upright(x, y, work) { ctx.save(); ctx.translate(x, y); if (box.wide) ctx.rotate(Math.PI / 2); work(); ctx.restore(); }

    function disc(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); }
    function egg(x, y, a, b, fill, turn = 0) { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, TURN); ctx.fillStyle = fill; ctx.fill(); }

    /* ---------- The garden ---------- */

    const noise = (c, k = 1) => { const v = Math.sin(c * 91.7 * k + garden.level * 13.3) * 1000; return v - Math.floor(v); };
    function drawGround(dark) {
      ctx.fillStyle = dark ? '#2f5745' : '#bfe39a';
      ctx.fillRect(-20, -20, 60, 60);
      garden.cells.forEach((kind, c) => {
        const [x, y] = [c % L.COLS, Math.floor(c / L.COLS)];
        if ((x + y) % 2) { ctx.fillStyle = dark ? '#335e4a' : '#b7dd90'; ctx.fillRect(x, y, 1, 1); }
        if (kind === L.LAWN && noise(c) < 0.18) { ctx.strokeStyle = dark ? '#47785d' : '#94c56d'; ctx.lineWidth = 0.05; ctx.lineCap = 'round'; ctx.beginPath(); for (const d of [-0.12, 0, 0.12]) { ctx.moveTo(x + 0.5 + d, y + 0.6); ctx.lineTo(x + 0.5 + d * 1.6, y + 0.45); } ctx.stroke(); }
      });
      // Home: a little cave with a rug before it.
      upright((garden.home % L.COLS) + 0.5, L.ROWS - 0.5, () => {
        egg(0, 0.1, 0.62, 0.44, dark ? '#6b5a4a' : '#d8b98c');
        const all = state.got === garden.things.length;
        if (all && !state.over) { ctx.globalAlpha = 0.35 + (reduced.matches ? 0.2 : Math.sin(clock * 6) * 0.2); disc(0, 0, 0.72, '#ffd034'); ctx.globalAlpha = 1; }
        ctx.fillStyle = '#c9543f';
        ctx.beginPath(); ctx.moveTo(-0.5, 0.05); ctx.lineTo(0, -0.46); ctx.lineTo(0.5, 0.05); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#f7e3bd';
        ctx.fillRect(-0.34, 0, 0.68, 0.38);
        ctx.beginPath(); ctx.arc(0, 0.22, 0.17, Math.PI, 0); ctx.lineTo(0.17, 0.38); ctx.lineTo(-0.17, 0.38); ctx.fillStyle = '#5b3b28'; ctx.fill();
      });
    }
    function drawHedge(c) {
      const [x, y] = [c % L.COLS, Math.floor(c / L.COLS)];
      const same = (d) => { const n = L.beside(c, d); return n >= 0 && garden.cells[n] === L.HEDGE; };
      ctx.fillStyle = 'rgba(18,50,59,.18)';
      ctx.beginPath(); ctx.roundRect(x + 0.05, y + 0.14, 0.92, 0.9, 0.24); ctx.fill();
      ctx.fillStyle = '#3f8a4b';
      ctx.beginPath(); ctx.roundRect(x + 0.03, y + 0.03, 0.94, 0.94, 0.26); if (same(1)) ctx.rect(x + 0.5, y + 0.03, 1, 0.94); if (same(2)) ctx.rect(x + 0.03, y + 0.5, 0.94, 1); ctx.fill();
      for (let i = 0; i < 5; i++) disc(x + 0.2 + ((i * 0.37 + noise(c, 2) * 0.3) % 0.62), y + 0.18 + ((i * 0.53 + noise(c, 3) * 0.3) % 0.55), 0.17, ['#57a75c', '#4c9a53', '#69b86a'][i % 3]);
      if (noise(c, 5) < 0.3) for (const [a, b] of [[0.3, 0.35], [0.62, 0.6]]) disc(x + a, y + b, 0.06, '#e8453c');
    }
    function drawGrass(c, front) {
      const [x, y] = [c % L.COLS, Math.floor(c / L.COLS)];
      upright(x + 0.5, y + 0.5, () => {
        for (let i = 0; i < 9; i++) {
          if ((i % 3 === 2) !== front) continue;
          const a = -0.42 + ((i * 0.31) % 0.86);
          const b = front ? 0.5 : -0.02 + Math.floor(i / 3) * 0.17;
          const sway = reduced.matches ? 0 : Math.sin(clock * 1.7 + c + i) * 0.05;
          ctx.beginPath(); ctx.moveTo(a - 0.07, b); ctx.quadraticCurveTo(a - 0.04, b - 0.3, a + sway + 0.02, b - (front ? 0.5 : 0.58)); ctx.quadraticCurveTo(a + 0.06, b - 0.3, a + 0.08, b); ctx.closePath();
          ctx.fillStyle = ['#5aa348', '#6cb555', '#7ec463'][i % 3]; ctx.fill();
        }
      });
    }
    function drawThing(t, i) {
      const [x, y] = [(t.cell % L.COLS) + 0.5, Math.floor(t.cell / L.COLS) + 0.5];
      if (t.kind === 'flower') {
        if (state.things[i]) return;
        upright(x, y, () => {
          const sway = reduced.matches ? 0 : Math.sin(clock * 2 + i) * 0.06;
          ctx.strokeStyle = '#3f8a4b'; ctx.lineWidth = 0.07; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, 0.4); ctx.quadraticCurveTo(0, 0.1, sway, -0.08); ctx.stroke();
          egg(0.12, 0.24, 0.12, 0.055, '#57a75c', -0.5);
          for (let k = 0; k < 6; k++) disc(sway + Math.cos(k * 1.047) * 0.17, -0.1 + Math.sin(k * 1.047) * 0.17, 0.125, PETALS[t.look]);
          disc(sway, -0.1, 0.115, '#ffc928');
        });
        return;
      }
      const left = 1 - state.things[i] / L.HONEY;
      upright(x, y, () => {
        egg(0, 0.36, 0.34, 0.09, 'rgba(18,50,59,.16)');
        ctx.beginPath(); ctx.moveTo(-0.22, -0.24); ctx.bezierCurveTo(-0.44, -0.06, -0.38, 0.36, -0.16, 0.38); ctx.lineTo(0.16, 0.38); ctx.bezierCurveTo(0.38, 0.36, 0.44, -0.06, 0.22, -0.24); ctx.closePath();
        ctx.fillStyle = left ? '#c98d55' : '#b9a48c'; ctx.fill();
        ctx.fillStyle = left ? '#a96d36' : '#9b8871'; ctx.beginPath(); ctx.roundRect(-0.28, -0.32, 0.56, 0.12, 0.05); ctx.fill();
        if (!left) return;
        ctx.fillStyle = '#ffb81f'; // honey runs over the edge, less and less
        ctx.beginPath(); ctx.moveTo(-0.22, -0.24); ctx.lineTo(0.22, -0.24); ctx.lineTo(0.22, -0.24 + 0.2 * left); ctx.quadraticCurveTo(0.14, -0.1 + 0.2 * left, 0.08, -0.16 + 0.16 * left); ctx.quadraticCurveTo(0.02, 0.06 * left, -0.05, -0.12 + 0.1 * left); ctx.quadraticCurveTo(-0.14, -0.02 + 0.2 * left, -0.22, -0.2 + 0.1 * left); ctx.fill();
        if (state.things[i] > 0) { ctx.beginPath(); ctx.arc(0, 0.04, 0.56, -TURN / 4, -TURN / 4 + TURN * (1 - left)); ctx.lineWidth = 0.1; ctx.lineCap = 'round'; ctx.strokeStyle = '#ffb81f'; ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0.04, 0.56, 0, TURN); ctx.lineWidth = 0.03; ctx.strokeStyle = 'rgba(18,50,59,.35)'; ctx.stroke(); }
      });
    }

    function drawBear() {
      if (state.safe > 0 && !state.over && !reduced.matches && Math.floor(clock * 9) % 2) return;
      const walking = state.k < 1;
      const bob = walking && !reduced.matches ? Math.sin(state.k * Math.PI * 2) * 0.05 : 0;
      const licking = !walking && garden.things.some((t, i) => t.cell === state.to && t.kind === 'honey' && state.things[i] < L.HONEY);
      const face = box.wide ? (state.face + 3) % 4 : state.face; // as one sees it
      upright(state.x + 0.5, state.y + 0.5, () => {
        const jump = state.won && !reduced.matches ? Math.abs(Math.sin(clock * 7)) * 0.2 : 0;
        egg(0, 0.4, 0.3, 0.08, 'rgba(18,50,59,.2)');
        ctx.translate(0, -jump - Math.abs(bob));
        ctx.rotate(bob * 1.2);
        const fur = '#8a5a34';
        const dark = '#6f4526';
        for (const s of [-1, 1]) egg(s * 0.15, 0.36 - Math.max(0, s * bob) * 1.5, 0.11, 0.08, dark); // feet
        egg(0, 0.16, 0.28, 0.25, fur);
        if (face !== 0) egg(face === 1 ? 0.07 : face === 3 ? -0.07 : 0, 0.18, 0.16, 0.16, '#c99a68');
        for (const s of [-1, 1]) egg(s * 0.27, 0.12 + (licking ? -0.1 : s * bob), 0.075, 0.13, dark, s * -0.5); // arms
        for (const s of [-1, 1]) { disc(s * 0.23, -0.36, 0.105, fur); if (face !== 0) disc(s * 0.23, -0.36, 0.055, '#c99a68'); }
        egg(0, -0.17, 0.32, 0.27, fur);
        if (face === 0) return;
        const look = face === 1 ? 0.1 : face === 3 ? -0.1 : 0;
        egg(look, -0.09, 0.15, 0.11, '#e4c096');
        egg(look, -0.14, 0.055, 0.04, INK);
        for (const s of [-1, 1]) disc(look * 0.8 + s * 0.13, -0.22, 0.034, INK);
        ctx.beginPath(); ctx.arc(look, -0.1, 0.06, 0.3, Math.PI - 0.3); ctx.lineWidth = 0.03; ctx.strokeStyle = INK; ctx.stroke();
        if (licking) egg(look, -0.02 + Math.sin(clock * 14) * 0.02, 0.04, 0.06, '#ff7d8e');
      });
      if (licking && Math.random() < 0.12 && !reduced.matches) bits.push({ x: state.x + 0.5 + (Math.random() - 0.5) * 0.5, y: state.y + 0.3, vx: 0, vy: -0.6, r: 0.05, life: 0.5, fill: '#ffb81f' });
    }

    /** What a wasp can see: a fan that ends at hedges. */
    function drawSight(g) {
      const [x, y] = [g.x + 0.5, g.y + 0.5];
      const angry = g.mood !== 'calm' && g.mood !== 'back';
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i <= 14; i++) {
        const a = g.face + (i / 7 - 1) * L.WIDE;
        let far = 0.3;
        while (far < L.SIGHT) { const c = [Math.round(g.x + Math.cos(a) * far), Math.round(g.y + Math.sin(a) * far)]; if (c[0] < 0 || c[1] < 0 || c[0] >= L.COLS || c[1] >= L.ROWS || garden.cells[c[1] * L.COLS + c[0]] === L.HEDGE) break; far += 0.12; }
        ctx.lineTo(x + Math.cos(a) * far, y + Math.sin(a) * far);
      }
      ctx.closePath();
      ctx.fillStyle = angry ? 'rgba(232,51,60,.34)' : night.matches ? 'rgba(255,214,90,.24)' : 'rgba(255,196,0,.32)';
      ctx.fill();
      ctx.lineWidth = 0.03;
      ctx.strokeStyle = angry ? 'rgba(200,20,40,.6)' : 'rgba(214,140,0,.5)';
      ctx.stroke();
    }
    function drawGuard(guard, g) {
      const [x, y] = [g.x + 0.5, g.y + 0.5];
      if (guard.kind === 'nest') {
        const [, a, b] = guard.legs[0];
        upright(a + 0.5, b + 0.5, () => { const shake = g.hidden && !reduced.matches && (g.t + guard.shift) % guard.time > 1.7 ? Math.sin(clock * 40) * 0.03 : 0; egg(0, 0.34, 0.36, 0.09, 'rgba(18,50,59,.16)'); for (const [q, w, col] of [[0.2, 0.38, '#c9a86a'], [0, 0.42, '#d9bb80'], [-0.2, 0.33, '#c9a86a'], [-0.35, 0.2, '#d9bb80']]) egg(shake, q, w, 0.15, col); disc(shake, 0.08, 0.13, '#4a3420'); });
        if (g.hidden) return;
      }
      const hover = reduced.matches ? 0 : Math.sin(clock * 5 + guard.shift * 9) * 0.06;
      egg(x, y + 0.42, 0.17, 0.05, 'rgba(18,50,59,.2)');
      ctx.save();
      ctx.translate(x, y + (box.wide ? 0 : hover));
      ctx.rotate(g.face);
      if (Math.cos(box.wide ? g.face + Math.PI / 2 : g.face) < -0.01) ctx.scale(1, -1);
      const bee = guard.kind === 'bee';
      const flap = reduced.matches ? 0.8 : 0.55 + Math.abs(Math.sin(clock * 38)) * 0.45;
      ctx.globalAlpha = 0.75;
      for (const [a, z] of [[-0.02, 0.24], [-0.14, 0.17]]) egg(a, -0.2, z * 0.5, z * flap, '#e3f4ff', -0.35);
      ctx.globalAlpha = 1;
      if (!bee) { ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-0.3, -0.05); ctx.lineTo(-0.46, 0.02); ctx.lineTo(-0.3, 0.07); ctx.fill(); }
      egg(-0.08, 0, bee ? 0.24 : 0.28, bee ? 0.19 : 0.14, '#ffc928');
      ctx.save();
      ctx.beginPath(); ctx.ellipse(-0.08, 0, bee ? 0.24 : 0.28, bee ? 0.19 : 0.14, 0, 0, TURN); ctx.clip();
      ctx.fillStyle = bee ? '#5b3b28' : INK;
      for (const a of [-0.27, -0.13, 0.01]) ctx.fillRect(a, -0.3, 0.07, 0.6);
      ctx.restore();
      disc(0.19, 0, bee ? 0.14 : 0.125, bee ? '#5b3b28' : '#ffc928');
      disc(0.24, -0.03, 0.055, '#fff');
      disc(0.26, -0.03, 0.03, g.mood === 'calm' || bee ? INK : '#d1122f');
      if (!bee) { ctx.strokeStyle = INK; ctx.lineWidth = 0.035; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0.17, -0.12); ctx.lineTo(0.29, -0.07); ctx.moveTo(0.24, -0.11); ctx.quadraticCurveTo(0.3, -0.25, 0.38, -0.22); ctx.stroke(); } else { ctx.beginPath(); ctx.arc(0.24, 0.03, 0.05, 0.3, 2.2); ctx.strokeStyle = '#ffc928'; ctx.lineWidth = 0.025; ctx.stroke(); }
      ctx.restore();
      if (g.mood === 'start' || g.mood === 'chase') upright(x, y, () => { ctx.font = '800 .62px "Bricolage Grotesque", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 0.14; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.strokeText('!', 0, -0.36); ctx.fillStyle = '#d1122f'; ctx.fillText('!', 0, -0.36); });
    }

    function draw() {
      const { unit, dpr, left, top, wide } = box;
      const dark = night.matches;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = dark ? '#274a3b' : '#a8d582';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.translate(left, top);
      ctx.scale(unit, unit);
      if (wide) { ctx.translate(0, L.COLS); ctx.rotate(-Math.PI / 2); }
      ctx.save();
      ctx.beginPath(); ctx.roundRect(0, 0, L.COLS, L.ROWS, 0.3); ctx.clip();
      drawGround(dark);
      ctx.restore();
      if (way) { ctx.fillStyle = dark ? 'rgba(255,255,255,.6)' : 'rgba(18,50,59,.45)'; for (const c of way) { ctx.beginPath(); ctx.arc((c % L.COLS) + 0.5, Math.floor(c / L.COLS) + 0.5, 0.07, 0, TURN); ctx.fill(); } }
      garden.things.forEach(drawThing);
      garden.cells.forEach((k, c) => { if (k === L.GRASS) drawGrass(c, false); });
      state.guards.forEach((g, i) => { if (garden.guards[i].kind !== 'bee' && !g.hidden) drawSight(g); });
      garden.cells.forEach((k, c) => { if (k === L.HEDGE) drawHedge(c); });
      drawBear();
      garden.cells.forEach((k, c) => { if (k === L.GRASS) drawGrass(c, true); });
      state.guards.forEach((g, i) => drawGuard(garden.guards[i], g));
      for (const p of bits) { ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3)); disc(p.x, p.y, p.r, p.fill); }
      ctx.globalAlpha = 1;
      for (const w of words) upright(w.x, w.y, () => { ctx.globalAlpha = Math.min(1, (1.1 - w.t) * 3); ctx.font = '700 .5px "Bricolage Grotesque", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 0.15; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.strokeText(w.text, 0, -0.5 - w.t * 0.5); ctx.fillStyle = INK; ctx.fillText(w.text, 0, -0.5 - w.t * 0.5); ctx.globalAlpha = 1; });
    }
    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      party = Math.max(0, party - dt);
      if (party && Math.random() < 0.6 && !reduced.matches) burst(Math.random() * L.COLS, Math.random() * L.ROWS, 4);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      for (const w of words) w.t += dt;
      words = words.filter((w) => w.t < 1.1);
      draw();
      if (moving || bits.length || words.length || party) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }
    function burst(x, y, n, fill) { for (let i = 0; i < (reduced.matches ? 2 : n); i++) { const a = Math.random() * TURN; const v = 0.7 + Math.random() * 2; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 0.04 + Math.random() * 0.06, life: 0.3 + Math.random() * 0.35, fill: fill || PETALS[i % 5] }); } }

    return {
      setGarden, layout, toGarden, turned, wake,
      take(i) { const t = garden.things[i]; burst((t.cell % L.COLS) + 0.5, Math.floor(t.cell / L.COLS) + 0.5, 16, t.kind === 'honey' ? '#ffb81f' : PETALS[t.look]); wake(); },
      sting(x, y) { burst(x + 0.5, y + 0.5, 18, '#e8333c'); words.push({ x: x + 0.5, y: y + 0.5, t: 0, text: 'Ouch!' }); wake(); },
      setWay(cells) { way = cells; },
      celebrate() { party = 2; wake(); },
    };
  };
})(window);
