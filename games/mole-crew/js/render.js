/* Draws the storeys and the moles in them. One unit is one cell of the ground. */
(function (root) {
  'use strict';

  const L = root.Logic;
  const TURN = Math.PI * 2;
  const INK = '#12323b';
  const FINE = 4; // pixels for a cell in the picture of the ground
  const HELMET = { walk: '#ffc93c', fall: '#ffc93c', dig: '#ff8a3c', tunnel: '#e2503f', build: '#3f9fe0', stop: '#d6336c' };

  /** A mole standing on 0,0, seven units high, looking to the right. */
  function drawMole(ctx, state, { t = 0, umbrella = false, dir = 1, job = '' } = {}) {
    const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const egg = (x, y, a, b, fill, turn = 0) => { ctx.beginPath(); ctx.ellipse(x, y, a, b, turn, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const line = (points, color, width) => { ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = ctx.lineJoin = 'round'; ctx.stroke(); };
    ctx.save();
    ctx.scale(dir, 1);
    const kind = job || state;
    const swing = state === 'walk' ? Math.sin(t * 13) : 0;
    const open = umbrella && state === 'fall';
    if (umbrella && !open) line([[-2.3, -1], [-1.1, -5.6]], '#8a3fd6', 0.8);
    if (state !== 'fall') { egg(0.9 + swing * 0.9, -0.35, 1, 0.5, '#f0a9a0'); egg(-0.8 - swing * 0.9, -0.35, 1, 0.5, '#f0a9a0'); } else { egg(1, 0, 0.6, 0.8, '#f0a9a0'); egg(-0.8, 0, 0.6, 0.8, '#f0a9a0'); }
    egg(0, -2.8, 2.35, 2.7, '#6d5a6e');
    egg(0.6, -2.2, 1.5, 1.8, '#95809a');
    egg(2.3, -3.6, 0.95, 0.7, '#ff86a8', -0.2);
    disc(1, -4.2, 0.62, '#fff');
    disc(1.2, -4.2, 0.34, INK);
    // The helmet tells the job.
    ctx.beginPath(); ctx.arc(0, -4.7, 2.05, Math.PI, 0); ctx.fillStyle = HELMET[kind] || HELMET.walk; ctx.fill();
    line([[-2.1, -4.7], [2.7, -4.7]], HELMET[kind] || HELMET.walk, 0.55);
    disc(1.2, -5.6, 0.5, '#fff6cf');
    if (state === 'dig') { const k = Math.abs(Math.sin(t * 9)) * 1.4; line([[1.6, -3.4 + k], [1.6, 0.2 + k]], '#8a5a33', 0.5); ctx.fillStyle = '#c5d0d6'; ctx.beginPath(); ctx.roundRect(0.7, 0.1 + k, 1.8, 1.6, 0.5); ctx.fill(); } else if (state === 'tunnel') { const a = Math.sin(t * 11) * 0.6; ctx.save(); ctx.translate(1.2, -2.6); ctx.rotate(a); line([[0, 0], [2.8, -1.2]], '#8a5a33', 0.5); line([[2.1, -2.6], [2.9, -1.2], [3, 0.4]], '#c5d0d6', 0.65); ctx.restore(); } else if (state === 'build') { const a = Math.max(0, Math.sin(t * 10)) * 0.7; ctx.save(); ctx.translate(1.2, -2.6); ctx.rotate(-a); line([[0, 0], [2, -0.4]], '#8a5a33', 0.5); line([[2, -1.1], [2, 0.4]], '#7d8b94', 1); ctx.restore(); line([[-3, -1.2], [-0.6, -1.9]], '#d9a45a', 0.8); } else if (state === 'stop') { line([[-0.6, -2.8], [-3.2, -3.6]], '#f0a9a0', 0.8); line([[0.6, -2.8], [3.4, -3.6]], '#f0a9a0', 0.8); } else if (!open) line([[0.5, -2.6], [1.5 - swing * 0.6, -1.6]], '#f0a9a0', 0.75);
    if (open) {
      line([[1.2, -2.6], [1.2, -9]], '#7b5330', 0.4);
      ctx.beginPath(); ctx.moveTo(-3.6, -8.4); ctx.quadraticCurveTo(-3, -12, 1.2, -12); ctx.quadraticCurveTo(5.4, -12, 6, -8.4);
      for (let i = 0; i < 4; i++) ctx.quadraticCurveTo(6 - i * 2.4 - 1.2, -9.5, 6 - (i + 1) * 2.4, -8.4);
      ctx.fillStyle = '#a35cec'; ctx.fill();
    }
    ctx.restore();
  }

  root.createRenderer = function (canvas, onFrame) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const night = root.matchMedia('(prefers-color-scheme: dark)');
    let level = null;
    let state = null;
    let box = { unit: 4, left: 0, top: 0, w: 0, h: 0, dpr: 1 };
    const earth = document.createElement('canvas');
    earth.width = L.W * FINE;
    earth.height = L.H * FINE;
    const g = earth.getContext('2d');
    let bits = [];
    let words = [];
    let job = '';
    let clock = 0;
    let ends = []; // moles at the end of their way: going in, or turned over
    let [last, frame] = [0, 0];

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
    function setLevel(next, nextState) { level = next; state = nextState; bits = []; words = []; ends = []; job = ''; place(); paint(0, 0, L.W - 1, L.H - 1); wake(); }
    function layout(area) {
      box.dpr = Math.min(root.devicePixelRatio || 1, 3);
      box.w = area.width;
      box.h = area.height;
      canvas.width = Math.round(area.width * box.dpr);
      canvas.height = Math.round(area.height * box.dpr);
      if (level) place();
      wake();
    }
    function place() {
      box.unit = Math.min(box.w / (L.W - 3), box.h / (level.rows + 5), 8);
      box.left = (box.w - box.unit * L.W) / 2;
      box.top = Math.max(box.unit * 4, (box.h - box.unit * level.rows) * 0.45);
    }
    const toCell = (px, py) => [(px - box.left) / box.unit, (py - box.top) / box.unit];
    const noise = (x, y, k = 1) => { const v = Math.sin(x * 12.9898 * k + y * 78.233 + level.floors[0]) * 43758.5453; return v - Math.floor(v); };

    const colors = () => (night.matches
      ? { earth: ['#6b4a30', '#74523a'], deep: '#5b3e28', stone: ['#5d6c75', '#66767f'], wood: ['#c08a45', '#a87535'], grass: '#4c9a5b', grass2: '#3c8049', sky: ['#1b3a4d', '#24464f'], cave: ['#27353c', '#2e3a3a'] }
      : { earth: ['#b07b4c', '#b98555'], deep: '#9c6a3f', stone: ['#8fa0a8', '#9aabb3'], wood: ['#e0ad62', '#c98f45'], grass: '#6fbf5a', grass2: '#57a546', sky: ['#aee0f2', '#d9f0f2'], cave: ['#e6efe4', '#f3ead2'] });
    /** Paints some cells of the ground; only what has changed while playing. */
    function paint(x0, y0, x1, y1) {
      const c = colors();
      for (let y = Math.max(0, y0); y <= Math.min(L.H - 1, y1); y++) {
        for (let x = Math.max(0, x0); x <= Math.min(L.W - 1, x1); x++) {
          const kind = state.cells[y * L.W + x];
          g.clearRect(x * FINE, y * FINE, FINE, FINE);
          if (kind === L.AIR || kind === L.WATER) continue;
          const above = y > 0 ? state.cells[(y - 1) * L.W + x] : L.STONE;
          const r = noise(x, y);
          if (kind === L.EARTH) g.fillStyle = above === L.AIR ? (r < 0.5 ? c.grass : c.grass2) : r < 0.05 ? c.deep : c.earth[(Math.floor(x / 3) + Math.floor(y / 2)) % 2];
          else if (kind === L.STONE) g.fillStyle = c.stone[(Math.floor((x + (Math.floor(y / 4) % 2) * 3) / 6) + Math.floor(y / 4)) % 2]; else g.fillStyle = c.wood[x % 4 === 0 ? 1 : 0];
          g.fillRect(x * FINE, y * FINE, FINE, FINE);
          if (kind === L.EARTH && above === L.AIR && r > 0.55) { g.fillStyle = c.grass; g.fillRect(x * FINE + 1, y * FINE - 2, 1, 2); }
          if (kind === L.EARTH && y > 1 && above === L.EARTH && state.cells[(y - 2) * L.W + x] === L.AIR && r < 0.6) { g.fillStyle = c.grass2; g.fillRect(x * FINE, y * FINE, FINE, 2); }
        }
      }
    }

    function door(x, y) {
      ctx.save();
      ctx.translate(x + 0.5, y + 1);
      ctx.fillStyle = '#7b4a24';
      ctx.beginPath(); ctx.moveTo(-4.6, 0); ctx.lineTo(-4.6, -4.6); ctx.arc(0, -4.6, 4.6, Math.PI, 0); ctx.lineTo(4.6, 0); ctx.fill();
      ctx.fillStyle = '#ffd97a';
      ctx.beginPath(); ctx.moveTo(-3.4, 0); ctx.lineTo(-3.4, -4.4); ctx.arc(0, -4.4, 3.4, Math.PI, 0); ctx.lineTo(3.4, 0); ctx.fill();
      ctx.globalAlpha = 0.35 + Math.sin(clock * 3) * 0.1;
      ctx.beginPath(); ctx.arc(0, -4, 7.5, 0, TURN); ctx.fillStyle = '#ffd97a'; ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#d6336c';
      ctx.beginPath(); ctx.moveTo(0, -6.6); ctx.bezierCurveTo(-1.6, -8.4, -3, -6.4, 0, -4.4); ctx.bezierCurveTo(3, -6.4, 1.6, -8.4, 0, -6.6); ctx.fill();
      ctx.restore();
    }
    function hatch({ x, y }) {
      ctx.save();
      ctx.translate(x + 0.5, y - 3.5);
      ctx.fillStyle = '#7b4a24';
      ctx.beginPath(); ctx.roundRect(-6, -2, 12, 2.6, 0.8); ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillRect(-4, -1.2, 8, 1.8);
      ctx.fillStyle = '#c98f52';
      ctx.save(); ctx.translate(-4, 0.6); ctx.rotate(0.35); ctx.fillRect(-0.6, 0, 1.2, 3.6); ctx.restore();
      ctx.save(); ctx.translate(4, 0.6); ctx.rotate(-0.35); ctx.fillRect(-0.6, 0, 1.2, 3.6); ctx.restore();
      ctx.restore();
    }
    function water() {
      ctx.fillStyle = night.matches ? 'rgba(47,118,150,.95)' : 'rgba(75,163,214,.92)';
      for (let y = 1; y < level.rows; y++) {
        let from = -1;
        for (let x = 0; x <= L.W; x++) {
          const wet = x < L.W && state.cells[y * L.W + x] === L.WATER;
          if (wet && from < 0) from = x;
          if (!wet && from >= 0) {
            const surface = state.cells[(y - 1) * L.W + from] !== L.WATER;
            if (surface) { ctx.beginPath(); ctx.moveTo(from, y + 1.05); for (let k = from; k <= x; k += 0.5) ctx.lineTo(k, y + 0.35 + Math.sin(k * 1.3 + clock * 3) * 0.28); ctx.lineTo(x, y + 1.05); ctx.fill(); } else ctx.fillRect(from, y, x - from, 1.05);
            from = -1;
          }
        }
      }
    }

    function tick(now) {
      frame = 0;
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
      last = now;
      if (!reduced.matches) clock += dt;
      const more = onFrame(dt);
      if (!level) return;
      const c = colors();
      const u = box.unit * box.dpr;
      ctx.setTransform(box.dpr, 0, 0, box.dpr, 0, 0);
      // Sky above, ground below, and the storeys in between.
      const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, box.top));
      sky.addColorStop(0, c.sky[0]);
      sky.addColorStop(1, c.sky[1]);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, box.w, box.h);
      ctx.fillStyle = c.earth[0];
      ctx.fillRect(0, box.top, box.w, box.h);
      ctx.fillStyle = c.grass;
      ctx.beginPath();
      ctx.moveTo(0, box.top + box.unit * 2);
      for (let x = 0; x <= box.w + 10; x += 10) ctx.lineTo(x, box.top - box.unit * (0.6 + Math.sin(x / 47) * 0.5));
      ctx.lineTo(box.w, box.top + box.unit * 2);
      ctx.fill();
      ctx.setTransform(u, 0, 0, u, box.left * box.dpr, box.top * box.dpr);
      const cave = ctx.createLinearGradient(0, 0, 0, level.rows);
      cave.addColorStop(0, c.cave[0]);
      cave.addColorStop(1, c.cave[1]);
      ctx.fillStyle = cave;
      ctx.fillRect(1, 1, L.W - 2, level.rows - 3);
      ctx.imageSmoothingEnabled = box.unit * box.dpr < FINE;
      ctx.drawImage(earth, 0, 0, L.W * FINE, level.rows * FINE, 0, 0, L.W, level.rows);
      ctx.imageSmoothingEnabled = true;
      hatch(level.from);
      door(level.exit.x, level.exit.y);
      const list = L.active(state);
      for (const m of list) {
        ctx.save();
        ctx.translate(m.x + 0.5, m.y + 1);
        if (job && L.can(level, state, m, job)) { ctx.beginPath(); ctx.arc(0, -3.2, 5.2 + Math.sin(clock * 6) * 0.4, 0, TURN); ctx.strokeStyle = '#d6336c'; ctx.lineWidth = 0.7; ctx.stroke(); }
        drawMole(ctx, m.state, { t: state.tick / L.TICKS + m.x * 0.01, umbrella: m.umbrella, dir: m.dir });
        ctx.restore();
      }
      ends = ends.filter((e) => (e.t += dt) < 0.9);
      for (const e of ends) { ctx.save(); ctx.translate(e.x + 0.5, e.y + 1); ctx.globalAlpha = 1 - e.t / 0.9; if (e.home) { ctx.translate(0, -e.t * 3); ctx.scale(1 - e.t * 0.6, 1 - e.t * 0.6); } else { ctx.translate(0, -3); ctx.rotate(e.t * 5); ctx.translate(0, 3 - e.t * 4); } drawMole(ctx, 'fall', {}); ctx.restore(); }
      water();
      bits = bits.filter((b) => (b.t += dt) < b.life);
      for (const b of bits) { ctx.globalAlpha = 1 - b.t / b.life; ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(b.x + b.vx * b.t, b.y + b.vy * b.t + b.t * b.t * 30, b.r, 0, TURN); ctx.fill(); ctx.globalAlpha = 1; }
      words = words.filter((w) => (w.t += dt) < 1.2);
      ctx.textAlign = 'center';
      ctx.font = "800 5px 'Bricolage Grotesque', sans-serif";
      for (const w of words) { ctx.globalAlpha = Math.min(1, 2.4 - w.t * 2); ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.strokeStyle = INK; ctx.strokeText(w.text, w.x, w.y - w.t * 6); ctx.fillStyle = '#ffe27a'; ctx.fillText(w.text, w.x, w.y - w.t * 6); ctx.globalAlpha = 1; }
      if (more || bits.length || words.length || ends.length || (job && !reduced.matches)) frame = requestAnimationFrame(tick); else last = 0;
    }
    function burst(x, y, list, count = 8, speed = 14) { for (let i = 0; i < count; i++) { const a = Math.random() * TURN; const v = speed * (0.4 + Math.random() * 0.6); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8, r: 0.35 + Math.random() * 0.5, color: list[i % list.length], t: 0, life: 0.4 + Math.random() * 0.4 }); } wake(); }
    return {
      layout, setLevel, wake, burst, paint, toCell, unit: () => box.unit,
      setJob(next) { job = next; wake(); },
      word(x, y, text) { words.push({ x, y: y - 8, text, t: 0 }); wake(); },
      leave(x, y, home) { ends.push({ x, y, home, t: 0 }); wake(); },
    };
  };
  /** A mole with a job, for the buttons. */
  root.createRenderer.icon = function (canvas, job) {
    const ctx = canvas.getContext('2d');
    canvas.width = canvas.height = 120;
    const open = job === 'umbrella';
    ctx.setTransform(open ? 9 : 13, 0, 0, open ? 9 : 13, open ? 52 : 56, open ? 116 : 104);
    drawMole(ctx, open ? 'fall' : job, { t: job === 'tunnel' ? 0.05 : 0.02, umbrella: open });
  };
})(window);
