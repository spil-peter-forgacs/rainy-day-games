/* Drawing, game loop, the fish book and input. Menus, scores and saving live in shared/shell.js. */
(function () {
  'use strict';

  const L = window.Logic;
  const S = window.Scenery;
  const Art = window.FishArt;
  const Sound = window.Sound;
  const $ = (id) => document.getElementById(id);
  const FONT = '"Bricolage Grotesque", sans-serif';
  const canvas = $('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SKY = 3.7; // units above the water
  const LOOK = {
    day: { sky: ['#8fd0f2', '#e9f6f4'], water: ['#6cc3e6', '#2a7fb3', '#17507f'], cloud: '#ffffff', sand: '#e2cc8f' },
    rain: { sky: ['#7d9bab', '#cfdcdc'], water: ['#6fa9bd', '#33708d', '#1b4560'], cloud: '#dfe8ea', sand: '#bfb083' },
    evening: { sky: ['#8a6bb5', '#ffc98f'], water: ['#e2a08d', '#6d6aa8', '#2f3b78'], cloud: '#ffd9c4', sand: '#c9a57e' },
    night: { sky: ['#17234f', '#4a5b98'], water: ['#3d5a9a', '#1d3570', '#0e1c45'], cloud: '#7c88bd', sand: '#77709a' },
  };
  const JUNK = { boot: 'An old boot', can: 'A watering can', key: 'A lost key', umbrella: 'An umbrella' };

  let level = null;
  let state = null;
  let begun = false;
  let waiting = false;
  let spare = 0;
  let area = { x: 0, y: 0, w: 1, h: 1 };
  let [u, left, top] = [30, 0, 0]; // size of one, left side of the water, its surface
  let sprites = {};
  let pictures = {};
  let texts = [];
  let leaps = []; // fish on their way into the boat
  let bubbles = [];
  let fresh = []; // new in the book in this level
  let [clock, last, frame, after, bob] = [0, 0, 0, 0, 0];

  const shell = window.createShell({
    store: 'gone-fishing-v1',
    unit: ['point', 'points'],
    done: 'Home with',
    higher: true,
    settings: { calm: false },
    onLevel: (number) => start(number),
    onSettings: () => wake(),
  });
  const { settings } = shell.progress;
  const book = (shell.saved && shell.saved.book) || {}; // fish -> [how many, longest in cm]

  function start(number) {
    const box = $('stage').getBoundingClientRect();
    level = L.createLevel(number, box.width > box.height);
    state = L.newGame(level);
    begun = false;
    waiting = false;
    spare = 0;
    after = 0;
    texts = [];
    leaps = [];
    fresh = [];
    shell.enter(number);
    shell.save({ level: number, book });
    refresh();
    showGoal(true);
    const special = level.wanted.map((e) => L.kindOf(e.id)).find((f) => f.when);
    shell.say(number === 1 ? 'Slide down to a fish, then pull it up' : number === 6 ? 'New: stay away from the jellyfish' : special ? `${special.name}: only ${special.when === 'rain' ? 'in the rain' : 'at night'}` : 'Slide to lower the hook');
    layout();
  }

  /** Shows the fish to bring home, each one drawn, until the player begins. */
  function showGoal(on) {
    $('goal').hidden = !on;
    if (on) $('goal').firstElementChild.replaceChildren(...L.missing(level, state).flatMap(({ id, n }) => Array.from({ length: n }, () => { const img = new Image(); img.src = S.url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-66 -52 136 104">${Art.fish(id)}</svg>`); img.alt = ''; return img; })));
  }

  function refresh() {
    shell.setMoves(state.score);
    $('restart').disabled = !begun;
    $('pause').disabled = !begun || waiting || state.over;
  }
  function wait(on) {
    if (state.over || !begun) return;
    waiting = on;
    shell.say(on ? 'Taking a break. Touch to go on.' : '');
    refresh();
    wake();
  }

  function happen(event) {
    const kind = L.kindOf(event.id);
    const pop = (text, x, y, color = '#fff') => texts.push({ text, x, y, color, t: 0 });
    if (event.type === 'bite') { Sound.pick(); shell.buzz(18); if (!event.junk) bubbles.push(...S.range(5).map((i) => ({ x: event.x + (i - 2) * 0.12, y: event.y, v: 1.4 + i * 0.2 }))); shell.announce(event.junk ? `${JUNK[event.id]} on the hook.` : `${kind.name} on the hook. Pull it up.`); }
    if (event.type === 'landed') {
      Sound.merge(event.need ? 5 : 3);
      shell.buzz(14);
      leaps.push({ id: event.id, x: event.x, t: 0 });
      const old = book[event.id];
      const longest = !old || event.cm > old[1];
      book[event.id] = [(old ? old[0] : 0) + 1, Math.max(event.cm, old ? old[1] : 0)];
      if (!old) fresh.push(kind.name);
      pop(`${kind.name}, ${event.cm} cm`, event.x, -1.9, !old || longest ? '#ffd034' : '#fff');
      if (!old) pop('New in your book!', event.x, -1.1, '#ffd034'); else pop(`+${event.points}`, event.x, -1.1);
      shell.save({ level: level.number, book });
      shell.say('');
      shell.announce(`${kind.name}, ${event.cm} centimetres${old ? '' : ', new in your book'}. ${L.missing(level, state).filter((e) => e.n).map((e) => `${e.n} ${L.kindOf(e.id).name}`).join(', ') || 'Nothing'} to go.`);
    }
    if (event.type === 'junk') { Sound.drop(); leaps.push({ id: event.id, junk: true, x: event.x, t: 0 }); pop(`${JUNK[event.id]}! +5`, event.x, -1.5); shell.announce(`${JUNK[event.id]}.`); }
    if (event.type === 'zap') { Sound.nope(); shell.buzz([40, 30, 40]); pop('Zap!', event.x, event.y - 0.6, '#ff9ad5'); shell.announce('Jellyfish!'); }
    if (event.type === 'over') {
      const mine = state;
      if (event.won) {
        Sound.win();
        shell.buzz([20, 40, 60]);
        setTimeout(() => { if (state === mine) shell.finish(0, { say: fresh.length ? `New in your book: ${fresh.join(', ')}!` : event.left ? `${event.left} points for the time left.` : 'All fish are in the bucket.' }); }, 1300);
      } else shell.say('The day is over. Restart to try again');
    }
    refresh();
  }

  /* ---------- Drawing ---------- */

  function wake() { if (!frame && state) { last = 0; frame = requestAnimationFrame(tick); } }

  /** Pictures as [svg, x, y, width, height]; they are drawn once at the size that is needed. */
  function sourceOf(key) {
    if (key === 'boat') return [Art.boat(), -140, -140, 270, 180];
    if (key === 'jelly') return [Art.jelly(), -42, -42, 84, 100];
    if (key.startsWith('thing ')) return [S.thing(key.slice(6)), -80, -124, 160, 136];
    if (key === 'cloud') return [S.cloud(LOOK[level.weather].cloud), -70, -64, 140, 72];
    return [Art.fish(key), -64, -56, 132, 112];
  }
  function stamp(key, x, y, k, { flip = false, turn = 0, alpha = 1 } = {}) {
    const name = key === 'cloud' ? `cloud ${level.weather}` : key;
    if (!pictures[name]) {
      const [svg, px, py, w, h] = sourceOf(key);
      const img = new Image();
      img.src = S.url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${px} ${py} ${w} ${h}" width="${w * 4}" height="${h * 4}">${svg}</svg>`);
      img.onload = wake;
      pictures[name] = { img, x: px, y: py, w, h };
    }
    const p = pictures[name];
    if (!p.img.complete || !p.img.naturalWidth) return;
    const size = `${name} ${k.toFixed(3)}`;
    if (!sprites[size]) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(p.w * k * canvas.dpr);
      c.height = Math.ceil(p.h * k * canvas.dpr);
      c.getContext('2d').drawImage(p.img, 0, 0, c.width, c.height);
      sprites[size] = c;
    }
    ctx.save();
    ctx.translate(x, y);
    if (turn) ctx.rotate(turn);
    if (flip) ctx.scale(-1, 1);
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprites[size], p.x * k, p.y * k, p.w * k, p.h * k);
    ctx.restore();
  }

  let paints = null;
  let side = 1; // the rod is on the right, or on the left with -1
  function layout() {
    if (!level) return;
    const box = $('stage').getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    canvas.dpr = dpr;
    area = { x: box.left, y: box.top, w: box.width, h: box.height };
    u = Math.min(area.w / level.w, area.h / (level.d + SKY));
    left = area.x + (area.w - level.w * u) / 2;
    top = area.y + area.h - level.d * u;
    sprites = {};
    const look = LOOK[level.weather];
    const sky = ctx.createLinearGradient(0, area.y, 0, top);
    look.sky.forEach((c, i) => sky.addColorStop(i, c));
    const water = ctx.createLinearGradient(0, top, 0, area.y + area.h);
    look.water.forEach((c, i) => water.addColorStop([0, 0.45, 1][i], c));
    paints = { sky, water };
    wake();
  }

  const X = (x) => left + x * u;
  const Y = (y) => top + y * u;

  function drawWater() {
    const look = LOOK[level.weather];
    const t = reduced.matches ? 0 : clock;
    ctx.fillStyle = paints.sky;
    ctx.fillRect(area.x, area.y, area.w, top - area.y + 10);
    const { weather } = level;
    const from = area.x + area.w * 0.84;
    if (weather === 'day' || weather === 'evening') { ctx.beginPath(); ctx.arc(from, Y(weather === 'day' ? -SKY * 0.42 : -0.3), u * 0.75, 0, 7); ctx.fillStyle = weather === 'day' ? '#ffe169' : '#ff9a5c'; ctx.fill(); }
    if (weather === 'night') { ctx.beginPath(); ctx.arc(from, Y(-SKY * 0.42), u * 0.7, 0, 7); ctx.fillStyle = '#fff1b0'; ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 22; i++) ctx.fillRect(area.x + ((i * 0.618) % 1) * area.w, area.y + ((i * 0.377) % 1) * (top - area.y) * 0.75, 2, 2); }
    for (let i = 0; i < 4; i++) stamp('cloud', area.x + ((((i * 0.31 + t * 0.006 * (1 + i * 0.3)) % 1.3) + 1.3) % 1.3 - 0.15) * area.w, Y(-SKY * (0.42 + (i % 2) * 0.32)), u * (0.013 + (i % 3) * 0.004), { alpha: 0.9 });

    // The water with its waves.
    const wave = (x) => Math.sin(x * 0.028 + t * 1.6) * u * 0.07 + Math.sin(x * 0.051 - t * 1.1) * u * 0.05;
    ctx.beginPath();
    ctx.moveTo(area.x, area.y + area.h);
    for (let x = area.x; x <= area.x + area.w + 8; x += 8) ctx.lineTo(x, top + wave(x));
    ctx.lineTo(area.x + area.w, area.y + area.h);
    ctx.fillStyle = paints.water;
    ctx.fill();
    ctx.beginPath();
    for (let x = area.x; x <= area.x + area.w + 8; x += 8) ctx.lineTo(x, top + wave(x));
    ctx.lineWidth = u * 0.09;
    ctx.strokeStyle = 'rgba(255,255,255,.65)';
    ctx.stroke();
    if (weather !== 'night') for (let i = 0; i < 4; i++) { // light from above
      const x = area.x + area.w * (0.1 + i * 0.27) + Math.sin(t * 0.3 + i) * u * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, top + u * 0.2);
      ctx.lineTo(x + u * 0.9, top + u * 0.2);
      ctx.lineTo(x - u * 0.6, area.y + area.h * 0.9);
      ctx.lineTo(x - u * 2.4, area.y + area.h * 0.9);
      ctx.fillStyle = 'rgba(255,255,255,.055)';
      ctx.fill();
    }
    // The ground with plants and stones.
    const low = area.y + area.h;
    const plants = Math.round(area.w / (u * 1.15));
    for (let i = 0; i < plants; i++) {
      const x = area.x + ((i + 0.5) / plants) * area.w + Math.sin(i * 7) * u * 0.3;
      const high = u * (0.9 + ((i * 0.618) % 1) * 1.6);
      if (i % 4 === 2) continue;
      const sway = Math.sin(t * 0.9 + i) * u * 0.22;
      ctx.beginPath();
      ctx.moveTo(x - u * 0.13, low);
      ctx.quadraticCurveTo(x - u * 0.3, low - high * 0.5, x + sway, low - high);
      ctx.quadraticCurveTo(x + u * 0.32, low - high * 0.45, x + u * 0.13, low);
      ctx.fillStyle = ['rgba(47,140,95,.85)', 'rgba(80,165,90,.8)', 'rgba(150,80,140,.6)'][i % 3];
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(area.x, low);
    for (let x = area.x; x <= area.x + area.w + 12; x += 12) ctx.lineTo(x, low - u * (0.34 + Math.sin(x * 0.017) * 0.12));
    ctx.lineTo(area.x + area.w, low);
    ctx.fillStyle = look.sand;
    ctx.fill();
    for (let i = 0; i < plants; i += 3) { ctx.beginPath(); ctx.ellipse(area.x + (((i * 0.37) % 1) * 0.9 + 0.05) * area.w, low - u * 0.24, u * 0.26, u * 0.17, 0, 0, 7); ctx.fillStyle = 'rgba(60,70,90,.35)'; ctx.fill(); }
  }

  function text(string, x, y, size, fill) {
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.26;
    ctx.strokeStyle = '#12323b';
    const half = ctx.measureText(string).width / 2 + 8;
    const at = Math.min(area.x + area.w - half, Math.max(area.x + half, x));
    ctx.strokeText(string, at, y);
    ctx.fillStyle = fill;
    ctx.fillText(string, at, y);
  }

  function draw() {
    const dpr = canvas.dpr || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(area.x, area.y, area.w, area.h, 22);
    ctx.clip();
    drawWater();
    const t = reduced.matches ? 0 : clock;

    // Fish; one that hangs on the hook looks up.
    state.fish.forEach((s, i) => {
      if (s.gone) return;
      const k = (L.lengthOf(s) * u) / 100;
      const held = i === state.hook;
      if (s.junk) { stamp(`thing ${s.id}`, X(s.x), Y(s.y) + (held ? u * 1.05 : u * 0.45), u * 0.0098, { turn: held ? 0 : Math.sin(t * 0.8 + s.wave) * 0.35 }); return; }
      if (held) {
        const upright = s.id === 'seahorse';
        const jerk = Math.sin(t * 14) * 0.16;
        stamp(s.id, X(s.x), Y(s.y) + k * (upright ? 46 : 40), k, { turn: upright ? jerk : -Math.PI / 2 + jerk });
      } else stamp(s.id, X(s.x), Y(s.y), k, { flip: s.dir < 0, turn: Math.sin(t * 3 + s.wave) * 0.05 });
    });
    for (const j of state.jellies) stamp('jelly', X(j.x), Y(j.y), (u * 1.35) / 84, { turn: Math.sin(t * 1.2 + j.wave) * 0.12 });
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (const b of bubbles) { ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), u * 0.08, 0, 7); ctx.fill(); }

    // The boat, the line and the hook.
    const k = (u * 3.3) / 260;
    const rock = Math.sin(t * 1.6) * 0.03 + bob;
    const room = (area.w / u - level.w) / 2; // water beside the part that is played in
    if (state.boat + room < 3) side = -1; else if (state.boat - room > level.w - 3) side = 1; // the boat turns before it leaves the picture
    const bx = X(state.boat) - side * 118 * k;
    const by = top + Math.sin(t * 1.6) * u * 0.05;
    const tip = [bx + (side * Math.cos(rock) * 118 + Math.sin(rock) * 128) * k, by + (side * Math.sin(rock) * 118 - Math.cos(rock) * 128) * k];
    ctx.beginPath();
    ctx.moveTo(...tip);
    ctx.quadraticCurveTo(tip[0], (tip[1] + Y(state.y)) / 2, X(state.x), Y(state.y));
    ctx.lineWidth = Math.max(1.4, u * 0.045);
    ctx.strokeStyle = state.dizzy ? '#ff9ad5' : 'rgba(255,255,255,.9)';
    ctx.stroke();
    ctx.beginPath(); // hook
    const [hx, hy, r] = [X(state.x), Y(state.y), u * 0.17];
    ctx.moveTo(hx, hy - r);
    ctx.lineTo(hx, hy + r);
    ctx.arc(hx - r, hy + r, r, 0, Math.PI * 0.95);
    ctx.lineCap = 'round';
    ctx.lineWidth = u * 0.17;
    ctx.strokeStyle = '#12323b';
    ctx.stroke();
    ctx.lineWidth = u * 0.09;
    ctx.strokeStyle = '#f3f6f7';
    ctx.stroke();
    if (state.hook < 0 && !state.dizzy) { ctx.beginPath(); ctx.arc(hx - r * 2, hy + r * 0.8, u * 0.11, 0, 7); ctx.fillStyle = '#ff7a8a'; ctx.fill(); }
    ctx.save(); // leaping into the boat, behind its side
    for (const leap of leaps) {
      const f = Math.min(1, leap.t / 0.55);
      const x = X(leap.x) + (bx + side * 10 * k - X(leap.x)) * f;
      const y = top - Math.sin(f * Math.PI) * u * 1.9 - f * 20 * k;
      if (leap.junk) stamp(`thing ${leap.id}`, x, y + u * 0.3, u * 0.0098, { turn: -f * 5 }); else stamp(leap.id, x, y, (L.kindOf(leap.id).long * u) / 100, { flip: true, turn: 1 - f * 3 });
    }
    ctx.restore();
    stamp('boat', bx, by, k, { turn: rock, flip: side < 0 });

    if (level.weather === 'rain' && !reduced.matches) {
      ctx.beginPath();
      for (let i = 0; i < 46; i++) { const f = (i * 0.377 + t * (1.1 + (i % 5) * 0.1)) % 1; const x = area.x + ((i * 0.618) % 1) * area.w - f * 12; const y = area.y + f * (top - area.y); ctx.moveTo(x, y); ctx.lineTo(x - 3, y + u * 0.42); }
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = 'rgba(240,248,250,.6)';
      ctx.stroke();
    }
    for (const p of texts) { ctx.globalAlpha = Math.min(1, (1.5 - p.t) * 3); text(p.text, X(p.x), Y(p.y) - p.t * u * 0.6 + (area.y > Y(p.y - 1) ? u : 0), Math.max(17, Math.min(24, u * 0.6)), p.color); ctx.globalAlpha = 1; }
    drawWanted();
    ctx.restore();
  }

  /** The fish that are still wanted and how much of the day is left. */
  function drawWanted() {
    const list = L.missing(level, state);
    const s = Math.min(u * 1.1, 42, (area.w - 16) / (3.1 * list.length + 0.7));
    const each = s * 3.1;
    const w = each * list.length + s * 0.7;
    const [x, y] = [area.x + 8, area.y + 8];
    ctx.beginPath();
    ctx.roundRect(x, y, w, s * 1.6, s * 0.5);
    ctx.fillStyle = 'rgba(15,40,48,.84)';
    ctx.fill();
    list.forEach(({ id, n }, i) => {
      const cx = x + s * 0.35 + each * i;
      stamp(id, cx + s * 0.85, y + s * 0.7, id === 'seahorse' || id === 'angel' ? s * 0.0118 : s * 0.0142, { alpha: n ? 1 : 0.45 });
      if (n) { ctx.font = `800 ${s * 0.76}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff'; ctx.fillText(`${level.wanted[i].n - n}/${level.wanted[i].n}`, cx + s * 2.3, y + s * 0.74); } else { ctx.beginPath(); ctx.moveTo(cx + s * 2, y + s * 0.72); ctx.lineTo(cx + s * 2.2, y + s * 0.92); ctx.lineTo(cx + s * 2.5, y + s * 0.48); ctx.lineWidth = s * 0.15; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#7fe08a'; ctx.stroke(); }
    });
    if (settings.calm) return;
    const left = Math.max(0, 1 - state.t / level.time);
    ctx.fillStyle = 'rgba(255,255,255,.25)';
    ctx.fillRect(x + s * 0.4, y + s * 1.33, w - s * 0.8, s * 0.1);
    ctx.fillStyle = left < 0.2 ? '#ff7a6a' : '#ffd034';
    ctx.fillRect(x + s * 0.4, y + s * 1.33, (w - s * 0.8) * left, s * 0.1);
  }

  function tick(now) {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    frame = 0;
    clock += dt;
    const resting = document.hidden || shell.dialogOpen() || $('book').open;
    const going = begun && !waiting && !state.over && !resting;
    if (going) {
      const speed = 6 * dt;
      state.aimX += ((held.ArrowRight || held.d ? 1 : 0) - (held.ArrowLeft || held.a ? 1 : 0)) * speed;
      state.aimY += ((held.ArrowDown || held.s ? 1 : 0) - (held.ArrowUp || held.w ? 1 : 0)) * speed;
      const events = [];
      const before = state.boat;
      for (spare += dt; spare >= L.STEP; spare -= L.STEP) L.step(level, state, events, !settings.calm);
      bob += ((before - state.boat) * 0.5 - bob) * Math.min(1, dt * 6);
      events.forEach(happen);
    }
    if (state.over) after += dt;
    for (const p of texts) p.t += dt;
    texts = texts.filter((p) => p.t < 1.5);
    for (const leap of leaps) leap.t += dt;
    leaps = leaps.filter((leap) => leap.t < 0.55);
    for (const b of bubbles) b.y -= b.v * dt;
    bubbles = bubbles.filter((b) => b.y > 0.1);
    draw();
    if (going || texts.length || leaps.length || (state.over && after < 2) || (!waiting && !resting && !reduced.matches && !state.over)) frame = requestAnimationFrame(tick); else last = 0;
  }

  /* ---------- The fish book ---------- */

  function openBook() {
    if (begun && !state.over && !waiting) wait(true);
    const have = L.FISH.filter((f) => book[f.id]).length;
    $('book-count').textContent = have === L.FISH.length ? 'All of them! The book is full.' : `${have} of ${L.FISH.length} found so far`;
    $('shelf').replaceChildren(...L.FISH.map((f) => {
      const li = document.createElement('li');
      const img = new Image();
      const name = document.createElement('strong');
      const small = document.createElement('small');
      img.src = S.url(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-66 -52 136 104">${Art.fish(f.id)}</svg>`);
      img.alt = '';
      const mine = book[f.id];
      name.textContent = mine ? f.name : '?';
      small.textContent = mine ? `${mine[1]} cm, caught ${mine[0]}` : f.rare ? 'A rare guest' : f.when === 'rain' ? 'Only in the rain' : f.when === 'night' ? 'Only at night' : f.from > shell.progress.unlocked ? `From level ${f.from}` : 'Not caught yet';
      li.classList.toggle('unknown', !mine);
      li.append(img, name, small);
      return li;
    }));
    $('book').showModal();
  }
  $('open-book').addEventListener('click', openBook);
  $('book').addEventListener('click', (e) => { if (e.target === $('book') || e.target.closest('.close')) $('book').close(); });

  /* ---------- Input ---------- */

  const held = {};
  function begin() { begun = true; showGoal(false); Sound.whoosh(); if (level.number > 1) shell.say(''); refresh(); wake(); }
  let finger = null;
  $('app').addEventListener('pointerdown', (e) => {
    if (e.button || state.over || e.target.closest('button, a')) return;
    e.preventDefault();
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (!begun) begin(); else if (waiting) wait(false);
  });
  window.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id || waiting || state.over) return;
    state.aimX += ((e.clientX - finger.x) / u) * 1.4; // more than the finger, so the hook stays in sight
    state.aimY += ((e.clientY - finger.y) / u) * 1.4;
    finger.x = e.clientX;
    finger.y = e.clientY;
  });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { if (finger && e.pointerId === finger.id) finger = null; });
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || shell.dialogOpen() || $('book').open || state.over) return;
    if (e.key === 'p' && !e.repeat) { wait(!waiting); return; }
    if (e.key === 'b') { openBook(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(e.key)) return;
    e.preventDefault();
    held[e.key] = true;
    if (!begun) begin(); else if (waiting) wait(false);
  });
  document.addEventListener('keyup', (e) => { held[e.key] = false; });

  $('restart').addEventListener('click', () => { Sound.drop(); start(level.number); });
  $('pause').addEventListener('click', () => wait(true));
  const rest = () => { if (state && begun && !state.over && !waiting) wait(true); };
  for (const dialog of document.querySelectorAll('dialog')) dialog.addEventListener('close', () => { rest(); wake(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else wake(); });

  shell.applySettings();
  start(shell.saved ? shell.saved.level : shell.progress.unlocked);
  new ResizeObserver(layout).observe($('stage'));
  window.addEventListener('resize', layout);
})();
