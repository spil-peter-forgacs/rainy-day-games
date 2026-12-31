/* Draws the flight: sky, rain, clouds, drops, the mole under its umbrella, and the village where it lands.
   The first opening of the menu uses this too, so nothing here needs the game's page. */
(function (root) {
  'use strict';

  const S = root.Scenery;
  const L = root.Logic;
  const { P, C, E, G } = S;
  const COLOURS = ['#2b5ce0', '#ffd034', '#2fd0bd', '#e23b3f', '#8a3fd6', '#ff86c3'];
  const NAMES = ['blue', 'yellow', 'turquoise', 'red', 'purple', 'pink'];
  const SIGNS = ['M-9-9h18v18h-18z', 'M0-11L11 9H-11z', 'M0-11a11 11 0 1 0 .1 0z', 'M-3.5-11h7v7.5h7.5v7h-7.5v7.5h-7v-7.5h-7.5v-7h7.5z', 'M0-13L11 0 0 13-11 0z', 'M-12 5a12 12 0 0 1 24 0z'];
  const line = (d, color, width, more = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;

  // The umbrella is 340 wide, its middle at 0, 0; the mole hangs below it.
  const CANOPY = P('M-170 50a170 150 0 0 1 340 0q-28-28-56.6 0-28-28-56.6 0-28-28-56.8 0-28-28-56.6 0-28-28-56.6 0-28-28-56.8 0z', '#e23b3f')
    + P('M-113 50Q-100-90 0-100 100-90 113.4 50q-28-28-56.6 0-28-28-56.8 0-28-28-56.6 0-28-28-56.4 0z', '#f2595d') + P('M-56.6 50Q-50-80 0-100 50-80 56.8 50q-28-28-56.8 0-28-28-56.6 0z', '#ff8a8d')
    + line('M0-100v-16', '#7b5330', 9) + line('M-128-10q22-46 66-64', '#fff', 10, ' stroke-opacity=".5"');
  const MOLE = line('M0-10V226', '#7b5330', 9) + G(-62, 274, 1.75, S.thing('mole')) + E(2, 214, 17, 14, '#f0a9a0', -10);
  const DROP = (c, sign) => P('M0-46C7-30 37-8 37 13A37 33 0 0 1-37 13C-37-8-7-30 0-46z', COLOURS[c], ' stroke="#fff" stroke-width="7" stroke-linejoin="round"')
    + (sign ? `<path d="${SIGNS[c]}" transform="translate(0 14) scale(1.5)" fill="#fff" stroke="#12323b" stroke-width="2.5"/>` : E(-19, 3, 5.5, 12, 'rgba(255,255,255,.65)', 26));
  const cloud = (color) => C(-42, -14, 22, color) + C(-12, -28, 30, color) + C(26, -20, 25, color) + C(50, -10, 15, color) + S.R(-62, -18, 126, 22, color, 11);
  const STORM = cloud('#46536b') + G(-3, -3, 0.86, cloud('#5a6981')) + line('M-24-34l13 6M20-34l-13 6', '#fff', 4) + C(-17, -21, 5, '#fff') + C(13, -21, 5, '#fff') + C(-16, -20, 2.6, '#12323b') + C(12, -20, 2.6, '#12323b') + line('M-10-7q8-6 16 0', '#fff', 3.5);
  const BOLT = P('M4 0L-12 24h10L-8 48 14 18H3L12 0z', '#ffd034', ' stroke="#fff" stroke-width="3" stroke-linejoin="round"');

  const PICTURES = { canopy: [CANOPY, -176, -122, 352, 200], mole: [MOLE, -200, -20, 270, 310], storm: [STORM, -68, -64, 136, 72], bolt: [BOLT, -18, -5, 38, 60], white: [cloud('#ffffff'), -68, -64, 136, 72], star: [S.thing('star'), -80, -124, 160, 136], balloon: [S.thing('balloon'), -80, -124, 160, 136], bird: [S.thing('bird'), -80, -124, 160, 136], heart: [S.thing('heart'), -80, -124, 160, 136] };
  COLOURS.forEach((_, c) => { PICTURES[`drop${c}`] = [DROP(c), -45, -52, 90, 104]; PICTURES[`sign${c}`] = [DROP(c, true), -45, -52, 90, 104]; });
  Object.keys(PICTURES).forEach((key) => {
    const [svg, x, y, w, h] = PICTURES[key];
    PICTURES[key] = { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w * 3}" height="${h * 3}">${svg}</svg>`, x, y, w, h };
  });

  const smooth = (k) => { const e = Math.min(1, Math.max(0, k)); return e * e * (3 - 2 * e); };

  /** `base` is the way from the page to the folder of the collection. */
  root.createFlightView = function (canvas, base, ready) {
    const ctx = canvas.getContext('2d');
    const reduced = root.matchMedia('(prefers-reduced-motion: reduce)');
    const images = {};
    const load = (src) => { const img = new Image(); img.src = src; img.onload = () => { sprites = {}; ready(); }; return img; };
    let sprites = {}; // the pictures at the size they are needed: drawing those is quick on phones too
    for (const key of Object.keys(PICTURES)) images[key] = load(S.url(PICTURES[key].svg));
    let village = null;
    let area = { x: 0, y: 0, w: 1, h: 1, round: 0 };
    let [u, left, high] = [40, 0, 200]; // size of one, left side of the field, where the umbrella is
    let tilt = 0;
    let pops = []; // { x, y, text, c, t }
    const random = S.rng(77);
    const sky = S.range(11).map((i) => ({ x: random(), y: i / 11 + random() * 0.06, size: 0.9 + random() * 1.9, near: 0.35 + random() * 0.5 }));
    const rain = S.range(70).map(() => [random(), random(), 0.6 + random() * 0.6]);

    function resize(box) {
      area = { round: 0, ...box };
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      canvas.width = Math.round(root.innerWidth * dpr);
      canvas.height = Math.round(root.innerHeight * dpr);
      canvas.dpr = dpr;
      u = Math.min(area.w / L.WIDE, area.h / 12.5);
      left = area.x + (area.w - u * L.WIDE) / 2;
      high = area.y + area.h * 0.4;
      sprites = {};
      const at = root.Village.place(area.w, area.h);
      if (!village || village.file !== at.art.file) village = { file: at.art.file, img: load(base + at.art.file) };
      village.at = at;
    }

    /** A picture of ours with its own 0, 0 at x, y. */
    function stamp(key, x, y, k, alpha = 1) {
      const { x: ox, y: oy, w, h } = PICTURES[key];
      const dpr = canvas.dpr;
      const name = `${key}${k.toFixed(3)}`;
      if (!sprites[name]) {
        if (!images[key].complete || !images[key].naturalWidth) return;
        const c = document.createElement('canvas');
        c.width = Math.ceil(w * k * dpr);
        c.height = Math.ceil(h * k * dpr);
        c.getContext('2d').drawImage(images[key], 0, 0, c.width, c.height);
        sprites[name] = c;
      }
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprites[name], x + ox * k, y + oy * k, w * k, h * k);
      ctx.globalAlpha = 1;
    }

    function drawVillage(shift) {
      const { at, img } = village;
      if (!img.complete || !img.naturalWidth) return;
      if (!sprites.village) {
        const c = document.createElement('canvas');
        c.width = Math.ceil(area.w * canvas.dpr);
        c.height = Math.ceil(area.h * canvas.dpr);
        const g = c.getContext('2d');
        g.scale(canvas.dpr, canvas.dpr);
        g.drawImage(img, at.left - at.art.side * at.scale, at.top, (at.art.width + 2 * at.art.side) * at.scale, at.art.height * at.scale);
        sprites.village = c;
      }
      ctx.drawImage(sprites.village, area.x, area.y + shift, area.w, area.h);
    }

    function drawSky(t, wind) {
      const g = ctx.createLinearGradient(0, area.y, 0, area.y + area.h);
      g.addColorStop(0, '#5f86a0');
      g.addColorStop(0.45, '#9cc4d6');
      g.addColorStop(1, '#e4efe6');
      ctx.fillStyle = g;
      ctx.fillRect(area.x, area.y, area.w, area.h);
      for (const c of sky) { // white clouds far away
        const y = ((((c.y - (t * c.near) / 14) % 1.3) + 1.3) % 1.3) - 0.12;
        stamp('white', area.x + (c.x * 1.1 - 0.05) * area.w, area.y + y * area.h, (c.size * u) / 60, 0.28 + c.near * 0.3);
      }
      if (reduced.matches) return;
      ctx.strokeStyle = 'rgba(243,250,252,.55)';
      ctx.lineWidth = Math.max(1, u * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      const lean = -0.12 + wind * 0.16;
      for (const [x, y, v] of rain) {
        const k = (y + t * v) % 1.15;
        const [px, py] = [area.x + ((((x + lean * k) % 1) + 1) % 1) * area.w, area.y + (k - 0.1) * area.h];
        ctx.moveTo(px, py);
        ctx.lineTo(px + lean * u * 0.9, py + u * 0.8);
      }
      ctx.stroke();
    }

    function drawWind(t, wind) {
      if (Math.abs(wind) < 0.2) return;
      const way = Math.sign(wind);
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.85, Math.abs(wind) * 0.6)})`;
      ctx.lineWidth = u * 0.1;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const k = ((t * 0.75 + i * 0.37) % 1) * 1.4 - 0.2;
        const x = left + (way > 0 ? k : 1 - k) * L.WIDE * u;
        const y = area.y + area.h * (0.2 + i * 0.16);
        ctx.beginPath();
        ctx.moveTo(x - way * u * 2, y);
        ctx.quadraticCurveTo(x - way * u * 0.6, y - u * 0.35, x, y);
        ctx.arc(x, y - u * 0.3, u * 0.3, Math.PI / 2, way > 0 ? -Math.PI * 0.7 : Math.PI * 1.7, way > 0);
        ctx.stroke();
      }
    }

    /** `look` holds { symbols, dt, hud, wait }: `hud` shows what is wanted, `wait` holds things still. */
    function draw(level, state, look) {
      const { t } = state;
      const wind = L.windAt(level, t);
      const dpr = canvas.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, root.innerWidth, root.innerHeight);
      ctx.save();
      if (area.round) { ctx.beginPath(); ctx.roundRect(area.x, area.y, area.w, area.h, area.round); ctx.clip(); }
      drawSky(t, wind);
      const lost = state.over && !state.hearts;
      const ground = smooth((level.length - 1.2 - t) / 3.4) * area.h * 1.05; // the village comes up at the end
      if (t > level.length - 5 && !lost) drawVillage(ground);
      const X = (x) => left + x * u;
      const Y = (y) => high + y * u;
      for (const c of level.clouds) {
        const y = (c.at - t) * c.v;
        if (Y(y) > area.y + area.h + 2 * u || Y(y) < area.y - 2 * u) continue;
        const k = (c.half * u) / 58;
        if ((t * 1.3 + c.x) % 1 < 0.22) stamp('bolt', X(c.x), Y(y) + 22 * k, k * 0.9);
        stamp('storm', X(c.x), Y(y) + 24 * k, k);
      }
      for (const drop of level.drops) {
        const y = (t - drop.at) * drop.v;
        if (state.taken.has(drop) || Y(y) < area.y - u || Y(y) > area.y + area.h + u) continue;
        if (drop.c === 'star') stamp('star', X(drop.x), Y(y) + 0.5 * u, u * 0.0105); else stamp(`${look.symbols ? 'sign' : 'drop'}${drop.c}`, X(drop.x), Y(y), u * 0.0112);
      }
      // The mole. At the end it glides to its place in the village.
      const { at } = village;
      const home = smooth((t - level.length + 2.2) / 2);
      const down = smooth((t - level.length + 1.7) / 1.7);
      const k = u / 126;
      const fallen = lost ? (look.after || 0) * u * 7 : 0;
      const bob = reduced.matches ? 0 : Math.sin(t * 2.2) * 0.07 * u * (1 - down);
      const x = X(state.x) + (area.x + at.left + at.art.land[0] * at.scale - X(state.x)) * home;
      const y = Y(0) + bob - fallen + (area.y + at.top + at.art.land[1] * at.scale - 262 * k - Y(0)) * down;
      const lean = (state.aim - state.x) * 0.5 + wind * 0.12;
      tilt += (Math.max(-0.32, Math.min(0.32, lean)) * (1 - down) - tilt) * Math.min(1, look.dt * 9);
      if (down > 0.85) { ctx.globalAlpha = (down - 0.85) * 6; ctx.beginPath(); ctx.ellipse(x - 62 * k, y + 266 * k, 78 * k, 13 * k, 0, 0, 7); ctx.fillStyle = 'rgba(20,50,40,.25)'; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(tilt + (state.safe > 1 && !reduced.matches ? Math.sin(t * 40) * 0.08 : 0));
      if (!(state.safe > 0 && state.safe < 1.1 && Math.floor(state.safe * 9) % 2)) stamp('mole', 0, 0, k);
      if (state.safe > 0.7 || lost) { ctx.translate(0, -30 * k); ctx.scale(1, -0.8); } // turned inside out
      stamp('canopy', 0, 0, k);
      ctx.restore();
      drawWind(t, wind);
      for (const p of pops) {
        p.t += look.dt;
        const f = p.t / 0.8;
        ctx.globalAlpha = Math.max(0, 1 - f * f);
        if (p.c !== undefined && !reduced.matches) for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(X(p.x) + Math.cos(i * 1.05 - 3.1) * u * f * 1.3, Y(p.y) - Math.abs(Math.sin(i * 1.05)) * u * f + u * f * f * 1.4, u * 0.11, 0, 7); ctx.fillStyle = COLOURS[p.c]; ctx.fill(); }
        if (p.text) label(p.text, X(p.x), Y(p.y - 0.8 - f), u * 0.75, '#fff');
        ctx.globalAlpha = 1;
      }
      pops = pops.filter((p) => p.t < 0.8);
      if (look.hud) drawWanted(level, state, look);
      ctx.restore();
    }

    function label(text, x, y, size, fill) {
      ctx.font = `800 ${size}px "Bricolage Grotesque", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = size * 0.24;
      ctx.strokeStyle = '#12323b';
      ctx.strokeText(text, x, y);
      ctx.fillStyle = fill;
      ctx.fillText(text, x, y);
    }

    /** What is still wanted, the hearts, and how far it is to the ground. */
    function drawWanted(level, state, look) {
      const n = level.right.length;
      const s = Math.min(u, 46);
      const w = Math.min(area.w - 16, Math.max(9.4, n * 1.75 + 3) * s);
      const x = area.x + (area.w - w) / 2;
      const y = area.y + 8;
      ctx.beginPath();
      const tight = (w - 2.6 * s) / n < 1.5 * s; // then the hearts go on a line of their own
      const low = tight ? s * 0.75 : 0;
      ctx.roundRect(x, y, w, s * 1.62 + low, s * 0.5);
      ctx.fillStyle = 'rgba(15,40,48,.86)';
      ctx.fill();
      const wide = Math.min(1.75 * s, (w - (tight ? 0.7 : 2.6) * s) / n);
      level.right.forEach((c, i) => {
        const cx = x + s * 0.35 + wide * (i + 0.5);
        const need = level.wanted[i] - state.got[i];
        stamp(`${look.symbols ? 'sign' : 'drop'}${c}`, cx - wide * 0.23, y + s * 0.72, s * 0.0092);
        if (need > 0) { ctx.font = `800 ${s * 0.72}px "Bricolage Grotesque", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(need, cx + wide * 0.22, y + s * 0.75); } else {
          ctx.strokeStyle = '#7fe08a';
          ctx.lineWidth = s * 0.15;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(cx + wide * 0.22 - s * 0.24, y + s * 0.74);
          ctx.lineTo(cx + wide * 0.22 - s * 0.04, y + s * 0.95);
          ctx.lineTo(cx + wide * 0.22 + s * 0.28, y + s * 0.5);
          ctx.stroke();
        }
      });
      for (let i = 0; i < L.HEARTS; i++) stamp('heart', x + w - s * (0.62 + i * 0.68), y + s * 1.06 + low, s * 0.0072, i < state.hearts ? 1 : 0.22);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      ctx.fillRect(x + s * 0.5, y + s * 1.36 + low, tight ? w - s * 3 : w - s, s * 0.09);
      ctx.fillStyle = '#ffd034';
      ctx.fillRect(x + s * 0.5, y + s * 1.36 + low, (tight ? w - s * 3 : w - s) * Math.min(1, state.t / level.length), s * 0.09);
    }

    return {
      resize, draw,
      pop: (x, y, text, c) => pops.push({ x, y, text, c, t: 0 }),
      clear() { pops = []; tilt = 0; },
      get busy() { return pops.length > 0; },
      get unit() { return u; },
    };
  };
  root.FLIGHT_NAMES = NAMES;
})(window);
