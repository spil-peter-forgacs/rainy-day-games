/* Draws the golf course. The lawn is 10 by 15; on a wide screen it is turned a quarter, so one plays to the right. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const MARGIN = 0.55; // garden round the course

  root.createView = function (canvas, stage) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let turned = false;
    let u = 30;
    let area = { x: 0, y: 0, w: 1, h: 1 };
    let ground = null; // everything that stands still, drawn once
    let trail = [];
    let rings = []; // { x, y, t, color }
    let crop = [0, 0, L.W, L.H]; // the part of the lawn that is used

    /** From the lawn to the screen. */
    const see = (x, y) => (turned ? [area.x + (crop[3] - y) * u, area.y + (x - crop[0]) * u] : [area.x + (x - crop[0]) * u, area.y + (y - crop[1]) * u]);
    /** A way on the screen as a way on the lawn. */
    const back = (dx, dy) => (turned ? [dy / u, -dx / u] : [dx / u, dy / u]);

    function resize() {
      if (!level) return;
      const box = stage.getBoundingClientRect();
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      turned = box.width > box.height;
      const xs = level.edge.map((p) => p[0]);
      const ys = level.edge.map((p) => p[1]);
      crop = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN - 0.3, Math.max(...xs) + MARGIN, Math.max(...ys) + MARGIN];
      let [w, h] = [crop[2] - crop[0], crop[3] - crop[1]];
      if (turned) [w, h] = [h, w];
      u = Math.min(box.width / w, box.height / h, 62);
      area = { x: box.left + (box.width - w * u) / 2, y: box.top + (box.height - h * u) / 2, w: w * u, h: h * u };
      ground = null;
    }

    function shape(g, points, close = true) { g.beginPath(); points.forEach(([x, y], i) => { const [a, b] = see(x, y); if (i) g.lineTo(a, b); else g.moveTo(a, b); }); if (close) g.closePath(); }
    function zone(g, [x, y, rx, ry, square]) {
      const [a, b] = see(x, y);
      const [p, q] = turned ? [ry * u, rx * u] : [rx * u, ry * u];
      g.beginPath();
      if (square) g.roundRect(a - p, b - q, 2 * p, 2 * q, Math.min(p, q) * 0.45); else g.ellipse(a, b, p, q, 0, 0, TURN);
    }
    const disc = (g, x, y, r, fill) => { g.beginPath(); g.arc(x, y, r, 0, TURN); g.fillStyle = fill; g.fill(); };

    function drawGround() {
      ground = document.createElement('canvas');
      ground.width = canvas.width;
      ground.height = canvas.height;
      const g = ground.getContext('2d');
      g.scale(canvas.dpr, canvas.dpr);
      const random = S.rng(level.number + 9);
      g.save();
      g.beginPath();
      g.roundRect(area.x, area.y, area.w, area.h, 22);
      g.clip();
      g.fillStyle = '#4f8a4a';
      g.fillRect(area.x, area.y, area.w, area.h);
      for (let i = 0; i < 90; i++) { // the garden outside
        const [x, y] = [area.x + random() * area.w, area.y + random() * area.h];
        if (random() < 0.45) { const c = ['#ff86bf', '#fff', '#ffd034', '#b88af0'][Math.floor(random() * 4)]; for (let a = 0; a < 5; a++) disc(g, x + Math.cos(a * 1.257) * u * 0.1, y + Math.sin(a * 1.257) * u * 0.1, u * 0.075, c); disc(g, x, y, u * 0.06, '#f0a020'); } else disc(g, x, y, u * (0.12 + random() * 0.14), ['#5d9a55', '#437c42', '#6aa85e'][Math.floor(random() * 3)]);
      }
      // The lawn, mown in stripes, with a wooden edge.
      shape(g, level.edge);
      g.lineJoin = 'round';
      g.lineWidth = u * 0.5;
      g.strokeStyle = 'rgba(20,50,30,.35)';
      g.stroke();
      g.save();
      g.clip();
      g.fillStyle = '#9ed36f';
      g.fillRect(area.x, area.y, area.w, area.h);
      g.fillStyle = '#93c965';
      for (let i = 0; i < 16; i += 2) if (turned) g.fillRect(area.x + i * u, area.y, u, area.h); else g.fillRect(area.x, area.y + i * u, area.w, u);
      for (const [x, y, w, h, px, py] of level.slopes) { // arrows show where it goes down
        const [a, b] = see(x, y);
        const [c, d] = see(x + w, y + h);
        g.save();
        g.beginPath();
        g.rect(Math.min(a, c), Math.min(b, d), Math.abs(c - a), Math.abs(d - b));
        g.fillStyle = 'rgba(40,90,60,.28)';
        g.fill();
        g.clip();
        const way = Math.atan2(py, px);
        g.strokeStyle = 'rgba(255,255,255,.62)';
        g.lineWidth = u * 0.09;
        g.lineCap = 'round';
        for (let sx = x + 0.6; sx < x + w; sx += 1.1) for (let sy = y + 0.6; sy < y + h; sy += 1.1) { g.beginPath(); [[-0.2 - 0.12, -0.2], [0.05, 0], [-0.2 - 0.12, 0.2]].forEach(([p, q], i) => { const [e, f] = see(sx + Math.cos(way) * p - Math.sin(way) * q, sy + Math.sin(way) * p + Math.cos(way) * q); if (i) g.lineTo(e, f); else g.moveTo(e, f); }); g.stroke(); }
        g.restore();
      }
      for (const z of level.sand) { zone(g, z); g.fillStyle = '#ecd596'; g.fill(); g.lineWidth = u * 0.12; g.strokeStyle = '#d9bd77'; g.stroke(); for (let i = 0; i < 26; i++) { const [a, b] = see(z[0] + (random() - 0.5) * z[2] * 1.3, z[1] + (random() - 0.5) * z[3] * 1.3); disc(g, a, b, u * 0.035, '#c9a95f'); } }
      for (const z of level.water) { zone(g, z); g.fillStyle = '#5fb2df'; g.fill(); g.lineWidth = u * 0.14; g.strokeStyle = '#e6d9b0'; g.stroke(); }
      g.restore();
      const wood = (path) => { for (const [c, w] of [['#5f3c20', 0.34], ['#a9713f', 0.25], ['#c98f58', 0.09]]) { path(); g.lineCap = 'round'; g.lineWidth = u * w; g.strokeStyle = c; g.stroke(); } };
      for (const block of level.blocks) {
        shape(g, block);
        g.fillStyle = '#3f8a4c';
        g.fill();
        g.save();
        g.clip();
        const xs = block.map((p) => p[0]);
        const ys = block.map((p) => p[1]);
        for (let i = 0; i < 70; i++) { const [a, b] = see(Math.min(...xs) + random() * (Math.max(...xs) - Math.min(...xs)), Math.min(...ys) + random() * (Math.max(...ys) - Math.min(...ys))); disc(g, a, b, u * (0.1 + random() * 0.1), ['#4f9d5b', '#35793f', '#5fae68'][i % 3]); if (i % 9 === 0) disc(g, a, b, u * 0.09, i % 2 ? '#fff' : '#ff86bf'); }
        g.restore();
        wood(() => shape(g, block));
      }
      wood(() => shape(g, level.edge));
      for (const [a, b, c, d] of level.walls) wood(() => shape(g, [[a, b], [c, d]], false));
      for (const [x, y, r] of level.rocks) { const [a, b] = see(x, y); disc(g, a + u * 0.06, b + u * 0.09, r * u, 'rgba(20,50,30,.3)'); disc(g, a, b, r * u, '#8a9299'); disc(g, a - r * u * 0.18, b - r * u * 0.2, r * u * 0.68, '#a5adb3'); disc(g, a - r * u * 0.34, b - r * u * 0.38, r * u * 0.24, '#c5cbd0'); }
      level.moles.forEach(([a, b, c, d]) => { for (const [x, y] of [[a, b], [c, d]]) { const [p, q] = see(x, y); disc(g, p, q, u * 0.5, '#8a5f3c'); for (let i = 0; i < 9; i++) disc(g, p + Math.cos(i * 0.7) * u * 0.42, q + Math.sin(i * 0.7) * u * 0.42, u * 0.13, i % 2 ? '#9c6e47' : '#7a5233'); disc(g, p, q, u * 0.33, '#3a2516'); } });
      const [tx, ty] = see(...level.tee);
      g.beginPath();
      g.arc(tx, ty, u * 0.42, 0, TURN);
      g.lineWidth = u * 0.07;
      g.strokeStyle = 'rgba(255,255,255,.7)';
      g.stroke();
      const [cx, cy] = see(...level.cup);
      disc(g, cx, cy, u * (L.CUP + 0.06), 'rgba(255,255,255,.75)');
      disc(g, cx, cy, u * L.CUP, '#23402c');
      g.restore();
    }

    function drawMill([x, y, long, n, turn], t) {
      const [a, b] = see(x, y);
      disc(ctx, a + u * 0.06, b + u * 0.1, u * 0.5, 'rgba(20,50,30,.3)');
      for (let i = 0; i < n; i++) {
        const angle = (t * turn + i / n) * TURN + (turned ? Math.PI / 2 : 0);
        ctx.save();
        ctx.translate(a, b);
        ctx.rotate(angle);
        ctx.fillStyle = 'rgba(20,50,30,.22)';
        ctx.fillRect(u * 0.3, u * 0.05, (long - 0.3) * u, u * 0.24);
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(u * 0.3, -u * 0.12, (long - 0.3) * u, u * 0.26);
        ctx.strokeStyle = '#e23b3f';
        ctx.lineWidth = u * 0.055;
        ctx.strokeRect(u * 0.3, -u * 0.12, (long - 0.3) * u, u * 0.26);
        for (let k = 1; k < 5; k++) ctx.fillRect(u * (0.3 + ((long - 0.3) * k) / 5) - 1, -u * 0.12, 2, u * 0.26);
        ctx.restore();
      }
      disc(ctx, a, b, u * 0.44, '#8f2329');
      disc(ctx, a, b, u * 0.35, '#e2504a');
      disc(ctx, a, b, u * 0.13, '#ffd034');
    }

    /** `aim` holds { angle, power, path, hint } while somebody aims. */
    function draw(state, { aim, clock, dt, cursor }) {
      const dpr = canvas.dpr || 1;
      if (!ground) drawGround();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(ground, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const t = reduced.matches ? 0 : clock;
      for (const z of level.water) { // small waves, and somebody who lives there
        const [a, b] = see(z[0], z[1]);
        const [p, q] = turned ? [z[3], z[2]] : [z[2], z[3]];
        ctx.strokeStyle = 'rgba(255,255,255,.5)';
        ctx.lineWidth = u * 0.055;
        for (let i = -1; i < 2; i++) { const [x, y] = [a + (i * 0.45 + Math.sin(t * 0.7 + i) * 0.08) * p * u, b + ((i % 2) * 0.35 + 0.1) * q * u]; ctx.beginPath(); ctx.moveTo(x - u * 0.24, y); ctx.quadraticCurveTo(x - u * 0.12, y - u * 0.12, x, y); ctx.quadraticCurveTo(x + u * 0.12, y + u * 0.12, x + u * 0.24, y); ctx.stroke(); }
        if (Math.min(p, q) > 0.8) S.draw(ctx, 'duck', a + Math.sin(t * 0.35) * p * u * 0.35, b + u * 0.3 + Math.sin(t * 1.7) * u * 0.04, u * Math.min(1.3, Math.min(p, q) * 0.75), 0, Math.cos(t * 0.35) < 0);
      }
      // Way of the ball, and rings where something happened.
      if (state.rolling && dt) { trail.push([state.x, state.y]); if (trail.length > 26) trail.shift(); } else if (trail.length) trail.shift();
      trail.forEach(([x, y], i) => { const [a, b] = see(x, y); disc(ctx, a, b, u * L.BALL * 0.75 * (i / trail.length), 'rgba(255,255,255,.28)'); });
      for (const r of rings) { r.t += dt; const [a, b] = see(r.x, r.y); ctx.beginPath(); ctx.arc(a, b, u * (0.25 + r.t * 1.6), 0, TURN); ctx.globalAlpha = Math.max(0, 1 - r.t * 1.8); ctx.lineWidth = u * 0.09; ctx.strokeStyle = r.color; ctx.stroke(); ctx.globalAlpha = 1; }
      rings = rings.filter((r) => r.t < 0.55);

      if (aim) {
        const [bx, by] = see(state.x, state.y);
        if (aim.path) for (let i = 1; i < aim.path.length; i++) { const [a, b] = see(...aim.path[i]); disc(ctx, a, b, u * 0.085, 'rgba(255,255,255,.92)'); }
        const [ex, ey] = see(state.x + Math.cos(aim.angle), state.y + Math.sin(aim.angle));
        const way = Math.atan2(ey - by, ex - bx);
        const long = u * (0.5 + aim.power * 2.1);
        const color = aim.hint ? '#d6336c' : `hsl(${Math.round(130 - aim.power * 125)} 75% 45%)`;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(way);
        for (const [c, w] of [['#fff', 0.36], [color, 0.2]]) { ctx.beginPath(); ctx.moveTo(u * 0.42, 0); ctx.lineTo(long, 0); ctx.moveTo(long - u * 0.3, -u * 0.27); ctx.lineTo(long, 0); ctx.lineTo(long - u * 0.3, u * 0.27); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = u * w; ctx.strokeStyle = c; ctx.stroke(); }
        ctx.restore();
      }
      if (!state.over) {
        const [a, b] = see(state.x, state.y);
        if (!state.rolling && !aim) { ctx.beginPath(); ctx.arc(a, b, u * (0.42 + (reduced.matches ? 0 : Math.sin(t * 4) * 0.06)), 0, TURN); ctx.lineWidth = u * 0.08; ctx.strokeStyle = cursor ? '#d6336c' : 'rgba(255,255,255,.95)'; ctx.stroke(); }
        disc(ctx, a + u * 0.06, b + u * 0.09, u * L.BALL * 1.05, 'rgba(20,50,30,.35)');
        disc(ctx, a, b, u * L.BALL * 1.12, '#dfe6e8');
        disc(ctx, a - u * 0.03, b - u * 0.04, u * L.BALL * 0.92, '#ffffff');
      }
      for (const [x, y, r] of level.mushrooms) {
        const [a, b] = see(x, y);
        disc(ctx, a + u * 0.06, b + u * 0.1, r * u, 'rgba(20,50,30,.3)');
        disc(ctx, a, b, r * u, '#c9333a');
        disc(ctx, a - r * u * 0.06, b - r * u * 0.08, r * u * 0.88, '#e8474c');
        for (const [p, q, s] of [[0, 0, 0.22], [0.55, 0.1, 0.15], [-0.48, 0.3, 0.16], [-0.2, -0.55, 0.15], [0.32, -0.5, 0.12], [0.18, 0.56, 0.14]]) disc(ctx, a + p * r * u, b + q * r * u, s * r * u, '#fff');
      }
      for (const [a, b, c, d] of L.moving({ ...level, mills: [] }, state.t)) {
        const [p, q] = [see(a, b), see(c, d)];
        for (const [color, w, dash] of [['#12323b', 0.36], ['#fff', 0.25], ['#e23b3f', 0.25, [u * 0.25, u * 0.25]]]) { ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(...q); ctx.lineCap = dash ? 'butt' : 'round'; ctx.setLineDash(dash || []); ctx.lineWidth = u * w; ctx.strokeStyle = color; ctx.stroke(); ctx.setLineDash([]); }
      }
      for (const mill of level.mills) drawMill(mill, state.t);
      // The flag waves in front of everything.
      const [cx, cy] = see(...level.cup);
      const high = u * 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx, cy - high);
      ctx.lineWidth = u * 0.09;
      ctx.strokeStyle = '#fff';
      ctx.stroke();
      const f = Math.sin(t * 3) * u * 0.07;
      ctx.beginPath();
      ctx.moveTo(cx, cy - high);
      ctx.quadraticCurveTo(cx + u * 0.35, cy - high - f, cx + u * 0.72, cy - high * 0.82 + f);
      ctx.quadraticCurveTo(cx + u * 0.35, cy - high * 0.66 + f, cx, cy - high * 0.6);
      ctx.fillStyle = '#d6336c';
      ctx.fill();
    }

    return {
      draw, resize, back,
      setLevel(l) { level = l; trail = []; rings = []; resize(); },
      ring(x, y, color) { rings.push({ x, y, t: 0, color }); },
      get busy() { return rings.length > 0 || trail.length > 0; },
      get unit() { return u; },
      get lively() { return level && (level.lively || level.water.length > 0); },
    };
  };
})(window);
