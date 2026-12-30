/* Canvas renderer: the land, the track, and the train that drives over it in the end. */
(function (root) {
  'use strict';

  const TOP = 0.72; // room for the numbers, in cells
  const SIDE = 0.72;
  const EDGE = 0.4; // room where the line comes in and goes out
  const VECTOR = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  const WAGONS = ['#e23b3f', '#ffd034', '#2fd0bd', '#8a3fd6'];

  root.createRenderer = function (canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    let level = null;
    let view = { links: new Set(), marks: [], counts: [] };
    let given = new Set();
    let unit = 40;
    let left = 0;
    let top = 0;
    let cursor = -1;
    let hint = null;
    let born = new Map(); // link -> seconds since it was laid
    let train = null; // { points, length, at, scenery }
    let smoke = [];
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
      const dark = root.matchMedia('(prefers-color-scheme: dark)').matches;
      theme = {
        ink: v('--ink'), muted: v('--muted'), accent: v('--accent'), bg: v('--bg'), dark,
        grass: dark ? '#1f4438' : '#d2e8c3', given: dark ? '#2c5a49' : '#b6d8a2',
        wood: dark ? '#8a6a50' : '#a87c58', rail: dark ? '#cfdcde' : '#44575f', good: dark ? '#7fd39b' : '#2b7d4c',
      };
      wake();
    }

    function setLevel(value) {
      level = value;
      given = new Set(level.given);
      train = null;
      smoke = [];
      born = new Map();
      hint = null;
      wake();
    }

    function setView(value, animate) {
      for (const k of value.links) if (animate && !view.links.has(k) && !reduced.matches) born.set(k, 0);
      view = { links: new Set(value.links), marks: value.marks.slice(), counts: value.counts };
      wake();
    }

    function layout(area) {
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      const { cols, rows } = level.land;
      unit = Math.min(area.width / (cols + SIDE + EDGE), (area.height - 4) / (rows + TOP + EDGE), 76);
      left = area.left + (area.width - unit * (cols + SIDE + EDGE)) / 2 + EDGE * unit;
      top = area.top + (area.height - unit * (rows + TOP + EDGE)) / 2 + TOP * unit;
      wake();
    }

    /** The cell under a point; null outside. For the numbers it returns { line }. */
    function pick(px, py) {
      const x = Math.floor((px - left) / unit);
      const y = Math.floor((py - top) / unit);
      const { cols, rows } = level.land;
      if (x >= 0 && x < cols && y >= 0 && y < rows) return { cell: y * cols + x };
      if (y === -1 && x >= 0 && x < cols) return { line: x };
      if (x === cols && y >= 0 && y < rows) return { line: cols + y };
      return null;
    }

    /* ---------- Track ---------- */

    const centre = (cell) => [(cell % level.land.cols) + 0.5, Math.floor(cell / level.land.cols) + 0.5];

    /** The sides on which this cell has track. */
    function sidesOf(cell, links) {
      const { land } = level;
      return land.linksOf[cell].filter((k) => links.has(k)).map((k) => {
        if (k === land.ENTRANCE) return 'left';
        if (k === land.EXIT) return 'down';
        const [a] = land.ends.get(k);
        if (k % 2) return a === cell ? 'down' : 'up';
        return a === cell ? 'right' : 'left';
      });
    }

    /** Points along the middle of the track through a cell, from one side to the other. */
    function curve(cell, from, to, steps = 10) {
      const [x, y] = centre(cell);
      const [ax, ay] = VECTOR[from];
      const [bx, by] = VECTOR[to];
      if (ax === -bx && ay === -by) {
        return Array.from({ length: steps + 1 }, (_, i) => [x + ax * (0.5 - i / steps), y + ay * (0.5 - i / steps)]);
      }
      // A quarter circle around the corner between the two sides.
      const cx = x + (ax + bx) * 0.5;
      const cy = y + (ay + by) * 0.5;
      return Array.from({ length: steps + 1 }, (_, i) => {
        const t = (i / steps) * Math.PI / 2;
        return [cx - bx * 0.5 * Math.cos(t) - ax * 0.5 * Math.sin(t), cy - by * 0.5 * Math.cos(t) - ay * 0.5 * Math.sin(t)];
      });
    }

    function drawRails(points) {
      const GAUGE = 0.15;
      const normal = (i) => {
        const [ax, ay] = points[Math.max(0, i - 1)];
        const [bx, by] = points[Math.min(points.length - 1, i + 1)];
        const d = Math.hypot(bx - ax, by - ay) || 1;
        return [-(by - ay) / d, (bx - ax) / d];
      };
      ctx.lineCap = 'butt';
      ctx.strokeStyle = theme.wood;
      ctx.lineWidth = 0.1;
      ctx.beginPath();
      const count = Math.max(1, Math.round((points.length - 1) / 2.5));
      for (let s = 0; s < count; s++) {
        const i = Math.round(((s + 0.5) / count) * (points.length - 1));
        const [nx, ny] = normal(i);
        ctx.moveTo(points[i][0] - nx * 0.26, points[i][1] - ny * 0.26);
        ctx.lineTo(points[i][0] + nx * 0.26, points[i][1] + ny * 0.26);
      }
      ctx.stroke();
      ctx.strokeStyle = theme.rail;
      ctx.lineWidth = 0.055;
      for (const side of [-GAUGE, GAUGE]) {
        ctx.beginPath();
        points.forEach(([x, y], i) => {
          const [nx, ny] = normal(i);
          if (i) ctx.lineTo(x + nx * side, y + ny * side); else ctx.moveTo(x + nx * side, y + ny * side);
        });
        ctx.stroke();
      }
    }

    function drawCell(cell) {
      const { land } = level;
      const [x, y] = centre(cell);
      ctx.fillStyle = given.has(cell) ? theme.given : theme.grass;
      ctx.beginPath();
      ctx.roundRect(x - 0.48, y - 0.48, 0.96, 0.96, 0.08);
      ctx.fill();
      const sides = sidesOf(cell, view.links);
      if (!sides.length) {
        const mark = view.marks[cell];
        if (!mark || train) return;
        ctx.strokeStyle = theme.muted;
        ctx.lineCap = 'round';
        ctx.lineWidth = 0.07;
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        if (mark < 0) {
          ctx.moveTo(x - 0.13, y - 0.13);
          ctx.lineTo(x + 0.13, y + 0.13);
          ctx.moveTo(x + 0.13, y - 0.13);
          ctx.lineTo(x - 0.13, y + 0.13);
        } else {
          ctx.arc(x, y, 0.17, 0, 7);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
        return;
      }
      const fresh = land.linksOf[cell].filter((k) => born.has(k)).map((k) => born.get(k));
      const grow = fresh.length ? Math.min(1, 0.4 + Math.min(...fresh) / 0.12) : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.85 + 0.15 * grow, 0.85 + 0.15 * grow);
      ctx.translate(-x, -y);
      if (sides.length === 2) drawRails(curve(cell, sides[0], sides[1]));
      else { // a loose end stops half way
        const [vx, vy] = VECTOR[sides[0]];
        drawRails(Array.from({ length: 6 }, (_, i) => [x + vx * 0.5 * (1 - i / 5), y + vy * 0.5 * (1 - i / 5)]));
      }
      ctx.restore();
    }

    function drawNumbers() {
      const { land, counts } = level;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      counts.forEach((goal, line) => {
        const column = line < land.cols;
        const x = column ? line + 0.5 : land.cols + SIDE * 0.5;
        const y = column ? -TOP * 0.45 : line - land.cols + 0.5;
        const now = view.counts[line];
        const pointed = hint && hint.line === line;
        if (pointed) {
          ctx.beginPath();
          ctx.arc(x, y, 0.33, 0, 7);
          ctx.fillStyle = theme.accent;
          ctx.fill();
        }
        ctx.fillStyle = pointed ? theme.bg : now > goal ? theme.accent : now === goal ? theme.good : theme.ink;
        ctx.globalAlpha = now === goal && !pointed ? 0.75 : 1;
        ctx.font = `800 ${now > goal ? 0.5 : 0.44}px 'Bricolage Grotesque', system-ui, sans-serif`;
        ctx.fillText(goal, x, y + 0.03);
        ctx.globalAlpha = 1;
      });
    }

    function drawFrame(cell, color, width) {
      const [x, y] = centre(cell);
      ctx.beginPath();
      ctx.roundRect(x - 0.48, y - 0.48, 0.96, 0.96, 0.1);
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    /* ---------- The end: train and scenery ---------- */

    function startTrain() {
      const { land, path } = level;
      const links = new Set(level.solution);
      const points = [[-3.5, land.enter + 0.5]];
      path.forEach((cell, i) => {
        const next = path[i + 1];
        const prev = path[i - 1];
        const side = (to) => (to === cell + 1 ? 'right' : to === cell - 1 ? 'left' : to > cell ? 'down' : 'up');
        points.push(...curve(cell, prev === undefined ? 'left' : side(prev), next === undefined ? 'down' : side(next)));
      });
      points.push([land.leave + 0.5, land.rows + 3.5]);
      const lengths = [0];
      for (let i = 1; i < points.length; i++) {
        lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      }
      const scenery = [];
      for (let cell = 0; cell < land.n; cell++) {
        if (sidesOf(cell, links).length) continue;
        const dice = ((cell * 7919 + level.solution[0] * 31 + path.length * 101) % 97) / 97;
        scenery.push({ cell, kind: dice < 0.42 ? 'trees' : dice < 0.58 ? 'pond' : dice < 0.72 ? 'house' : dice < 0.86 ? 'sheep' : 'flowers', wait: 0.1 + dice * 0.9, t: reduced.matches ? 1 : 0 });
      }
      train = { points, lengths, length: lengths[lengths.length - 1], at: reduced.matches ? lengths[lengths.length - 1] * 0.5 : 2.6, scenery };
      wake();
    }

    function along(distance) {
      const { points, lengths, length } = train;
      const d = Math.max(0, Math.min(length, distance));
      let i = 1;
      while (i < lengths.length - 1 && lengths[i] < d) i++;
      const k = (d - lengths[i - 1]) / (lengths[i] - lengths[i - 1] || 1);
      const [ax, ay] = points[i - 1];
      const [bx, by] = points[i];
      return { x: ax + (bx - ax) * k, y: ay + (by - ay) * k };
    }

    function drawCar(distance, color, engine) {
      // Both ends sit on the track, so cars lean into curves the way real ones do.
      const front = along(distance + 0.26);
      const back = along(distance - 0.26);
      ctx.save();
      ctx.translate((front.x + back.x) / 2, (front.y + back.y) / 2);
      ctx.rotate(Math.atan2(front.y - back.y, front.x - back.x));
      ctx.fillStyle = 'rgba(8,24,30,.22)';
      ctx.beginPath();
      ctx.roundRect(-0.38, -0.2, 0.78, 0.46, 0.09);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-0.38, -0.23, engine ? 0.8 : 0.74, 0.46, engine ? [0.06, 0.2, 0.2, 0.06] : 0.08);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.fillRect(-0.32, -0.17, 0.62, 0.07);
      if (engine) {
        ctx.fillStyle = '#ffd034';
        ctx.beginPath();
        ctx.roundRect(-0.34, -0.19, 0.24, 0.38, 0.05);
        ctx.fill();
        ctx.fillStyle = '#e9f2f1';
        ctx.beginPath();
        ctx.arc(0.2, 0, 0.1, 0, 7);
        ctx.fill();
        ctx.fillStyle = '#0c1f25';
        ctx.beginPath();
        ctx.arc(0.2, 0, 0.055, 0, 7);
        ctx.fill();
      }
      ctx.restore();
    }

    function tree(x, y, r) {
      ctx.fillStyle = 'rgba(8,24,30,.15)';
      ctx.beginPath();
      ctx.arc(x + r * 0.2, y + r * 0.25, r, 0, 7);
      ctx.fill();
      ctx.fillStyle = theme.dark ? '#2f8a57' : '#3f9e63';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
      ctx.fillStyle = theme.dark ? '#45a86d' : '#62bd80';
      ctx.beginPath();
      ctx.arc(x - r * 0.25, y - r * 0.28, r * 0.52, 0, 7);
      ctx.fill();
    }

    const DRAW = {
      trees() { tree(-0.17, 0.12, 0.2); tree(0.19, 0.17, 0.15); tree(0.08, -0.18, 0.18); },
      pond() {
        ctx.fillStyle = '#5fb4ee';
        ctx.beginPath();
        ctx.ellipse(0, 0.03, 0.34, 0.24, -0.2, 0, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.7)';
        ctx.lineWidth = 0.03;
        ctx.beginPath();
        ctx.arc(-0.05, 0.02, 0.1 + 0.03 * Math.sin(clock * 3), 0, 7);
        ctx.stroke();
      },
      house() {
        ctx.fillStyle = 'rgba(8,24,30,.15)';
        ctx.fillRect(-0.24, -0.14, 0.54, 0.4);
        ctx.fillStyle = '#fbfdfc';
        ctx.fillRect(-0.27, -0.18, 0.54, 0.4);
        ctx.fillStyle = '#d9583f';
        ctx.fillRect(-0.3, -0.2, 0.6, 0.2);
        ctx.fillStyle = '#b8452f';
        ctx.fillRect(-0.3, 0, 0.6, 0.05);
        ctx.fillStyle = '#6b4a36';
        ctx.fillRect(-0.05, 0.08, 0.1, 0.14);
        ctx.fillStyle = '#ffd034';
        ctx.fillRect(0.1, 0.08, 0.09, 0.08);
      },
      sheep() {
        for (const [x, y, s] of [[-0.14, -0.08, 1], [0.16, 0.14, 0.85]]) {
          ctx.fillStyle = '#fff';
          for (const [a, b] of [[-0.07, 0], [0.05, -0.03], [0.05, 0.05], [-0.02, 0.06], [-0.02, -0.06]]) {
            ctx.beginPath();
            ctx.arc(x + a * s, y + b * s, 0.075 * s, 0, 7);
            ctx.fill();
          }
          ctx.fillStyle = '#2b3a40';
          ctx.beginPath();
          ctx.arc(x + 0.14 * s, y - 0.02 * s, 0.05 * s, 0, 7);
          ctx.fill();
        }
      },
      flowers() {
        ['#ff86bf', '#ffd034', '#fff', '#e23b3f', '#ff86bf'].forEach((color, i) => {
          const x = [-0.22, 0.02, 0.24, -0.1, 0.15][i];
          const y = [-0.14, -0.22, -0.02, 0.16, 0.22][i];
          ctx.fillStyle = color;
          for (let p = 0; p < 5; p++) {
            ctx.beginPath();
            ctx.arc(x + Math.cos(p * 1.26) * 0.05, y + Math.sin(p * 1.26) * 0.05, 0.036, 0, 7);
            ctx.fill();
          }
          ctx.fillStyle = '#ffb01f';
          ctx.beginPath();
          ctx.arc(x, y, 0.028, 0, 7);
          ctx.fill();
        });
      },
    };

    function drawEnd() {
      for (const item of train.scenery) {
        if (item.t <= 0) continue;
        const k = Math.min(1, item.t);
        const scale = 1 + Math.sin(k * Math.PI) * 0.25 - (1 - k) ** 3;
        const [x, y] = centre(item.cell);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(scale, scale);
        DRAW[item.kind]();
        ctx.restore();
      }
      const cars = WAGONS.length;
      for (let i = cars - 1; i >= 0; i--) {
        const at = train.at - (i + 1) * 0.92;
        if (at > 0.3) drawCar(at, WAGONS[i], false);
      }
      drawCar(train.at, '#1f5f9e', true);
      for (const s of smoke) {
        ctx.globalAlpha = Math.max(0, s.life) * 0.55;
        ctx.fillStyle = theme.dark ? '#dfe9ea' : '#fff';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    /* ---------- Loop ---------- */

    function draw() {
      const { land } = level;
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.setTransform(dpr * unit, 0, 0, dpr * unit, dpr * left, dpr * top);
      for (let cell = 0; cell < land.n; cell++) drawCell(cell);
      // Short stubs show where the line comes in and goes out.
      drawRails(Array.from({ length: 5 }, (_, i) => [-EDGE + (EDGE * i) / 4, land.enter + 0.5]));
      drawRails(Array.from({ length: 5 }, (_, i) => [land.leave + 0.5, land.rows + (EDGE * i) / 4]));
      drawNumbers();
      if (cursor >= 0) drawFrame(cursor, theme.ink, 0.06);
      if (hint) for (const cell of hint.cells) drawFrame(cell, theme.accent, 0.09 + (reduced.matches ? 0 : 0.02 * Math.sin(clock * 6)));
      if (train) {
        // Trains come and go at the edge of the land.
        ctx.save();
        ctx.beginPath();
        ctx.rect(-EDGE, -TOP, land.cols + EDGE + SIDE, land.rows + TOP + EDGE);
        ctx.clip();
        drawEnd();
        ctx.restore();
      }
    }

    function tick(now) {
      const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
      last = now;
      clock += dt;
      for (const [k, t] of born) { if (t > 0.2) born.delete(k); else born.set(k, t + dt); }
      if (train && !reduced.matches) {
        for (const item of train.scenery) { if (item.wait > 0) item.wait -= dt; else item.t += dt * 2.6; }
        train.at += dt * 3.4;
        if (train.at > train.length + 5) train.at = 2.6;
        if (Math.random() < dt * 9 && train.at < train.length) {
          const p = along(train.at + 0.2);
          smoke.push({ x: p.x, y: p.y, r: 0.08, life: 1, vx: (Math.random() - 0.5) * 0.3 });
        }
        for (const s of smoke) { s.life -= dt * 0.9; s.r += dt * 0.2; s.y -= dt * 0.35; s.x += s.vx * dt; }
        smoke = smoke.filter((s) => s.life > 0);
      }
      draw();
      const busy = born.size || ((train || hint) && !reduced.matches);
      frame = busy ? requestAnimationFrame(tick) : 0;
    }

    return {
      setLevel, setView, layout, pick, readTheme, startTrain,
      setCursor(cell) { cursor = cell; wake(); },
      setHint(value) { hint = value; wake(); },
    };
  };
})(window);
