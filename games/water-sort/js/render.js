/*
 * Canvas renderer. Tubes are modelled in units of their own width: origin at the
 * bottom centre, y pointing down, so the mouth is at y = -HEIGHT.
 *
 * Liquid keeps its volume and stays level however the tube is tilted: for a given
 * angle we search for the surface line with the right area beneath it. The same
 * search gives the angle at which the liquid just reaches the lip while pouring.
 */
(function (root) {
  'use strict';

  const PALETTE = [
    { name: 'red', hex: '#e23b3f' },
    { name: 'orange', hex: '#ff8a1f' },
    { name: 'yellow', hex: '#ffd034' },
    { name: 'lime', hex: '#a3d93b' },
    { name: 'green', hex: '#1c8f52' },
    { name: 'aqua', hex: '#2fd0bd' },
    { name: 'sky', hex: '#6cc7ff' },
    { name: 'blue', hex: '#2b5ce0' },
    { name: 'purple', hex: '#8a3fd6' },
    { name: 'pink', hex: '#ff86bf' },
    { name: 'brown', hex: '#85502f' },
    { name: 'grey', hex: '#93a1ad' },
  ];

  // One mark per colour, drawn in a 2 x 2 box centred on 0,0.
  const SYMBOLS = [
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0z',
    'M-.7 -.7h1.4v1.4h-1.4z',
    'M0 -.85L.9 .7H-.9z',
    'M0 -.95L.75 0L0 .95L-.75 0z',
    'M-.28 -.85h.56v.57h.57v.56h-.57v.57h-.56v-.57h-.57v-.56h.57z',
    'M-.9 -.28h1.8v.56h-1.8z',
    'M0 -1L.27 -.35L.95 -.3L.43 .15L.6 .82L0 .46L-.6 .82L-.43 .15L-.95 -.3L-.27 -.35z',
    'M-.28 -.9h.56v1.8h-.56z',
    'M-.8 0a.8 .8 0 1 0 1.6 0a.8 .8 0 1 0 -1.6 0zM-.38 0a.38 .38 0 1 1 .76 0a.38 .38 0 1 1 -.76 0z',
    'M0 .85L-.8 0A.45 .45 0 0 1 0 -.5A.45 .45 0 0 1 .8 0z',
    'M0 .85L.9 -.7H-.9z',
    'M-.85 -.55L-.55 -.85L0 -.3L.55 -.85L.85 -.55L.3 0L.85 .55L.55 .85L0 .3L-.55 .85L-.85 .55L-.3 0z',
  ];

  const HEIGHT = 3.9;
  const RADIUS = 0.4;
  const HEADROOM = 0.5;
  const LIFT = 0.38;
  const RAISE = 1.4; // height of the stand under a tube with a tap

  /* ---------- Geometry ---------- */

  const OUTLINE = (function () {
    const pts = [[-0.5, -HEIGHT], [0.5, -HEIGHT]];
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI / 2;
      pts.push([0.5 - RADIUS + RADIUS * Math.cos(a), -RADIUS + RADIUS * Math.sin(a)]);
    }
    for (let i = 0; i <= steps; i++) {
      const a = Math.PI / 2 + (i / steps) * Math.PI / 2;
      pts.push([-0.5 + RADIUS + RADIUS * Math.cos(a), -RADIUS + RADIUS * Math.sin(a)]);
    }
    return pts;
  })();

  function rotated(angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return OUTLINE.map(([x, y]) => [x * c - y * s, x * s + y * c]);
  }

  /** Area of the polygon part lying below the horizontal line at `level`. */
  function areaBelow(pts, level) {
    let area = 0;
    let first = null;
    let prev = null;
    const add = (x, y) => {
      if (prev) area += prev[0] * y - x * prev[1];
      else first = [x, y];
      prev = [x, y];
    };
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      if (y1 >= level) add(x1, y1);
      if ((y1 >= level) !== (y2 >= level)) add(x1 + ((level - y1) / (y2 - y1)) * (x2 - x1), level);
    }
    if (!first) return 0;
    area += prev[0] * first[1] - first[0] * prev[1];
    return Math.abs(area) / 2;
  }

  const UNIT = (areaBelow(OUTLINE, -HEIGHT) - HEADROOM) / 4;

  function surfaceFor(pts, volume) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (areaBelow(pts, mid) > volume) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  /** Tilt at which `volume` reaches exactly to the lip. */
  function pourAngle(volume) {
    let lo = 0;
    let hi = Math.PI / 2;
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      const lipY = 0.5 * Math.sin(mid) - HEIGHT * Math.cos(mid);
      if (areaBelow(rotated(mid), lipY) > volume) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);

  function toLayers(tube) {
    const layers = [];
    for (const c of tube) {
      const last = layers[layers.length - 1];
      if (last && last.c === c) last.v++;
      else layers.push({ c, v: 1 });
    }
    return layers;
  }

  const total = (layers) => layers.reduce((sum, l) => sum + l.v, 0);

  /* ---------- Renderer ---------- */

  function createRenderer(canvas) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const symbolPaths = SYMBOLS.map((d) => new Path2D(d));
    let tubes = [];
    let anims = [];
    let drops = [];
    let shelves = [];
    let hint = null;
    let stands = []; // tubes on a stand, since they have or had a tap
    let taps = []; // tubes with a tap
    let tapOn = null; // the one that is chosen
    let tapHint = null;
    let showSymbols = false;
    let size = 40;
    let theme = {};
    let frame = 0;
    let lastTime = 0;
    let clock = 0;
    let onIdle = null;

    function wake() {
      if (!frame) {
        lastTime = 0;
        frame = requestAnimationFrame(tick);
      }
    }

    function readTheme() {
      const css = getComputedStyle(document.documentElement);
      const v = (name) => css.getPropertyValue(name).trim();
      theme = { ink: v('--ink'), glass: v('--glass'), shine: v('--shine'), accent: v('--accent'), shelf: v('--shelf') };
      wake();
    }

    function newTube(content, i) {
      return {
        layers: toLayers(content), x: 0, y: 0, lift: 0, liftTo: 0,
        slosh: 0, sloshV: 0, wave: 0, shake: 0,
        cork: root.Logic.isComplete(content) ? 1 : 0, corkTo: root.Logic.isComplete(content) ? 1 : 0,
        fill: 1, delay: i * 0.03,
      };
    }

    /** Shows a board at once. With `intro` the tubes fill up from empty. */
    function setBoard(board, { intro = false, kick = false } = {}) {
      anims = [];
      drops = [];
      const old = tubes;
      tubes = board.map((content, i) => {
        const t = newTube(content, i);
        if (old[i]) { t.x = old[i].x; t.y = old[i].y; }
        if (intro && !reduced.matches) t.fill = 0;
        if (kick && old[i] && total(old[i].layers) !== content.length) t.wave = 0.05;
        return t;
      });
      wake();
    }

    /** Fits the tubes into `area` (CSS pixels) and returns the place for a finger of each one. */
    function layout(area, onStands = []) {
      stands = onStands;
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;

      const n = tubes.length;
      const gapX = 0.46;
      const rowH = HEIGHT + 1.05 + (stands.length ? RAISE : 0);
      let best = { w: 0 };
      for (let rows = 1; rows <= 4; rows++) {
        const cols = Math.ceil(n / rows);
        const w = Math.min(area.width / (cols + (cols - 1) * gapX + 0.7), area.height / (rows * rowH), 76);
        if (w > best.w * 1.02) best = { w, rows, cols };
      }
      size = best.w;
      const boxes = [];
      shelves = [];
      const top = area.top + (area.height - best.rows * rowH * size) / 2;
      let index = 0;
      for (let r = 0; r < best.rows; r++) {
        const inRow = Math.min(best.cols, n - index);
        const width = (inRow + (inRow - 1) * gapX) * size;
        const left = area.left + (area.width - width) / 2;
        const base = top + (r + 1) * rowH * size - 0.2 * size;
        shelves.push({ x: left - 0.3 * size, y: base, width: width + 0.6 * size });
        for (let c = 0; c < inRow; c++, index++) {
          const x = left + (0.5 + c * (1 + gapX)) * size;
          tubes[index].x = x;
          const foot = base - (stands.includes(index) ? RAISE * size : 0);
          tubes[index].y = foot;
          boxes.push({
            left: x - (0.5 + gapX / 2) * size, top: foot - (HEIGHT + 0.6) * size,
            width: (1 + gapX) * size, height: (HEIGHT + (foot < base ? 0.6 : 0.75)) * size,
          });
        }
      }
      wake();
      return boxes;
    }

    /* ---------- Pour animation ---------- */

    function startPour({ from, to, color, amount, result, onPour, onDone }) {
      const src = tubes[from];
      const dst = tubes[to];
      const speed = reduced.matches ? 0.4 : 1;
      src.fill = dst.fill = 1;
      src.liftTo = 0;
      const side = src.x === dst.x ? (dst.x > canvas.clientWidth / 2 ? 1 : -1) : (src.x < dst.x ? 1 : -1);
      const last = dst.layers[dst.layers.length - 1];
      if (!last || last.c !== color) dst.layers.push({ c: color, v: 0 });
      anims.push({
        from, to, color, amount, result, onPour, onDone, side, t: 0,
        move: 0.24 * speed, fall: 0.08 * speed, pour: (0.14 + 0.13 * amount) * speed, back: 0.24 * speed,
        startLift: src.lift, startVolume: total(src.layers),
        srcV: src.layers[src.layers.length - 1].v, dstV: dst.layers[dst.layers.length - 1].v,
        pose: null, stream: null, poured: false,
      });
      wake();
    }

    function stepPour(a, dt) {
      a.t += dt;
      const src = tubes[a.from];
      const dst = tubes[a.to];
      const tPour = a.t - a.move;
      const out = clamp01(tPour / a.pour);
      const inn = clamp01((tPour - a.fall) / a.pour);
      src.layers[src.layers.length - 1].v = a.srcV - a.amount * out;
      dst.layers[dst.layers.length - 1].v = a.dstV + a.amount * inn;

      if (tPour >= 0 && !a.poured) {
        a.poured = true;
        if (a.onPour) a.onPour(a.pour);
      }

      const volume = (a.startVolume - a.amount * out) * UNIT;
      const lipRest = [src.x + a.side * 0.5 * size, src.y - (HEIGHT + a.startLift * LIFT) * size];
      const lipPour = [dst.x - a.side * 0.04 * size, dst.y - (HEIGHT + 0.45) * size];
      let lip = lipPour;
      let tilt = pourAngle(volume);
      if (tPour < 0) {
        const k = ease(clamp01(a.t / a.move));
        lip = [lerp(lipRest[0], lipPour[0], k), lerp(lipRest[1], lipPour[1], k)];
        tilt *= k;
      } else if (tPour > a.pour) {
        const k = ease(clamp01((tPour - a.pour) / a.back));
        const home = [lipRest[0], src.y - HEIGHT * size];
        lip = [lerp(lipPour[0], home[0], k), lerp(lipPour[1], home[1], k)];
        tilt *= 1 - k;
      }
      const angle = tilt * a.side;
      // Tube origin, given where its lip has to be.
      const lx = a.side * 0.5 * size;
      const ly = -HEIGHT * size;
      a.pose = {
        x: lip[0] - (lx * Math.cos(angle) - ly * Math.sin(angle)),
        y: lip[1] - (lx * Math.sin(angle) + ly * Math.cos(angle)),
        angle,
      };

      a.stream = null;
      if (tPour > 0 && tPour < a.pour + a.fall) {
        const surface = dst.y + surfaceFor(OUTLINE, total(dst.layers) * UNIT) * size;
        const head = clamp01(tPour / a.fall);
        const tail = clamp01((tPour - a.pour) / a.fall);
        a.stream = {
          x: dst.x, top: lerp(lipPour[1], surface, tail), bottom: lerp(lipPour[1], surface, head) + 0.05 * size,
        };
        if (inn > 0 && !reduced.matches) dst.wave = 0.045;
      }
      if (a.t >= a.move + a.pour + Math.max(a.back, a.fall)) endPour(a);
    }

    function endPour(a) {
      anims = anims.filter((other) => other !== a);
      for (const i of [a.from, a.to]) {
        tubes[i].layers = toLayers(a.result[i]);
        tubes[i].lift = 0;
      }
      if (!reduced.matches && !a.drain) tubes[a.from].sloshV += a.side * 1.6;
      if (root.Logic.isComplete(a.result[a.from])) tubes[a.from].corkTo = 1;
      if (root.Logic.isComplete(a.result[a.to])) tubes[a.to].corkTo = 1;
      if (a.onDone) a.onDone();
    }

    /** The bottom colour runs through the tap into a jug, and the jug pours it into another tube. */
    function startDrain({ from, to, color, amount, result, onPour, onDone }) {
      const [src, dst] = [tubes[from], tubes[to]];
      src.fill = dst.fill = 1;
      src.liftTo = 0;
      const last = dst.layers[dst.layers.length - 1];
      if (!last || last.c !== color) dst.layers.push({ c: color, v: 0 });
      const speed = reduced.matches ? 0.4 : 1;
      const side = src.x === dst.x ? (dst.x > canvas.clientWidth / 2 ? 1 : -1) : (src.x < dst.x ? 1 : -1);
      anims.push({
        drain: true, from, to, color, amount, result, onPour, onDone, side, t: 0,
        open: 0.14 * speed, run: (0.16 + 0.12 * amount) * speed, fly: 0.36 * speed, pour: (0.12 + 0.12 * amount) * speed, away: 0.16 * speed,
        srcV: src.layers[0].v, dstV: dst.layers[dst.layers.length - 1].v, heard: 0,
      });
      wake();
    }
    function stepDrain(a, dt) {
      a.t += dt;
      const [src, dst] = [tubes[a.from], tubes[a.to]];
      const run = clamp01((a.t - a.open) / a.run);
      const flown = a.open + a.run + 0.05;
      const fly = clamp01((a.t - flown) / a.fly);
      const pour = clamp01((a.t - flown - a.fly) / a.pour);
      const gone = clamp01((a.t - flown - a.fly - a.pour) / a.away);
      if (a.heard === 0 && run > 0) { a.heard = 1; if (a.onPour) a.onPour(a.run); }
      if (a.heard === 1 && pour > 0) { a.heard = 2; if (a.onPour) a.onPour(a.pour); }
      src.layers[0].v = a.srcV - a.amount * run;
      dst.layers[dst.layers.length - 1].v = a.dstV + a.amount * pour;
      if (pour > 0 && pour < 1 && !reduced.matches) dst.wave = 0.045;
      const k = ease(fly);
      const start = [src.x, src.y + RAISE * size];
      const end = [dst.x - a.side * 0.5 * size, dst.y - (HEIGHT + 0.5) * size];
      const high = Math.min(start[1], end[1]) - 0.7 * size;
      a.jug = {
        x: lerp(start[0], end[0], k),
        y: (1 - k) ** 2 * start[1] + 2 * k * (1 - k) * high + k * k * end[1],
        tilt: a.side * (0.1 * Math.sin(k * Math.PI) + Math.min(1, pour * 5) * (0.75 + 0.45 * pour)),
        full: (a.amount * (run - pour)) / 3, alpha: Math.min(1, a.t / a.open) * (1 - gone),
      };
      a.running = run > 0 && run < 1;
      a.pouring = pour > 0 && pour < 1;
      if (gone >= 1) endPour(a);
    }
    function outlined(path, fill, width = 0.05) {
      ctx.fillStyle = fill;
      ctx.fill(path);
      ctx.lineWidth = width;
      ctx.strokeStyle = theme.ink;
      ctx.lineJoin = 'round';
      ctx.stroke(path);
    }
    const JUG = new Path2D('M-.36 -.56L-.3 -.04Q-.29 0 -.24 0H.24Q.29 0 .3 -.04L.36 -.56z');
    function drawJug(a) {
      const { x, y, tilt, full, alpha } = a.jug;
      const dst = tubes[a.to];
      const color = PALETTE[a.color].hex;
      if (a.pouring) {
        ctx.lineWidth = 0.15 * size;
        ctx.lineCap = 'round';
        ctx.strokeStyle = color;
        ctx.beginPath();
        ctx.moveTo(dst.x - a.side * 0.12 * size, y - 0.34 * size);
        ctx.quadraticCurveTo(dst.x, y - 0.3 * size, dst.x, y + 0.1 * size);
        ctx.lineTo(dst.x, dst.y + surfaceFor(OUTLINE, total(dst.layers) * UNIT) * size);
        ctx.stroke();
      }
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.scale(size * a.side, size);
      ctx.rotate(tilt * a.side);
      ctx.beginPath(); // handle, on the far side from the spout
      ctx.arc(-0.36, -0.3, 0.15, 1.3, 5);
      ctx.lineWidth = 0.13;
      ctx.strokeStyle = theme.ink;
      ctx.stroke();
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = theme.glass;
      ctx.stroke();
      ctx.fillStyle = theme.glass;
      ctx.fill(JUG);
      if (full > 0.01) {
        ctx.save();
        ctx.clip(JUG);
        ctx.rotate(-tilt * a.side);
        ctx.fillStyle = color;
        ctx.fillRect(-1, -(0.06 + full * 0.5) - Math.abs(tilt) * 0.14, 2, 2);
        ctx.restore();
      }
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = theme.ink;
      ctx.stroke(JUG);
      ctx.restore();
    }

    /** The wooden stand of a tube that has, or had, a tap. */
    function drawStand(t) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(size, size);
      for (const side of [-1, 1]) {
        const leg = new Path2D();
        leg.moveTo(side * 0.4, 0.1);
        leg.lineTo(side * 0.52, 0.1);
        leg.lineTo(side * 0.62, RAISE);
        leg.lineTo(side * 0.48, RAISE);
        leg.closePath();
        outlined(leg, '#a9713f');
      }
      const top = new Path2D();
      top.roundRect(-0.62, 0, 1.24, 0.17, 0.05);
      outlined(top, '#c98d55');
      ctx.restore();
    }
    /** The brass tap under a tube: pipe, body, spout and a red lever that turns when it is open. */
    function drawTap(t, open, running, color) {
      const marked = tapHint !== null && tubes[tapHint] === t;
      const pulse = reduced.matches ? 0 : Math.sin(clock * 6);
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(size, size);
      if (marked) {
        ctx.beginPath();
        ctx.arc(0, 0.6, 0.55 + pulse * 0.03, 0, 7);
        ctx.lineWidth = 0.1;
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
      }
      if (running) {
        ctx.fillStyle = color;
        ctx.fillRect(-0.08, 0.7, 0.16, RAISE - 0.74);
      }
      const brass = ctx.createLinearGradient(-0.2, 0, 0.2, 0);
      for (const [at, c] of [[0, '#b97a1c'], [0.3, '#ffe08a'], [0.6, '#eab03e'], [1, '#a96a14']]) brass.addColorStop(at, c);
      outlined(new Path2D('M-.09 .17H.09V.34H-.09z'), brass);
      outlined(new Path2D('M-.11 .56L-.15 .8H.15L.11 .56z'), brass);
      const body = new Path2D();
      body.roundRect(-0.21, 0.3, 0.42, 0.3, 0.1);
      outlined(body, brass);
      ctx.translate(0, 0.45);
      ctx.rotate(open ? Math.PI / 2 : 0);
      const lever = new Path2D();
      lever.roundRect(-0.36, -0.065, 0.72, 0.13, 0.065);
      outlined(lever, '#e5484d', 0.045);
      const knob = new Path2D();
      knob.arc(0, 0, 0.085, 0, 7);
      outlined(knob, '#fff3d6', 0.04);
      ctx.restore();
    }

    /** Skips to the end of any pour that involves this tube (or all of them). */
    function finish(i) {
      for (const a of anims.slice()) if (i === undefined || a.from === i || a.to === i) endPour(a);
    }

    /* ---------- Drawing ---------- */

    function tubePath(open) {
      ctx.beginPath();
      ctx.moveTo(-0.5, -HEIGHT);
      ctx.lineTo(-0.5, -RADIUS);
      ctx.arcTo(-0.5, 0, 0, 0, RADIUS);
      ctx.arcTo(0.5, 0, 0.5, -RADIUS, RADIUS);
      ctx.lineTo(0.5, -HEIGHT);
      if (!open) ctx.closePath();
    }

    function drawTube(t, pose) {
      const angle = pose ? pose.angle : 0;
      const x = pose ? pose.x : t.x + Math.sin(t.shake * 28) * t.shake * 0.35 * size;
      const y = pose ? pose.y : t.y - ease(t.lift) * LIFT * size;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(size, size);

      ctx.save();
      ctx.rotate(angle);
      tubePath(false);
      ctx.fillStyle = theme.glass;
      ctx.fill();
      ctx.clip();
      ctx.rotate(t.slosh - angle);

      const pts = rotated(angle - t.slosh);
      const fill = ease(t.fill);
      let volume = total(t.layers) * UNIT * fill;
      for (let i = t.layers.length - 1; i >= 0; i--) {
        if (volume <= 0.001) break;
        const level = surfaceFor(pts, volume);
        ctx.fillStyle = PALETTE[t.layers[i].c].hex;
        if (i === t.layers.length - 1) {
          ctx.beginPath();
          ctx.moveTo(-6, 6);
          ctx.lineTo(-6, level);
          for (let px = -0.6; px <= 0.61; px += 0.1) {
            ctx.lineTo(px, level + (t.wave > 0.001 ? t.wave * Math.sin(px * 9 + clock * 16) : 0));
          }
          ctx.lineTo(6, level);
          ctx.lineTo(6, 6);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.38)';
          ctx.fillRect(-6, level, 12, 0.07);
        } else {
          ctx.fillRect(-6, level, 12, 12);
        }
        volume -= t.layers[i].v * UNIT * fill;
      }
      ctx.restore();

      if (showSymbols && !pose && t.fill === 1) drawSymbols(t);

      ctx.rotate(angle);
      ctx.lineWidth = Math.max(1.75 / size, 0.055);
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.strokeStyle = theme.shine;
      ctx.beginPath();
      ctx.moveTo(-0.3, -HEIGHT + 0.5);
      ctx.lineTo(-0.3, -0.75);
      ctx.lineWidth = 0.09;
      ctx.stroke();
      ctx.lineWidth = Math.max(1.75 / size, 0.055);
      ctx.strokeStyle = theme.ink;
      tubePath(true);
      ctx.stroke();
      if (t.cork > 0) drawCork(t.cork);
      ctx.beginPath();
      ctx.lineWidth *= 1.7;
      ctx.moveTo(-0.58, -HEIGHT);
      ctx.lineTo(-0.44, -HEIGHT);
      ctx.moveTo(0.44, -HEIGHT);
      ctx.lineTo(0.58, -HEIGHT);
      ctx.stroke();
      ctx.restore();
    }

    function drawSymbols(t) {
      let v = 0;
      for (const layer of t.layers) {
        for (let k = 0; k < Math.round(layer.v); k++, v++) {
          const yMid = (surfaceFor(OUTLINE, v * UNIT) + surfaceFor(OUTLINE, (v + 1) * UNIT)) / 2;
          ctx.save();
          ctx.translate(0, yMid);
          ctx.scale(0.2, 0.2);
          ctx.fillStyle = 'rgba(8,24,30,.72)';
          ctx.fill(symbolPaths[layer.c], 'evenodd');
          ctx.restore();
        }
      }
    }

    function drawCork(k) {
      ctx.save();
      ctx.globalAlpha = clamp01(k * 3);
      ctx.translate(0, -HEIGHT - (1 - k * k) * 0.9);
      ctx.beginPath();
      ctx.moveTo(-0.47, -0.3);
      ctx.lineTo(0.47, -0.3);
      ctx.lineTo(0.4, 0.27);
      ctx.lineTo(-0.4, 0.27);
      ctx.closePath();
      ctx.fillStyle = '#c99463';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function drawHint() {
      const t = tubes[hint];
      if (!t || anims.length) return; // would only get in the way of the pour
      const bob = reduced.matches ? 0 : Math.sin(clock * 6) * 0.08;
      ctx.save();
      ctx.translate(t.x, t.y - (HEIGHT + 0.3 + ease(t.lift) * LIFT + bob) * size);
      ctx.scale(size, size);
      ctx.beginPath();
      ctx.moveTo(-0.3, -0.36);
      ctx.lineTo(0.3, -0.36);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = theme.accent;
      ctx.strokeStyle = theme.accent;
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.1;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    function draw() {
      ctx.setTransform(canvas.dpr || 1, 0, 0, canvas.dpr || 1, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.fillStyle = theme.shelf;
      for (const s of shelves) ctx.fillRect(s.x, s.y + 1, s.width, Math.max(3, size * 0.09));
      const moving = new Set(anims.filter((a) => !a.drain).map((a) => a.from));
      tubes.forEach((t, i) => {
        if (stands.includes(i)) {
          const a = anims.find((one) => one.drain && one.from === i);
          drawStand(t);
          if (a ? a.t < a.open + a.run + a.fly * 0.6 : taps.includes(i)) drawTap(t, tapOn === i || (a && a.t < a.open + a.run), a && a.running, a && PALETTE[a.color].hex);
        }
        if (!moving.has(i)) drawTube(t, null);
      });
      for (const a of anims) {
        if (a.stream) {
          ctx.strokeStyle = PALETTE[a.color].hex;
          ctx.lineWidth = 0.15 * size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(a.stream.x, a.stream.top);
          ctx.lineTo(a.stream.x, a.stream.bottom);
          ctx.stroke();
        }
      }
      for (const a of anims) if (a.pose) drawTube(tubes[a.from], a.pose);
      for (const a of anims) if (a.jug) drawJug(a);
      if (hint !== null) drawHint();
      for (const d of drops) {
        ctx.globalAlpha = clamp01(d.life * 2);
        ctx.fillStyle = PALETTE[d.c].hex;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function step(dt) {
      clock += dt;
      let busy = (hint !== null || tapHint !== null || tapOn !== null) && !reduced.matches;
      for (const a of anims.slice()) (a.drain ? stepDrain : stepPour)(a, dt);
      const towards = (v, goal, rate) => (v < goal ? Math.min(goal, v + rate * dt) : Math.max(goal, v - rate * dt));
      for (const t of tubes) {
        t.lift = towards(t.lift, t.liftTo, 8);
        t.cork = towards(t.cork, t.corkTo, 4);
        t.shake = towards(t.shake, 0, 1);
        t.wave *= Math.exp(-3.5 * dt);
        if (t.fill < 1) {
          if (t.delay > 0) t.delay -= dt;
          else t.fill = Math.min(1, t.fill + dt * 2.2);
        }
        t.sloshV += (-220 * t.slosh - 7 * t.sloshV) * dt;
        t.slosh += t.sloshV * dt;
        if (Math.abs(t.slosh) < 0.001 && Math.abs(t.sloshV) < 0.02) t.slosh = t.sloshV = 0;
        if (t.wave < 0.001) t.wave = 0;
        if (t.lift !== t.liftTo || t.cork !== t.corkTo || t.shake || t.wave || t.slosh || t.fill < 1) busy = true;
      }
      for (const d of drops) {
        d.vy += 1100 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.life -= dt;
      }
      drops = drops.filter((d) => d.life > 0);
      return busy || anims.length > 0 || drops.length > 0;
    }

    function tick(now) {
      // Small fixed-size steps keep the slosh spring stable on slow frames.
      let left = lastTime ? Math.min((now - lastTime) / 1000, 0.1) : 0.016;
      lastTime = now;
      let busy = false;
      do {
        const dt = Math.min(left, 0.02);
        busy = step(dt);
        left -= dt;
      } while (left > 0.0001);
      draw();
      frame = 0;
      if (busy) frame = requestAnimationFrame(tick);
      else if (onIdle) onIdle();
    }

    function celebrate() {
      if (reduced.matches) return;
      for (const t of tubes) {
        if (!t.layers.length) continue;
        for (let i = 0; i < 9; i++) {
          drops.push({
            c: t.layers[0].c, x: t.x, y: t.y - (HEIGHT + 0.3) * size,
            vx: (Math.random() - 0.5) * 340, vy: -260 - Math.random() * 420,
            r: size * (0.05 + Math.random() * 0.09), life: 0.7 + Math.random() * 0.7,
          });
        }
      }
      wake();
    }

    return {
      setBoard, layout, startPour, startDrain, finish, celebrate, readTheme,
      isBusy: () => anims.length > 0,
      select(i) {
        tubes.forEach((t, k) => {
          const goal = k === i ? 1 : 0;
          if (goal && !t.liftTo && !reduced.matches) t.sloshV += (k % 2 ? 1 : -1) * 0.9;
          t.liftTo = goal;
        });
        wake();
      },
      shake(i) { if (!reduced.matches) tubes[i].shake = 0.3; wake(); },
      setHint(i, tap = false) { hint = tap ? null : i; tapHint = tap ? i : null; wake(); },
      setTaps(list, on = null) { taps = list; tapOn = on; wake(); },
      /** Where a finger finds the tap of a tube. */
      tapBox: (i) => ({ left: tubes[i].x - 0.73 * size, top: tubes[i].y, width: 1.46 * size, height: (RAISE + 0.15) * size }),
      setSymbols(on) { showSymbols = on; wake(); },
    };
  }

  root.Render = { createRenderer, PALETTE };
})(window);
