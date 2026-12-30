/* Canvas renderer: the table, balls and lights. One unit is one table unit. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#0d2229';
  const [RED, YELLOW, BLUE, PINK] = ['#e23b3f', '#ffd034', '#58b7e6', '#ff86bf'];
  const LOOKS = [
    { floor: '#2f6b4f', spot: '#387a5b', wall: '#a9d98c', bumper: 'frog', body: '#8fd14f', petals: PINK },
    { floor: '#205f86', spot: '#2a709b', wall: '#a5dcf6', bumper: 'lily', body: '#6fb35a', petals: '#fff' },
    { floor: '#33305f', spot: '#403c74', wall: '#c9bdf5', bumper: 'cloud', body: '#e4e9f2', petals: YELLOW },
  ];

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let table = null;
    let state = null;
    let look = LOOKS[0];
    let flashes = new Map(); // what was hit -> seconds left
    let texts = [];
    let bits = [];
    let trails = [];
    let pull = 0; // of the plunger, 0 to 1
    let shake = 0;
    let unit = 30;
    let left = 0;
    let top = 0;
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() {
      if (!frame) { last = 0; frame = requestAnimationFrame(tick); }
    }

    function setTable(next, nextState) {
      table = next;
      state = nextState;
      look = LOOKS[table.index];
      flashes = new Map();
      texts = [];
      bits = [];
      trails = [];
      pull = 0;
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      unit = Math.min(area.width / L.W, area.height / L.H);
      left = area.left + (area.width - unit * L.W) / 2;
      top = area.top + (area.height - unit * L.H) / 2;
      wake();
    }

    /* ---------- Drawing ---------- */

    function disc(x, y, r, fill) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TURN);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function stroke(points, width, color) {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    function text(words, x, y, size, color, weight = 800) {
      ctx.font = `${weight} ${size}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(words, x, y);
    }

    function flower(x, y, r, open) {
      if (!open) { // a bud
        disc(x, y, r * 0.45, '#7fae76');
        disc(x, y, r * 0.24, look.petals);
        return;
      }
      for (let i = 0; i < 6; i++) disc(x + Math.cos((i * TURN) / 6 + clock * 0.4) * r * 0.62, y + Math.sin((i * TURN) / 6 + clock * 0.4) * r * 0.62, r * 0.42, look.petals);
      disc(x, y, r * 0.4, look.petals === YELLOW ? RED : YELLOW);
    }

    function drawBumper([x, y, r], i) {
      const hit = flashes.get(`bumper${i}`) || 0;
      const s = r * (1 + hit * 0.6);
      disc(x, y + 0.1, r * 1.08, 'rgba(0,0,0,.25)');
      if (hit) { ctx.globalAlpha = hit * 3; disc(x, y, r * 1.5, '#fff'); ctx.globalAlpha = 1; }
      if (look.bumper === 'cloud') {
        disc(x, y, s, look.body);
        for (let k = 0; k < 6; k++) disc(x + Math.cos((k * TURN) / 6) * s * 0.72, y + Math.sin((k * TURN) / 6) * s * 0.72, s * 0.46, hit ? '#fff' : look.body);
        ctx.beginPath(); // lightning
        for (const [px, py] of [[0.15, -0.6], [-0.35, 0.1], [0, 0.1], [-0.15, 0.6], [0.4, -0.12], [0.05, -0.12]]) ctx.lineTo(x + px * s, y + py * s);
        ctx.closePath();
        ctx.fillStyle = hit ? RED : '#ffb300';
        ctx.fill();
        return;
      }
      if (look.bumper === 'lily') {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.arc(x, y, s, 0.35, TURN - 0.25);
        ctx.closePath();
        ctx.fillStyle = hit ? '#a9d98c' : look.body;
        ctx.fill();
        for (let k = 0; k < 8; k++) disc(x + Math.cos((k * TURN) / 8) * s * 0.34, y + Math.sin((k * TURN) / 8) * s * 0.34, s * 0.2, PINK);
        disc(x, y, s * 0.24, YELLOW);
        return;
      }
      disc(x, y, s, look.body); // a frog from above
      const jump = hit ? 0.1 : 0;
      for (const k of [-1, 1]) {
        disc(x + k * s * 0.5, y - s * 0.62 - jump, s * 0.36, look.body);
        disc(x + k * s * 0.5, y - s * 0.66 - jump, s * 0.22, '#fff');
        disc(x + k * s * 0.5, y - s * 0.62 - jump, s * 0.12, INK);
      }
      ctx.beginPath();
      if (hit) { ctx.ellipse(x, y + s * 0.25, s * 0.42, s * 0.34, 0, 0, TURN); ctx.fillStyle = RED; ctx.fill(); } else {
        ctx.arc(x, y - s * 0.05, s * 0.55, 0.45, Math.PI - 0.45);
        ctx.lineWidth = 0.07;
        ctx.lineCap = 'round';
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    }

    function drawTable() {
      // Floor, with the round top.
      ctx.beginPath();
      ctx.moveTo(0.05, L.H);
      ctx.lineTo(0.05, 5);
      ctx.arc(5, 5, 4.95, Math.PI, TURN);
      ctx.lineTo(9.95, L.H);
      ctx.closePath();
      ctx.fillStyle = look.floor;
      ctx.fill();
      ctx.save();
      ctx.clip();
      for (const [x, y, r] of [[1.5, 3, 1.6], [7.5, 6, 2], [2.5, 9.5, 1.8], [5.6, 12, 1.5]]) disc(x, y, r, look.spot);
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      ctx.fillRect(8.9, 5.3, 0.8, 12);
      ctx.restore();

      // Lamps in the top lanes.
      state.lanes.forEach((lit, i) => {
        const x = (table.lanes.xs[i] + table.lanes.xs[i + 1]) / 2;
        const y = table.lanes.y + 1.15;
        ctx.save();
        ctx.translate(x, y);
        if (lit) { ctx.globalAlpha = 0.35; disc(0, 0.02, 0.36, BLUE); ctx.globalAlpha = 1; }
        ctx.beginPath();
        ctx.moveTo(0, -0.3);
        ctx.bezierCurveTo(0.07, -0.18, 0.24, -0.02, 0.24, 0.1);
        ctx.arc(0, 0.1, 0.24, 0, Math.PI);
        ctx.bezierCurveTo(-0.24, -0.02, -0.07, -0.18, 0, -0.3);
        ctx.fillStyle = lit ? BLUE : 'rgba(0,0,0,.28)';
        ctx.fill();
        ctx.restore();
      });

      // Drainpipes: a hole to roll into and the mouth it comes out of.
      for (const { x, y, out } of table.holes) {
        const busy = state.balls.some((b) => b.held);
        disc(x, y, 0.52, '#8d9aa0');
        disc(x, y, 0.4, INK);
        ctx.beginPath();
        ctx.arc(x, y, 0.64, -Math.PI / 2, -Math.PI / 2 + TURN * Math.min(1, (state.visits % 7) / 6));
        ctx.lineWidth = 0.09;
        ctx.strokeStyle = YELLOW;
        ctx.stroke();
        disc(out[0], out[1], 0.4, '#8d9aa0');
        disc(out[0], out[1], 0.29, busy && !reduced.matches && Math.sin(clock * 25) > 0 ? YELLOW : INK);
      }

      // Slings.
      for (const side of [1, -1]) {
        const at = (x, y) => [side > 0 ? x : 2 * L.MID - x, y];
        const hit = flashes.get(`sling${side}`) || 0;
        ctx.beginPath();
        for (const p of [[2.05, 11], [2.05, 12.65], [3.05, 13.3]]) ctx.lineTo(...at(...p));
        ctx.closePath();
        ctx.fillStyle = hit ? '#fff' : PINK;
        ctx.fill();
        const [cx, cy] = at(2.32, 12.45);
        disc(cx, cy, 0.17, hit ? PINK : '#fff');
      }

      // Walls.
      for (const line of table.lines) {
        if (line.id === 'target' || line.gate) continue;
        stroke([[line.x1, line.y1], [line.x2, line.y2]], line.kick ? 0.13 : 0.16, line.kick ? '#fff' : look.wall);
      }
      stroke([[8.9, 5.3], [9.62, 4.58]], 0.06, look.wall);

      // Targets and the flowers they water.
      table.targets.forEach(([x1, y1, x2, y2], i) => {
        const lit = state.targets[i];
        const hit = flashes.get(`target${i}`) || 0;
        stroke([[x1, y1], [x2, y2]], 0.17, hit ? '#fff' : lit ? BLUE : YELLOW);
        const upright = x1 === x2;
        const mx = (x1 + x2) / 2 + (upright ? (x1 < L.MID ? 0.62 : -0.62) : 0);
        const my = (y1 + y2) / 2 + (upright ? 0 : table.index === 2 ? -0.62 : 0.62);
        flower(mx, my, 0.3 + hit * 0.3, lit);
      });

      text(`×${state.times}`, L.MID, 11.2, 0.95, state.times > 1 ? YELLOW : 'rgba(255,255,255,.28)');
      const rest = L.BALLS - state.ball + state.spare;
      text(`Ball ${state.ball}`, L.MID, 16.35, 0.52, 'rgba(255,255,255,.75)', 700);
      for (let i = 0; i < rest; i++) disc(L.MID + (i - (rest - 1) / 2) * 0.5, 16.75, 0.13, '#fff');
      if (state.clock < state.saved && !L.isWaiting(state)) { // lost balls still come back
        ctx.globalAlpha = state.saved - state.clock < 2 && Math.sin(clock * 14) > 0 ? 0.3 : 1;
        text('ball saver', L.MID, 15.75, 0.4, YELLOW, 700);
        ctx.globalAlpha = 1;
      }
    }

    function drawFlippers() {
      for (const flip of state.flips) {
        const [ax, ay] = L.pivot(flip);
        const [tx, ty] = L.tip(flip);
        stroke([[ax, ay + 0.08], [tx, ty + 0.08]], 0.4, 'rgba(0,0,0,.25)');
        const [thick, thin] = [L.FLIP.r * 1.15, L.FLIP.r * 0.8];
        const [nx, ny] = [-(ty - ay) / L.FLIP.length, (tx - ax) / L.FLIP.length];
        disc(ax, ay, thick, YELLOW);
        disc(tx, ty, thin, YELLOW);
        ctx.beginPath();
        ctx.moveTo(ax + nx * thick, ay + ny * thick);
        ctx.lineTo(tx + nx * thin, ty + ny * thin);
        ctx.lineTo(tx - nx * thin, ty - ny * thin);
        ctx.lineTo(ax - nx * thick, ay - ny * thick);
        ctx.fill();
        disc(ax, ay, 0.1, INK);
      }
    }

    function drawPlunger() {
      const y = L.LANE.y + L.R + pull * 0.75;
      stroke([[9.3, y + 0.1], [9.3, L.H]], 0.16, '#8d9aa0');
      stroke([[9.08, y + 0.08], [9.52, y + 0.08]], 0.16, pull > 0 ? RED : '#dfe6e8');
    }

    function drawBalls() {
      if (!reduced.matches) for (const { x, y, t } of trails) { ctx.globalAlpha = t * 0.9; disc(x, y, L.R * (0.4 + t * 2), '#fff'); }
      ctx.globalAlpha = 1;
      for (const b of state.balls) {
        if (b.held) continue;
        const drop = b.lane && b.y > L.LANE.y - 0.2 ? pull * 0.75 : 0;
        disc(b.x + 0.05, b.y + 0.12 + drop, L.R, 'rgba(0,0,0,.3)');
        disc(b.x, b.y + drop, L.R, '#dfe6e8');
        disc(b.x - 0.04, b.y - 0.05 + drop, L.R * 0.78, '#f7fafa');
        disc(b.x - 0.11, b.y - 0.12 + drop, L.R * 0.28, '#fff');
      }
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      const wobble = reduced.matches ? 0 : Math.sin(shake * 40) * shake * 0.25;
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * (left + wobble * unit), dpr * top);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-1, -1, L.W + 2, L.H + 1);
      ctx.clip();
      drawTable();
      table.bumpers.forEach(drawBumper);
      drawPlunger();
      drawBalls();
      drawFlippers();
      for (const p of bits) {
        ctx.globalAlpha = Math.min(1, p.life * 4);
        disc(p.x, p.y, p.r, p.fill);
      }
      for (const t of texts) {
        ctx.globalAlpha = Math.min(1, t.life * 3);
        ctx.lineJoin = 'round';
        ctx.lineWidth = 0.18;
        ctx.strokeStyle = INK;
        ctx.font = `800 ${t.size}px "Bricolage Grotesque", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(t.words, t.x, t.y);
        text(t.words, t.x, t.y, t.size, '#fff');
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function show(event) {
      const { type, x, y } = event;
      const key = { bumper: `bumper${event.i}`, sling: `sling${event.side}`, target: `target${event.i}`, flower: `target${event.i}` }[type];
      if (key) flashes.set(key, 0.22);
      const big = { flower: '', lane: '', hole: '', times: `×${state.times}`, watered: 'All watered!', extra: 'Extra ball!', multi: 'Multiball!', saved: 'Ball saved!' }[type];
      if (type === 'multi' || type === 'extra' || type === 'saved') texts.push({ words: big, x: L.MID, y: 9.9, life: 1.6, size: 1 });
      else if (big !== undefined) texts.push({ words: big || `${event.points}`, x: Math.max(1.4, Math.min(8, x)), y: y - 0.5, life: 1, size: big ? 0.8 : 0.55 });
      if (type === 'flower' || type === 'watered') {
        for (let i = 0; i < (reduced.matches ? 4 : type === 'watered' ? 40 : 10); i++) {
          const a = Math.random() * TURN;
          const v = 1 + Math.random() * 4;
          bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 2, r: 0.05 + Math.random() * 0.08, fill: BLUE, life: 0.4 + Math.random() * 0.5 });
        }
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      frame = 0;
      const moving = onFrame(dt);
      clock += dt;
      shake = Math.max(0, shake - dt);
      for (const [key, t] of flashes) if (t - dt <= 0) flashes.delete(key); else flashes.set(key, t - dt);
      for (const t of texts) { t.life -= dt; t.y -= dt * 0.8; }
      texts = texts.filter((t) => t.life > 0);
      for (const p of bits) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 9 * dt; p.life -= dt; }
      bits = bits.filter((p) => p.life > 0);
      for (const t of trails) t.t -= dt * 1.6;
      trails = trails.filter((t) => t.t > 0);
      if (moving) for (const b of state.balls) if (!b.held && Math.hypot(b.vx, b.vy) > 9) trails.push({ x: b.x, y: b.y, t: 0.22 });
      draw();
      if (moving || bits.length || texts.length || flashes.size || shake || trails.length) { if (!frame) frame = requestAnimationFrame(tick); } else last = 0;
    }

    return {
      setTable, layout, show, wake,
      setPull(value) { pull = value; wake(); },
      shake() { shake = 0.3; wake(); },
      middle: () => left + (unit * L.W) / 2,
    };
  };
})(window);
