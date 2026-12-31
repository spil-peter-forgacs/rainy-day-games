/*
 * Canvas renderer: the tracks with their wagons, the engine and the board with the wanted train.
 * One unit is one wagon length. The open ends of the tracks lie in tunnels at the left, so the
 * train can go from any track to any other one out of sight.
 */
(function (root) {
  'use strict';

  const L = root.Logic;
  const S = root.Scenery;
  const TURN = Math.PI * 2;
  const COLORS = ['#c8503c', '#2f7a8c', '#8a4a9e', '#d9983f', '#3f8f6a', '#4a62b0', '#a8566f'];
  const [ROW, BOARD, MOUTH] = [1.34, 1.5, 0.92]; // height of a track, of the board, and where the tunnels end
  const PARK = MOUTH + 1.14; // front of the engine while it waits
  const SPEED = 11; // wagon lengths per second

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let tracks = [];
    let engine = 0; // the track where it waits
    let queue = []; // moves still to be shown: { from, to, n, before, phase, t }
    let picked = null; // { track, n }
    let hint = null; // [from, to, n]
    let puffs = [];
    let party = 0;
    let unit = 40;
    let left = 0;
    let top = 0;
    let wide = 6;
    let theme = {};
    let clock = 0;
    let last = 0;
    let frame = 0;

    function wake() { if (!frame) { last = 0; frame = requestAnimationFrame(tick); } }
    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      theme = { ink: v('--ink'), bg: v('--bg'), panel: v('--panel'), line: v('--line'), muted: v('--muted'), accent: v('--accent'), grass: v('--grass'), grass2: v('--grass2') };
      wake();
    }

    function setLevel(next) { level = next; wide = Math.max(...level.room) + MOUTH + 1.62; }
    function setState(next, at = 0) {
      tracks = next.map((t) => t.slice());
      engine = at;
      queue = [];
      picked = null;
      hint = null;
      puffs = [];
      party = 0;
      wake();
    }
    function go(before, after, [from, to, n]) {
      picked = null;
      hint = null;
      if (reduced.matches) { setState(after, to); return; }
      queue.push({ from, to, n, before, after, phase: 0, t: 0 });
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const high = BOARD + level.room.length * ROW + 0.15;
      unit = Math.min(area.width / wide, area.height / high, 92);
      left = area.left + (area.width - unit * wide) / 2;
      top = area.top + (area.height - unit * high) / 2;
      wake();
    }

    const rowY = (track) => BOARD + (track + 1) * ROW - 0.24; // where the wheels stand
    const slotX = (track, i) => wide - 0.42 - (i + 0.5); // place i counts from the inner end

    /** What lies under a screen point: { track, n } with n the number of wagons from the open end up to it. */
    function at(px, py) {
      const [x, y] = [(px - left) / unit, (py - top) / unit - BOARD];
      const track = Math.floor(y / ROW);
      if (track < 0 || track >= level.room.length || x < -0.3 || x > wide + 0.3) return null;
      const i = Math.floor(wide - 0.42 - x);
      const now = queue.length ? queue[queue.length - 1].after[track] : tracks[track];
      return { track, n: i >= 0 && i < now.length ? now.length - i : 0 };
    }

    /* ---------- Drawing ---------- */

    const disc = (x, y, r, fill) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TURN); ctx.fillStyle = fill; ctx.fill(); };
    const box = (x, y, w, h, r, fill) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); };

    function wheel(x, y, r = 0.1) { disc(x, y - r, r, '#26343c'); disc(x, y - r, r * 0.45, '#9fb0b8'); }

    /** A wagon whose middle is at x, standing on y. */
    function drawWagon(kind, x, y, lifted = false) {
      const up = lifted ? 0.07 : 0;
      ctx.fillStyle = '#26343c';
      ctx.fillRect(x - 0.52, y - 0.2 - up, 1.04, 0.05);
      S.draw(ctx, L.CARGO[kind], x, y - 0.36 - up, 0.6);
      ctx.beginPath();
      ctx.moveTo(x - 0.45, y - 0.52 - up);
      ctx.lineTo(x + 0.45, y - 0.52 - up);
      ctx.lineTo(x + 0.39, y - 0.14 - up);
      ctx.lineTo(x - 0.39, y - 0.14 - up);
      ctx.closePath();
      ctx.fillStyle = COLORS[kind];
      ctx.fill();
      box(x - 0.47, y - 0.56 - up, 0.94, 0.09, 0.04, 'rgba(255,255,255,.34)');
      ctx.fillStyle = 'rgba(8,24,30,.14)';
      for (const d of [-0.2, 0, 0.2]) ctx.fillRect(x + d - 0.015, y - 0.46 - up, 0.03, 0.3);
      wheel(x - 0.25, y - up);
      wheel(x + 0.25, y - up);
    }

    /** The engine; its front with the hook at the right is at x. */
    function drawEngine(x, y) {
      ctx.fillStyle = '#26343c';
      ctx.fillRect(x - 1.05, y - 0.2, 1.1, 0.05);
      box(x - 1.02, y - 0.94, 0.46, 0.76, 0.07, '#d23b41'); // cabin
      box(x - 1.08, y - 1, 0.58, 0.11, 0.05, '#8f2329');
      box(x - 0.93, y - 0.82, 0.27, 0.25, 0.05, '#ffe9a8');
      box(x - 0.6, y - 0.62, 0.57, 0.42, 0.15, '#e8575c'); // boiler
      box(x - 0.52, y - 0.56, 0.42, 0.08, 0.04, 'rgba(255,255,255,.4)');
      box(x - 0.29, y - 0.88, 0.15, 0.3, 0.03, '#26343c'); // chimney
      box(x - 0.33, y - 0.93, 0.23, 0.08, 0.03, '#26343c');
      disc(x - 0.03, y - 0.4, 0.07, '#ffd034');
      disc(x - 0.8, y - 0.88, 0.17, '#12323b'); // how many wagons it can pull
      ctx.fillStyle = '#ffd034';
      ctx.font = '800 .26px "Bricolage Grotesque", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(level.pull, x - 0.8, y - 0.865);
      wheel(x - 0.82, y, 0.15);
      wheel(x - 0.42, y, 0.11);
      wheel(x - 0.16, y, 0.11);
    }

    function drawTrack(track) {
      const y = rowY(track);
      const end = wide - 0.42;
      const from = end - level.room[track];
      ctx.fillStyle = '#8a6d4f';
      for (let x = MOUTH - 0.2; x < end; x += 0.24) ctx.fillRect(x, y - 0.02, 0.1, 0.16);
      ctx.fillStyle = '#74838c';
      ctx.fillRect(0, y - 0.015, end + 0.02, 0.055);
      box(end + 0.01, y - 0.42, 0.13, 0.5, 0.04, '#c8503c'); // the buffer stop
      box(end - 0.05, y - 0.36, 0.09, 0.12, 0.03, '#26343c');
      for (let i = 0; i < level.room[track]; i++) { // room for this many
        ctx.strokeStyle = 'rgba(20,50,40,.24)';
        ctx.lineWidth = 0.025;
        ctx.setLineDash([0.07, 0.07]);
        ctx.beginPath();
        ctx.roundRect(end - i - 0.94, y - 0.66, 0.88, 0.56, 0.1);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (track === 0) { // the platform
        box(from - 0.05, y + 0.09, level.room[0] + 0.1, 0.13, 0.04, '#e3d3ae');
        box(from - 0.05, y + 0.09, level.room[0] + 0.1, 0.045, 0.02, '#ffd034');
      }
    }

    function drawTunnel(track) {
      const y = rowY(track);
      ctx.beginPath();
      ctx.moveTo(-0.5, y + 0.16);
      ctx.lineTo(-0.5, y - ROW + 0.3);
      ctx.lineTo(MOUTH - 0.62, y - ROW + 0.3);
      ctx.arc(MOUTH - 0.62, y - ROW + 0.92, 0.62, -Math.PI / 2, 0);
      ctx.lineTo(MOUTH, y + 0.16);
      ctx.closePath();
      ctx.fillStyle = track % 2 ? '#7f8d95' : '#8b99a1';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      for (let i = 0; i < 4; i++) box(0.08 + (i % 2) * 0.36, y - 0.96 + i * 0.27, 0.32, 0.13, 0.03, 'rgba(255,255,255,.15)');
      ctx.beginPath(); // the mouth seen from the side
      ctx.moveTo(MOUTH - 0.12, y + 0.16);
      ctx.lineTo(MOUTH - 0.12, y - 0.62);
      ctx.arc(MOUTH - 0.42, y - 0.62, 0.3, 0, -Math.PI / 2, true);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = '#5c6a72';
      ctx.stroke();
    }

    function drawBoard() {
      const { goal } = level;
      const w = goal.length * 0.98 + 0.5;
      const x = (wide - w) / 2;
      box(x + 0.35, 1.05, 0.1, 0.4, 0.02, '#7d5c3a');
      box(x + w - 0.45, 1.05, 0.1, 0.4, 0.02, '#7d5c3a');
      box(x, 0.04, w, 1.14, 0.2, '#12323b');
      box(x + 0.06, 0.1, w - 0.12, 1.02, 0.16, '#1d4652');
      const now = shown().tracks[0];
      goal.forEach((kind, i) => { // the inner end is at the right, as on the tracks
        const gx = x + w - 0.25 - (i + 0.5) * 0.98;
        const fits = goal.slice(0, i + 1).every((g, k) => now[k] === g);
        if (fits) box(gx - 0.46, 0.17, 0.92, 0.88, 0.12, '#2f8f5b');
        ctx.save();
        ctx.translate(gx, 0.98);
        ctx.scale(0.84, 0.84);
        drawWagon(kind, 0, 0);
        ctx.restore();
      });
    }

    /** Where everything is right now: wagons on their tracks, and what the engine pulls. */
    function shown() {
      const m = queue[0];
      if (!m) return { tracks, engineX: PARK, track: engine, pulls: [] };
      const cars = m.before[m.from].slice(-m.n);
      const out = -cars.length - 0.2; // far enough to be out of sight
      const reach = (track, count) => slotX(track, count - 1) - 0.5; // front of the engine when it touches the last wagon
      const ease = (k) => k * k * (3 - 2 * k);
      const k = ease(Math.min(1, m.t / m.long));
      const rest = m.before.map((t, i) => (i === m.from ? t.slice(0, -m.n) : t));
      switch (m.phase) {
        case 0: return { tracks: m.before, engineX: PARK + (out - PARK) * k, track: engine, pulls: [] };
        case 1: return { tracks: m.before, engineX: out + (reach(m.from, m.before[m.from].length) - out) * k, track: m.from, pulls: [] };
        case 2: { const a = reach(m.from, m.before[m.from].length); return { tracks: rest, engineX: a + (out - a) * k, track: m.from, pulls: cars }; }
        case 3: { const z = reach(m.to, m.after[m.to].length); return { tracks: rest, engineX: out + (z - out) * k, track: m.to, pulls: cars }; }
        default: { const z = reach(m.to, m.after[m.to].length); return { tracks: m.after, engineX: z + (PARK - z) * k, track: m.to, pulls: [] }; }
      }
    }
    function lengthOf(m) {
      const far = (track, count) => slotX(track, count - 1) + m.n + 1;
      const speed = SPEED * (queue.length > 2 ? 2 : 1);
      return [engine === m.from ? 0.001 : 0.16, engine === m.from ? 0.28 : far(m.from, m.before[m.from].length) / speed * 0.7, far(m.from, m.before[m.from].length) / speed, far(m.to, m.after[m.to].length) / speed, 0.3][m.phase];
    }

    function draw() {
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      if (!level) return;
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      drawBoard();
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, BOARD, wide, level.room.length * ROW + 0.1, 0.22);
      ctx.clip();
      ctx.fillStyle = theme.grass;
      ctx.fillRect(0, BOARD, wide, level.room.length * ROW + 0.1);
      ctx.fillStyle = theme.grass2;
      for (let i = 1; i < level.room.length; i += 2) ctx.fillRect(0, BOARD + i * ROW, wide, ROW);
      const now = shown();
      const goals = picked ? level.room.map((room, t) => t !== picked.track && now.tracks[t].length + picked.n <= room) : [];
      level.room.forEach((_, t) => {
        if (goals[t] || (hint && hint[1] === t)) {
          ctx.fillStyle = hint && hint[1] === t ? theme.accent : '#ffd034';
          ctx.globalAlpha = 0.3 + (reduced.matches ? 0 : Math.sin(clock * 5) * 0.1);
          ctx.fillRect(MOUTH, BOARD + t * ROW + 0.04, wide, ROW - 0.08);
          ctx.globalAlpha = 1;
        }
        drawTrack(t);
      });
      now.tracks.forEach((list, t) => {
        const marked = hint && hint[0] === t ? hint[2] : picked && picked.track === t ? picked.n : 0;
        list.forEach((kind, i) => {
          const lifted = i >= list.length - marked;
          const hop = party > 0 && t === 0 && !reduced.matches ? Math.abs(Math.sin(clock * 7 - i * 0.8)) * 0.12 : 0;
          if (lifted) { ctx.beginPath(); ctx.roundRect(slotX(t, i) - 0.49, rowY(t) - 1.02, 0.98, 1.08, 0.13); ctx.fillStyle = hint ? theme.accent : '#fff'; ctx.globalAlpha = hint ? 0.5 : 0.7; ctx.fill(); ctx.globalAlpha = 1; }
          drawWagon(kind, slotX(t, i), rowY(t) - hop, lifted);
        });
      });
      now.pulls.forEach((kind, i) => drawWagon(kind, now.engineX + now.pulls.length - i - 0.5, rowY(now.track)));
      drawEngine(now.engineX, rowY(now.track));
      for (const p of puffs) { ctx.globalAlpha = Math.max(0, 0.65 * (1 - p.t / 0.8)); disc(p.x, p.y - p.t * 0.7, 0.07 + p.t * 0.22, '#fff'); }
      ctx.globalAlpha = 1;
      level.room.forEach((_, t) => drawTunnel(t));
      ctx.restore();
    }

    function tick(time) {
      const dt = last ? Math.min((time - last) / 1000, 0.05) : 0.016;
      last = time;
      frame = 0;
      clock += dt;
      party = Math.max(0, party - dt);
      const m = queue[0];
      if (m) {
        if (!m.long) m.long = lengthOf(m);
        m.t += dt;
        const { engineX, track } = shown();
        if (Math.random() < dt * 14 && engineX > MOUTH + 0.1) puffs.push({ x: engineX - 0.2, y: rowY(track) - 0.95, t: 0 });
        if (m.t >= m.long) {
          m.phase++;
          m.t = 0;
          if (m.phase === 1 || m.phase === 2) engine = m.from;
          m.long = 0;
          if (m.phase > 4) { tracks = m.after.map((t) => t.slice()); engine = m.to; queue.shift(); }
        }
      }
      for (const p of puffs) p.t += dt;
      puffs = puffs.filter((p) => p.t < 0.8);
      draw();
      if (queue.length || puffs.length || ((party > 0 || picked || hint) && !reduced.matches)) frame = requestAnimationFrame(tick); else last = 0;
    }
    for (const name of L.CARGO) S.image(name).addEventListener('load', wake);

    return {
      setLevel, setState, go, layout, readTheme, at,
      busy: () => queue.length * 1.7,
      engineAt: () => engine,
      setPicked(value) { picked = value; wake(); },
      setHint(value) { hint = value; wake(); },
      celebrate() { party = 3; wake(); },
    };
  };
})(window);
